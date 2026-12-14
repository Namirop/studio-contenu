#!/usr/bin/env node
// moteur/savoir/niveaux.mjs
// Remet à jour la section « Ce qu'on en tire » des fiches quand les niveaux des familles changent (créateur exclu, règle de
// calcul, grille). En code, sans modèle ni réseau : le déroulé et le reste de la fiche ne bougent pas.
//
//   node savoir/niveaux.mjs [--dry-run] [--compte kairn]

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SAVOIR } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { detailFamilles, lireGrilles } from "./depuis-veille.mjs";
import { ecrireContenu } from "./ecrire.mjs";
import { lireFiche, rendreCorps } from "./fiche.mjs";
import { lignesNiveaux } from "./importer.mjs";
import { listerFiches } from "./index.mjs";

const TITRE = "Ce qu'on en tire";

/** Rend les ids des fiches dont un niveau a changé. `familles` : { "axe|famille": niveau }. */
export function rafraichirNiveaux(familles, { racine = SAVOIR, dryRun = false } = {}) {
  const changees = [];
  for (const { chemin, donnees } of listerFiches(racine)) {
    if (donnees.type !== "contenu") continue;
    const f = lireFiche(readFileSync(chemin, "utf8"));
    const lignes = lignesNiveaux({ familles: donnees.patterns, etiquettes: donnees.etiquettes }, familles);
    if (f.sections[TITRE] === lignes) continue;
    changees.push(donnees.id);
    if (!dryRun) ecrireContenu({ donnees: f.donnees, corps: rendreCorps({ ...f.sections, [TITRE]: lignes }) }, racine);
  }
  return changees;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--compte");
  const compte = i >= 0 ? args[i + 1] : "kairn";
  const dryRun = args.includes("--dry-run");
  const { familles, grille } = lireGrilles(compte, lireCompte(compte).marque.domaine_savoir);
  for (const f of detailFamilles(compte, grille)) console.log(`  ${f.axe} ${f.famille} : ${f.niveauLiftV3}${f.niveauBrut !== f.niveauLiftV3 ? ` (${f.niveauBrut} avant retrait ; tient à ${f.decisifs.join(", ")})` : ""}`);
  const verrou = dryRun ? null : prendreVerrou();
  try { console.log(`${rafraichirNiveaux(familles, { dryRun }).length} fiche(s) ${dryRun ? "à mettre" : "mises"} à jour.`); } finally { verrou?.rendre(); }
}
