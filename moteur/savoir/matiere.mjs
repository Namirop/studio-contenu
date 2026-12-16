// moteur/savoir/matiere.mjs
// Contenu complet d'une fiche déjà écrite, au format que lit le tri : légende, paroles, textes lus à l'écran. Il vient de
// la matière gardée (donnees/brut/tiktok/matieres/) ou de la grosse passe (donnees/banc/<compte>/). Utilisé par la
// réécriture (savoir/refaire.mjs), la relecture (savoir/relire.mjs) et le registre des cas jugés (savoir/cas-juges.mjs).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { cheminMatiere, contenuMatiere } from "./depuis-veille.mjs";
import { regroupePlusieurs } from "./fiche.mjs";
import { contenuGrossePasse } from "./importer.mjs";

export const court = (id) => id.replace(/^tiktok-/, "");

/** D'où vient la matière d'une fiche : « serie » (série ou recette), « matiere », « grosse-passe », ou null si elle n'est plus sur le disque. */
export function origineMatiere(d, { dossierMatieres, dataDir }) {
  if (regroupePlusieurs(d)) return "serie";
  if (existsSync(cheminMatiere(court(d.id), dossierMatieres))) return "matiere";
  return d.decouvert_par === "grosse-passe" && existsSync(join(dataDir, "analyse", `${court(d.id)}.json`)) ? "grosse-passe" : null;
}

export const lireMatiere = (d, dossierMatieres) => JSON.parse(readFileSync(cheminMatiere(court(d.id), dossierMatieres), "utf8"));

/** Contenu complet d'une fiche, ou null sans matière sur le disque (ou pour une série, qui regroupe des gagnants). */
export function contenuDeFiche(d, dossiers) {
  const o = origineMatiere(d, dossiers);
  return o === "matiere" ? contenuMatiere(d, lireMatiere(d, dossiers.dossierMatieres)) : o === "grosse-passe" ? contenuGrossePasse(d, dossiers.dataDir) : null;
}
