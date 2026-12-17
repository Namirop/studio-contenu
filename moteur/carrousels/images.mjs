// lib/images.mjs
// Recherche d'images sur Unsplash, Pexels, Pixabay, Flickr et Openverse (licences compatibles usage commercial), et
// téléchargement. Les recherches passent par un cache disque (recherches.mjs), une par une. Chaque candidate est normalisée dans une forme commune :
//   { id, source, requete, apercu, rendu, largeur, hauteur, auteur, lienAuteur, lienPhoto, telechargement, alt, licence? }
// `apercu` = petite image (vision + planche) ; `rendu` = grande image (fond du slide).

import { writeFile } from "node:fs/promises";
import { openverse } from "./openverse.mjs";
import { pixabay } from "./pixabay.mjs";
import { flickr } from "./flickr.mjs";
import { wellcome } from "./wellcome.mjs";
import { aDeclarer, avecCache, requeteUnsplash } from "./recherches.mjs";

// Images générées par IA : exclues des banques (règle du type science, appliquée partout).
const GENEREE = /\b(ai[- ]generated|generative ai|ai art|midjourney|stable diffusion|dall-?e)\b/i;
// Comptes de marques sur les banques (Unsplash+) : pubs produit, parfois d'un concurrent, parfois générées.
const MARQUE = /\b(microsoft|windows|copilot|linkedin|google|deepmind|openai|adobe|meta|samsung|apple|getty|shutterstock|istock)\b/i;
/** Candidate à écarter : image générée, ou publiée par une marque. */
export const exclue = (c) => GENEREE.test(c.alt ?? "") || MARQUE.test(c.auteur ?? "");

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

// wellcome (planches anciennes) : appelée pour les couvertures science, pas pour les photos (config.images.sources).
const MOTEURS = { unsplash, pexels, pixabay, flickr, openverse, wellcome };
const SANS_CLE = ["openverse"];
// Pixabay : URL d'images valables 24 h, recherche refaite au-delà (23 h, pour garder de la marge).
const DUREE_CACHE = { pixabay: 23 * 3600_000 };

/**
 * Une recherche d'une source, par le cache. `perPage` : Unsplash, Pixabay et Flickr en rendent 30 pour le prix d'une
 * requête (Pixabay et Flickr en écartent une partie : IA, licence, taille).
 */
export function rechercherSource(source, requete, { cles, orientation, perPage }) {
  const n = ["unsplash", "pixabay", "flickr", "wellcome"].includes(source) ? 30 : perPage;
  return avecCache(source, requete, { orientation, n }, () => MOTEURS[source](requete, { cle: cles[source], orientation, perPage: n }), undefined, DUREE_CACHE[source]);
}

/**
 * Cherche des candidates pour UNE slide, sur plusieurs requêtes et sources, dédupliquées et
 * filtrées par l'historique (photos déjà utilisées ailleurs). Entrelace sources et requêtes
 * pour la diversité, puis plafonne à `plafond` (par défaut `candidatesParSlide`).
 * Avec un plafond large (couverture, slide 2), chaque recherche donne plusieurs images, pas seulement la première.
 * @param dejaVues     Set d'ids déjà utilisés (à exclure).
 * @param orientation  forme demandée aux banques (portrait, paysage, carre), d'après la place de l'image.
 * @param rechercher   pour les tests : remplace la recherche d'une source.
 * @returns candidates[]
 */
export async function chercherCandidates(requetes, { cles, config, dejaVues = new Set(), plafond, orientation, rechercher = rechercherSource }) {
  const { sources, resultatsParSourceParRequete, candidatesParSlide } = config.images;
  const max = plafond ?? candidatesParSlide;
  const forme = orientation ?? (typeof config.images.orientation === "string" ? config.images.orientation : "portrait");
  const actives = sources.filter((s) => cles[s] || SANS_CLE.includes(s)); // ignore une source sans clé
  // Assez de résultats par recherche pour remplir le plafond (Unsplash en rend 30 quoi qu'il arrive).
  const perPage = Math.min(30, Math.max(resultatsParSourceParRequete, Math.ceil((2 * max) / Math.max(1, actives.length * requetes.length))));

  // Une recherche (source × requête) après l'autre ; une source qui échoue est signalée mais ne bloque pas les autres.
  const lots = [];
  for (const source of actives) {
    for (const requete of requetes) {
      lots.push(await rechercher(source, requete, { cles, orientation: forme, perPage }).catch((e) => {
        console.warn(`  ! ${source} « ${requete} » : ${e.message}`);
        return [];
      }));
    }
  }

  // Entrelacement : on prend tour à tour dans chaque lot pour mélanger sources et requêtes.
  const vus = new Set(dejaVues);
  const retenues = [];
  let reste = true;
  for (let i = 0; reste && retenues.length < max; i++) {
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
  }
  return retenues.slice(0, max);
}

/** Photo Unsplash retenue : téléchargement à déclarer (file de recherches.mjs). Sans effet pour les autres sources. */
export function noterTelechargement(candidate) {
  if (candidate.source === "unsplash" && candidate.telechargement) aDeclarer(candidate.telechargement);
}

/** Télécharge une image vers un fichier local. */
export async function telechargerImage(url, chemin) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`téléchargement image : HTTP ${r.status} (${url})`);
  await writeFile(chemin, Buffer.from(await r.arrayBuffer()));
  return chemin;
}
