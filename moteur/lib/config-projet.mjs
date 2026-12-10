// moteur/lib/config-projet.mjs
// Config du moteur, propre à chaque projet (comptes/<nom>/banc/config.json), et clés dédiées (partagées). Réutilise chargerEnv de la veille (mêmes
// fichiers .env, même précédence), mais lit sa propre clé modèle : MOTEUR_OPENROUTER_API_KEY.
// Tous les modèles du banc passent par OpenRouter ; jamais de repli sur une clé de l'app.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { chargerEnv } from "./config-veille.mjs";

// Identifiant de compte TikTok, sans @ ni espace.
const compte = z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace");

const Config = z.object({
  // Ordre de priorité des clés Apify (multi-comptes) : noms de variables d'environnement.
  // `apidojoActif: false` force le secours clockworks direct pour les vidéos (apidojo gratuit ne
  // résout plus l'URL au-delà de quelques vidéos par compte — mesuré le 30/09). Absent = actif.
  apify: z.object({ ordreCles: z.array(z.string().min(1)).min(1), apidojoActif: z.boolean().optional() }),
  niche: z.object({
    nom: z.string().min(1),
    langue: z.string().regex(/^[a-z]{2}$/),
    pays: z.string().regex(/^[A-Z]{2}$/),
    // Sert à juger dans_niche / sous_niche (T1) et à remplir la grille or.
    description: z.string().min(1),
    // Taxonomie des sous-niches (fiche §4.1). Le `type` porte la sémantique du filtre §4.2 :
    //   coeur/niche = comptent « dans la niche » ; adjacent = proche mais hors du numérateur ;
    //   hors = hors niche ; indetermine = exclu du pourcentage (num. et dénom.).
    categories: z
      .record(
        z.string().min(1),
        z.object({
          type: z.enum(["coeur", "niche", "adjacent", "hors", "indetermine"]),
          desc: z.string().min(1),
        }),
      )
      .refine((c) => "indetermine" in c, "une catégorie 'indetermine' est requise"),
  }),
  // Décisions d'analyse figées à l'Arrêt A (consommées par les tâches T1–T4 à l'émission).
  analyse: z.object({
    t3: z.object({
      imagesParSeconde: z.number().positive(),
      imagesMax: z.number().int().positive(),
      geminiHautDeGamme: z.string().min(1),
    }),
    geminiFlash: z.object({
      palier: z.string().min(1),
      entreeUsdParMTok: z.number().positive(),
      sortieUsdParMTok: z.number().positive(),
    }),
  }),
  plafonds: z.object({
    // Plafond dur du banc, tout compris (Apify + Groq + modèles), sur toute la phase.
    plafondBancUsd: z.number().positive(),
    usdParExecution: z.number().positive(),
    usdParJour: z.number().positive(),
  }),
  disjoncteur: z.object({
    // Arrêt si le coût réel d'une étape dépasse son estimation de plus de ce ratio (0.5 = +50 %).
    seuilDepassement: z.number().positive(),
    // Arrêt quand une même requête atteint ce nombre d'échecs.
    echecsMax: z.number().int().positive(),
  }),
  // Comptes TikTok suivis (identifiants sans @). Rien de propre à la niche n'est en dur dans le code.
  comptes: z.array(z.string().regex(/^[^@\s]+$/, "compte sans @ ni espace")).min(1),
  // Paramètres de collecte du jeu (banc). Le plafond Apify borne la dépense de l'Arrêt A.
  collecte: z.object({
    plafondApifyUsd: z.number().positive(),
    contenusParPrincipal: z.number().int().positive(),
    principaux: z.array(z.string().regex(/^[^@\s]+$/)).length(2),
    autreCreateur: z.string().regex(/^[^@\s]+$/),
    contenusAutre: z.number().int().positive(),
    videosRomain: z.array(z.string().url()).min(1),
  }),
  // Composition du jeu figé (§5.2 de la fiche).
  jeu: z.object({
    tailleTotale: z.number().int().positive(),
    parPrincipal: z.number().int().positive(),
    reussitesParPrincipal: z.number().int().positive(),
    flopsParPrincipal: z.number().int().positive(),
    autres: z.number().int().positive(),
    flopAgeMinJours: z.number().int().min(0),
  }),
  // Paramètres propres au pilote (Phase 1, fiche §4). Le banc (Phase 0) ne les lit pas.
  pilote: z.object({
    createur1: compte,
    candidatsCreateur2: z.array(compte).min(1),
    // Créateurs retenus pour la suite (collecte, niveaux, calcul), dans l'ordre de priorité de
    // collecte (les derniers sont reportés si le quota Apify manque avant le renouvellement).
    createurs: z.array(compte).min(1),
    // Comptes collectés mais RETIRÉS du calcul/grille/rapport (ex. pré-filtre légendes trop
    // optimiste : part dans la niche au niveau 1 trop faible). Les données restent, ils ne comptent pas.
    comptesExclus: z.array(compte).default([]),
    contenusParCreateur: z.number().int().positive(),
    metadataParCompte: z.number().int().positive(),
    filtre: z.object({
      // Fiche §4.2 : retenu ≥ seuilRetenu, écarté < seuilAregarder, entre les deux « à regarder ».
      seuilRetenu: z.number().min(0).max(1),
      seuilAregarder: z.number().min(0).max(1),
      // Au-delà de cette part d'indéterminés, deuxième regard puis « à regarder ».
      indetermineMax: z.number().min(0).max(1),
    }),
    medianeGlissanteN: z.number().int().positive(),
    flopAgeMinJours: z.number().int().min(0),
    contrastesPct: z.number().positive().max(0.5),
    plafondApifyFiltreUsd: z.number().positive(),
    // Grille passe 1 : modèle épinglé (fiche §6, Sonnet 5.5) via OpenRouter.
    grille: z.object({
      modele: z.string().min(1),
      // Version de la grille produite (fichiers grille-<version>.json/.md). v1 = pilote 3 créateurs.
      version: z.string().default("v1"),
      // Passe 1 sur un ÉCHANTILLON ÉQUILIBRÉ : au plus N contenus dans la niche par créateur retenu
      // (toutes sous-niches couvertes, entrée bornée pour Sonnet). 0 = pas d'échantillonnage (tout).
      parCreateurMax: z.number().int().min(0).default(0),
    }),
    // Passe 2 : monoModele = gemini-flash seul (déjà retenu, pas de duel Luna ni d'arbitrage Sonnet) ;
    // limiteMinutes = arrêt propre en fin de lot au-delà (reprise via le cache). 0 = pas de limite.
    passe2: z.object({ monoModele: z.boolean().default(false), limiteMinutes: z.number().min(0).default(0) }).default({}),
    // Phase 4 (générateur de scripts) : débit de parole (mots/s) pour la longueur cible — constante à
    // recalibrer plus tard sur les posts de Romain ; plafond dur de coût par lot.
    generateur: z.object({ motsParSeconde: z.number().positive().default(2.6), plafondUsdParLot: z.number().positive().default(0.5), estimationUsdParScript: z.number().positive().default(0.09) }).default({}),
  }),
});

