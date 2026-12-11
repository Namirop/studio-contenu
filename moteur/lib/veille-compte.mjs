// moteur/lib/veille-compte.mjs
// Données de veille d'un compte (étape G, PLAN-2026-12 tâche 2.5) : niche, consigne de pertinence, angles, annonceurs
// et mots-clés Meta, hashtags, mots-clés et comptes TikTok. Elles vivent dans comptes/<compte>/veille.yaml ; le code
// de la veille (veille.mjs, lib/pertinence.mjs, lib/analyse.mjs, lib/paroles.mjs) n'en contient aucune trace.
// moteur/config.json garde les réglages techniques communs (volumes, prix, fenêtres).

import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";

import { cheminsCompte } from "./chemins.mjs";

const Pays = z.string().regex(/^[A-Z]{2}$/);
const Texte = z.string().min(1);

const Part = z.number().min(0).max(1);
const Cible = z.string().regex(/^[a-z][a-z0-9-]*$/);

/** Sections de la veille lues ici ; les autres (carrousels, gagnants) ont leur propre lecteur. */
export const SchemaVeilleCompte = z.object({
  niche: z.strictObject({ domaine: Texte, sujet_commentaires: Texte, exemples_douleurs: Texte }),
  pertinence: z.strictObject({ version: z.number().int().positive(), consigne: Texte }),
  angles: z.record(z.string().regex(/^[a-z_]+$/), z.strictObject({ libelle: Texte, exemple: Texte }))
    .refine((a) => "autre" in a, { message: "l'angle « autre » est obligatoire (repli du modèle)" }),
  meta: z.strictObject({
    annonceurs: z.array(z.strictObject({ nom: Texte, pageId: z.string().regex(/^\d+$/).optional(), pays: z.array(Pays).min(1).optional() })),
    mots_cles: z.record(Pays, z.array(Texte)),
  }),
  tiktok: z.strictObject({
    hashtags: z.array(z.string().regex(/^[^#\s]+$/, "hashtag sans # ni espace")),
    mots_cles: z.array(Texte),
    volumes_specifiques: z.record(z.string(), z.number().int().positive()).default({}),
    comptes: z.array(z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace")),
  }),
  // Découverte par mots-clés (outils/banc-motscles.mjs) : consigne de tri par cible, à la place de son public.
  decouverte: z.strictObject({
    actif: z.strictObject({ part_cible_min: Part, nouveaux_createurs_min: z.number().int().nonnegative() }),
    part_surveille_min: Part,
    surveillance_seule: z.record(Cible, z.strictObject({ max: z.number().int().positive() })).default({}),
    consignes_cibles: z.record(Cible, Texte).default({}),
  }).optional(),
});

/** Veille d'un compte, validée ; une section absente ou invalide arrête la veille avec la liste des écarts. */
export function lireVeilleCompte(compte, chemin = cheminsCompte(compte).veille) {
  const r = SchemaVeilleCompte.safeParse(parse(readFileSync(chemin, "utf8")) ?? {});
  if (!r.success) throw new Error(`${chemin} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data;
}

/**
 * Config de veille complète : moteur/config.json (réglages communs) + données du compte, aux noms qu'attendent
 * les sources (annonceurs, motsCles, tiktok.hashtags…). Pur.
 */
export function fusionnerConfig(config, veille) {
  return {
    ...config,
    annonceurs: veille.meta.annonceurs,
    motsCles: veille.meta.mots_cles,
    tiktok: {
      ...config.tiktok,
      hashtags: veille.tiktok.hashtags,
      motsCles: veille.tiktok.mots_cles,
      comptes: veille.tiktok.comptes,
      videosParMotCleSpecifique: veille.tiktok.volumes_specifiques,
    },
  };
}
