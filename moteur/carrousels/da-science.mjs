// lib/da-science.mjs
// Direction artistique du gabarit « science » : page claire éditoriale (inspirée des carrousels
// StudyTok « neuroscience backed », voir inspirations/carrousels/science-editorial/), adaptée à la
// charte Kairn, mêmes polices (Bricolage / Satoshi / Geist Mono). Photo en encart, jamais en fond.
//
// Couleurs : la palette « lavis » de l'app (Desktop/kairn/app/globals.css, depuis le 08/10/2026),
// avec ses rôles. L'accent bleu porte ce que le produit demande (ici « Lien en bio ») ; sa variante
// claire sert de surligneur et de pastille ; le lichen ne dit que la maîtrise (« tu as juste »).
export const COULEURS_SCIENCE = {
  papier: "#eef5f7", // --surface-papier
  encre: "#0d2236", // --stone-900
  gris: "#345770", // --stone-500 : étiquettes mono, sources, mention de couverture
  souligne: "#86b7f0", // --accent-clair : soulignement des mots-clés
  pastille: "#86b7f0", // --accent-clair : pastille du numéro, étiquette « KAIRN »
  cta: "#1b4fc4", // --accent : pavé « Lien en bio »
  ctaTexte: "#eef5f7", // papier sur l'accent
  maitrise: "#9fc22e", // --lichen : la bonne réponse, seulement
  ecran: "#eef5f7", // fond derrière les captures de l'app
  filet: "rgba(13, 34, 54, 0.14)", // fin liseré autour des photos
};

// Mêmes canevas que le memo ; marges propres aux zones d'interface de chaque appli.
// TikTok, relevé sur une capture d'écran réelle d'un carrousel publié (12/10/2026, image affichée
// en entier, légende sous l'image) : par-dessus l'image, seulement le compteur « 4/6 » en haut à
// droite (y ≈ 85-140), la colonne d'icônes à droite sur la moitié basse (x ≥ 930, y ≥ 800) et,
// selon la vue, des avatars à gauche en bas (x ≤ 170). D'où des marges haut/bas réduites (ex
// 150/250), et `droiteBas` : largeur à laisser libre à droite pour un bloc posé dans la moitié basse.
// Instagram : seul le compteur en haut à droite recouvre l'image.
export const FORMATS_SCIENCE = {
  tiktok: { largeur: 1080, hauteur: 1440, haut: 120, bas: 140, droiteBas: 170 },
  instagram: { largeur: 1080, hauteur: 1350, haut: 80, bas: 80, droiteBas: 88 },
};

export const MARGE_SCIENCE = 88;

// Largeur des photos en encart des slides « mecanisme » (elles alternent gauche / droite).
export const PHOTO = { largeur: 700, hauteurMax: 700, hauteurMin: 300 };

export const TYPO_SCIENCE = {
  couverture: {
    titre: { taille: 92, graisse: 600, interligne: 1.0, interlettrage: -0.028 },
    mention: { taille: 30, graisse: 400, interligne: 1.3 },
  },
  mecanisme: {
    etiquette: { taille: 23, graisse: 500, interligne: 1, interlettrage: 0.16 },
    titre: { taille: 66, graisse: 600, interligne: 1.06, interlettrage: -0.022 },
    corps: { taille: 36, graisse: 400, interligne: 1.42 },
    source: { taille: 21, graisse: 400, interligne: 1.3, interlettrage: 0.04 },
  },
  fin: {
    titre: { taille: 66, graisse: 600, interligne: 1.06, interlettrage: -0.022 },
    paragraphe: { taille: 36, graisse: 400, interligne: 1.42 },
    lien: { taille: 54, graisse: 800, interligne: 1.0 },
  },
};

// Soulignement des mots-clés (*…* dans le texte) : trait lime épais, sous la ligne de base.
export const SOULIGNE = { epaisseur: "0.22em", decalage: "0.1em" };
