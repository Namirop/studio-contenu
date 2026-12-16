// moteur/lib/veille-compte.mjs
// Données de veille d'un compte (étape G, PLAN-2026-12 tâche 2.5) : niche, consigne de pertinence, angles, annonceurs
// et mots-clés Meta, hashtags, mots-clés et comptes TikTok. Elles vivent dans comptes/<compte>/veille.yaml ; le code
// de la veille (veille.mjs, lib/pertinence.mjs, lib/analyse.mjs, lib/paroles.mjs) n'en contient aucune trace.
// moteur/config.json garde les réglages techniques communs (volumes, prix, fenêtres).
// Les définitions de cibles que lisent le tri et la relecture sont à part, dans comptes/<compte>/consignes-tri.yaml : le
// code y écrit les règles acceptées (savoir/apprendre.mjs), jamais dans veille.yaml.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";

import { cheminsCompte } from "./chemins.mjs";
import { nosComptes } from "./compte.mjs";
import { comptesSortis, lireSorties, sansSortis } from "./sorties.mjs";

const Pays = z.string().regex(/^[A-Z]{2}$/);
const Texte = z.string().min(1);

const Part = z.number().min(0).max(1);
const Usd = z.number().positive();
const Entier = z.number().int().positive();
const Jour = z.number().int().min(0).max(6);
const Cible = z.string().regex(/^[a-z][a-z0-9-]*$/);