/** Lit et valide `<dossier>/config.json` (dossier du projet : comptes/<nom>/banc/). */
// Projet « format » (ex. projets/lapiedetective) : un FORMAT définit le périmètre, pas une niche (pas de
// filtre de niche ni de banc Phase 0). Pipeline : moteur/lib/format.mjs. `pilote` réutilise les
// fonctions de Kairn (chargerPiloteCompte, enrichir…) : `pilote.createurs` = `comptes` (injecté).
const ConfigFormat = z.object({
  type: z.literal("format"),
  // Clés Apify DU PROJET, sans repli sur APIFY_TOKEN (la clé de la veille Kairn).
  apify: z.object({ ordreCles: z.array(z.string().min(1)).min(1) }),
  niche: z.object({ nom: z.string().min(1), langue: z.string().regex(/^[a-z]{2}$/), pays: z.string().regex(/^[A-Z]{2}$/), description: z.string().min(1) }),
  comptes: z.array(compte).min(1),
  // Plafonds durs sur TOUT le projet, par famille : Apify, et OpenRouter (modèles + transcription).
  plafonds: z.object({ apifyUsd: z.number().positive(), openrouterUsd: z.number().positive() }),
  disjoncteur: z.object({ seuilDepassement: z.number().positive(), echecsMax: z.number().int().positive() }),
  collecte: z.object({
    contenusParCompte: z.number().int().positive(),
    seuilHistoriqueComplet: z.number().int().positive(),
    // Métadonnées seules des N premières vidéos des comptes à historique long (0 = non collecté).
    premieresVideos: z.number().int().min(0),
  }),
  pilote: z.object({
    comptesExclus: z.array(compte).default([]),
    medianeGlissanteN: z.number().int().positive(),
    flopAgeMinJours: z.number().int().min(0),
    contrastesPct: z.number().positive().max(0.5),
    niveau1Concurrence: z.number().int().positive().default(5),
  }),
  format: z.object({
    seuilTropPeu: z.number().int().positive(),
    blocMin: z.number().int().positive(),
    daPersistanceMin: z.number().int().positive(),
    imagesNiveau1: z.number().int().positive(),
    variantesMin: z.number().int().positive(),
    // Modèle des versions de DA (planche contact → points de rupture), voir moteur/lib/format.mjs.
    daModele: z.string().min(1).default("anthropic/claude-sonnet-5.5"),
    // Trajectoires (§7.4) : décollage = vues ≥ ratio × médiane des voisines ; démarrage rapide = parmi les N premières.
    decollageRatio: z.number().positive().default(3),
    decollageVoisins: z.number().int().positive().default(3),
    demarrageRapideRang: z.number().int().positive().default(5),
  }),
  grille: z.object({ modele: z.string().min(1), version: z.string().min(1), cible: z.number().int().positive() }),
  // Coûts unitaires moyens pour le dry-run (mesurés sur Kairn), en USD.
  estimations: z.object({
    niveau1ParContenu: z.number().positive(),
    daParCompte: z.number().positive(),
    grille: z.number().positive(),
    transcriptionParSeconde: z.number().positive(),
    dureeMoyenneS: z.number().positive(),
  }),
});

