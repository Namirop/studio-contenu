// moteur/lib/vus.mjs
// Collecte incrémentale (PLAN-2026-12, tâche 2.4) : registre des contenus et des comptes déjà vus,
// donnees/brut/tiktok/vus.json (hors git). Il décide :
//   - combien de contenus relever chez un compte : 30 à la première collecte (la base v3 du créateur en demande
//     30, docs/regles/gagnants.md), 10 ensuite (les plus récents) ;
//   - quels contenus analyser : un contenu déjà analysé ne l'est jamais une seconde fois ;
//   - quels contenus re-relever par URL, à J+2 et J+7 de leur première vue, tant qu'ils sont « à surveiller »
//     (en train de percer).
// Les fonctions de décision sont pures ; lireVus et ecrireVus seuls touchent au disque.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { BRUT_TIKTOK } from "./chemins.mjs";

export const FICHIER_VUS = join(BRUT_TIKTOK, "vus.json");
export const COLLECTE = Object.freeze({ premiere: 30, suivantes: 10 });
export const RERELEVES_JOURS = Object.freeze([2, 7]);
/** Une échéance se juge au jour : sans cette marge, un passage parti une minute plus tôt que l'autre jour la manque. */
export const TOLERANCE_MS = 12 * 3_600_000;
const JOUR = 86_400_000;

export const registreVide = () => ({ comptes: {}, contenus: {} });

/** Contenus à demander pour un compte : la première collecte construit sa base, les suivantes la tiennent à jour. */
export function nombreACollecter(compte, registre, collecte = COLLECTE) {
  return registre.comptes[compte]?.premiere_collecte ? collecte.suivantes : collecte.premiere;
}

/**
 * Registre après une collecte : comptes collectés (date de première et de dernière collecte), contenus vus
 * (première vue gardée, dernière vue mise à jour). `contenus` au format commun ; `comptesCollectes` = les comptes
 * dont on a relevé le profil (une recherche par mot-clé ne compte pas comme collecte du compte). Pur.
 */
export function enregistrerCollecte(registre, { contenus, comptesCollectes = [], le }) {
  const out = { comptes: { ...registre.comptes }, contenus: { ...registre.contenus } };
  for (const compte of comptesCollectes) {
    const avant = out.comptes[compte];
    out.comptes[compte] = { premiere_collecte: avant?.premiere_collecte ?? le, derniere_collecte: le };
  }
  for (const c of contenus) {
    const id = String(c.id);
    const avant = out.contenus[id];
    out.contenus[id] = {
      createur: (c.annonceur ?? "").replace(/^@/, ""),
      url: c.lien ?? avant?.url ?? null,
      premiere_vue: avant?.premiere_vue ?? le,
      derniere_vue: le,
      analyse_le: avant?.analyse_le ?? null,
      surveiller: avant?.surveiller ?? false,
    };
  }
  return out;
}

/** Contenus jamais analysés, dans l'ordre reçu. Pur. */
export function aAnalyser(contenus, registre) {
  return contenus.filter((c) => !registre.contenus[String(c.id)]?.analyse_le);
}

/** Registre où `ids` sont marqués analysés à `le`. Pur. */
export function marquerAnalyses(registre, ids, le) {
  const contenus = { ...registre.contenus };
  for (const id of ids.map(String)) if (contenus[id]) contenus[id] = { ...contenus[id], analyse_le: contenus[id].analyse_le ?? le };
  return { ...registre, contenus };
}

/** Registre où `ids` entrent (true) ou sortent (false) de la surveillance par re-relevé. Pur. */
export function surveiller(registre, ids, valeur = true) {
  const contenus = { ...registre.contenus };
  for (const id of ids.map(String)) if (contenus[id]) contenus[id] = { ...contenus[id], surveiller: valeur };
  return { ...registre, contenus };
}

/**
 * Re-relevés dus à `maintenant` : pour chaque contenu surveillé, l'échéance J+k (k dans `jours`) la plus tardive
 * déjà atteinte, si aucun relevé n'a eu lieu depuis cette échéance. `derniers` : Map id → dernier relevé
 * (lib/releves-contenus.mjs, derniersReleves). Rend [{ id, url, echeance: k }]. Pur.
 */
export function rerelevesDus(registre, derniers, maintenant, jours = RERELEVES_JOURS) {
  const t = maintenant.getTime();
  const dus = [];
  for (const [id, c] of Object.entries(registre.contenus)) {
    if (!c.surveiller || !c.url) continue;
    const depart = Date.parse(c.premiere_vue);
    const atteintes = jours.filter((k) => depart + k * JOUR - TOLERANCE_MS <= t);
    if (!atteintes.length) continue;
    const k = Math.max(...atteintes);
    const dernier = derniers.get(id);
    if (dernier && Date.parse(dernier.le) >= depart + k * JOUR - TOLERANCE_MS) continue;
    dus.push({ id, url: c.url, echeance: k });
  }
  return dus;
}

export function lireVus(fichier = FICHIER_VUS) {
  if (!existsSync(fichier)) return registreVide();
  const r = JSON.parse(readFileSync(fichier, "utf8"));
  return { comptes: r.comptes ?? {}, contenus: r.contenus ?? {} };
}

/** Écriture atomique : un fichier temporaire renommé, pour qu'un arrêt en cours d'écriture ne casse pas le registre. */
export function ecrireVus(registre, fichier = FICHIER_VUS) {
  mkdirSync(dirname(fichier), { recursive: true });
  const tmp = `${fichier}.tmp`;
  writeFileSync(tmp, JSON.stringify(registre, null, 1));
  renameSync(tmp, fichier);
}
