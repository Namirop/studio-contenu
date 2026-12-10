// moteur/lib/arret-a.mjs
// Assemblage de l'Arrêt A du pilote (fiche §10) : à partir du jeu collecté et des sorties Niveau 1,
// calcule la performance relative (médiane glissante, règle d'âge), les contrastés dans la niche,
// et l'écart pré-filtre / niveau 1 (§4.2). Les calculs sont purs et testables ; l'écriture du
// rapport Markdown est à part.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { medianeGlissante, lift, statutAge, contrastes, mediane } from "./performance.mjs";
import { typeCategorie } from "./filtre.mjs";
import { auditChamps } from "./collecte-jeu.mjs";

/** Un contenu est « dans la niche » au sens niveau 1 si dans_niche vaut oui ou partiel (pas « non »). */
export const enNicheN1 = (r) => Boolean(r) && r.dans_niche !== "non";

/**
 * Enrichit les contenus d'un créateur : médiane glissante, lift, statut d'âge, et jugement niveau 1
 * (dans_niche, sous_niche). Pur. `contenus` : format commun + { dateMs, isPinned }. `niveau1` :
 * map id → sortie T1. `n`, `ageMin` : paramètres de la médiane glissante et de la règle d'âge.
 */
export function enrichir(contenus, niveau1, { n, ageMin }) {
  const base = contenus.map((c) => ({
    id: c.id,
    dateMs: c.dateMs,
    vues: c.metriques?.vues ?? 0,
    enregistrements: c.metriques?.enregistrements ?? 0,
    partages: c.metriques?.partages ?? 0,
    isPinned: c.isPinned,
    jours: c.jours,
    format: c.format,
  }));
  return base.map((c) => {
    const med = medianeGlissante(c, base, { n, ageMinJours: ageMin });
    const lf = lift(c.vues, med);
    const r = niveau1[c.id];
    return {
      ...c,
      med,
      lift: lf,
      statut: statutAge({ jours: c.jours, lift: lf }, ageMin),
      dansNiche: enNicheN1(r),
      dans_niche: r?.dans_niche ?? null,
      sousNiche: r?.sous_niche ?? null,
    };
  });
}

/** Contrastés d'un créateur, parmi les contenus dans la niche (niveau 1). Rend { hauts, bas }. */
export function contrastesInNiche(enrichis, pct) {
  const inNiche = enrichis.filter((c) => c.dansNiche).map((c) => ({ id: c.id, lift: c.lift, statut: c.statut }));
  return contrastes(inNiche, pct);
}

/**
 * Écart pré-filtre / niveau 1 (fiche §4.2) : sur les contenus jugés par les deux, taux de désaccord
 * « dans la niche » vs « hors ». Le pré-filtre place un contenu dans la niche si sa catégorie est de
 * type cœur ou niche. Pur. Rend { compares, accord, desaccord, tauxDesaccord, exemplesDesaccord }.
 */
export function ecartPrefiltreNiveau1(classifications, niveau1, categories) {
  let accord = 0;
  let desaccord = 0;
  const exemples = [];
  for (const cl of classifications) {
    const r = niveau1[cl.id];
    if (!r) continue; // pas jugé au niveau 1
    const preIn = ["coeur", "niche"].includes(typeCategorie(cl.categorie, categories));
    const n1In = enNicheN1(r);
    if (preIn === n1In) accord++;
    else {
      desaccord++;
      if (exemples.length < 5) exemples.push({ id: cl.id, prefiltre: cl.categorie, niveau1: r.dans_niche, legende: cl.legende });
    }
  }
  const compares = accord + desaccord;
  return { compares, accord, desaccord, tauxDesaccord: compares ? desaccord / compares : 0, exemplesDesaccord: exemples };
}

// --- Assemblage du rapport (lecture des données sur disque) --------------------------------------

const lireJson = (chemin) => JSON.parse(readFileSync(chemin, "utf8"));

/** Écart réussites/flops d'un créateur = lift médian des contrastés hauts / celui des bas. */
export function ecartReussitesFlops(enrichis, contr) {
  const liftDe = (ids) => ids.map((id) => enrichis.find((e) => e.id === id)?.lift).filter((x) => x != null);
  const h = mediane(liftDe(contr.hauts));
  const b = mediane(liftDe(contr.bas));
  return { medHaut: h, medBas: b, ecart: h && b ? h / b : null };
}

