// lib/images.mjs
// Recherche d'images sur Unsplash, Pexels et Openverse (licences compatibles usage commercial), et
// téléchargement. Les recherches passent par un cache disque (recherches.mjs), une par une. Chaque candidate est normalisée dans une forme commune :
//   { id, source, requete, apercu, rendu, largeur, hauteur, auteur, lienAuteur, lienPhoto, telechargement, alt }
// `apercu` = petite image (vision + planche) ; `rendu` = grande image (fond du slide).

import { writeFile } from "node:fs/promises";
import { openverse } from "./openverse.mjs";
import { avecCache, requeteUnsplash } from "./recherches.mjs";

const ORIENTATION = { portrait: "portrait", paysage: "landscape", carre: "squarish" };

async function json(url, options, quoi) {
  const r = await fetch(url, options);
  if (!r.ok) throw new Error(`${quoi} : HTTP ${r.status} ${r.statusText}`);
  return r.json();
}

/** Recherche Unsplash pour une requête. Rend des candidates normalisées. */
async function unsplash(requete, { cle, orientation, perPage }) {
  const url = new URL("https://api.unsplash.com/search/photos");
  url.searchParams.set("query", requete);
  url.searchParams.set("orientation", ORIENTATION[orientation] || "portrait");
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.set("content_filter", "high");
  const r = await requeteUnsplash(url, cle);
  if (!r.ok) throw new Error(`Unsplash : HTTP ${r.status} ${r.statusText}`);
  const data = await r.json();
  // Unsplash+ (payant, filigrane) écarté.
  return (data.results || []).filter((p) => !p.premium && !p.plus).map((p) => ({
    id: `unsplash:${p.id}`,
    source: "unsplash",
    requete,
    apercu: p.urls.small,
    rendu: p.urls.regular,
    largeur: p.width,
    hauteur: p.height,
    auteur: p.user?.name || "Unsplash",
    lienAuteur: p.user?.links?.html || "https://unsplash.com",
    lienPhoto: p.links?.html || p.urls.regular,
    telechargement: p.links?.download_location || null, // à déclencher quand la photo est retenue
    alt: p.alt_description || p.description || "",
  }));
}

/** Recherche Pexels pour une requête. Rend des candidates normalisées. */
async function pexels(requete, { cle, orientation, perPage }) {
  const url = new URL("https://api.pexels.com/v1/search");
  url.searchParams.set("query", requete);
  url.searchParams.set("orientation", ORIENTATION[orientation] || "portrait");
  url.searchParams.set("per_page", String(perPage));
  const data = await json(url, { headers: { Authorization: cle } }, "Pexels");
  return (data.photos || []).map((p) => ({
    id: `pexels:${p.id}`,
    source: "pexels",
    requete,
    apercu: p.src.medium,
    rendu: p.src.large2x,
    largeur: p.width,
    hauteur: p.height,
    auteur: p.photographer || "Pexels",
    lienAuteur: p.photographer_url || "https://pexels.com",
    lienPhoto: p.url || p.src.large2x,
    telechargement: null,
    alt: p.alt || "",
  }));
}

const MOTEURS = { unsplash, pexels, openverse };
const SANS_CLE = ["openverse"];

/** Une recherche d'une source, par le cache. `perPage` : Unsplash en rend 30 pour le prix d'une requête. */
export function rechercherSource(source, requete, { cles, orientation, perPage }) {
  const n = source === "unsplash" ? 30 : perPage;
  return avecCache(source, requete, { orientation, n }, () => MOTEURS[source](requete, { cle: cles[source], orientation, perPage: n }));
}

/**
 * Cherche des candidates pour UNE slide, sur plusieurs requêtes et sources, dédupliquées et
 * filtrées par l'historique (photos déjà utilisées ailleurs). Entrelace sources et requêtes
 * pour la diversité, puis plafonne à `plafond`.
 * @param dejaVues  Set d'ids déjà utilisés (à exclure).
 * @returns candidates[]
 */
export async function chercherCandidates(requetes, { cles, config, dejaVues = new Set() }) {
  const { sources, resultatsParSourceParRequete: perPage, orientation, candidatesParSlide } = config.images;
  const actives = sources.filter((s) => cles[s] || SANS_CLE.includes(s)); // ignore une source sans clé

  // Une recherche (source × requête) après l'autre ; une source qui échoue est signalée mais ne bloque pas les autres.
  const lots = [];
  for (const source of actives) {
    for (const requete of requetes) {
      lots.push(await rechercherSource(source, requete, { cles, orientation, perPage }).catch((e) => {
        console.warn(`  ! ${source} « ${requete} » : ${e.message}`);
        return [];
      }));
    }
  }

  // Entrelacement : on prend tour à tour dans chaque lot pour mélanger sources et requêtes.
  const vus = new Set(dejaVues);
  const retenues = [];
  let reste = true;
  for (let i = 0; reste; i++) {
    reste = false;
    for (const lot of lots) {
      if (i < lot.length) {
        reste = true;
        const c = lot[i];
        if (!vus.has(c.id)) {
          vus.add(c.id);
          retenues.push(c);
        }
      }
    }
    if (retenues.length >= candidatesParSlide) break;
  }
  return retenues.slice(0, candidatesParSlide);
}

/**
 * Déclenche l'endpoint de téléchargement Unsplash (obligatoire selon leurs règles d'API quand
 * une photo est réellement utilisée). Sans effet pour Pexels. Ne bloque jamais le flux.
 */
export async function declencherTelechargement(candidate, cles) {
  if (candidate.source !== "unsplash" || !candidate.telechargement || !cles.unsplash) return;
  try {
    const r = await requeteUnsplash(candidate.telechargement, cles.unsplash);
    if (!r.ok) console.warn(`  ! déclaration de téléchargement Unsplash : HTTP ${r.status}`);
  } catch (e) {
    console.warn(`  ! déclenchement téléchargement Unsplash : ${e.message}`);
  }
}

/** Télécharge une image vers un fichier local. */
export async function telechargerImage(url, chemin) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`téléchargement image : HTTP ${r.status} (${url})`);
  await writeFile(chemin, Buffer.from(await r.arrayBuffer()));
  return chemin;
}
