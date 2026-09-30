// moteur/lib/rapport-c.mjs
// Arrêt C (fiche §10) : joint la passe 2 (classement) et la performance (lift), calcule les lifts
// par créateur/axe/trait, le croisé hook × sujet, la déclinabilité, la décision 30 vs 50, et écrit
// docs/rapport-pilote.md. Tout est marqué NON CONCLUANT (2-3 créateurs, aucune réplication).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { enrichir } from "./arret-a.mjs";
import { chargerNiveau1, chargerPiloteCompte, createursRetenus } from "./pilote.mjs";
import { calculerParCreateur, hookParSujet, declinabilite, liftsCreateurChamp, liftsTraitStratifie, AXES } from "./calcul.mjs";

const MIN_EFFECTIF = 5; // en dessous, on n'affiche pas de lift (« trop peu »)

/** Joint passe 2 (classement) + lift (enrichir) par créateur. Rend map créateur → contenus. */
export function rassembler(dataDir, config) {
  const passe2 = JSON.parse(readFileSync(join(dataDir, "sorties", "passe2.json"), "utf8"));
  const niveau1 = chargerNiveau1(dataDir);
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
      contenus.push({ id: e.id, createur: compte, lift: e.lift, statut: e.statut, dateMs: e.dateMs, hook: cl.hook, sujet: cl.sujet, structure: cl.structure, format: cl.format, traits: cl.traits });
    }
    parCreateur[compte] = contenus;
  }
  return { parCreateur, accord: passe2.accord, desaccords: passe2.desaccords, nContenus: passe2.nContenus };
}

/** Candidat de la passe 2 le plus souvent d'accord avec Sonnet sur les désaccords (par axe + global). */
export function retenuPasse2(accord) {
  let luna = 0, gemini = 0;
  const parAxe = {};
  for (const [ch, a] of Object.entries(accord)) {
    parAxe[ch] = { luna: a.lunaVsSonnet, gemini: a.geminiVsSonnet, desaccords: a.desaccords, accordLunaGemini: a.accordLunaGemini };
    luna += a.lunaVsSonnet;
    gemini += a.geminiVsSonnet;
  }
  return { retenu: luna >= gemini ? "luna" : "gemini-flash", luna, gemini, parAxe };
}

/** Part de « autre » par axe dans le classement final. */
export function partAutre(parCreateur) {
  const tous = Object.values(parCreateur).flat();
  const res = {};
  for (const axe of AXES) {
    const n = tous.filter((c) => c[axe] === "Autre").length;
    res[axe] = { autre: n, total: tous.length, part: tous.length ? n / tous.length : 0 };
  }
  return res;
}

/**
 * 30 vs 50 (fiche §8) : sur les 30 contenus les plus récents de chaque créateur, recalcule les lifts
 * du hook et compare le classement (tête et queue) au calcul sur tout. Rend, par créateur, si la tête
 * et la queue du hook coïncident. Aucun appel modèle (tout en cache).
 */
export function comparer30vs50(parCreateur) {
  const teteQueue = (contenus) => {
    const l = liftsCreateurChamp(contenus, "hook").filter((x) => x.ratio != null && x.n >= 2);
    return { tete: l[0]?.valeur ?? null, queue: l.at(-1)?.valeur ?? null };
  };
  const res = {};
  for (const [createur, contenus] of Object.entries(parCreateur)) {
    const t50 = teteQueue(contenus);
    const recents = [...contenus].sort((a, b) => b.dateMs - a.dateMs).slice(0, 30);
    const t30 = teteQueue(recents);
    res[createur] = { tete50: t50.tete, queue50: t50.queue, tete30: t30.tete, queue30: t30.queue, memeTete: t50.tete === t30.tete, memeQueue: t50.queue === t30.queue };
  }
  return res;
}

const usd = (x) => `${x.toFixed(2)} $`;
const x1 = (r) => (r == null ? "—" : "×" + r.toFixed(1));

