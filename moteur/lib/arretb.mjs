// moteur/lib/arretb.mjs
// Outillage de l'Arrêt B : lecture des sorties, scoring automatique contre la grille or (champs
// factuels), et génération du fichier de jugement aveuglé (champs libres T1 + T3) avec sa
// correspondance (jamais affichée avant le verdict de Romain).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chargerOr, verdictTexte, principalSeul, rappel } from "./scoring.mjs";

/** Sorties d'une tâche : { contenuId → { colonne → {valeur, coutUsd, provider} } }. */
export function lireSorties(dataDir, tache) {
  const dossier = join(dataDir, "sorties", tache);
  const out = {};
  if (!existsSync(dossier)) return out;
  for (const f of readdirSync(dossier).filter((x) => x.endsWith(".json"))) {
    const d = JSON.parse(readFileSync(join(dossier, f), "utf8"));
    (out[d.id] ??= {})[d.colonne] = d;
  }
  return out;
}

const bucket = (sousNicheOr) => (sousNicheOr ?? "").split(/[\s(]/)[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Score les champs factuels contre la grille or. T1 : premiers_mots (rappel), dans_niche & sous_niche
 * (exact). T2 : visage (exact) + texte incrusté principal (rappel) + invention de visage (dit oui là
 * où l'or dit non). Rend, par tâche → colonne, des compteurs.
 */
export function scoreOr(dataDir, livrablesDir = dataDir) {
  const or = chargerOr(join(livrablesDir, "or-a-remplir.md"));
  const res = { t1: {}, t2: {} };

  const t1 = lireSorties(dataDir, "t1");
  for (const [id, cols] of Object.entries(t1)) {
    const g = or[id];
    if (!g) continue;
    for (const [colonne, d] of Object.entries(cols)) {
      const s = (res.t1[colonne] ??= { premiers_mots: { exact: 0, partiel: 0, faux: 0, na: 0 }, dans_niche: { ok: 0, faux: 0 }, sous_niche: { ok: 0, faux: 0 } });
      const v = d.valeur;
      if (g.premiers_mots && g.premiers_mots !== "—") s.premiers_mots[verdictTexte(g.premiers_mots, v.premiers_mots)]++;
      else s.premiers_mots.na++;
      s.dans_niche[g.dans_niche === v.dans_niche ? "ok" : "faux"]++;
      s.sous_niche[bucket(g.sous_niche) === v.sous_niche ? "ok" : "faux"]++;
    }
  }

  const t2 = lireSorties(dataDir, "t2");
  for (const [id, cols] of Object.entries(t2)) {
    const g = or[id];
    if (!g) continue;
    for (const [colonne, d] of Object.entries(cols)) {
      const s = (res.t2[colonne] ??= { visage: { ok: 0, faux: 0 }, texte: { exact: 0, partiel: 0, faux: 0 }, inventions: 0 });
      const v = d.valeur;
      const visageOr = (g.visage ?? "").toLowerCase().startsWith("o");
      s.visage[visageOr === !!v.visage_premiere_image ? "ok" : "faux"]++;
      if (!visageOr && v.visage_premiere_image) s.inventions++; // affirme un visage absent
      const texteRendu = (v.texte_incruste ?? []).map((t) => t.texte).join(" ");
      s.texte[verdictTexte(principalSeul(g.texte), texteRendu)]++;
    }
  }
  return res;
}

/** Échecs de schéma par tâche/colonne (lus dans le journal ? ici via absence de sortie attendue). */
export function coutParColonne(dataDir, taches) {
  const couts = {};
  for (const tache of taches) {
    const s = lireSorties(dataDir, tache);
    for (const cols of Object.values(s)) {
      for (const [colonne, d] of Object.entries(cols)) {
        const k = `${tache}:${colonne}`;
        couts[k] ??= { appels: 0, cout: 0 };
        couts[k].appels++;
        couts[k].cout += d.coutUsd ?? 0;
      }
    }
  }
  return couts;
}

// Mélange déterministe des colonnes par contenu (hash), pour l'aveugle.
const ordreAveugle = (id, colonnes) =>
  [...colonnes].sort((a, b) =>
    createHash("sha1").update(id + a).digest("hex") < createHash("sha1").update(id + b).digest("hex") ? -1 : 1,
  );

const LETTRES = "ABCDEFGH";

/**
 * Génère le fichier de jugement aveuglé d'une tâche (champs libres) : par contenu, les sorties des
 * candidats mélangées en colonnes A, B, C… + cases à remplir. La correspondance va dans
 * correspondance.json (jamais affichée). `rendre(valeur)` formate la sortie d'un candidat en texte.
 */
export function genererJugement(dataDir, tache, rendre) {
  const sorties = lireSorties(dataDir, tache);
  const correspondance = {};
  let md = `# Jugement aveuglé — ${tache.toUpperCase()}\n\n`;
  md += `Pour chaque contenu, note chaque colonne : **exact** (oui/non), **utile** pour écrire un script (oui/non), **invention** (oui/non), puis **classe** les colonnes (1 = meilleure). Tu ne sais pas quel modèle est quelle colonne — c'est voulu.\n\n`;
  for (const [id, cols] of Object.entries(sorties)) {
    const colonnes = ordreAveugle(id, Object.keys(cols));
    correspondance[id] = {};
    md += `\n---\n\n## Contenu ${id} — https://www.tiktok.com/@_/video/${id}\n\n`;
    colonnes.forEach((colonne, i) => {
      const lettre = LETTRES[i];
      correspondance[id][lettre] = colonne;
      md += `### ${lettre}\n\n${rendre(cols[colonne].valeur)}\n\n`;
      md += `- exact : \n- utile : \n- invention : \n\n`;
    });
    md += `**Classement (ex. B>A>C…)** : \n`;
  }
  const dossier = join(dataDir);
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, `jugement-${tache}.md`), md);
  // correspondance cumulée (une par tâche), jamais lue avant le verdict.
  const cheminC = join(dossier, "correspondance.json");
  const tout = existsSync(cheminC) ? JSON.parse(readFileSync(cheminC, "utf8")) : {};
  tout[tache] = correspondance;
  writeFileSync(cheminC, JSON.stringify(tout, null, 1));
  return Object.keys(sorties).length;
}

/** Rendu lisible d'une sortie T1 (champs libres) pour l'aveugle. */
export const rendreT1 = (v) =>
  `- Hook : ${v.hook}\n- Promesse : ${v.promesse}\n- Sujet : ${v.sujet}\n- Structure : ${(v.structure ?? []).join(" · ")}`;

/** Rendu lisible d'une sortie T3 pour l'aveugle. */
export const rendreT3 = (v) =>
  `- Chronologie : ${(v.chronologie ?? []).map((c) => `[${c.debut_s}-${c.fin_s}s] ${c.voit} / ${c.entend}`).join("\n  ")}\n- Gabarit : ${(v.gabarit ?? []).map((g) => `${g.seconde}s:${g.role}`).join(" · ")}\n- Hypothèse : ${v.hypothese}`;
