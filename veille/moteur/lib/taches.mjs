// moteur/lib/taches.mjs
// Définition des tâches du banc T1–T4 : schéma de sortie JSON (zod → response_format + validation),
// budget de sortie (identique pour tous les candidats d'une tâche), prompt versionné (identique
// pour tous les candidats), et roster de candidats (avec palier Flex pour Gemini, entrée par mode).
// Ce qui se calcule en code (plans, coupes, débit) N'est PAS demandé aux modèles.

import { z } from "zod";

// --- Schémas de sortie ------------------------------------------------------------------------

export const schemaT1 = z.object({
  premiers_mots: z.string(),
  promesse: z.string(),
  hook: z.string(),
  sujet: z.string(),
  structure: z.array(z.string()),
  seconde_promesse_tenue: z.number().nullable(),
  dans_niche: z.enum(["oui", "non", "partiel"]),
  sous_niche: z.enum(["langues", "revision", "autre"]),
});

export const schemaT2 = z.object({
  visage_premiere_image: z.boolean(),
  texte_incruste: z.array(z.object({ texte: z.string(), instant_s: z.number() })),
  cadrage: z.string(),
  hook_visuel: z.string(),
});

export const schemaT3 = z.object({
  chronologie: z.array(
    z.object({ debut_s: z.number(), fin_s: z.number(), voit: z.string(), entend: z.string(), texte_ecran: z.string() }),
  ),
  gabarit: z.array(z.object({ seconde: z.number(), role: z.string() })),
  hypothese: z.string(),
});

export const schemaT4 = z.object({
  commentaires: z.array(
    z.object({ index: z.number(), categorie: z.enum(["question_app", "intention_niche", "reaction", "hors_sujet"]) }),
  ),
  citations: z.array(z.string()),
});

// --- Prompts (versionnés) ---------------------------------------------------------------------

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma imposé, sans texte autour, sans Markdown.";

export const promptT1 = (niche) =>
  `Tu analyses un contenu court (TikTok) de la niche suivante :\n« ${niche.description} »\n\n` +
  `À partir de la transcription horodatée, de la légende et de l'image de couverture (ou, pour un carrousel, du texte des slides + légende), renseigne :\n` +
  `- premiers_mots : les tout premiers mots prononcés (verbatim), "" si aucun ;\n` +
  `- promesse : la promesse en une phrase (ce que le spectateur va gagner) ;\n` +
  `- hook : l'accroche décrite en une phrase ;\n` +
  `- sujet : le sujet en quelques mots, SÉPARÉ du hook (« N techniques illégales pour X » a un hook ET un sujet X) ;\n` +
  `- structure : la structure du script en étapes (liste courte) ;\n` +
  `- seconde_promesse_tenue : la seconde où la promesse est tenue (nombre), null si indéterminable ;\n` +
  `- dans_niche : "oui" / "non" / "partiel" — le contenu appartient-il à la niche ci-dessus ?\n` +
  `- sous_niche : "langues" / "revision" / "autre".\n${RENDU}`;

export const promptT2 =
  `Tu analyses les 3 PREMIÈRES SECONDES d'un contenu court (les images te sont fournies dans l'ordre ` +
  `chronologique, ou en une mosaïque à lire de gauche à droite puis de haut en bas ; la transcription des ` +
  `0–3 s peut être jointe). Ne compte PAS les plans. Renseigne :\n` +
  `- visage_premiere_image : true/false — un visage humain réel est-il présent sur la toute première image ?\n` +
  `- texte_incruste : liste { texte, instant_s } du texte à l'écran (verbatim), avec sa seconde d'apparition ;\n` +
  `- cadrage : le cadrage en quelques mots (gros plan, plan large, écran/screen-recording…) ;\n` +
  `- hook_visuel : le hook visuel décrit en une phrase.\n${RENDU}`;

export const promptT3 =
  `Tu décomposes entièrement un contenu court (images échantillonnées sur toute la durée, ou vidéo native ` +
  `avec le son). Ne calcule PAS le rythme de montage. Renseigne :\n` +
  `- chronologie : liste plan par plan { debut_s, fin_s, voit, entend, texte_ecran } ;\n` +
  `- gabarit : structure abstraite réutilisable, liste { seconde, role } (ex. 0 accroche, 2 problème, …) ;\n` +
  `- hypothese : ce qui retient l'attention ou fait décrocher, en une à deux phrases.\n${RENDU}`;