/** Rapport pilote (Arrêt C) en Markdown. `extra` = { couts, durees, projection }. */
export function formaterRapportC(data, config, extra = {}) {
  const { parCreateur, accord, desaccords, nContenus } = data;
  const ret = retenuPasse2(accord);
  const autre = partAutre(parCreateur);
  const lifts = calculerParCreateur(parCreateur);
  const tous = Object.values(parCreateur).flat();
  const decl = declinabilite(tous);
  const trente = comparer30vs50(parCreateur);
  const createurs = Object.keys(parCreateur);
  const L = [];

  L.push("# Rapport du pilote — moteur de hooks (Arrêt C)", "");
  L.push(`Chaîne complète validée sur ${createurs.length} créateurs (${createurs.join(", ")}), ${nContenus} contenus classés. ` +
    `**Tous les chiffres de lift sont NON CONCLUANTS** : 2-3 créateurs, aucune réplication possible (brief §4.4). ` +
    `Ce sont des ordres de grandeur pour valider la chaîne, pas des patterns établis.`, "");

  L.push("## 1. Passe 2 : modèle retenu et accord", "");
  L.push(`Deux candidats sur ${nContenus} contenus, arbitrage Sonnet 5.5 sur ${desaccords} désaccords. ` +
    `**Candidat retenu : ${ret.retenu}** (accord avec Sonnet sur désaccords : Luna ${ret.luna}, gemini-flash ${ret.gemini}).`, "");
  L.push("| Axe / trait | Accord Luna↔gemini | Désaccords | Luna vs Sonnet | gemini vs Sonnet | « autre » |", "|---|---|---|---|---|---|");
  for (const ch of ["hook", "sujet", "structure", "format", "public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"]) {
    const a = accord[ch];
    const au = autre[ch] ? ` ${(autre[ch].part * 100).toFixed(0)} %${autre[ch].part > 0.1 ? " ⚠️" : ""}` : "—";
    L.push(`| ${ch} | ${(a.accordLunaGemini * 100).toFixed(0)} % | ${a.desaccords} | ${a.lunaVsSonnet} | ${a.geminiVsSonnet} | ${au} |`);
  }
  L.push("");

  const fort = (l) => { const v = l.filter((x) => x.ratio != null && x.n >= MIN_EFFECTIF); return v[0] ? `${v[0].valeur} ${x1(v[0].ratio)} (n=${v[0].n})` : "trop peu"; };
  const faible = (l) => { const v = l.filter((x) => x.ratio != null && x.n >= MIN_EFFECTIF); return v.length > 1 ? `${v.at(-1).valeur} ${x1(v.at(-1).ratio)} (n=${v.at(-1).n})` : "—"; };

  L.push("## 2. Lifts par créateur et par axe (non concluant)", "");
  L.push(`Catégorie au lift le plus fort / le plus faible par axe (lift = médiane du lift des contenus de la catégorie ÷ celle des autres contenus du créateur). **Effectif minimal ${MIN_EFFECTIF}** ; en dessous : « trop peu ».`, "");
  for (const axe of ["hook", "sujet", "structure", "format"]) {
    L.push(`**${axe}**`, "", "| Créateur | catégorie + forte | catégorie + faible |", "|---|---|---|");
    for (const c of createurs) L.push(`| ${c} | ${fort(lifts[c][axe])} | ${faible(lifts[c][axe])} |`);
    L.push("");
  }

  L.push("## 3. Traits — analyse STRATIFIÉE (dans le hook dominant de chaque créateur)", "");
  L.push(`Le lift de chaque trait est calculé **parmi les seuls contenus du hook dominant du créateur** — pour séparer l'effet du trait de la signature (tous ces contenus partagent le même hook). Effectif minimal ${MIN_EFFECTIF} dans le sous-ensemble.`, "");
  const traitsNoms = ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];
  L.push("| Créateur | hook dominant (n) | " + traitsNoms.join(" | ") + " |", "|---|---|" + traitsNoms.map(() => "---").join("|") + "|");
  for (const c of createurs) {
    const s = liftsTraitStratifie(parCreateur[c]);
    const cell = (t) => { const v = s.traits[t].filter((x) => x.ratio != null && x.n >= MIN_EFFECTIF); return v[0] ? `${v[0].valeur} ${x1(v[0].ratio)}` : "trop peu"; };
    L.push(`| ${c} | ${s.hookDominant} (${s.nSousEnsemble}) | ${traitsNoms.map(cell).join(" | ")} |`);
  }
  L.push("", "*Sous-ensembles restreints → beaucoup de « trop peu ». À la grosse passe (50/créateur × 20), les strates seront exploitables.*", "");

  L.push("## 4. Hook × sujet et déclinabilité", "");
  L.push("Un hook **déclinable** = utilisé sur plusieurs sujets avec un lift qui tient. Tous créateurs confondus (prudence, 2-3 comptes).", "");
  L.push("| Type de hook | contenus | sujets différents | lift médian |", "|---|---|---|---|");
  for (const d of decl.filter((h) => h.nContenus >= 3).slice(0, 8)) L.push(`| ${d.hook} | ${d.nContenus} | ${d.nSujets} | ${x1(d.liftMedian)} |`);
  L.push("", "*Dans la niche / hors niche : non calculable ici (les 148 contenus sont tous « dans la niche » au Niveau 1 ; aucun hors-niche à comparer).*", "");

  L.push("## 5. 30 contenus contre 50 (§8)", "");
  L.push("Tête et queue du classement hook, recalculées sur les 30 contenus les plus récents de chaque créateur (sans nouvel appel modèle).", "");
  L.push("| Créateur | tête @50 | tête @30 | même ? | queue @50 | queue @30 | même ? |", "|---|---|---|---|---|---|---|");
  let stables = 0;
  for (const c of createurs) {
    const t = trente[c];
    if (t.memeTete && t.memeQueue) stables++;
    L.push(`| ${c} | ${t.tete50 ?? "—"} | ${t.tete30 ?? "—"} | ${t.memeTete ? "✅" : "❌"} | ${t.queue50 ?? "—"} | ${t.queue30 ?? "—"} | ${t.memeQueue ? "✅" : "❌"} |`);
  }
  L.push("", `**Proposition : grosse passe à ${stables === createurs.length ? "**30**" : "**50**"} contenus/créateur** ` +
    `(${stables}/${createurs.length} créateurs ont même tête ET même queue à 30 et 50). Décision à toi.`, "");

  if (extra.couts || extra.projection) {
    L.push("## 6. Coût, durée et projection de la grosse passe", "");
    if (extra.couts) {
      L.push(`Coût réel Phase 1 : **${usd(extra.couts.total)}** (Apify ${usd(extra.couts.apify)}, Groq ${usd(extra.couts.groq)}, modèles ${usd(extra.couts.modeles)}) pour ${nContenus} contenus, soit ~${usd(extra.couts.total / nContenus)}/contenu.`, "");
    }
    if (extra.projection) L.push(extra.projection, "");
  }

  L.push("## 7. À faire avant la grosse passe (rappel Arrêt B)", "");
  L.push("- Correctif **apidojo** (cap ~10/run → lots de ≤ 10 URL, ~3,75 $ économisés sur 1000 vidéos).");
  L.push("- **2 modèles Groq en parallèle** (large-v3 + turbo) + pause/reprise → transcription ~1,5 j au lieu de ~3 j.");
  L.push("- **Durcir le 2ᵉ regard** du filtre (mrmalalenglish 26 % de désaccord pré-filtre/Niveau 1).");
  L.push("- **Décalé** : recollecte J+7 (seuil d'âge, §8) + re-mesure des 6 flops jeunes de mrmalalenglish.", "");
  return L.join("\n");
}

/** Écrit docs/rapport-pilote.md. */
export function ecrireRapportC({ dataDir, config, docsDir, extra }) {
  const data = rassembler(dataDir, config);
  const md = formaterRapportC(data, config, extra);
  mkdirSync(docsDir, { recursive: true });
  const chemin = join(docsDir, "rapport-pilote.md");
  writeFileSync(chemin, md);
  return { chemin, data };
}
