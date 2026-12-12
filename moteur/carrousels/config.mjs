// lib/config.mjs
// Lecture/validation de config.json et chargement des clés (.env local puis .env (racine du studio)).

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ENV_PARTAGE } from "../lib/chemins.mjs";

const PrixModele = z.object({ entreeUsdParMTok: z.number().positive(), sortieUsdParMTok: z.number().positive() });

const Config = z
  .object({
    formats: z.array(z.enum(["tiktok", "instagram"])).min(1),
    images: z.object({
      candidatesParSlide: z.number().int().min(4).max(20),
      candidatesMin: z.number().int().min(1),
      sources: z.array(z.enum(["unsplash", "pexels", "openverse"])).min(1),
      resultatsParSourceParRequete: z.number().int().min(1).max(30),
      orientation: z.enum(["portrait", "paysage", "carre"]),
    }),
    // cli = claude -p sur l'abonnement (0 $) ; api = clé ANTHROPIC_API_KEY, facturée. secours : si la CLI échoue.
    moteur: z.object({ redaction: z.enum(["cli", "api"]), classement: z.enum(["cli", "api"]), secours: z.enum(["api", "aucun"]) }),
    modeles: z.object({ redaction: z.string().min(1), classement: z.string().min(1) }),
    redaction: z.object({
      effort: z.enum(["low", "medium", "high", "xhigh", "max"]),
      maxTokens: z.number().int().positive(),
    }),
    classement: z.object({ maxTokens: z.number().int().positive() }),
    couts: z.object({
      plafondUsdParCarrousel: z.number().positive(),
      claude: z.record(z.string(), PrixModele),
      estimationsUsd: z.object({
        redaction: z.number().positive(),
        classementParSlide: z.number().positive(),
      }),
    }),
  })
  .superRefine((c, ctx) => {
    for (const modele of [c.modeles.redaction, c.modeles.classement]) {
      if (!c.couts.claude[modele]) {
        ctx.addIssue({ code: "custom", path: ["couts", "claude"], message: `prix manquant pour ${modele}` });
      }
    }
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
  };
}