export const promptT4 =
  `Tu classes des commentaires sous un contenu de niche apprentissage/mémorisation. Pour CHAQUE commentaire ` +
  `(repéré par son index), donne une catégorie unique :\n` +
  `- "question_app" : demande ce qu'est l'app, où la trouver, si c'est payant ;\n` +
  `- "intention_niche" : veut apprendre/mémoriser, question sur la méthode, partage sa situation d'élève ;\n` +
  `- "reaction" : émotion, blague, avis sur la vidéo (musique, montage…), sans intention d'apprendre ;\n` +
  `- "hors_sujet" : sans rapport, spam, copypasta.\n` +
  `Puis "citations" : jusqu'à 3 verbatims de spectateurs réutilisables pour écrire un script.\n${RENDU}`;

// --- Candidats (modèle OpenRouter, palier Flex pour Gemini) -----------------------------------

// reasoning : coupé par défaut ; OBLIGATOIRE sur Gemini 3 (« Reasoning is mandatory for this
// endpoint and cannot be disabled » — vérifié à l'émission), donc activé pour les Gemini et signalé
// au rapport (exception prévue par la fiche §6). Le runner élargit alors leur budget de sortie.
const HAIKU = { id: "haiku", modele: "anthropic/claude-haiku-4.5", flex: false, reasoning: false };
const SONNET = { id: "sonnet", modele: "anthropic/claude-sonnet-5", flex: false, reasoning: false };
const LUNA = { id: "luna", modele: "openai/gpt-5.6-luna", flex: false, reasoning: false };
const GEMINI_FLASH = { id: "gemini-flash", modele: "google/gemini-3.7-flash", flex: true, reasoning: true };
const GEMINI_PRO = { id: "gemini-pro", modele: "google/gemini-3.1-pro-preview", flex: true, reasoning: true };
const QWEN_VL = { id: "qwen-vl", modele: "qwen/qwen3-vl-32b-instruct", flex: false, reasoning: false };
const QWEN_OMNI = { id: "qwen-omni", modele: "qwen/qwen3.8-omni-flash", flex: false, reasoning: false };

// Roster exporté : le pilote réutilise ces mêmes modèles hors des tâches T1–T4 (pré-filtre Luna,
// deuxième regard qwen-vl) sans redéfinir les identifiants.
export const MODELES = { HAIKU, SONNET, LUNA, GEMINI_FLASH, GEMINI_PRO, QWEN_VL, QWEN_OMNI };

export const taches = {
  t1: {
    id: "t1",
    libelle: "hook / structure / niche",
    version: "1",
    schema: schemaT1,
    schemaNom: "t1_hook",
    maxSortie: 700,
    prompt: promptT1, // fonction (niche)
    candidats: [HAIKU, LUNA, GEMINI_FLASH],
  },
  t2: {
    id: "t2",
    libelle: "3 premières secondes",
    version: "1",
    schema: schemaT2,
    schemaNom: "t2_hook_visuel",
    maxSortie: 500,
    prompt: promptT2,
    // Modes : a = images séparées, b = mosaïque, c = vidéo native (0–3 s).
    candidats: [
      { ...HAIKU, modes: ["a", "b"] },
      { ...LUNA, modes: ["a", "b"] },
      { ...GEMINI_FLASH, modes: ["a", "b", "c"] },
      { ...QWEN_VL, modes: ["a", "b"] },
      { ...QWEN_OMNI, modes: ["c"] },
    ],
  },
  t3: {
    id: "t3",
    libelle: "décomposition complète",
    version: "1",
    schema: schemaT3,
    schemaNom: "t3_decomposition",
    maxSortie: 8000, // T3 : chronologie volumineuse ; Sonnet très verbeux tronquait à 4000 (finish_reason length)
    prompt: promptT3,
    // entree : images (1 img/2 s, 60 max) ou vidéo native.
    candidats: [
      { ...SONNET, entree: "images" },
      { ...LUNA, entree: "images" },
      { ...GEMINI_FLASH, entree: "video" },
      { ...GEMINI_PRO, entree: "video" },
      { ...QWEN_OMNI, entree: "video" },
    ],
  },
  t4: {
    id: "t4",
    libelle: "commentaires",
    version: "1",
    schema: schemaT4,
    schemaNom: "t4_commentaires",
    maxSortie: 1300,
    prompt: promptT4,
    candidats: [HAIKU, LUNA, GEMINI_FLASH],
  },
};