/** Sections de la veille lues ici ; les autres (carrousels, gagnants) ont leur propre lecteur. */
export const SchemaVeilleCompte = z.object({
  niche: z.strictObject({ domaine: Texte, sujet_commentaires: Texte, exemples_douleurs: Texte }),
  pertinence: z.strictObject({
    version: z.number().int().positive(), consigne: Texte,
    // Second tri des pubs, sur leur contenu (lib/pertinence.mjs) : exclusions en plus de la consigne. Sa version est à part :
    // changer une exclusion ici relit les gagnantes, sans retrier sur leur texte seul les messages déjà jugés.
    contenu: z.strictObject({ version: z.number().int().positive(), exclusions: z.array(Texte) }).default({ version: 1, exclusions: [] }),
  }),
  angles: z.record(z.string().regex(/^[a-z_]+$/), z.strictObject({ libelle: Texte, exemple: Texte }))
    .refine((a) => "autre" in a, { message: "l'angle « autre » est obligatoire (repli du modèle)" }),
  // À incrémenter à chaque changement d'angle ou d'exemple : toutes les pubs gardées sont alors reclassées (lib/angles.mjs).
  angles_version: z.number().int().positive().default(1),
  meta: z.strictObject({
    annonceurs: z.array(z.strictObject({ nom: Texte, pageId: z.string().regex(/^\d+$/).optional(), pays: z.array(Pays).min(1).optional() })),
    mots_cles: z.record(Pays, z.array(Texte)),
  }),
  tiktok: z.strictObject({
    hashtags: z.array(z.string().regex(/^[^#\s]+$/, "hashtag sans # ni espace")),
    mots_cles: z.array(Texte),
    volumes_specifiques: z.record(z.string(), z.number().int().positive()).default({}),
    comptes: z.array(z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace")),
    // Comptes proposés que Romain a refusés (moteur/sources/comptes-suivis.mjs) : jamais reproposés.
    comptes_refuses: z.array(z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace")).default([]),
    // Créateurs que la veille ne doit plus voir : ni triés, ni collectés, ni importés, ni comptés dans les niveaux.
    createurs_exclus: z.array(z.strictObject({ createur: z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace"), motif: Texte })).default([]),
  }),
  // Parole : cibles où la vidéo peut être dans une autre langue que celles du compte, parce qu'elle l'enseigne.
  parole: z.strictObject({ cibles_autre_langue: z.array(Cible) }).default({ cibles_autre_langue: [] }),
  // Découverte par mots-clés (outils/banc-motscles.mjs). `consignes_cibles` vient de consignes-tri.yaml.
  decouverte: z.strictObject({
    actif: z.strictObject({ part_cible_min: Part, nouveaux_createurs_min: z.number().int().nonnegative() }),
    part_surveille_min: Part,
    surveillance_seule: z.record(Cible, z.strictObject({ max: z.number().int().positive() })).default({}),
    consignes_cibles: z.record(Cible, Texte).default({}),
  }).optional(),
  quotidien: z.strictObject({
    decouverte: z.strictObject({
      plafond_usd: Usd, sondes_usd: Usd, photos_usd: Usd, bases_usd: Usd, rereleves_usd: Usd, fiches_usd: Usd,
      resultats_par_sonde: Entier, candidats_max: z.number().int().nonnegative(), base_contenus: Entier, base_validite_jours: Entier, attente_jours: Entier,
      // Budget du jour calculé sur le crédit Apify (sources/budget-jour.mjs) ; les parts ci-dessus servent de secours.
      adaptatif: z.strictObject({
        actif: z.boolean(), marge_par_cle_usd: z.number().nonnegative(), plafond_jour_usd: Usd, fiche_par_base_usd: z.number().nonnegative(),
        createurs_par_sonde: Entier, socle: z.strictObject({ sondes: Entier, photos: z.number().int().nonnegative() }),
        max_jour: z.strictObject({ sondes: Entier, photos: z.number().int().nonnegative(), bases: Entier }),
      }),
      // Cibles dont les recherches de photos passent en premier, à tour égal ; le budget du jour n'en dépend pas.
      photos_en_premier: z.array(Cible).default([]),
      rotation: z.strictObject({ fort: Entier, moyen: Entier, nul: Entier, surveille: Entier }),
    }).refine((d) => d.sondes_usd + d.photos_usd + d.bases_usd + d.rereleves_usd + d.fiches_usd <= d.plafond_usd + 1e-9, { message: "la somme des parts dépasse le plafond du jour" }),
    comptes_suivis: z.strictObject({
      jours: z.array(Jour).min(1), jours_lents: z.array(Jour).min(1), passages_lents: Entier, contenus: Entier,
      plafond_passage_usd: Usd, fiches_usd: Usd, max_par_case: Entier,
      proposition: z.strictObject({ gagnants_min: Entier, fenetre_jours: Entier, part_domaine_min: Part }),
      mise_en_veille: z.strictObject({ sans_contenu_jours: Entier, part_domaine_min: Part, sans_gagnant_jours: Entier }),
    }),
    // Commentaires relevés par gagnant ; postes en pause ; durée maximale d'un passage, en minutes.
    commentaires_par_fiche: Entier,
    // Actors de commentaires, dans l'ordre d'essai ; le premier est coupé après `delai_max_min` et le suivant prend le relais.
    commentaires: z.strictObject({ ordre: z.array(z.enum(["scrapeforge", "clockworks"])).min(1), delai_max_min: Entier }),
    suspendus: z.array(z.enum(["decouverte", "comptes_suivis", "fiches", "promotion", "relecture", "pubs_meta", "nos_posts", "hebdo", "commit_fiches"])).default([]),
    duree_max_min: Entier,
    commit_fiches: z.strictObject({ pousser: z.boolean() }),
    pubs_meta: z.strictObject({ depuis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), intervalle_jours: Entier, plafond_passage_usd: Usd, transcription_usd: z.number().nonnegative() }),
    hebdo: z.strictObject({ propositions_max_par_case: Entier, sans_gagnant_jours: Entier, sortie_fiches_min: Entier, sortie_scripts_min: Entier }),
    // Relecture des fiches, trois interrupteurs indépendants : `actif`, le relecteur (savoir/relire.mjs, fiches vues à
    // partir de `depuis`) et ses avis sur les comptes ; `controle.actif`, les fiches que Romain vérifie chaque semaine ;
    // `regles.actif`, les règles apprises et l'étape d'autonomie. Section absente : rien de tout cela ne tourne.
    relecture: z.strictObject({
      actif: z.boolean(), depuis: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      controle: z.strictObject({ actif: z.boolean(), fiches: Entier, hasard_min: Entier, cibles_rares: z.array(Cible).default([]) }).refine((c) => c.hasard_min <= c.fiches, { message: "hasard_min dépasse fiches" }),
      regles: z.strictObject({ actif: z.boolean(), cas_min: Entier, max_par_semaine: Entier }),
      taux_cas_min: Entier,
      autonomie: z.strictObject({ semaines: Entier, erreurs_max: Part }),
    }).optional(),
    alerte_credit_usd: Usd,
  }).optional(),
});

/** Définitions des cibles pour le tri (consignes-tri.yaml) : aucune ne dépasse `longueur_max` caractères. */
export const SchemaConsignes = z.strictObject({ version: Entier, longueur_max: Entier, cibles: z.record(Cible, Texte) })
  .superRefine((c, ctx) => { for (const [cible, t] of Object.entries(c.cibles)) if (t.length > c.longueur_max) ctx.addIssue({ code: "custom", path: ["cibles", cible], message: `${t.length} caractères, ${c.longueur_max} au plus : corriger ou retirer une règle avant d'en ajouter` }); });

/** Consignes de tri du compte ; null si le fichier n'existe pas (le tri se sert alors de compte.yaml). */
export function lireConsignes(compte, chemin = cheminsCompte(compte).consignesTri) {
  if (!existsSync(chemin)) return null;
  const r = SchemaConsignes.safeParse(parse(readFileSync(chemin, "utf8")));
  if (!r.success) throw new Error(`${chemin} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data;
}

/**
 * Veille d'un compte, validée ; une section absente ou invalide arrête la veille avec la liste des écarts. Les comptes que
 * Romain a sortis (relecture/sorties-comptes.jsonl) ne sont plus parmi les suivis, même s'ils restent dans veille.yaml.
 */
export function lireVeilleCompte(compte, chemin = cheminsCompte(compte).veille) {
  const r = SchemaVeilleCompte.safeParse(parse(readFileSync(chemin, "utf8")) ?? {});
  if (!r.success) throw new Error(`${chemin} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  const consignes = r.data.decouverte && lireConsignes(compte, join(dirname(chemin), "consignes-tri.yaml"));
  if (consignes) Object.assign(r.data.decouverte, { consignes_cibles: consignes.cibles });
  return { ...r.data, tiktok: sansSortis(r.data.tiktok, comptesSortis(lireSorties(compte, join(dirname(chemin), "relecture", "sorties-comptes.jsonl")))) };
}

/** Créateurs exclus, en minuscules : Set. Pur. */
export const createursExclus = (veille) => new Set(veille.tiktok.createurs_exclus.map((x) => x.createur.toLowerCase()));

/** Créateurs dont rien ne se collecte, ne se juge ni n'entre dans la base : les exclus de la veille et nos propres comptes. */
export const horsCollecte = (veille, nous = nosComptes()) => new Set([...createursExclus(veille), ...nous.keys()]);

/** Le contenu vient-il d'un créateur exclu ? `annonceur` : « @nom ». Pur. */
export const estExclu = (exclus, annonceur) => exclus.has(String(annonceur ?? "").replace(/^@/, "").toLowerCase());

/** Config du banc d'un compte où les créateurs exclus de la veille rejoignent `pilote.comptesExclus`. Pur. */
export function sansExclus(config, veille) {
  const exclus = createursExclus(veille);
  const p = config.pilote;
  return { ...config, pilote: { ...p, comptesExclus: [...new Set([...(p.comptesExclus ?? []), ...p.createurs.filter((c) => exclus.has(c.toLowerCase()))])] } };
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
