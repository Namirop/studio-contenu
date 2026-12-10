// Tout le réglage du rendu est ici : police, couleurs, tailles, marges, vitesses, caméra, audio.
import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

// Polices embarquées dans public/fonts (licence SIL OFL) : pas de dépendance
// réseau au rendu, donc pas de repli silencieux sur une police système.
const fonts = { family: "Comic Neue" };
const loading = loadFont({
  family: fonts.family,
  url: staticFile("fonts/ComicNeue-Bold.woff2"),
  weight: "700",
});

// Résolu quand les polices sont chargées (les mesures de texte en dépendent)
export const waitForFonts = () => loading;

export type BubbleMode = "screen" | "image";

export const theme = {
  video: {
    width: 1080,
    height: 1920,
    fps: 30,
  },

  colors: {
    paper: "#F6EEDC", // fond du cadre (visible pendant fondus et zoom punch)
    cartouche: "#F2D14B",
    bubble: "#FFFFFF",
    ink: "#000000",
  },

  font: {
    family: fonts.family,
    weight: 700,
  },

  // Zone où cartouches et bulles doivent tenir entièrement (UI TikTok autour)
  safeZone: {
    top: 220,
    bottom: 480,
    right: 140,
    left: 60,
  },

  layout: {
    gap: 24, // écart entre cartouche/bulles (mesuré à la pointe de la queue)
  },

  // "screen" : bulle fixe à l'écran, la queue suit la tête.
  // "image"  : bulle collée à l'image, elle subit le zoom / pan comme la planche.
  bubbleMode: "image" as BubbleMode,

  cartouche: {
    fontSize: 52,
    lineHeight: 1.15,
    border: 4,
    padX: 32,
    padY: 22,
    shadowOffset: 8, // ombre portée dure, sans flou
    appearFrames: 8, // fondu d'apparition
    tilt: -0.8, // inclinaison au repos (degrés)
  },

  bubble: {
    fontSize: 46,
    // Dernier recours si aucune position ne convient à la taille normale
    fallbackFontSizes: [42, 38],
    lineHeight: 1.2,
    border: 4,
    radius: 56,
    padX: 38,
    padY: 22,
    maxWidthRatio: 0.7,
    popFrom: 0.9,
    popFrames: 6, // durée du pop avant le début de l'écriture
    // Bulle criée (MAJUSCULES, « ! », « ?! ») : petit tremblement à l'apparition
    shakeFrames: 6,
    shakeAmplitude: 8,
  },

  // Placement des bulles près du locuteur (px)
  placement: {
    mouthY: 0.75, // bouche estimée : à 75 % de la hauteur de la boîte head
    gapAboveHead: 40, // écart préféré entre la bulle et le haut de la tête
    headMargin: 16, // une bulle ne s'approche pas plus d'une tête
    stepX: 40, // pas des décalages horizontaux
    stepY: 20, // pas de remontée
  },

  tail: {
    base: 36,
    inset: 14, // la base mord dans la bulle pour masquer la bordure
    stopBeforeAnchor: 30,
    stopBeforeHead: 8, // la queue s'arrête aussi au bord de la tête
    minLength: 24,
    maxLength: 260,
    bend: 0.14, // courbure (fraction de la longueur)
    // Queues sans locuteur localisé (repli sur side / offscreen)
    fallbackLength: 44,
    fallbackInset: 70,
  },

  // Voix (public/audio/<épisode>/, générées par npm run voices) : quand elles existent,
  // la durée des cases et l'écriture des textes suivent l'audio
  voice: {
    volume: 1,
    lineGapSec: 0.15, // entre la fin d'une réplique et le début de la suivante
    readPadSec: 0.4, // après la dernière réplique de la case
    silentCaseSec: 1.2, // case sans texte
    // Ducking : ambiances et bruitages baissent pendant qu'une voix parle
    duckDb: -8,
    duckAttackSec: 0.05,
    duckReleaseSec: 0.2,
  },

  // Timing provisoire, sans voix (répliques non générées)
  timing: {
    charsPerSecond: 22,
    leadInSec: 0.15, // le cartouche démarre presque tout de suite
    pauseSec: 0.4, // entre la fin d'un texte et l'apparition du suivant
    readPadSec: 0.5, // lecture après le dernier texte
    minCaseSec: 2.5,
    emptyCaseSec: 1.2,
  },

  camera: {
    // push-in / pull-out : zoom lent sur toute la durée de la case
    zoomFrom: 1.0,
    zoomTo: 1.08,
    // Origine du push-in / pull-out, alternée d'une case à l'autre
    origins: [
      [0.5, 0.5],
      [0, 0.5],
      [1, 0.5],
    ],
    // Pans : translation lente à zoom fixe (amplitude = marge disponible)
    panScale: 1.06,
    // push-to-speaker : zoom vers la bouche du locuteur
    speakerZoomTo: 1.12,
    // punch : impact à l'entrée de la case
    punchFrom: 1.12,
    punchFrames: 6,
    // shake : tremblement court
    shakeFrames: 6,
    shakeAmplitude: 12,
    // Transitions
    fadeFrames: 6,
    whipFrames: 4,
    whipBlur: 40,
  },

  audio: {
    ambiance: 0.15,
    sfx: 0.25, // bruitage du cartouche
    intro: 0.45, // accroche de début
    ambianceFadeSec: 0.3, // fondu enchaîné entre deux ambiances
  },

  // Accroche d'ouverture : zoom éclair + flash papier + léger flou, avec un son
  intro: {
    frames: 12,
    fromScale: 1.35,
    blur: 14, // px au départ
    flashFrames: 6,
    flashStrength: 0.6, // la 1re frame reste lisible (vignette TikTok)
    cartoucheAt: 7, // 1er cartouche : se pose pendant la fin de l'accroche, sans temps mort
  },

  // Sortie : on tient la dernière image, puis fermeture en iris vers le noir
  outro: {
    holdSec: 1.2,
    irisSec: 1.0,
    center: [0.5, 0.55], // centre de l'iris (fraction de l'écran)
  },

  // Lignes de vitesse + flash papier à l'entrée des cases « punch »
  // (désactivables par case avec "speedLines": false)
  effects: {
    flashFrames: 3,
    speedLinesFrames: 12,
  },

  post: {
    // Appliqué aux images de cases seulement (le lettrage reste net)
    imageFilter: "saturate(0.95) contrast(1.03)",
    grainOpacity: 0.08,
    grainFrequency: 0.85,
    grainAnimated: true, // nouveau tirage de bruit à chaque frame
  },
};
