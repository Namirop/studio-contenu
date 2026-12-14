// lib/config-veille.mjs
// Lecture et validation de la config de veille (moteur/config.json, réglages communs, fusionné avec les données du
// compte : comptes/<compte>/veille.yaml, lib/veille-compte.mjs) et du .env.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ENV_PARTAGE } from "./chemins.mjs";
import { PROJET_DEFAUT } from "./projet.mjs";
import { fusionnerConfig, lireVeilleCompte } from "./veille-compte.mjs";

const Pays = z.string().regex(/^[A-Z]{2}$/);
const PrixActor = z.object({ parPub: z.number().positive(), parRun: z.number().min(0) });
const Taux = z.number().min(0).max(1);

const Config = z
  .object({
    pays: z.array(Pays).min(1),
    // Langue attendue du texte des pubs, par pays (code ISO 639-1).
    langues: z.record(Pays, z.string().regex(/^[a-z]{2}$/)),
    annonceurs: z.array(
      z.object({
        nom: z.string().min(1),
        pageId: z.string().regex(/^\d+$/).optional(),
        // Pays où chercher cet annonceur ; absent = tous. Évite de payer une recherche qui ne
        // ramène que des pages homonymes là où la marque ne diffuse pas.
        pays: z.array(Pays).min(1).optional(),
      }),
    ),
    // Sources de contenus : chacune a sa fréquence de collecte (en jours). Une source dont la
    // dernière collecte est trop récente est sautée, et le rapport reprend ses derniers gagnants.
    sources: z.record(
      z.enum(["meta_ads", "tiktok_organique"]),
      z.object({ active: z.boolean(), frequenceJours: z.number().int().positive() }),
    ),
    // Mots-clés candidats par pays. Leur statut (en sonde, actif, retiré) vit dans
    // donnees/mots-cles.json : la config dit quoi essayer, l'exploration décide quoi garder.
    motsCles: z.record(Pays, z.array(z.string().min(1))),
    exploration: z.object({
      sondePubs: z.number().int().positive(),
      vagueTaille: z.number().int().positive(),
      seuilPromotion: Taux,
      seuilRetrait: Taux,
      seuilSaturation: Taux,
      budgetSondeUsd: z.number().positive(),
    }),
    collecte: z.object({
      // "auto" : API officielle de Meta si META_ACCESS_TOKEN est défini, Apify sinon.
      sourceUE: z.enum(["auto", "meta", "apify"]),
      // « economique » bascule seul sur « officiel » (échec, délai dépassé, vide inattendu).
      actor: z.enum(["economique", "officiel"]),
      pubsParAnnonceur: z.record(Pays, z.number().int().positive()),
      pubsParMotCle: z.number().int().positive(),
      // Pays où un annonceur sans pageId n'est pas cherché (la recherche par nom y ramène surtout
      // des homonymes).
      pageIdObligatoire: z.array(Pays),
      tri: z.enum(["", "total_impressions", "relevancy_monthly_grouped"]),
      fenetreMois: z.number().int().positive(),
      ancienneteMinJours: z.number().int().min(0),
      metaVersion: z.string().regex(/^v\d+\.\d+$/),
    }),
    selection: z.object({
      joursMin: z.number().int().positive(),
      joursMinAvecVariantes: z.number().int().positive(),
      variantesMin: z.number().int().positive(),
      exigerActive: z.boolean(),
      filtrePertinence: z.boolean(),
      // Au-delà, la durée seule ne dit plus grand-chose : une pub peut tourner des années sur
      // un petit budget permanent.
      joursPermanente: z.number().int().positive(),
      // Portée (nombre de personnes) à partir de laquelle une pub permanente reste un signal fort.
      porteeForte: z.number().int().positive(),
    }),
    analyse: z.object({
      effort: z.enum(["low", "medium", "high", "xhigh", "max"]),
      maxPubsParExecution: z.number().int().positive(),
    }),
    rapport: z.object({
      lignesParAnnonceur: z.number().int().positive(),
      angleValideAnnonceurs: z.number().int().positive(),
    }),
    video: z.object({
      active: z.boolean(),
      python: z.string().min(1),
      hookSecondes: z.number().positive(),
      hookImagesParSeconde: z.number().positive(),
      hookResolution: z.number().int().positive(),
      planResolution: z.number().int().positive(),
      planImagesMax: z.number().int().positive(),
      tailleMaxMo: z.number().positive(),
      // Police pour l'horodatage des planches contact (ffmpeg drawtext).
      police: z.string().min(1),
    }),
    couts: z.object({
      plafondUsdParExecution: z.number().positive(),
      apify: z.object({ economique: PrixActor, officiel: PrixActor }),
      // Transcription Whisper, par heure d'audio : Groq (secours, sert aux plafonds) et OpenRouter (en service).
      groqUsdParHeure: z.number().min(0),
      openrouterSttUsdParHeure: z.number().min(0),
      // Coûts moyens mesurés par analyse (Claude + Groq) quand le modèle passe par un canal payant, pour le dry-run ;
      // `transcription` : Whisper seul, pour une vidéo d'une minute.
      estimationsUsd: z.object({
        video: z.number().positive(),
        image: z.number().positive(),
        texte: z.number().positive(),
        triParMessage: z.number().positive(),
        videoTiktok: z.number().positive(),
        carrouselTiktok: z.number().positive(),
        commentairesParVideo: z.number().positive(),
        transcription: z.number().positive(),
      }),
      apifyTiktok: z.object({
        // filtreDate : supplément par résultat quand la demande borne la date de publication.
        clockworks: z.object({ parVideo: z.number().positive(), parRun: z.number().min(0), filtreDate: z.number().min(0) }),
        photos: z.object({ parResultat: z.number().positive(), parRun: z.number().min(0) }),
        apidojo: z.object({ parVideo: z.number().positive(), parRun: z.number().min(0) }),
        commentaire: z.number().positive(),
        commentaireSecours: z.number().positive(),
        telechargement: z.number().positive(),
      }),
    }),
    tiktok: z.object({
      pays: Pays,
      hashtags: z.array(z.string().regex(/^[^#\s]+$/, "hashtag sans # ni espace")),
      motsCles: z.array(z.string().min(1)),
      // Comptes à suivre : identifiants TikTok sans @.
      comptes: z.array(z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace")),
      videosParHashtag: z.number().int().positive(),
      videosParMotCle: z.number().int().positive(),
      // Mots-clés actifs les plus productifs, avec leur propre volume (remplace videosParMotCle).
      videosParMotCleSpecifique: z.record(z.string(), z.number().int().positive()).default({}),
      sondeVideos: z.number().int().positive(),
      videosParCompte: z.number().int().positive(),
      fenetreJours: z.number().int().positive(),
      budgetSondeUsd: z.number().positive(),
      surperformance: z.object({
        vuesParAbonne: z.number().positive(),
        petitCompteAbonnes: z.number().int().positive(),
        vuesPetitCompte: z.number().int().positive(),
        ratioLikesGagnant: z.number().positive(),
        ratioLikesEcarte: z.number().positive(),
        multiplicateurMediane: z.number().positive(),
        videosMediane: z.number().int().positive(),
        cacheMedianeJours: z.number().int().positive(),
        medianesMaxParExecution: z.number().int().min(0),
      }),
      gagnantesMax: z.number().int().positive(),
      commentairesParVideo: z.number().int().positive(),
      chronologieImagesMax: z.number().int().positive(),
      plancheImages: z.number().int().min(4).max(20),
    }),
  })
  .superRefine((c, ctx) => {
    if (!c.langues[c.tiktok.pays]) ctx.addIssue({ code: "custom", path: ["langues"], message: `langue manquante pour ${c.tiktok.pays}` });
    for (const pays of c.pays) {
      if (!c.langues[pays]) ctx.addIssue({ code: "custom", path: ["langues"], message: `langue manquante pour ${pays}` });
      if (!c.collecte.pubsParAnnonceur[pays]) {
        ctx.addIssue({ code: "custom", path: ["collecte", "pubsParAnnonceur"], message: `limite manquante pour ${pays}` });
      }
    }
  });

export const PAYS_UE = new Set(
  "AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK".split(" "),
);

/** Config de veille du compte : config.json fusionné avec la veille du compte, puis validé. */
export function lireConfig(racine, compte = PROJET_DEFAUT) {
  const brut = fusionnerConfig(JSON.parse(readFileSync(join(racine, "config.json"), "utf8")), lireVeilleCompte(compte));
  const resultat = Config.safeParse(brut);
  if (!resultat.success) {
    const details = resultat.error.issues
      .map((i) => `  - ${i.path.join(".")} : ${i.message}`)
      .join("\n");
    throw new Error(`config.json ou veille.yaml de ${compte} invalide :\n${details}`);
  }
  return resultat.data;
}

/**
 * Charge les clés dans process.env, sans écraser une variable déjà définie.
 * Deux fichiers, du plus prioritaire au moins prioritaire : le `.env` local de la veille
 * (surcharges propres au projet), puis `.env (racine du studio)` (clés partagées avec le studio).
 * process.loadEnvFile n'écrase jamais une variable déjà posée, donc une variable de
 * l'environnement (ex. tâche planifiée) prime sur les deux, et le local prime sur le partagé.
 */
export function chargerEnv(racine) {
  const local = join(racine, ".env");
  const partage = ENV_PARTAGE;
  for (const chemin of [local, partage]) {
    if (existsSync(chemin)) process.loadEnvFile(chemin);
  }
  const lire = (nom) => process.env[nom]?.trim() || null;
  return {
    anthropic: lire("ANTHROPIC_API_KEY"),
    apify: lire("APIFY_TOKEN"),
    groq: lire("GROQ_API_KEY"),
    meta: lire("META_ACCESS_TOKEN"),
  };
}
