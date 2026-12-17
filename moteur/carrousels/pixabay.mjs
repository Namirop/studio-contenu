// carrousels/pixabay.mjs
// Recherche de photos sur Pixabay (pixabay.com/api/docs, lu le 17/12/2026), clé PIXABAY_API_KEY. Licence : Pixabay
// Content License (usage commercial, sans crédit obligatoire). Règles de l'API : 100 requêtes par minute, recherches
// gardées 24 h (cache disque), pas de lien permanent vers leurs URL d'images (le fichier retenu est téléchargé ;
// webformatURL et largeImageURL expirent après 24 h), dire d'où viennent les images (planche et credits.txt).
// L'API n'a pas de filtre « généré par IA » : les tags qui l'évoquent sont écartés ici.

const ORIENTATION = { portrait: "vertical", paysage: "horizontal", carre: "all" };
const LARGEUR_MIN = 900;

/** Vrai si un texte (tags, titre, description) évoque une image générée par IA. */
export const evoqueIA = (texte) =>
  /\bai\b|\ba\.i\.|\bai(art|generated|image|artwork|photo)|artificial intelligence|\bgenerat(ed|ive)\b|midjourney|stable ?diffusion|dall[- ·]?e\b|neural (art|network)|deep ?dream|text[- ]to[- ]image/i.test(String(texte || ""));

/** Normalise un résultat Pixabay dans la forme commune de images.mjs, ou null (type, IA, taille). */
export function versCandidatePixabay(hit, requete) {
  if (hit.type !== "photo" || evoqueIA(hit.tags)) return null;
  if ((hit.imageWidth || 0) < LARGEUR_MIN || !hit.largeImageURL || !hit.pageURL) return null;
  return {
    id: `pixabay:${hit.id}`,
    source: "pixabay",
    requete,
    apercu: hit.webformatURL || hit.previewURL,
    rendu: hit.largeImageURL,
    largeur: hit.imageWidth,
    hauteur: hit.imageHeight,
    auteur: hit.user || "Pixabay",
    lienAuteur: hit.user && hit.user_id ? `https://pixabay.com/users/${hit.user}-${hit.user_id}/` : "https://pixabay.com",
    lienPhoto: hit.pageURL,
    telechargement: null,
    alt: hit.tags || "",
    licence: "Pixabay Content License",
  };
}

/** Recherche Pixabay pour une requête. La clé passe dans l'URL : jamais de l'URL dans un message d'erreur. */
export async function pixabay(requete, { cle, orientation, perPage = 20 }) {
  const url = new URL("https://pixabay.com/api/");
  const params = { key: cle, q: requete.slice(0, 100), image_type: "photo", orientation: ORIENTATION[orientation] || "vertical", per_page: String(Math.min(200, Math.max(3, perPage))), safesearch: "true" };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Pixabay : HTTP ${r.status} ${r.statusText}`);
  return ((await r.json()).hits || []).map((h) => versCandidatePixabay(h, requete)).filter(Boolean);
}
