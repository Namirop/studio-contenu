#!/usr/bin/env node
// moteur/outils/donnees-check.mjs
// Chaque sous-dossier de donnees/ porte un fichier CLASSE d'un mot (docs/regles/donnees.md) ; code 1 sinon.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { RACINE_STUDIO } from "../lib/chemins.mjs";

const CLASSES = ["jetable", "regenerable-gratuit", "regenerable-payant", "irremplacable"];
const racine = join(RACINE_STUDIO, "donnees");
const sousDossiers = existsSync(racine) ? readdirSync(racine, { withFileTypes: true }).filter((e) => e.isDirectory()) : [];
const fautifs = sousDossiers
  .map((e) => {
    const f = join(racine, e.name, "CLASSE");
    if (!existsSync(f)) return `${e.name} : pas de fichier CLASSE`;
    const classe = readFileSync(f, "utf8").trim();
    return CLASSES.includes(classe) ? null : `${e.name} : classe « ${classe} » inconnue (${CLASSES.join(", ")})`;
  })
  .filter(Boolean);
if (fautifs.length) {
  for (const f of fautifs) console.log(`  - ${f}`);
  process.exitCode = 1;
} else {
  console.log(`donnees/ : ${sousDossiers.length} sous-dossiers, tous classés.`);
}
