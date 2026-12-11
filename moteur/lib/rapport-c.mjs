// moteur/lib/rapport-c.mjs
// Arrêt C (grosse passe) : joint la passe 2 (classement gemini-flash) et la performance (lift), puis
// produit le rapport corrigé — RÉPLICATION inter-créateurs testée dans les DEUX moitiés (fiche §4.4),
// effectif minimal des DEUX côtés (catégorie ET complément), qualité d'audience et fraîcheur par
// pattern (§4.6-4.7), et comparatif des sous-niches au niveau vidéo (§9.5). Aucune section du pilote
// (projection, « à faire », 30 vs 50, accord à deux modèles) : la grosse passe est faite, pas projetée.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { enrichir } from "./arret-a.mjs";
import { chargerNiveau1, chargerPiloteCompte, createursRetenus } from "./pilote.mjs";
import { mediane } from "./performance.mjs";
import {
  calculerParCreateur, declinabilite, liftsCreateurChamp, liftsTraitStratifie, replication,
  deuxMoities, liftParFenetre, etiquetteFraicheur, AXES,
} from "./calcul.mjs";

const MIN_EFFECTIF = 5; // en dessous (catégorie OU complément), on n'affiche pas de lift (« trop peu »)
const TRAITS = ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];

/** Catégories de commentaires (t4) par id de contenu : lit sorties/t4/*.json → map id → [categorie…]. */
export function chargerCategoriesCommentaires(dataDir) {
  const dir = join(dataDir, "sorties", "t4");
  const parId = {};
  if (!existsSync(dir)) return parId;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
    const cats = (j.valeur?.commentaires ?? []).map((c) => c.categorie);
    parId[j.id] = (parId[j.id] ?? []).concat(cats);
  }
  return parId;
}

/** Joint passe 2 (classement) + lift (enrichir) par créateur. Rend map créateur → contenus enrichis. */
export function rassembler(dataDir, config) {
  const passe2 = JSON.parse(readFileSync(join(dataDir, "sorties", "passe2.json"), "utf8"));
  const niveau1 = chargerNiveau1(dataDir);
  const cats = chargerCategoriesCommentaires(dataDir);
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const parCreateur = {};
  for (const compte of createursRetenus(config)) {
    let jeu;
    try { jeu = chargerPiloteCompte(dataDir, compte); } catch { continue; }
    const enrichis = enrichir(jeu.contenus, niveau1, params);
    const contenus = [];
    for (const e of enrichis) {
      const cl = passe2.final[e.id];
      if (!cl || !e.dansNiche) continue; // classement des seuls contenus dans la niche
      contenus.push({
        id: e.id, createur: compte, lift: e.lift, statut: e.statut, dateMs: e.dateMs,
        vues: e.vues, enregistrements: e.enregistrements, partages: e.partages, sousNiche: e.sousNiche,
        hook: cl.hook, sujet: cl.sujet, structure: cl.structure, format: cl.format, traits: cl.traits,
        commentairesCats: cats[e.id] ?? null,
      });
    }
    parCreateur[compte] = contenus;
  }
  return { parCreateur, mono: passe2.monoModele === true, nContenus: passe2.nContenus };
}

/** Part de « autre » par axe dans le classement final (surveillance de la grille). */
export function partAutre(parCreateur) {
  const tous = Object.values(parCreateur).flat();
  const res = {};
  for (const axe of AXES) {
    const n = tous.filter((c) => c[axe] === "autre" || c[axe] === "Autre").length;
    res[axe] = { autre: n, total: tous.length, part: tous.length ? n / tous.length : 0 };
  }
  return res;
}

/** enregistrements / vues médian d'un lot de contenus (signal d'utilité, §4.7). null si indéterminé. */
export function enregParVue(contenus) {
  return mediane(contenus.filter((c) => c.vues > 0).map((c) => c.enregistrements / c.vues));
}

/** partages / vues médian d'un lot de contenus (§4.7). null si indéterminé. */
export function partageParVue(contenus) {
  return mediane(contenus.filter((c) => c.vues > 0).map((c) => c.partages / c.vues));
}

/** Part de commentaires « liés à la niche » (question_app + intention_niche) sur les commentaires classés. */
export function partCommentairesNiche(contenus) {
  let niche = 0, total = 0;
  for (const c of contenus) {
    if (!c.commentairesCats) continue;
    for (const cat of c.commentairesCats) { total++; if (cat === "question_app" || cat === "intention_niche") niche++; }
  }
  return { part: total ? niche / total : null, nComs: total, nPosts: contenus.filter((c) => c.commentairesCats?.length).length };
}

