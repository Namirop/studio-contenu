// lib/da.mjs
// Direction artistique du carrousel Kairn : couleurs, formats, typographie, traitement photo.
// Source unique de vérité pour le rendu ET pour exemples/DA.md. Les valeurs sont mesurées sur
// les PNG d'origine (voir scripts/echantillon-couleurs.mjs et scripts/mesures.mjs).

// Couleurs : alignées le 12/10/2026 sur la palette « lavis » de l'app (Desktop/kairn/app/globals.css).
// Le texte se pose sur une photo assombrie : ce sont donc les variantes « surface sombre » de l'app
// (accent clair, gris feuille) qui tiennent le contraste. Les valeurs mesurées sur les carrousels
// d'origine (ancienne charte) : accent #c6de85, blanc #f2f2ef, gris #b1aca2, noir 12,9,6.
export const COULEURS = {
  accent: "#86b7f0", // --accent-clair : chiffres, réflexe, titre et lien de fin
  blanc: "#eef5f7", // --surface-papier
  gris: "#8fb2c4", // --stone-400 : étiquettes « LA TECHNIQUE » (texte second sur sombre)
  noir: "11, 28, 44", // --ombre-du-cairn #0b1c2c : bas du dégradé (composantes RVB pour rgba())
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
export const LARGEUR_CORPS = 610; // largeur max du corps et des paragraphes (le titre prend tout)

// Assombrissement global de la photo (voile uni), appliqué au rendu « complet » (photo neuve).
export const VOILE = 0.14;

// Familles et fichiers locaux (dans polices/).
export const POLICES = {
  titre: "Bricolage", // Bricolage Grotesque (titres, instructions, réflexes, chiffres)
  corps: "Satoshi", // Satoshi (corps, sous-titres, lignes)
  mono: "GeistMono", // Geist Mono (étiquettes)
};

// Tailles (px @ 1080 de large), graisses et interlignages. Mesurés puis calés sur les originaux.
// Tailles remontées d'environ +9-10 % le 30/09 à la demande de Romain (lisibilité), sans changer
// les ancrages : le bloc étant ancré en bas, il grandit vers le haut et ne mord pas les zones UI
// (1/6 bas TikTok, boutons latéraux). Base d'origine mesurée gardée en commentaire.
export const TYPO = {
  cover: {
    titre: { taille: 74, graisse: 800, interligne: 1.04 }, // orig 68
    sousTitre: { taille: 34, graisse: 700, interligne: 1.28 }, // orig 31
  },
  technique: {
    numero: { taille: 90, graisse: 800, interligne: 1.0 }, // orig 82
    instruction: { taille: 58, graisse: 700, interligne: 1.12 }, // orig 53
    reflexe: { taille: 56, graisse: 700, interligne: 1.14 }, // orig 51
    corps: { taille: 32, graisse: 400, interligne: 1.45 }, // orig 29
  },
  fin: {
    titre: { taille: 72, graisse: 800, interligne: 1.1 }, // orig 66
    ligne: { taille: 35, graisse: 700, interligne: 1.3 }, // orig 32
    paragraphe: { taille: 31, graisse: 400, interligne: 1.45 }, // orig 28
    lien: { taille: 48, graisse: 800, interligne: 1.0 }, // orig 44
  },
  // Étiquettes mono (LA TECHNIQUE / LE RÉFLEXE).
  etiquette: { taille: 22, graisse: 500, interligne: 1, interlettrage: 0.2 }, // orig 20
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
