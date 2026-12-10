// moteur/lib/chemins.mjs
// Seul module qui connaît la disposition du dépôt studio-contenu. Tout chemin qui traverse les dossiers
// de premier niveau (commun/, kairn/, moteur/) passe par ici : un déplacement ne change que ce fichier.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Racine du dépôt studio-contenu. */
export const RACINE_STUDIO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Fichier .env partagé par tout le studio (clés API), hors git. */
export const ENV_PARTAGE = join(RACINE_STUDIO, "commun", ".env");

/** Banque de captures de l'app Kairn, générée depuis le dépôt de l'app, hors git. */
export const ASSETS_KAIRN = join(RACINE_STUDIO, "commun", "assets");

/** Lots de scripts lisibles (markdown) d'un compte. */
export function dossierLots(compte = "kairn") {
  return join(RACINE_STUDIO, compte, "lots");
}

