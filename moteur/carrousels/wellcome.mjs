// carrousels/wellcome.mjs
// Planches anatomiques anciennes de la Wellcome Collection (api.wellcomecollection.org), sans clé ni inscription
// (developers.wellcomecollection.org/docs/iiif, lu le 12/12/2026 : accès ouvert, « respect the licences on
// individual images »). C'est l'origine de la plupart des gravures de Wikimedia Commons, sans ses refus HTTP 429.
// Licences gardées, relues sur chaque image : domaine public, CC0, CC BY (crédit dans la légende).
// L'API ignore un filtre mal nommé au lieu de le refuser : la licence est donc revérifiée ici.

import { USER_AGENT } from "./commons.mjs";

const LICENCES = { pdm: "Public domain", "cc-0": "CC0", "cc-by": "CC BY 4.0" };
// Mêmes sujets écartés que sur Commons, tout ce qui classe des êtres humains par « race », et les cerveaux d'animaux.
const EXCLUS = /bushwoman|bushman|hottentot|african|aborigin|horse|sheep|monkey|\bape\b|\bdogs?\b|tumou?r|lesion|h(a)?emorrhage|cancer|disease|injur|autopsy|wound|idiot|insane|criminal|race|negro|chimpanzee|f(o)?etus|syphil|lepro/i;

/** URL IIIF d'une image : `region` = « full » ou « pct:x,y,l,h » (recadrage), largeur en pixels. */
export const urlIiif = (id, { region = "full", largeur = 1600 } = {}) => `https://iiif.wellcomecollection.org/image/${id}/${region}/${largeur},/0/default.jpg`;

/** Normalise une image Wellcome dans la forme commune de images.mjs, ou null (licence, sujet). */
export function versCandidateWellcome(r, requete) {
  const lieu = (r.locations || []).find((l) => l.locationType?.id === "iiif-image");
  const licence = LICENCES[lieu?.license?.id];
  const titre = r.source?.title || "";
  const id = lieu?.url?.match(/\/image\/([^/]+)\/info\.json$/)?.[1];
  if (!licence || !id || EXCLUS.test(titre) || lieu.accessConditions?.some((a) => a.status?.id && a.status.id !== "open")) return null;
  return {
    id: `wellcome:${id}`,
    source: "wellcome",
    requete,
    apercu: urlIiif(id, { largeur: 400 }),
    rendu: urlIiif(id),
    largeur: 1600,
    hauteur: Math.round(1600 / (r.aspectRatio || 1)),
    auteur: "Wellcome Collection",
    lienAuteur: "https://wellcomecollection.org",
    lienPhoto: `https://wellcomecollection.org/works/${r.source?.id}/images?id=${r.id}`,
    telechargement: null,
    alt: titre,
    licence,
  };
}

/** Recherche de planches pour une requête en anglais (30 résultats au plus). */
export async function wellcome(requete, { perPage = 30 } = {}) {
  const url = new URL("https://api.wellcomecollection.org/catalogue/v2/images");
  for (const [k, v] of Object.entries({ query: requete, "locations.license": Object.keys(LICENCES).join(","), pageSize: String(perPage) })) url.searchParams.set(k, v);
  const r = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!r.ok) throw new Error(`Wellcome : HTTP ${r.status} ${r.statusText}`);
  return ((await r.json()).results || []).map((x) => versCandidateWellcome(x, requete)).filter(Boolean);
}
