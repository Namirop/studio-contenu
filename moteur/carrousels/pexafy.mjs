// carrousels/pexafy.mjs
// Pexafy (pexafy.com) : un moteur de recherche qui regroupe neuf banques de photos libres (Unsplash, Pexels, Pixabay,
// Kaboompics, StockSnap…) et cherche par le sens d'une phrase, pas seulement par mots-clés. On lui envoie la phrase
// qui décrit l'image voulue. Chaque photo garde la licence de sa banque d'origine (champ `license_type`).
// Clé : PEXAFY_API_KEY (en-tête x-api-key). Quota gratuit : 5 000 requêtes par mois, 20 par minute.

const ORIENTATION = { portrait: "portrait", paysage: "landscape", carre: "square" };

/** Une photo Pexafy dans la forme commune des candidates (images.mjs). Rend null si elle n'est pas sous licence libre. Pur. */
export function versCandidatePexafy(p, requete) {
  if (!p?.photo_id || !p.urls?.regular || (p.license_type && p.license_type !== "free")) return null;
  return {
    id: `pexafy:${p.photo_id}`,
    source: "pexafy",
    banque: p.source ?? null, // banque d'origine (Pexels, Unsplash…)
    requete,
    apercu: p.urls.small ?? p.urls.thumb,
    rendu: p.urls.large ?? p.urls.regular,
    largeur: p.width ?? 0,
    hauteur: p.height ?? 0,
    auteur: p.photographer_full_name || p.photographer_username || p.source || "Pexafy",
    lienAuteur: p.photographer_url ?? "",
    lienPhoto: p.source_image_url ?? p.image_url,
    telechargement: null,
    alt: [p.source_description, p.alt_description].filter(Boolean).join(" — ") || (p.description ?? "").slice(0, 200),
    licence: p.license_type ?? "free",
  };
}

/** Recherche Pexafy pour une phrase (500 caractères au plus). Rend des candidates normalisées. */
export async function pexafy(requete, { cle, orientation = null, perPage = 30, appel = fetch }) {
  const url = new URL("https://api.pexafy.com/api/v1/search/photos");
  url.searchParams.set("q", String(requete).slice(0, 500));
  url.searchParams.set("per_page", String(Math.min(100, perPage)));
  url.searchParams.set("license_type", "free");
  if (orientation && ORIENTATION[orientation]) url.searchParams.set("orientation", ORIENTATION[orientation]);
  const r = await appel(url, { headers: { "x-api-key": cle } });
  if (!r.ok) throw new Error(`Pexafy : HTTP ${r.status}${r.status === 429 ? " (quota du mois ou de la minute atteint)" : ""}`);
  const data = await r.json();
  return (data.data ?? []).map((p) => versCandidatePexafy(p, requete)).filter(Boolean);
}