/** Comparatif des sous-niches au NIVEAU VIDÉO (§9.5) : réussites, utilité, intention de niche. */
export function comparatifSousNiches(parCreateur) {
  const tous = Object.values(parCreateur).flat();
  const sousNiches = [...new Set(tous.map((c) => c.sousNiche).filter(Boolean))];
  return sousNiches.map((sn) => {
    const arr = tous.filter((c) => c.sousNiche === sn);
    const reussite = arr.filter((c) => c.statut === "reussite").length;
    const flop = arr.filter((c) => c.statut === "flop").length;
    const com = partCommentairesNiche(arr);
    return {
      sousNiche: sn, nContenus: arr.length, nCreateurs: new Set(arr.map((c) => c.createur)).size,
      partReussites: reussite + flop ? reussite / (reussite + flop) : null, reussite, flop,
      enregParVue: enregParVue(arr), partComsNiche: com.part, nComs: com.nComs,
    };
  }).sort((a, b) => (b.partReussites ?? -1) - (a.partReussites ?? -1));
}

/** Qualité d'audience et fraîcheur par pattern de hook (§4.6-4.7), tous créateurs confondus. */
export function qualiteFraicheurParHook(parCreateur, aujourdhuiMs) {
  const tous = Object.values(parCreateur).flat().filter((c) => c.lift != null);
  const hooks = [...new Set(tous.map((c) => c.hook))];
  const base = hooks.map((hook) => {
    const arr = tous.filter((c) => c.hook === hook);
    const fenetres = liftParFenetre(arr, aujourdhuiMs);
    const com = partCommentairesNiche(arr);
    return {
      hook, fenetres, recentCount: fenetres[0].n + fenetres[1].n,
      n: arr.length, nCreateurs: new Set(arr.map((c) => c.createur)).size,
      liftMedian: mediane(arr.map((c) => c.lift)), enregParVue: enregParVue(arr),
      partComsNiche: com.part, nComs: com.nComs,
    };
  });
  // « très répandu récemment » (fiche §4.6) = volume récent (0–90 j) au-dessus de la médiane des patterns.
  const medRecent = mediane(base.map((b) => b.recentCount)) ?? 0;
  return base
    .map(({ recentCount, ...b }) => {
      const repanduRecent = recentCount > medRecent;
      return { ...b, repanduRecent, fraicheur: etiquetteFraicheur(b.fenetres, { repanduRecent }) };
    })
    .sort((a, b) => b.n - a.n);
}

const usd = (x) => `${x.toFixed(2)} $`;
const x1 = (r) => (r == null ? "—" : "×" + r.toFixed(1));
const pct = (p) => (p == null ? "—" : `${(p * 100).toFixed(0)} %`);
const pct1 = (p) => (p == null ? "—" : `${(p * 100).toFixed(1)} %`);
/** « fort » / « faible » d'un créateur sur un axe, effectif ≥ MIN_EFFECTIF des DEUX côtés. */
const assez = (x) => x.ratio != null && x.n >= MIN_EFFECTIF && x.nHors >= MIN_EFFECTIF;

