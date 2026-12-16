// moteur/savoir/ecrire.mjs
// Seul module qui écrit une fiche de la base de savoir (PLAN-2026-12 §6.7) : il valide le frontmatter, fusionne
// avec la fiche existante (un relevé ajouté ne réécrit pas le reste) et écrit de façon atomique. Il est aussi le seul
// à déplacer une fiche sous une autre cible. Les index sont régénérés à part (savoir/index.mjs), jamais écrits à la main.

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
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

/**
 * Déplace une fiche de contenu sous une autre cible : même texte, mêmes relevés, ancien fichier supprimé. Écrire dans
 * le nouveau dossier seul laisserait la fiche en double. Rend le nouveau chemin.
 */
export function deplacerContenu(chemin, cible, racine = SAVOIR) {
  const { donnees, corps } = lireFiche(readFileSync(chemin, "utf8"));
  const nouveau = cheminContenu({ ...donnees, cible }, racine);
  if (nouveau === chemin) return chemin;
  if (existsSync(nouveau)) throw new Error(`fiche ${donnees.id} déjà présente sous ${cible}`);
  valider({ donnees: { ...donnees, cible }, corps }, nouveau);
  rmSync(chemin);
  return nouveau;
}

/** Pose des champs dans le frontmatter d'une fiche, sans toucher à son corps ; une valeur `undefined` retire le champ. */
export function annoter(chemin, champs) {
  const { donnees, corps } = lireFiche(readFileSync(chemin, "utf8"));
  return valider({ donnees: Object.fromEntries(Object.entries({ ...donnees, ...champs }).filter(([, v]) => v !== undefined)), corps }, chemin);
}

/** Marque une fiche « matière douteuse ». */
export const marquerDouteuse = (chemin, motif) => annoter(chemin, { matiere_douteuse: motif });

/** Déplace une fiche série, déjà recalculée pour sa nouvelle cible : l'ancien fichier est supprimé. Rend le chemin écrit. */
export function deplacerSerie(chemin, serie, racine = SAVOIR) {
  const nouveau = ecrireSerie(serie, racine);
  if (nouveau !== chemin) rmSync(chemin);
  return nouveau;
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
