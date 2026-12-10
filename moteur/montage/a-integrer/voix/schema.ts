import { z } from "zod";

export const bubbleSchema = z.object({
  speaker: z.string().min(1),
  side: z.enum(["left", "right"]).optional(), // repli si le locuteur n'est pas localisé
  offscreen: z.boolean().optional(),
  text: z.string().min(1),
  // Texte envoyé à la voix s'il diffère du texte affiché (prononciation, indications v3)
  tts: z.string().min(1).optional(),
  // Didascalie envoyée à la voix comme contexte (non prononcée), à la place du contexte
  // automatique : oriente l'émotion (« il gémit d'une voix brisée : »)
  ttsContext: z.string().min(1).optional(),
  // Réglages de voix propres à cette réplique (jeu plus appuyé, plus lent…)
  ttsSettings: z
    .object({
      stability: z.number().min(0).max(1),
      similarity_boost: z.number().min(0).max(1),
      style: z.number().min(0).max(1),
      speed: z.number().min(0.7).max(1.2),
    })
    .partial()
    .optional(),
});

const unit = z.number().min(0).max(1);

// Boîte de la tête en coordonnées normalisées de l'image source : [x, y, largeur, hauteur]
export const characterSchema = z.object({
  head: z.tuple([unit, unit, unit, unit]),
});

export const movements = [
  "push-in",
  "pull-out",
  "pan-left",
  "pan-right",
  "pan-up",
  "pan-down",
  "push-to-speaker",
  "punch",
  "shake",
] as const;

export const ambiances = ["appart-tv", "pluie-rue", "superette-neon"] as const;

export const caseSchema = z.object({
  id: z.string().min(1),
  image: z
    .string()
    .regex(/\.(jpe?g|png)$/i, "image : .jpg ou .png attendu"),
  cartouche: z.string().min(1).optional(),
  // Texte parlé du cartouche s'il diffère (sinon dérivé : casse normale, heures en lettres)
  cartoucheTts: z.string().min(1).optional(),
  bubbles: z.array(bubbleSchema).default([]),
  // Transition d'entrée : cut sec, punch (impact), fondu, whip (changement de lieu)
  effect: z.enum(["normal", "punch", "fondu", "whip"]),
  durationSec: z.number().positive().optional(),
  characters: z.record(z.string(), characterSchema).optional(),
  plan: z.enum(["large", "moyen", "serré"]).optional(),
  // Mouvement de caméra ; absent = choix automatique (src/lib/cameraPlan.ts)
  camera: z.enum(movements).optional(),
  // Ambiance sonore ; reprise dans les cases suivantes tant qu'elle ne change pas
  ambiance: z.enum(ambiances).optional(),
  // Lignes de vitesse + flash à l'entrée d'une case punch (défaut : oui)
  speedLines: z.boolean().optional(),
});

export const episodeSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  cases: z.array(caseSchema).min(1),
});

export type Bubble = z.infer<typeof bubbleSchema>;
export type Case = z.infer<typeof caseSchema>;
export type Episode = z.infer<typeof episodeSchema>;
export type Effect = Case["effect"];
export type Character = z.infer<typeof characterSchema>;
export type Movement = (typeof movements)[number];
export type Ambiance = (typeof ambiances)[number];

// Props de la composition (éditables dans le Studio)
export const episodePropsSchema = z.object({
  episodeId: z.string(),
  // Boîtes head, ancres, zone de sécurité et UI TikTok simulée (Studio uniquement)
  debug: z.boolean(),
  bubbleMode: z.enum(["screen", "image"]),
});