/** Rassemble toutes les données de l'Arrêt A depuis le disque (profils filtre, jeu, sorties N1). */
export function rassemblerArretA({ dataDir, config }) {
  const cats = config.niche.categories;
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours, pct: config.pilote.contrastesPct };

  const n1dir = join(dataDir, "sorties", "niveau1");
  const niveau1 = {};
  if (existsSync(n1dir)) {
    for (const f of readdirSync(n1dir).filter((x) => x.endsWith(".json"))) {
      const o = lireJson(join(n1dir, f));
      niveau1[o.id] = o.valeur;
    }
  }
  const comptesDir = join(dataDir, "comptes");
  const profils = existsSync(comptesDir)
    ? readdirSync(comptesDir).filter((x) => x.endsWith(".json")).map((f) => lireJson(join(comptesDir, f)))
    : [];

  const createurs = [];
  for (const compte of config.pilote.createurs) {
    const chemin = join(dataDir, "pilote", `${compte}.json`);
    if (!existsSync(chemin)) {
      createurs.push({ compte, absent: true });
      continue;
    }
    const jeu = lireJson(chemin);
    const enrichis = enrichir(jeu.contenus, niveau1, params);
    const contr = contrastesInNiche(enrichis, params.pct);
    const prof = profils.find((p) => p.compte === compte);
    const statuts = { reussite: 0, flop: 0, en_attente: 0 };
    for (const c of enrichis) statuts[c.statut]++;
    const nicheN1 = { oui: 0, partiel: 0, non: 0, nonJuge: 0 };
    for (const c of enrichis) {
      const r = niveau1[c.id];
      if (!r) nicheN1.nonJuge++;
      else nicheN1[r.dans_niche]++;
    }
    createurs.push({
      compte,
      nContenus: jeu.contenus.length,
      videos: jeu.contenus.filter((c) => c.format === "video").length,
      carrousels: jeu.contenus.filter((c) => c.format === "carrousel").length,
      epingles: jeu.contenus.filter((c) => c.isPinned).length,
      statuts,
      nicheN1,
      contrastes: contr,
      ecart: ecartReussitesFlops(enrichis, contr),
      gap: prof ? ecartPrefiltreNiveau1(prof.classifications, niveau1, cats) : null,
      fill: auditChamps(jeu.bruts ?? []),
      enrichis,
    });
  }
  return { profils, createurs, niveau1Count: Object.keys(niveau1).length };
}

const pct = (x) => `${(x * 100).toFixed(0)} %`;
const usd = (x) => `${x.toFixed(2)} $`;

/** Estimation indicative du reste du pilote (fiche §9), à partir des effectifs réels. */
export function estimerReste(data) {
  const inNiche = data.createurs.reduce((s, c) => s + (c.absent ? 0 : c.nicheN1.oui + c.nicheN1.partiel), 0);
  const contrastes = data.createurs.reduce((s, c) => s + (c.absent ? 0 : c.contrastes.hauts.length + c.contrastes.bas.length), 0);
  const postes = {
    niveau2: inNiche * 0.001,
    niveaux34: contrastes * 0.012,
    commentaires: contrastes * 30 * 0.0005,
    grille1: 1.0,
    passe2: 0.3,
    recollecte: 0.4,
  };
  return { inNiche, contrastes, postes, total: Object.values(postes).reduce((s, x) => s + x, 0) };
}

