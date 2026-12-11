// moteur/lib/releves-contenus.mjs
// Relevés dans le temps des contenus de tiers (PLAN-2026-12, tâche 2.3) : chaque collecte AJOUTE une observation
// par contenu, jamais n'écrase. Fichier JSON Lines en ajout seul, donnees/brut/tiktok/releves.jsonl (hors git) :
// une ligne = un contenu à un instant. Les compteurs d'un contenu se lisent donc comme une série, ce qui permet
// de confirmer ou déclasser un contenu « en train de percer » (re-relevés à J+2 et J+7, lib/vus.mjs).
// Les relevés de NOS posts ne passent pas ici : ils vivent dans le registre du compte (stats/registre.mjs).

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { BRUT_TIKTOK } from "./chemins.mjs";

export const FICHIER_RELEVES = join(BRUT_TIKTOK, "releves.jsonl");

/**
 * Observation d'un contenu au format commun (lib/sources/tiktok.mjs, depuisTiktok) à l'instant `le` (ISO).
 * `texteCouverture` vient d'une lecture de la couverture quand il y en a une (carrousels) ; null sinon.
 * `origine` dit quelle collecte l'a produite (clé de recherche, « base », « rereleve »).
 */
export function observationDepuisContenu(c, { le, origine, texteCouverture = null }) {
  const m = c.metriques ?? {};
  return {
    plateforme: "tiktok",
    id: String(c.id),
    createur: (c.annonceur ?? "").replace(/^@/, ""),
    le,
    publie_le: c.debut ?? null,
    format: c.format ?? null,
    vues: m.vues ?? 0,
    likes: m.likes ?? 0,
    partages: m.partages ?? 0,
    enregistrements: m.enregistrements ?? 0,
    commentaires: m.commentaires ?? 0,
    abonnes: m.abonnes ?? null,
    slides: c.format === "carrousel" ? c.slides ?? null : null,
    texte_couverture: texteCouverture,
    hashtags: c.hashtags ?? [],
    duree_s: m.duree ?? null,
    origine,
  };
}

const cle = (o) => `${o.plateforme}|${o.id}|${o.le}`;

/**
 * Observations nouvelles parmi `observations`, face à celles déjà connues (même contenu au même instant :
 * une seule ligne). Pur.
 */
export function nouvelles(observations, connues) {
  const vues = new Set(connues.map(cle));
  const out = [];
  for (const o of observations) {
    if (vues.has(cle(o))) continue;
    vues.add(cle(o));
    out.push(o);
  }
  return out;
}

/** Toutes les observations du fichier (vide s'il n'existe pas). Une ligne illisible est une erreur, pas un trou. */
export function lireReleves(fichier = FICHIER_RELEVES) {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, "utf8").split(/\r?\n/).filter(Boolean).map((l, i) => {
    try { return JSON.parse(l); } catch { throw new Error(`${fichier}, ligne ${i + 1} illisible`); }
  });
}

/** Ajoute les observations nouvelles en fin de fichier, en un seul appel ; rend le nombre ajouté. */
export function ajouterReleves(observations, fichier = FICHIER_RELEVES) {
  const aAjouter = nouvelles(observations, lireReleves(fichier));
  if (!aAjouter.length) return 0;
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, aAjouter.map((o) => JSON.stringify(o)).join("\n") + "\n");
  return aAjouter.length;
}

/** Série d'un contenu, du plus ancien relevé au plus récent. Pur. */
export function serie(observations, id) {
  return observations.filter((o) => o.id === String(id)).sort((a, b) => Date.parse(a.le) - Date.parse(b.le));
}

/** Dernier relevé de chaque contenu : Map id → observation. Pur. */
export function derniersReleves(observations) {
  const m = new Map();
  for (const o of observations) if (!m.has(o.id) || Date.parse(o.le) > Date.parse(m.get(o.id).le)) m.set(o.id, o);
  return m;
}