/** Rapport grosse passe (Arrêt C) en Markdown. `extra` = { couts, grilleVersion }. */
export function formaterRapportC(data, config, extra = {}) {
  const { parCreateur, mono, nContenus } = data;
  const createurs = Object.keys(parCreateur);
  const [moitieA, moitieB] = deuxMoities(createurs);
  const exclus = config.pilote.comptesExclus ?? [];
  const grilleV = extra.grilleVersion ?? config.pilote.grille?.version ?? "v3";
  const autre = partAutre(parCreateur);
  const lifts = calculerParCreateur(parCreateur);
  const tous = Object.values(parCreateur).flat();
  const decl = declinabilite(tous);
  const aujourdhuiMs = Date.now();
  const L = [];

  L.push(`# Rapport grosse passe — moteur de hooks (Arrêt C, ${createurs.length} créateurs retenus)`, "");
  L.push(`Chaîne complète sur **${createurs.length} créateurs retenus** (${createurs.join(", ")}), **${nContenus} contenus** classés dans la niche (grille ${grilleV}). ` +
    (exclus.length ? `Comptes **exclus du calcul** (< 20 contenus dans la niche, fiche §4.10) : ${exclus.join(", ")}. ` : "") +
    `Classement par **gemini-flash${mono ? " seul" : ""}**. Avec ${createurs.length} créateurs, la **réplication inter-créateurs est testée** : chaque pattern doit tenir dans les **deux moitiés** (fiche §4.4), effectif minimal ${MIN_EFFECTIF} des **deux côtés** (catégorie et complément).`, "");

  // 1. Classement et « autre »
  L.push("## 1. Classement (passe 2) et part de « autre »", "");
  L.push(`${nContenus} contenus rangés dans la grille ${grilleV}. La case « autre » est surveillée (si > 10 %, la grille est à réviser).`, "");
  L.push("| Axe | « autre » |", "|---|---|");
  for (const axe of AXES) L.push(`| ${axe} | ${pct(autre[axe].part)}${autre[axe].part > 0.1 ? " ⚠️" : ""} |`);
  L.push("");

  // 2. RÉPLICATION (le résultat de tête)
  const repParAxe = {};
  const repliquants = [];
  for (const axe of AXES) {
    repParAxe[axe] = replication(parCreateur, axe, { minEffectif: MIN_EFFECTIF });
    for (const r of repParAxe[axe]) if (r.replique) repliquants.push(`${axe} « ${r.valeur} »`);
  }
  L.push("## 2. Réplication inter-créateurs — deux moitiés (fiche §4.4)", "");
  L.push(`Les créateurs sont coupés en deux moitiés déterministes (tri par nom, un sur deux). ` +
    `**Moitié A** : ${moitieA.join(", ")}. **Moitié B** : ${moitieB.join(", ")}. ` +
    `Par moitié : **↑** = créateurs où le pattern surperforme (lift > 1), **↓** = où il sousperforme (< 1), puis le lift médian de la moitié (effectif ≥ ${MIN_EFFECTIF} des deux côtés chez chaque créateur compté).`, "");
  L.push(`Niveau par pattern : **réplique** = dans **chacune** des deux moitiés, ≥ 2 créateurs ↑ ET plus de ↑ que de ↓, avec un lift médian global > 1 ; ` +
    `**tendance** = ≥ 4 créateurs, ≥ 60 % de ↑ et lift > 1 ; ` +
    `**sous la moyenne du créateur** = ≥ 4 créateurs dont ≥ 60 % de ↓ ; ` +
    `**signature** = un seul créateur mais lift ≥ ×2 ; **non concluant** sinon.`, "");
  L.push(`**Patterns qui répliquent (${repliquants.length})** : ${repliquants.length ? repliquants.join(" ; ") : "aucun"}.`, "");
  const cellMoitie = (m) => `${m.nSup}↑ ${m.nInf}↓, ${x1(m.median)}`;
  for (const axe of AXES) {
    const rep = repParAxe[axe];
    L.push(`**${axe}**`, "", "| Catégorie | créateurs | lift médian | total ↑/créat. | moitié A (↑/↓, méd.) | moitié B (↑/↓, méd.) | niveau |", "|---|---|---|---|---|---|---|");
    if (!rep.length) { L.push("| _aucune catégorie avec l'effectif requis des deux côtés_ | — | — | — | — | — | — |", ""); continue; }
    for (const r of rep) {
      L.push(`| ${r.valeur} | ${r.nCreateurs} | ${x1(r.ratioMedian)} | ${r.totalSup}/${r.nCreateurs} | ${cellMoitie(r.moitieA)} | ${cellMoitie(r.moitieB)} | ${r.niveau} |`);
    }
    L.push("");
  }

  // 3. Lifts par créateur et par axe (effectif des deux côtés)
  const fort = (l) => { const v = l.filter(assez); return v[0] ? `${v[0].valeur} ${x1(v[0].ratio)} (n=${v[0].n})` : "trop peu"; };
  const faible = (l) => { const v = l.filter(assez); return v.length > 1 ? `${v.at(-1).valeur} ${x1(v.at(-1).ratio)} (n=${v.at(-1).n})` : "—"; };
  L.push("## 3. Lifts par créateur et par axe", "");
  L.push(`Catégorie au lift le plus fort / le plus faible par axe (lift = médiane du lift de la catégorie ÷ celle des autres contenus du créateur). **Effectif minimal ${MIN_EFFECTIF} des deux côtés** ; en dessous : « trop peu ».`, "");
  for (const axe of AXES) {
    L.push(`**${axe}**`, "", "| Créateur | catégorie + forte | catégorie + faible |", "|---|---|---|");
    for (const c of createurs) L.push(`| ${c} | ${fort(lifts[c][axe])} | ${faible(lifts[c][axe])} |`);
    L.push("");
  }

  // 4. Traits stratifiés
  L.push("## 4. Traits — analyse stratifiée (dans le hook dominant de chaque créateur)", "");
  L.push(`Lift de chaque trait **parmi les seuls contenus du hook dominant du créateur** (pour séparer l'effet du trait de la signature). Effectif minimal ${MIN_EFFECTIF} des deux côtés.`, "");
  L.push("| Créateur | hook dominant (n) | " + TRAITS.join(" | ") + " |", "|---|---|" + TRAITS.map(() => "---").join("|") + "|");
  for (const c of createurs) {
    const s = liftsTraitStratifie(parCreateur[c]);
    const cell = (t) => { const v = s.traits[t].filter(assez); return v[0] ? `${v[0].valeur} ${x1(v[0].ratio)}` : "trop peu"; };
    L.push(`| ${c} | ${s.hookDominant} (${s.nSousEnsemble}) | ${TRAITS.map(cell).join(" | ")} |`);
  }
  L.push("");

  // 5. Hook × sujet et déclinabilité
  L.push("## 5. Déclinabilité des hooks (hook × sujet)", "");
  L.push("Un hook **déclinable** = employé sur plusieurs sujets avec un lift qui tient — source de scripts en série (fiche §9).", "");
  L.push("| Type de hook | contenus | sujets différents | lift médian |", "|---|---|---|---|");
  for (const d of decl.filter((h) => h.nContenus >= MIN_EFFECTIF).slice(0, 10)) L.push(`| ${d.hook} | ${d.nContenus} | ${d.nSujets} | ${x1(d.liftMedian)} |`);
  L.push("");

  // 6. Qualité d'audience et fraîcheur par pattern
  L.push("## 6. Qualité d'audience et fraîcheur par pattern (§4.6-4.7)", "");
  L.push(`Par type de hook : utilité (**enreg./vues**), intention de niche dans les commentaires (**question_app + intention_niche**, sur les contrastés classés), et **fraîcheur** par fenêtre d'âge (lift médian 0–30 / 30–90 / 90–365 j).`, "");
  L.push("| Type de hook | n | créat. | lift méd. | enreg./vues | coms niche | 0–30 j | 30–90 j | 90–365 j | fraîcheur |",
    "|---|---|---|---|---|---|---|---|---|---|");
  for (const q of qualiteFraicheurParHook(parCreateur, aujourdhuiMs).filter((q) => q.n >= MIN_EFFECTIF)) {
    const f = q.fenetres;
    L.push(`| ${q.hook} | ${q.n} | ${q.nCreateurs} | ${x1(q.liftMedian)} | ${pct1(q.enregParVue)} | ${q.nComs ? pct(q.partComsNiche) : "—"} | ${x1(f[0].lift)} | ${x1(f[1].lift)} | ${x1(f[2].lift)} | ${q.fraicheur} |`);
  }
  L.push("");

  // 7. Comparatif des sous-niches au niveau vidéo
  L.push("## 7. Comparatif des sous-niches (niveau vidéo, §9.5)", "");
  L.push("Quelle sous-niche concentre les surperformances, avec quelle qualité d'audience. Réserve (fiche §9) : c'est ce qui marche **chez les autres** ; seuls les posts de Kairn confirmeront la sous-niche qui marche **pour Kairn**.", "");
  L.push("| Sous-niche | contenus | créat. | part de réussites | enreg./vues méd. | coms niche | (réussite/flop) |", "|---|---|---|---|---|---|---|");
  for (const s of comparatifSousNiches(parCreateur)) {
    L.push(`| ${s.sousNiche} | ${s.nContenus} | ${s.nCreateurs} | ${pct(s.partReussites)} | ${pct1(s.enregParVue)} | ${s.nComs ? pct(s.partComsNiche) : "—"} | (${s.reussite}/${s.flop}) |`);
  }
  L.push("");

  // 8. Coût réel
  if (extra.couts) {
    L.push("## 8. Coût réel de la grosse passe", "");
    L.push(`**${usd(extra.couts.total)}** (Apify ${usd(extra.couts.apify)}, Groq ${usd(extra.couts.groq)}, modèles ${usd(extra.couts.modeles)}) pour ${nContenus} contenus, soit ~${usd(extra.couts.total / Math.max(1, nContenus))}/contenu.`, "");
  }
  return L.join("\n");
}

/** Écrit le rapport grosse passe (rapport-grosse-passe.md par défaut, dans comptes/<nom>/banc/rapports/). */
export function ecrireRapportC({ dataDir, config, docsDir, extra, fichier = "rapport-grosse-passe.md" }) {
  const data = rassembler(dataDir, config);
  const md = formaterRapportC(data, config, extra);
  mkdirSync(docsDir, { recursive: true });
  const chemin = join(docsDir, fichier);
  writeFileSync(chemin, md);
  return { chemin, data };
}
