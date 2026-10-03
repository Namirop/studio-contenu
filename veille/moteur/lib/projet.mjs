// moteur/lib/projet.mjs
// Multi-projets : un dossier par projet, projets/<nom>/, qui porte TOUT ce qui est propre à une niche :
//   config.json  config du moteur (niche, langue, pays, comptes, pilote, plafonds…) ;
//   donnees/     grille validée, roster, cache, collecte, analyses, bibliothèque, compteur de coût… ;
//   rapports/    sorties rédigées par le code (grille-vN.md, arret-a-pilote.md, rapport-grosse-passe.md,
//                bibliotheque-patterns.md).
// Les clés API restent partagées (../commun/.env). Projet par défaut : « kairn ».

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const PROJET_DEFAUT = "kairn";
const NOM_VALIDE = /^[a-z0-9][a-z0-9_-]*$/;

/** Valeur de `--projet <nom>` dans argv, ou le projet par défaut. */
export function nomProjet(argv) {
  const i = argv.indexOf("--projet");
  if (i < 0) return PROJET_DEFAUT;
  const v = argv[i + 1];
  if (!v || v.startsWith("--")) throw new Error("--projet attend un nom (ex. --projet kairn).");
  return v;
}

/** argv sans `--projet <nom>` (pour que la valeur ne soit pas prise pour une commande). */
export function sansOptionProjet(argv) {
  const i = argv.indexOf("--projet");
  return i < 0 ? argv : [...argv.slice(0, i), ...argv.slice(i + 2)];
}

export function listerProjets(racineVeille) {
  const dir = join(racineVeille, "projets");
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "config.json"))).map((d) => d.name);
}

/** Chemins d'un projet. Lève si le nom est invalide ou si projets/<nom>/config.json manque. */
export function resoudreProjet(racineVeille, nom = PROJET_DEFAUT) {
  if (!NOM_VALIDE.test(nom)) throw new Error(`nom de projet invalide : « ${nom} » (minuscules, chiffres, - ou _).`);
  const dir = join(racineVeille, "projets", nom);
  if (!existsSync(join(dir, "config.json"))) {
    const dispo = listerProjets(racineVeille);
    throw new Error(`projet « ${nom} » introuvable (${join(dir, "config.json")} absent). Projets : ${dispo.join(", ") || "aucun"}.`);
  }
  return { nom, dir, dataDir: join(dir, "donnees"), rapportsDir: join(dir, "rapports") };
}
