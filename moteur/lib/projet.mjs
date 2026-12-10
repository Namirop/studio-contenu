// moteur/lib/projet.mjs
// Multi-projets : un banc par compte, dont chemins.mjs (cheminsBanc) donne les dossiers :
//   dir           config.json du moteur (niche, langue, pays, comptes, pilote, plafonds…) ;
//   livrablesDir  jeu figé, grille or, commentaires du jeu (suivis par git) ;
//   dataDir       grille validée, roster, cache, collecte, analyses, compteur de coût… (hors git) ;
//   rapportsDir   sorties rédigées par le code (grille-vN.md, arret-a-pilote.md, rapport-grosse-passe.md…).
// Les clés API restent partagées (.env du studio). Projet par défaut : « kairn ».

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { cheminsBanc, dossierBancs, RACINE_STUDIO } from "./chemins.mjs";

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

export function listerProjets(racine = RACINE_STUDIO) {
  const dir = dossierBancs(racine);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(cheminsBanc(d.name, racine).dir, "config.json"))).map((d) => d.name);
}

/** Chemins d'un projet (voir cheminsBanc). Lève si le nom est invalide ou si son config.json manque. */
export function resoudreProjet(nom = PROJET_DEFAUT, racine = RACINE_STUDIO) {
  if (!NOM_VALIDE.test(nom)) throw new Error(`nom de projet invalide : « ${nom} » (minuscules, chiffres, - ou _).`);
  const chemins = cheminsBanc(nom, racine);
  const { dir } = chemins;
  if (!existsSync(join(dir, "config.json"))) {
    const dispo = listerProjets(racine);
    throw new Error(`projet « ${nom} » introuvable (${join(dir, "config.json")} absent). Projets : ${dispo.join(", ") || "aucun"}.`);
  }
  return { nom, ...chemins };
}
