// carrousels/openverse.mjs
// Recherche de photos sur Openverse (api.openverse.org), sans clé. Conditions d'usage lues le 12/12/2026
// (docs.openverse.org/terms_of_service.html) : respecter les limites annoncées dans les en-têtes (100 requêtes
// par minute, 1 000 par jour sans clé), ne pas aspirer le catalogue, vérifier soi-même la licence de chaque
// image. On ne demande donc que le domaine public et CC0 (usage commercial, sans crédit obligatoire) ; le lien
// vers la page d'origine reste dans credits.txt. Une seule collection, StockSnap (vraies photos, toutes en CC0) :
// les CC0 de Flickr sont pleines d'images générées par IA, interdites sur les carrousels.

import { USER_AGENT } from "./commons.mjs";

const LICENCES = ["cc0", "pdm"];
const SOURCE = "stocksnap";
const LARGEUR_MIN = 900;
const ATTENTE_MAX = 5 * 60_000; // attente cumulée au-delà de laquelle on rend le 429 tel quel

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let file = Promise.resolve();

/**
 * Toutes les requêtes Openverse passent ici, une par une. HTTP 429 : on attend le délai de `Retry-After` (60 s s'il
 * manque) et on réessaie, tant que l'attente cumulée reste sous 5 minutes ; au-delà (quota du jour épuisé, par
 * exemple), on rend la réponse telle quelle. `appel` et `pause` : pour les tests.
 */
export function requeteOpenverse(url, { appel = fetch, pause = attendre } = {}) {
  const tour = file.then(async () => {
    for (let attente = 0; ; ) {
      const r = await appel(url, { headers: { "User-Agent": USER_AGENT } });
      if (r.status !== 429) return r;
      const delai = 1000 * (Number(r.headers.get("retry-after")) || 60);
      if (attente + delai > ATTENTE_MAX) return r;
      if (!attente) console.warn(`  Openverse limite les requêtes : j'attends ${Math.round(delai / 1000)} s…`);
      attente += delai;
      await pause(delai);
    }
  });
  file = tour.catch(() => {});
  return tour;
}

/** Normalise un résultat Openverse dans la forme commune de images.mjs, ou null (licence, taille, source). */
export function versCandidateOpenverse(r, requete) {
  if (!LICENCES.includes(r.license) || r.mature || r.source !== SOURCE) return null;
  if ((r.width || 0) < LARGEUR_MIN || !r.url || !r.foreign_landing_url) return null;
  return {
    id: `openverse:${r.id}`,
    source: "openverse",
    requete,
    apercu: r.thumbnail || r.url,
    rendu: r.url,
    largeur: r.width,
    hauteur: r.height,
    auteur: r.creator || r.source,
    lienAuteur: r.creator_url || "",
    lienPhoto: r.foreign_landing_url,
    telechargement: null,
    alt: `${r.title || ""} (${r.source})`,
    licence: r.license === "cc0" ? "CC0" : "Public domain",
  };
}

/** Recherche Openverse pour une requête (20 résultats au plus, plafond sans clé). */
export async function openverse(requete, { perPage = 20 } = {}) {
  const url = new URL("https://api.openverse.org/v1/images/");
  for (const [k, v] of Object.entries({ q: requete, license: LICENCES.join(","), source: SOURCE, category: "photograph", page_size: String(Math.min(perPage, 20)) })) url.searchParams.set(k, v);
  const r = await requeteOpenverse(url);
  if (!r.ok) throw new Error(`Openverse : HTTP ${r.status} ${r.statusText}`);
  return ((await r.json()).results || []).map((x) => versCandidateOpenverse(x, requete)).filter(Boolean);
}
