/** DA du montage : tokens Kairn (bleu) et mesures reprises des références (montage/inspirations/references). */
import { Easing } from "remotion";

export const FPS = 30;
export const W = 1080;
export const H = 1920;

export const couleurs = {
  accent: "#1b4fc4",
  accentSurVideo: "#86b7f0", // accent-clair du produit : lisible sur fond sombre et sur la prise
  nuit: "#0d2236",
  nuitProfonde: "#040b14",
  papier: "#eef5f7",
  encre: "#ffffff",
};

/** Courbe unique de toutes les animations (sortie amortie, sans rebond). */
export const courbe = Easing.bezier(0.2, 0, 0, 1);

export const polices = {
  texte: "Satoshi",
  marque: "Bricolage Grotesque",
  mono: "Geist Mono",
  titre: "Unbounded",
};

/**
 * Remplace les couleurs et les polices par celles d'une DA de compte (comptes/<compte>/da/montage/<nom>.json). Les
 * composants lisent `couleurs` et `polices` à chaque rendu : une vidéo rend une seule DA, posée avant tout composant.
 */
export function appliquerDa(da: { couleurs?: Partial<typeof couleurs>; polices?: Partial<typeof polices>; ecranCoupe?: { haut?: number } }): void {
  Object.assign(couleurs, da.couleurs);
  Object.assign(polices, da.polices);
  if (da.ecranCoupe?.haut) ecranCoupe.haut = da.ecranCoupe.haut;
}

/** Écran coupé, mesuré sur V1 (43,03 s) : carte du bas à 2,5 % de marge, haut à 50 %, rayon 33 px en 1080. */
export const ecranCoupe = {
  marge: 27,
  haut: 956,
  rayon: 34,
  // Transition plein écran → carte : V1 38,90 → 39,33 s, l'essentiel du trajet en 9 images
  transitionImages: 13,
};
