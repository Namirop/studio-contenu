// carrousels/recherches.mjs
// Cache disque des recherches d'images (une requête déjà faite ne consomme plus de quota) et attente du quota
// horaire d'Unsplash : 50 requêtes par heure en mode démo, recherches et déclarations de téléchargement comprises.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { CACHE_IMAGES } from "../lib/chemins.mjs";

/** Fichier de cache d'une recherche : <dossier>/<source>/<requête>-<empreinte>.json. */
export function cheminRecherche(source, requete, params = {}, dossier = CACHE_IMAGES) {
  const nom = requete.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  const empreinte = createHash("sha1").update(JSON.stringify([requete, params])).digest("hex").slice(0, 8);
  return join(dossier, source, `${nom}-${empreinte}.json`);
}

/**
 * Rend la recherche en cache, sinon la fait et l'enregistre. Un échec ou un résultat vide n'est pas gardé.
 * `dureeMax` (ms) : au-delà, la recherche est refaite (Pixabay : ses URL d'images expirent après 24 h).
 */
export async function avecCache(source, requete, params, chercher, dossier = CACHE_IMAGES, dureeMax = Infinity) {
  const f = cheminRecherche(source, requete, params, dossier);
  if (existsSync(f) && Date.now() - statSync(f).mtimeMs < dureeMax) return JSON.parse(readFileSync(f, "utf8"));
  const resultats = await chercher();
  if (resultats.length) {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, JSON.stringify(resultats));
  }
  return resultats;
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Requête vers api.unsplash.com qui attend quand le quota de l'heure est épuisé (HTTP 403 « Rate Limit Exceeded »
 * ou 429) : un essai toutes les 5 minutes, pendant 70 minutes au plus. `pause` et `appel` : pour les tests.
 */
export async function requeteUnsplash(url, cle, { pause = attendre, appel = fetch, essais = 15 } = {}) {
  for (let i = 1; ; i++) {
    const r = await appel(url, { headers: { Authorization: `Client-ID ${cle}`, "Accept-Version": "v1" } });
    if (r.status !== 429 && !(r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0")) return r;
    if (i >= essais) return r;
    if (i === 1) console.warn("  quota Unsplash de l'heure épuisé : j'attends qu'il revienne…");
    await pause(5 * 60_000);
  }
}

const FILE = (dossier) => join(dossier, "unsplash-a-declarer.json");
const lireFile = (dossier) => (existsSync(FILE(dossier)) ? JSON.parse(readFileSync(FILE(dossier), "utf8")) : []);
const ecrireFile = (urls, dossier) => { mkdirSync(dossier, { recursive: true }); writeFileSync(FILE(dossier), JSON.stringify(urls, null, 1)); };

/** Note une photo Unsplash retenue : son téléchargement reste à déclarer (download_location). */
export const aDeclarer = (url, dossier = CACHE_IMAGES) => ecrireFile([...new Set([...lireFile(dossier), url])], dossier);

/**
 * Déclare à Unsplash les téléchargements en file (obligation de leurs règles d'API, qui permettent de le faire en
 * différé). Sans `attendre`, s'arrête au quota épuisé et laisse le reste en file. Rend { faits, reste }.
 */
export async function declarerTelechargements(cle, { attendre = false, dossier = CACHE_IMAGES, ...o } = {}) {
  let faits = 0;
  for (const url of lireFile(dossier)) {
    const r = await requeteUnsplash(url, cle, { ...o, essais: attendre ? 15 : 1 });
    if (!r.ok) { if (r.status === 403 || r.status === 429) break; console.warn(`  ! déclaration Unsplash : HTTP ${r.status}, photo retirée de la file`); }
    ecrireFile(lireFile(dossier).filter((u) => u !== url), dossier);
    faits++;
  }
  return { faits, reste: lireFile(dossier).length };
}
