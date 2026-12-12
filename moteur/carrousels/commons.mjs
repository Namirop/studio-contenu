// lib/commons.mjs
// Recherche sur Wikimedia Commons (illustrations anatomiques anciennes, planches de Gray's
// Anatomy, IRM…) pour le gabarit science. Pas de clé. Seules les licences sans obligation de
// partage à l'identique sont gardées : domaine public, CC0, « No restrictions », CC BY (crédit).
// Les candidates prennent la forme commune de lib/images.mjs (+ `licence`).

import { writeFile } from "node:fs/promises";

export const USER_AGENT = "kairn-studio/0.1 (carrousels pedagogiques; contact via kairn.me)";

const API = "https://commons.wikimedia.org/w/api.php";

// Licences acceptées (LicenseShortName de Commons). CC BY-SA exclu : le partage à l'identique
// s'étendrait à la slide composée.
export function licenceAcceptee(nom) {
  const n = String(nom || "").trim().toLowerCase();
  if (!n) return false;
  if (/\bsa\b|share ?alike|nc\b|nd\b|non[- ]?commercial|gfdl|fair use/.test(n)) return false;
  return /public domain|^pd\b|cc0|no restrictions|^cc[ -]by( \d(\.\d)?)?$|^attribution$/.test(n);
}

// Sujets à écarter (images médicales de pathologies, contenus hors ton).
const EXCLUS = /patient|malformation|tumou?r|lesion|hemorrhage|haemorrhage|stroke|chiari|glioma|cancer|disease|syndrome|injury|autopsy|wound/i;

// Schémas traduits (légendes dans une autre langue) : « Lobes of the brain UKR.png », « … ja.svg »,
// ou auteur « translated by / traduit par ». Inutilisables dans un carrousel.
const TRADUIT_TITRE = /[ _-](ar|ca|cs|de|es|eu|fa|fi|fr|he|hu|it|ja|ko|nl|pl|pt|ro|ru|rus|sv|tr|uk|ukr|zh)\.(png|svg|jpe?g|gif)$/i;
const TRADUIT_AUTEUR = /translat|tradu|übersetz|version:/i;

const sansHtml = (s) => String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let file = Promise.resolve();

/**
 * Toutes les requêtes Wikimedia passent ici, une par une, espacées de 2,5 s ; HTTP 429 : on attend le délai
 * demandé (30 s par défaut), trois fois au plus ; au-delà d'une minute demandée, on rend la réponse telle quelle.
 * `appel` et `pause` : pour les tests.
 */
export function requeteWikimedia(url, { appel = fetch, pause = attendre } = {}) {
  const tour = file.then(async () => {
    for (let i = 1; ; i++) {
      const r = await appel(url, { headers: { "User-Agent": USER_AGENT } });
      await pause(2500);
      const delai = Number(r.headers.get("retry-after")) || 30;
      if (r.status !== 429 || i > 3 || delai > 60) return r;
      await pause(1000 * delai);
    }
  });
  file = tour.catch(() => {});
  return tour;
}

async function rechercher(requete, { limite = 12, largeur = 1400 } = {}) {
  const url = new URL(API);
  const params = {
    action: "query", format: "json", generator: "search",
    gsrsearch: `filetype:bitmap|drawing ${requete}`, gsrnamespace: "6", gsrlimit: String(limite),
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: String(largeur),
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await requeteWikimedia(url);
  if (!r.ok) throw new Error(`Commons : HTTP ${r.status} ${r.statusText}`);
  const data = await r.json();
  return Object.values(data.query?.pages || {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

// Auteur à créditer : champ Artist, à défaut Attribution, à défaut la collection d'origine
// (les numérisations Wellcome n'ont pas d'Artist mais exigent l'attribution).
function auteurDe(m, titre) {
  const artiste = sansHtml(m.Artist?.value) || sansHtml(m.Attribution?.value);
  if (artiste) return artiste.slice(0, 120);
  const credit = sansHtml(m.Credit?.value);
  if (/wellcome/i.test(`${credit} ${titre}`)) return "Wellcome Collection";
  return credit && !/^https?:/.test(credit) ? credit.slice(0, 120) : "Wikimedia Commons";
}

/** Normalise une page Commons en candidate (ou null si licence/taille/sujet inadaptés). */
export function versCandidate(page, requete, { largeurMin = 700 } = {}) {
  const ii = page.imageinfo?.[0];
  if (!ii) return null;
  const m = ii.extmetadata || {};
  const licence = sansHtml(m.LicenseShortName?.value);
  if (!licenceAcceptee(licence)) return null;
  if ((ii.width || 0) < largeurMin) return null;
  const titre = String(page.title || "").replace(/^File:/, "");
  const description = sansHtml(m.ImageDescription?.value).slice(0, 300);
  if (EXCLUS.test(`${titre} ${description}`)) return null;
  if (TRADUIT_TITRE.test(titre) || TRADUIT_AUTEUR.test(sansHtml(m.Artist?.value))) return null;
  const rendu = ii.thumburl || ii.url;
  return {
    id: `commons:${titre}`,
    source: "commons",
    requete,
    apercu: rendu,
    rendu,
    largeur: ii.width,
    hauteur: ii.height,
    auteur: auteurDe(m, titre),
    lienAuteur: "",
    lienPhoto: ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
    telechargement: null,
    alt: `${titre}${description ? ` — ${description}` : ""}`,
    licence,
  };
}

/** Candidates Commons pour une liste de requêtes, dédupliquées, hors `dejaVues`. */
export async function chercherCommons(requetes, { dejaVues = new Set(), plafond = 6 } = {}) {
  const lots = await Promise.all(
    requetes.map((q) =>
      rechercher(q).then((pages) => pages.map((p) => versCandidate(p, q)).filter(Boolean)).catch((e) => {
        console.warn(`  ! commons « ${q} » : ${e.message}`);
        return [];
      }),
    ),
  );
  const vus = new Set(dejaVues);
  const retenues = [];
  for (let i = 0; retenues.length < plafond && lots.some((l) => i < l.length); i++) {
    for (const lot of lots) {
      const c = lot[i];
      if (c && !vus.has(c.id)) { vus.add(c.id); retenues.push(c); }
    }
  }
  return retenues.slice(0, plafond);
}

/** Fichier d'origine d'une vignette Commons (…/commons/thumb/a/ab/Nom.jpg/1920px-Nom.jpg → …/commons/a/ab/Nom.jpg). */
export const originalCommons = (url) => url.replace(/^https:\/\/[^/]+(\/wikipedia\/commons)\/thumb(\/.+?)\/[^/]+$/, "https://upload.wikimedia.org$1$2");

/**
 * Télécharge une image Commons (User-Agent obligatoire selon la politique Wikimedia). Une vignette à fabriquer est
 * souvent refusée (HTTP 429, dix minutes d'attente) : on prend alors le fichier d'origine.
 */
export async function telechargerCommons(url, chemin) {
  let r = await requeteWikimedia(url);
  if (r.status === 429 && originalCommons(url) !== url) r = await requeteWikimedia(originalCommons(url));
  if (!r.ok) throw new Error(`téléchargement Commons : HTTP ${r.status} (${url})`);
  await writeFile(chemin, Buffer.from(await r.arrayBuffer()));
  return chemin;
}
