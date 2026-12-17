// carrousels/flickr.mjs
// Recherche de photos sur Flickr (flickr.photos.search), clé FLICKR_API_KEY. Seules les licences d'usage commercial
// sans clause ND ni SA sont demandées, puis relues sur chaque photo. Identifiants lus le 17/12/2026 dans l'exemple de
// réponse de flickr.photos.licenses.getInfo (flickr.com/services/api/flickr.photos.licenses.getInfo.html) :
//   4 = CC BY 2.0, 11 = CC BY 4.0 (crédit dans la légende), 9 = Public Domain Dedication (CC0),
//   10 = Public Domain Mark, 7 = No known copyright restrictions (Flickr Commons), 8 = United States Government Work.
// Écartés : 0 (tous droits réservés), 1-3 et 14-16 (NC), 5 et 12 (SA), 6 et 13 (ND).
// Les photos libres de Flickr comptent beaucoup d'images générées par IA : titre, tags et description qui l'évoquent
// sont écartés (même filtre que Pixabay).

import { USER_AGENT } from "./commons.mjs";
import { evoqueIA } from "./pixabay.mjs";

export const LICENCES_FLICKR = {
  4: "CC BY 2.0",
  11: "CC BY 4.0",
  9: "CC0",
  10: "Public domain",
  7: "No known copyright restrictions",
  8: "United States Government Work",
};
const LARGEUR_MIN = 800;
// Du plus grand au plus petit : k = 2048, h = 1600, l = 1024, c = 800 px de grand côté.
const TAILLES = ["k", "h", "l", "c"];

const sansHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

/** Normalise une photo Flickr dans la forme commune de images.mjs, ou null (licence, IA, pas de grande taille). */
export function versCandidateFlickr(photo, requete) {
  const licence = LICENCES_FLICKR[photo.license];
  const taille = TAILLES.find((t) => photo[`url_${t}`]);
  if (!licence || !taille) return null;
  const description = sansHtml(photo.description?._content);
  if (evoqueIA(`${photo.title || ""} ${photo.tags || ""} ${description}`)) return null;
  const largeur = Number(photo[`width_${taille}`]) || 0;
  const hauteur = Number(photo[`height_${taille}`]) || 0;
  if (Math.max(largeur, hauteur) < LARGEUR_MIN) return null;
  return {
    id: `flickr:${photo.id}`,
    source: "flickr",
    requete,
    apercu: photo.url_m || photo[`url_${taille}`],
    rendu: photo[`url_${taille}`],
    largeur,
    hauteur,
    auteur: photo.ownername || photo.owner || "Flickr",
    lienAuteur: photo.owner ? `https://www.flickr.com/photos/${photo.owner}/` : "https://www.flickr.com",
    lienPhoto: `https://www.flickr.com/photos/${photo.owner}/${photo.id}`,
    telechargement: null,
    alt: [photo.title, description.slice(0, 200)].filter(Boolean).join(" — "),
    licence,
  };
}

/** Recherche Flickr pour une requête. La clé passe dans l'URL : jamais de l'URL dans un message d'erreur. */
export async function flickr(requete, { cle, perPage = 20 }) {
  const url = new URL("https://api.flickr.com/services/rest/");
  const params = {
    method: "flickr.photos.search", api_key: cle, format: "json", nojsoncallback: "1",
    text: requete, sort: "relevance", content_type: "1", media: "photos", safe_search: "1",
    license: Object.keys(LICENCES_FLICKR).join(","),
    extras: `license,owner_name,o_dims,description,tags,url_m,${TAILLES.map((t) => `url_${t}`).join(",")}`,
    per_page: String(Math.min(100, perPage)),
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!r.ok) throw new Error(`Flickr : HTTP ${r.status} ${r.statusText}`);
  const data = await r.json();
  // Flickr répond 200 même en cas d'erreur (clé refusée, paramètre faux) : stat « fail ».
  if (data.stat !== "ok") throw new Error(`Flickr : ${data.code ?? "?"} ${data.message ?? "réponse en échec"}`);
  return (data.photos?.photo || []).map((p) => versCandidateFlickr(p, requete)).filter(Boolean);
}
