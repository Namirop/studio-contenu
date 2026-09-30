// lib/da.mjs
// Direction artistique du carrousel Kairn : couleurs, formats, typographie, traitement photo.
// Source unique de vérité pour le rendu ET pour exemples/DA.md. Les valeurs sont mesurées sur
// les PNG d'origine (voir scripts/echantillon-couleurs.mjs et scripts/mesures.mjs).

export const COULEURS = {
  accent: "#c6de85", // vert lime doux (mesuré 198,222,133 sur les six slides)
  blanc: "#f2f2ef", // blanc cassé, légèrement chaud (242,242,239)
  gris: "#b1aca2", // gris chaud clair des étiquettes « LA TECHNIQUE »
  noir: "12, 9, 6", // noir chaud du dégradé du bas (composantes RVB pour rgba())
};

// Deux formats, même largeur (1080) : les tailles de texte ne changent pas d'un format à
// l'autre, seuls la hauteur et l'ancrage bas du bloc de texte bougent.
export const FORMATS = {
  tiktok: {
    largeur: 1080,
    hauteur: 1440,
    // Bas du bloc de texte (distance au bord bas). ~1/6 réservé à l'interface TikTok.
    bas: 210,
    // Dégradé du bas : début (transparent), milieu, bas (opaque).
    degrade: { debut: 0.4, milieu: 0.68, opaciteMilieu: 0.5, opaciteBas: 0.94 },
  },
  instagram: {
    largeur: 1080,
    hauteur: 1350,
    // Pas d'interface en bas sur Instagram : le bloc peut descendre plus près du bord.
    bas: 132,
    degrade: { debut: 0.38, milieu: 0.66, opaciteMilieu: 0.5, opaciteBas: 0.94 },
  },
};

export const MARGE = 94; // marge gauche/droite du bloc de texte
export const LARGEUR_CORPS = 560; // largeur max du corps et des paragraphes (le titre prend tout)

// Assombrissement global de la photo (voile uni), appliqué au rendu « complet » (photo neuve).
export const VOILE = 0.14;

// Familles et fichiers locaux (dans polices/).
export const POLICES = {
  titre: "Bricolage", // Bricolage Grotesque (titres, instructions, réflexes, chiffres)
  corps: "Satoshi", // Satoshi (corps, sous-titres, lignes)
  mono: "GeistMono", // Geist Mono (étiquettes)
};

// Tailles (px @ 1080 de large), graisses et interlignages. Mesurés puis calés sur les originaux.
export const TYPO = {
  cover: {
    titre: { taille: 68, graisse: 800, interligne: 1.04 },
    sousTitre: { taille: 31, graisse: 700, interligne: 1.28 },
  },
  technique: {
    numero: { taille: 82, graisse: 800, interligne: 1.0 },
    instruction: { taille: 53, graisse: 700, interligne: 1.12 },
    reflexe: { taille: 51, graisse: 700, interligne: 1.14 },
    corps: { taille: 29, graisse: 400, interligne: 1.45 },
  },
  fin: {
    titre: { taille: 66, graisse: 800, interligne: 1.1 },
    ligne: { taille: 32, graisse: 700, interligne: 1.3 },
    paragraphe: { taille: 28, graisse: 400, interligne: 1.45 },
    lien: { taille: 44, graisse: 800, interligne: 1.0 },
  },
  // Étiquettes mono (LA TECHNIQUE / LE RÉFLEXE).
  etiquette: { taille: 20, graisse: 500, interligne: 1, interlettrage: 0.2 },
};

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
