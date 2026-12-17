// lib/config.mjs
// Lecture/validation de config.json et chargement des clés (.env local puis .env (racine du studio)).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ENV_PARTAGE } from "../lib/chemins.mjs";

const Forme = z.enum(["portrait", "paysage", "carre"]);

const Config = z
  .object({
    formats: z.array(z.enum(["tiktok", "instagram"])).min(1),
    images: z.object({
      candidatesParSlide: z.number().int().min(4).max(20),
      candidatesMin: z.number().int().min(1),
      sources: z.array(z.enum(["unsplash", "pexels", "pixabay", "flickr", "openverse"])).min(1),
      resultatsParSourceParRequete: z.number().int().min(1).max(30),
      // Forme demandée aux banques, par gabarit et par type de slide (`defaut` sinon) : celle de la place réelle de l'image.
      orientation: z.union([Forme, z.object({ defaut: Forme.optional() }).catchall(z.object({ defaut: Forme.optional() }).catchall(Forme))]),
      // Couverture et slide 2 : une trentaine de candidates, un premier tri, puis le choix final sur les finalistes.
      premieres: z.object({ nombre: z.number().int().min(0), candidates: z.number().int().min(4).max(60), finalistes: z.number().int().min(2).max(12) }),
      // Note minimale du choix final ; en dessous, nouvelles requêtes (toursMax tours au plus), puis « à revoir ».
      noteMin: z.number().min(0).max(10),
      toursMax: z.number().int().min(0).max(4),
      // Vrai : les sources sont essayées une à une, dans l'ordre de `sources`, jusqu'à une image qui passe la note.
      cascade: z.boolean().default(false),
      // DA b (choix-b.mjs) : tours d'idées par slide, images construites au plus par carrousel, candidates passées au
      // test à l'aveugle par idée, regards sur le rendu (le premier, puis celui d'après les corrections).
      b: z.object({
        tours: z.number().int().min(1).max(3),
        construitesMax: z.number().int().min(0).max(5),
        memeTypeMax: z.number().int().min(1).max(5).optional(),
        candidatsAveugle: z.number().int().min(1).max(4),
        controles: z.number().int().min(1).max(3),
      }).optional(),
    }),
    redaction: z.object({
      effort: z.enum(["low", "medium", "high", "xhigh", "max"]),
      maxTokens: z.number().int().positive(),
    }),
    classement: z.object({ maxTokens: z.number().int().positive() }),
    couts: z.object({
      plafondUsdParCarrousel: z.number().positive(),
      estimationsUsd: z.object({
        redaction: z.number().positive(),
        classementParSlide: z.number().positive(),
      }),
    }),
  })
  .superRefine((c, ctx) => {
    if (c.images.candidatesMin > c.images.candidatesParSlide) {
      ctx.addIssue({ code: "custom", path: ["images", "candidatesMin"], message: "candidatesMin > candidatesParSlide" });
    }
  });

export function lireConfig(racine) {
  const brut = JSON.parse(readFileSync(join(racine, "config.json"), "utf8"));
  const r = Config.safeParse(brut);
  if (!r.success) {
    const details = r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`config.json invalide :\n${details}`);
  }
  return r.data;
}

/**
 * Charge les clés dans process.env sans écraser une variable déjà posée.
 * Ordre de priorité : variable d'environnement déjà définie > `.env` local du studio >
 * `.env (racine du studio)` (partagé avec la veille). Voir la même logique dans veille/lib/config.mjs.
 */
export function chargerEnv(racine) {
  for (const chemin of [join(racine, ".env"), ENV_PARTAGE]) {
    if (existsSync(chemin)) process.loadEnvFile(chemin);
  }
  const lire = (nom) => process.env[nom]?.trim() || null;
  return {
    anthropic: lire("ANTHROPIC_API_KEY"),
    unsplash: lire("UNSPLASH_ACCESS_KEY"),
    pexels: lire("PEXELS_API_KEY"),
    pixabay: lire("PIXABAY_API_KEY"),
    flickr: lire("FLICKR_API_KEY"),
  };
}
