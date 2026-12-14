// moteur/savoir/ecrire.mjs
// Seul module qui écrit une fiche de la base de savoir (PLAN-2026-12 §6.7) : il valide le frontmatter, fusionne
// avec la fiche existante (un relevé ajouté ne réécrit pas le reste) et écrit de façon atomique. Les index sont
// régénérés à part (savoir/index.mjs), jamais écrits à la main.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { SAVOIR } from "../lib/chemins.mjs";
import { fusionner, lireFiche, rendreFiche, schemaDe } from "./fiche.mjs";

/** Chemin d'une fiche, contenu ou série : domaines/<domaine>/<cible>/<id>.md sous la racine du savoir. */
export const cheminContenu = (d, racine = SAVOIR) => join(racine, "domaines", d.domaine, d.cible, `${d.id}.md`);

/** Écriture atomique : fichier temporaire puis renommage. */
export function ecrireAtomique(chemin, texte) {
  mkdirSync(dirname(chemin), { recursive: true });
  const tmp = `${chemin}.tmp`;
  writeFileSync(tmp, texte);
  renameSync(tmp, chemin);
}

/**
 * Écrit une fiche de contenu `{ donnees, corps }`. Le frontmatter invalide est refusé avant toute écriture.
 * Rend le chemin écrit.
 */
export function ecrireContenu(fiche, racine = SAVOIR) {
  const chemin = cheminContenu(fiche.donnees, racine);
  const existante = existsSync(chemin) ? lireFiche(readFileSync(chemin, "utf8")) : null;
  return valider(fusionner(existante, fiche), chemin);
}

/** Écrit une fiche série (savoir/serie.mjs), déjà complète : elle remplace la précédente. Rend le chemin écrit. */
export const ecrireSerie = (serie, racine = SAVOIR) => valider(serie, cheminContenu(serie.donnees, racine));

function valider({ donnees, corps }, chemin) {
  const brouillon = rendreFiche(donnees, corps);
  const r = schemaDe(donnees).safeParse(lireFiche(brouillon).donnees);
  if (!r.success) throw new Error(`fiche ${donnees.id} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  ecrireAtomique(chemin, brouillon);
  return chemin;
}
