// lib/gabarit.mjs
// Schéma d'un carrousel (le contenu texte des slides) et validation.
// Six slides par défaut : couverture, 2–5 « technique », fin. Chaque champ multi-lignes accepte
// soit une chaîne, soit un tableau de lignes (retours à la ligne voulus par le design).

import { z } from "zod";

// Une chaîne OU un tableau de lignes → toujours normalisé en tableau de lignes.
const Lignes = z
  .union([z.string().min(1), z.array(z.string().min(1)).min(1)])
  .transform((v) => (Array.isArray(v) ? v : [v]));

// Champs images facultatifs : présents une fois la recherche faite, absents en mode texte pur.
// `.catchall` : on laisse passer les métadonnées de pipeline (notes, source…) sans les lister.
const Image = z
  .object({
    consigne: z.string().optional(), // brief visuel propre à CETTE slide
    requetes: z.array(z.string()).optional(), // requêtes de recherche
    chemin: z.string().optional(), // photo retenue (chemin local, fond du rendu)
    choisie: z.string().nullable().optional(), // id de la candidate retenue
    candidates: z.array(z.any()).optional(), // pool classé (id, source, apercu, rendu, auteur, note…)
  })
  .catchall(z.any());

const Couverture = z.object({
  type: z.literal("couverture"),
  nombre: z.string().min(1),
  titre: Lignes,
  sous_titre: z.string().min(1),
  image: Image.optional(),
});

const Technique = z.object({
  type: z.literal("technique"),
  numero: z.number().int().min(1).max(99),
  instruction: Lignes,
  reflexe: Lignes,
  corps: z.string().min(1),
  image: Image.optional(),
});

const Fin = z.object({
  type: z.literal("fin"),
  titre: Lignes,
  ligne: z.string().min(1),
  paragraphe: z.string().min(1),
  lien: z.string().min(1).default("kairn.me"),
  image: Image.optional(),
});

const Slide = z.discriminatedUnion("type", [Couverture, Technique, Fin]);

export const Carrousel = z
  .object({
    sujet: z.string().min(1),
    // Métadonnées facultatives (rédaction, cible…), tolérées et ignorées au rendu.
    cible: z.string().optional(),
    description: z.string().optional(),
    slides: z.array(Slide).min(3),
  })
  .superRefine((c, ctx) => {
    const s = c.slides;
    if (s[0]?.type !== "couverture") {
      ctx.addIssue({ code: "custom", path: ["slides", 0], message: "la première slide doit être une couverture" });
    }
    if (s.at(-1)?.type !== "fin") {
      ctx.addIssue({ code: "custom", path: ["slides", s.length - 1], message: "la dernière slide doit être une fin" });
    }
    const techniques = s.slice(1, -1);
    if (techniques.length < 1) ctx.addIssue({ code: "custom", path: ["slides"], message: "au moins une slide « technique »" });
    for (let i = 0; i < techniques.length; i++) {
      if (techniques[i].type !== "technique") {
        ctx.addIssue({ code: "custom", path: ["slides", i + 1], message: "les slides du milieu doivent être de type « technique »" });
      }
    }
  });

/** Lit et valide un fichier JSON de carrousel. Rend l'objet normalisé (lignes en tableaux). */
export function validerCarrousel(brut) {
  const r = Carrousel.safeParse(brut);
  if (!r.success) {
    const details = r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`carrousel invalide :\n${details}`);
  }
  return r.data;
}
