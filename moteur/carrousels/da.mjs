// lib/da.mjs
// Direction artistique du carrousel Kairn : couleurs, formats, typographie, traitement photo.
// Source unique de vérité pour le rendu ET pour exemples/DA.md. Les valeurs sont mesurées sur
// les PNG d'origine (voir scripts/echantillon-couleurs.mjs et scripts/mesures.mjs).

// Couleurs : alignées le 12/10/2026 sur la palette « lavis » de l'app (Desktop/kairn/app/globals.css).
// Le texte se pose sur une photo assombrie : ce sont donc les variantes « surface sombre » de l'app
// (accent clair, gris feuille) qui tiennent le contraste. Les valeurs mesurées sur les carrousels
// d'origine (ancienne charte) : accent #c6de85, blanc #f2f2ef, gris #b1aca2, noir 12,9,6.
// Valeurs : comptes/kairn/da/jetons.json (memo, polices), lues et validées ici. Le rendu importe ces constantes.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { cheminsCompte } from "../lib/chemins.mjs";

const Jetons = z.object({ polices: z.object({ titre: z.string(), corps: z.string(), mono: z.string() }), memo: z.object({
  couleurs: z.record(z.string(), z.string()), formats: z.record(z.string(), z.any()), marge: z.number(), largeur_corps: z.number(), voile: z.number(), typo: z.record(z.string(), z.any()),
}), science: z.record(z.string(), z.any()), b: z.record(z.string(), z.any()) });
export const JETONS = Jetons.parse(JSON.parse(readFileSync(join(cheminsCompte("kairn").da, "jetons.json"), "utf8")));

export const COULEURS = JETONS.memo.couleurs;
export const FORMATS = JETONS.memo.formats;
export const MARGE = JETONS.memo.marge; // marge gauche/droite du bloc de texte
export const LARGEUR_CORPS = JETONS.memo.largeur_corps; // largeur max du corps et des paragraphes
export const VOILE = JETONS.memo.voile; // assombrissement global de la photo
export const POLICES = JETONS.polices; // familles, fichiers locaux dans kairn/polices/
export const TYPO = JETONS.memo.typo; // tailles (px @ 1080 de large), graisses, interlignages

// Textes fixes du gabarit (jamais dans le JSON de contenu).
export const ETIQUETTES = { technique: "LA TECHNIQUE", reflexe: "LE RÉFLEXE" };

/** Dégradé CSS du bas pour un format donné. */
export function degradeCss(format) {
  const d = format.degrade;
  const n = COULEURS.noir;
  return (
    `linear-gradient(to bottom,` +
    ` rgba(${n},0) ${Math.round(d.debut * 100)}%,` +
    ` rgba(${n},${d.opaciteMilieu}) ${Math.round(d.milieu * 100)}%,` +
    ` rgba(${n},${d.opaciteBas}) 100%)`
  );
}