/** Formate le rapport Arrêt A en Markdown (fiche §10). `budget` = { cumuls, plafondBanc }. */
export function formaterRapport(data, config, budget) {
  const L = [];
  L.push("# Arrêt A — pilote du moteur de hooks", "");
  L.push(`Rendu de l'Arrêt A (fiche \`archive/2026-10/moteur-docs/phase-1-pilote.md\` §10). **STOP** : rien n'est émis au-delà du Niveau 1 avant ton go.`, "");
  L.push(`Créateurs retenus : **${config.pilote.createurs.join(", ")}** (robin.stud = créateur 1 ; mrmalalenglish pour la variété ; tresor.english pour le contraste ; les deux « langues » = premier test de réplication, non concluant).`, "");

  L.push("## 1. Profil des comptes passés au filtre (§4.2)", "");
  L.push("| Compte | Contenus | Dans la niche | Indéterminés | Décision | Sous-niche dominante |", "|---|---|---|---|---|---|");
  for (const p of data.profils) {
    const pr = p.profil;
    L.push(`| ${p.compte}${p.estCreateur1 ? " *(c1)*" : ""} | ${p.nContenus} | ${pct(pr.partDansNiche)} | ${pct(pr.partIndetermine)} | ${pr.decision} | ${pr.sousNicheDominante ?? "—"} |`);
  }
  L.push("");
  for (const p of data.profils.filter((x) => config.pilote.createurs.includes(x.compte))) {
    L.push(`- **${p.compte}** — ex. légendes : ${(p.exemplesLegendes ?? []).map((l) => `« ${l.slice(0, 60)} »`).join(" · ")}`);
  }
  L.push("");

  L.push("## 2. Collecte des créateurs retenus", "");
  L.push("| Créateur | Contenus | Vidéos | Carrousels | Épinglés (exclus) | réussite / flop / en attente |", "|---|---|---|---|---|---|");
  for (const c of data.createurs) {
    if (c.absent) { L.push(`| ${c.compte} | — collecte absente — | | | | |`); continue; }
    L.push(`| ${c.compte} | ${c.nContenus} | ${c.videos} | ${c.carrousels} | ${c.epingles} | ${c.statuts.reussite} / ${c.statuts.flop} / ${c.statuts.en_attente} |`);
  }
  L.push("", "Taux de remplissage des champs clés (audit §5.1), par créateur :", "");
  for (const c of data.createurs) {
    if (c.absent) continue;
    const bloquants = c.fill.filter((f) => f.bloquant).map((f) => `${f.champ} ${pct(f.taux)}`);
    L.push(`- **${c.compte}** : ${bloquants.length ? `⚠️ sous 90 % — ${bloquants.join(", ")}` : "tous les champs clés ≥ 90 %"}.`);
  }
  L.push(
    "",
    "> Le champ `hashtags` dédié de l'API est incomplet par nature (fiche §5) ; les hashtags sont " +
      "extraits de la **légende** au niveau 0. Un taux bas sur ce champ n'est donc pas un manque bloquant.",
    "",
  );

  L.push("## 3. Répartition dans la niche / hors niche (après Niveau 1)", "");
  L.push("| Créateur | oui | partiel | non | non jugé |", "|---|---|---|---|---|");
  for (const c of data.createurs) {
    if (c.absent) continue;
    L.push(`| ${c.compte} | ${c.nicheN1.oui} | ${c.nicheN1.partiel} | ${c.nicheN1.non} | ${c.nicheN1.nonJuge} |`);
  }
  L.push("");

  L.push("## 4. Contrastés (top / bas 15 %, dans la niche) et écart réussites/flops", "");
  L.push("| Créateur | contrastés (hauts × bas) | lift médian haut | lift médian bas | écart |", "|---|---|---|---|---|");
  for (const c of data.createurs) {
    if (c.absent) continue;
    const e = c.ecart;
    L.push(`| ${c.compte} | ${c.contrastes.hauts.length} × ${c.contrastes.bas.length} | ${e.medHaut?.toFixed(2) ?? "—"} | ${e.medBas?.toFixed(3) ?? "—"} | ${e.ecart ? "×" + e.ecart.toFixed(1) : "—"} |`);
  }
  L.push("", "Contrastés retenus (ids), à analyser aux niveaux 2–4 :", "");
  for (const c of data.createurs) {
    if (c.absent) continue;
    L.push(`- **${c.compte}** — hauts : ${c.contrastes.hauts.join(", ") || "—"} ; bas : ${c.contrastes.bas.join(", ") || "—"}`);
  }
  L.push("");

  L.push("## 5. Écart pré-filtre / Niveau 1 (§4.2)", "");
  L.push("| Créateur | comparés | accord | désaccord | taux de désaccord |", "|---|---|---|---|---|");
  let totC = 0, totD = 0;
  for (const c of data.createurs) {
    if (c.absent || !c.gap) continue;
    totC += c.gap.compares; totD += c.gap.desaccord;
    L.push(`| ${c.compte} | ${c.gap.compares} | ${c.gap.accord} | ${c.gap.desaccord} | ${pct(c.gap.tauxDesaccord)} |`);
  }
  const tauxGlobal = totC ? totD / totC : 0;
  L.push("", `**Désaccord global : ${pct(tauxGlobal)}** (seuil de vigilance fiche §4.2 : > 20 % ⇒ corriger le pré-filtre avant la grosse passe). ${tauxGlobal > 0.2 ? "⚠️ au-dessus du seuil." : "✅ sous le seuil."}`, "");
  const forts = data.createurs.filter((c) => !c.absent && c.gap && c.gap.tauxDesaccord > 0.2).map((c) => `${c.compte} ${pct(c.gap.tauxDesaccord)}`);
  if (forts.length) {
    L.push(
      `À surveiller malgré tout : ${forts.join(", ")} dépassent 20 % **individuellement**. Le pré-filtre ` +
        `(légende seule) sous-classe les comptes à légendes vagues (indéterminés que la transcription remet dans la niche). ` +
        `Piste grosse passe : abaisser le seuil de déclenchement du 2ᵉ regard, ou classer une part sur la couverture d'office.`,
      "",
    );
  }

  // §6 — dry-run du reste
  const est = estimerReste(data);
  L.push("## 6. Dry-run chiffré du reste (indicatif, §9)", "");
  L.push("| Poste | Effectif | Estimation |", "|---|---|---|");
  L.push(`| Niveau 2 (qwen-vl, dans la niche) | ${est.inNiche} | ${usd(est.postes.niveau2)} |`);
  L.push(`| Niveaux 3-4 (contrastés) | ${est.contrastes} | ${usd(est.postes.niveaux34)} |`);
  L.push(`| Commentaires (scrapeforge, 30/contenu) | ${est.contrastes} | ${usd(est.postes.commentaires)} |`);
  L.push(`| Grille passe 1 (Sonnet 5.5) | — | ${usd(est.postes.grille1)} |`);
  L.push(`| Passe 2 (2 candidats + arbitrage) | — | ${usd(est.postes.passe2)} |`);
  L.push(`| Recollecte J+7 (métadonnées) | — | ${usd(est.postes.recollecte)} |`);
  L.push(`| **Total reste** | | **${usd(est.total)}** |`, "");

  // §7 — budget
  if (budget) {
    const { cumuls, plafondBanc } = budget;
    const resteCap = plafondBanc - cumuls.banc;
    L.push("## 7. Budget", "");
    L.push(
      `Dépensé sur le plafond de phase : **${usd(cumuls.banc)} / ${usd(plafondBanc)}** → reste **${usd(resteCap)}** sous le plafond.`,
      "",
      `⚠️ **Le plafond de phase (8 $) est partagé avec la Phase 0** (banc, ~3,96 $ déjà comptés dans le même ` +
        `\`couts.json\`). Le reste du pilote est estimé à **${usd(est.total)}**, au-dessus des ${usd(resteCap)} restants. ` +
        `Avant les niveaux 2-4 : soit relever le plafond (le 8 $ de la fiche visait la Phase 1 seule, hors Phase 0), ` +
        `soit archiver les coûts de la Phase 0. Côté quota Apify : la veille TikTok est en pause, le reste du pilote ` +
        `est surtout modèles/Groq (peu d'Apify) ; le crédit gratuit se renouvelle le 03/10.`,
      "",
    );
  }

  L.push("## Suite", "");
  L.push(
    "**STOP.** Après ton go : niveaux 2 (qwen-vl, dans la niche), 3 (qwen-omni, contrastés) et 4 " +
      "(gemini-flash, commentaires), puis grille passe 1 (Arrêt B). La réplication robin / mrmal / tresor " +
      "sera affichée par pattern, toujours marquée non concluante (2-3 créateurs).",
  );

  return L.join("\n");
}

/** Écrit le rapport Arrêt A sur disque et rend son chemin + les données. */
export function ecrireRapportArretA({ dataDir, config, docsDir, budget }) {
  const data = rassemblerArretA({ dataDir, config });
  const md = formaterRapport(data, config, budget);
  mkdirSync(docsDir, { recursive: true });
  const chemin = join(docsDir, "arret-a-pilote.md");
  writeFileSync(chemin, md);
  return { chemin, data };
}