export function lireConfig(dossier) {
  const chemin = join(dossier, "config.json");
  const brut = JSON.parse(readFileSync(chemin, "utf8"));
  if (brut.type === "format") {
    const r = ConfigFormat.safeParse(brut);
    if (!r.success) throw new Error(`${chemin} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
    return { ...r.data, pilote: { ...r.data.pilote, createurs: r.data.comptes } };
  }
  const resultat = Config.safeParse(brut);
  if (!resultat.success) {
    const details = resultat.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`${chemin} invalide :\n${details}`);
  }
  return resultat.data;
}

// Nom de la variable d'environnement pour chaque clé du banc (pour les messages d'erreur).
const ENV = { openrouter: "MOTEUR_OPENROUTER_API_KEY", gemini: "MOTEUR_GEMINI_API_KEY" };

/**
 * Charge les clés utiles au banc. `chargerEnv` (partagé avec la veille) lit veille/.env puis
 * .env (racine du studio) sans écraser une variable déjà posée ; on lui passe la racine de la veille
 * (parent de moteur/) pour viser les bons fichiers. Apify et Groq sont partagés ; la seule clé
 * propre au moteur est MOTEUR_OPENROUTER_API_KEY (Gemini seulement si OpenRouter ne sert pas la
 * vidéo native). Le socle tourne sans aucune clé modèle : elles ne sont exigées qu'à l'émission.
 */
export function chargerCles(racineVeille) {
  const partagees = chargerEnv(racineVeille);
  const lire = (nom) => process.env[nom]?.trim() || null;
  return {
    apify: partagees.apify,
    groq: partagees.groq,
    openrouter: lire(ENV.openrouter),
    gemini: lire(ENV.gemini),
  };
}

/** Exige une clé au premier appel payant ; message clair et arrêt si elle manque. */
export function exigerCle(cles, nom) {
  const valeur = cles[nom];
  if (!valeur) {
    const env = ENV[nom] ?? nom;
    throw new Error(
      `Clé ${env} absente. Ajoute-la dans .env (racine du studio) (clé OpenRouter dédiée, ` +
        `limite de crédit 5 $). Aucun repli sur une clé de l'app.`,
    );
  }
  return valeur;
}
