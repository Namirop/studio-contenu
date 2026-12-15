// moteur/lib/marques.mjs
// Pages d'une même marque dans les pubs Meta : une marque peut diffuser depuis plusieurs pages, et passer alors le
// plafond de lignes par annonceur ou compter plusieurs fois comme « acteur distinct » (lib/rapport.mjs). Deux pages sont
// de la même marque si :
//   - elles ont le même identifiant ou exactement le même nom ;
//   - ou leurs noms commencent par le même mot propre ET elles diffusent un même texte ou une même création.
// Un nom proche seul ne suffit pas (« The Rundown », « The Nation ») ; un texte partagé seul non plus : des affiliés et des
// personnes différentes republient le même. Dans le doute, les pages restent séparées. Pur.

import { normaliserTexte } from "./pubs.mjs";

/** Mots qui ouvrent un nom de page sans désigner une marque. */
const MOTS_COURANTS = new Set(["le", "la", "les", "l", "un", "une", "des", "mon", "ma", "the", "a", "an", "my", "app", "apps", "ai", "ia", "learn", "apprendre"]);
/** En dessous, un texte identique (« Essayez gratuitement ») ne rapproche pas deux pages. */
const TEXTE_MIN = 40;

const mots = (nom) => normaliserTexte(nom).split(" ").filter(Boolean);

/** Premier mot propre d'un nom de page, ou null si le nom n'a que des mots courants. */
export const motDeMarque = (nom) => mots(nom).find((m) => !MOTS_COURANTS.has(m)) ?? null;

/**
 * Marques des pages de `contenus` (pubs au format commun) : Map pageId → nom de la marque. Une page seule garde son nom ;
 * des pages regroupées prennent le mot qu'elles partagent, tel que la première l'écrit.
 */
export function marquesDesPages(contenus) {
  const pages = [...Map.groupBy(contenus.filter((c) => c.pageId), (c) => c.pageId)].map(([pageId, pubs]) => ({
    pageId, nom: pubs[0].annonceur, mot: motDeMarque(pubs[0].annonceur),
    signes: new Set(pubs.flatMap((p) => [p.creation, normaliserTexte(p.texte)].filter((s, i) => s && (i === 0 || s.length >= TEXTE_MIN)))),
  }));
  const parent = pages.map((_, i) => i);
  const racine = (i) => (parent[i] === i ? i : (parent[i] = racine(parent[i])));
  pages.forEach((a, i) => pages.slice(0, i).forEach((b, j) => {
    const memeNom = normaliserTexte(a.nom) !== "" && normaliserTexte(a.nom) === normaliserTexte(b.nom);
    if (memeNom || (a.mot && a.mot === b.mot && !a.signes.isDisjointFrom(b.signes))) parent[racine(i)] = racine(j);
  }));
  const marques = new Map();
  for (const groupe of Map.groupBy(pages, (_, i) => racine(i)).values()) {
    const memesNoms = new Set(groupe.map((p) => normaliserTexte(p.nom))).size === 1;
    const ecrit = groupe[0].nom.split(/[^\p{L}\p{N}]+/u).find((m) => normaliserTexte(m) === groupe[0].mot);
    for (const p of groupe) marques.set(p.pageId, memesNoms ? groupe[0].nom : ecrit ?? groupe[0].nom);
  }
  return marques;
}

/** Qui parle dans une ligne de rapport : la marque quand elle est connue, sinon l'annonceur ou le créateur. */
export const acteurDe = (ligne) => ligne.marque ?? ligne.annonceur;
