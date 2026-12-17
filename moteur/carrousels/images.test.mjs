import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { utimesSync } from "node:fs";
import { requeteOpenverse, versCandidateOpenverse } from "./openverse.mjs";
import { evoqueIA, versCandidatePixabay } from "./pixabay.mjs";
import { versCandidateFlickr } from "./flickr.mjs";
import { versCandidateWellcome } from "./wellcome.mjs";
import { aDeclarer, avecCache, cheminRecherche, declarerTelechargements, requeteUnsplash } from "./recherches.mjs";
import { originalCommons, requeteWikimedia } from "./commons.mjs";

const rep = (status, entetes = {}) => ({ status, headers: { get: (k) => entetes[k] ?? null } });

test("Openverse : domaine public et CC0 seulement, photo assez large, StockSnap seulement", () => {
  const base = { id: "a", license: "cc0", source: "stocksnap", provider: "stocksnap", width: 2000, height: 3000, url: "u", foreign_landing_url: "p", creator: "X", title: "Book" };
  assert.deepEqual([versCandidateOpenverse(base, "q").id, versCandidateOpenverse(base, "q").licence], ["openverse:a", "CC0"]);
  for (const ecart of [{ license: "by-sa" }, { license: "by" }, { width: 400 }, { source: "flickr" }, { mature: true }]) assert.equal(versCandidateOpenverse({ ...base, ...ecart }, "q"), null);
});

test("Pixabay : photos seulement, rien d'évoqué comme généré par IA, aperçu moyen et grande image", () => {
  const hit = { id: 7, type: "photo", tags: "book, reading, library", pageURL: "https://pixabay.com/photos/book-7/", previewURL: "p150", webformatURL: "w640", largeImageURL: "l1280", imageWidth: 4000, imageHeight: 6000, user: "Anna", user_id: 12 };
  const c = versCandidatePixabay(hit, "book");
  assert.deepEqual([c.id, c.source, c.apercu, c.rendu, c.licence, c.lienAuteur], ["pixabay:7", "pixabay", "w640", "l1280", "Pixabay Content License", "https://pixabay.com/users/Anna-12/"]);
  assert.equal(versCandidatePixabay({ ...hit, webformatURL: undefined }, "q").apercu, "p150");
  for (const ecart of [{ type: "illustration" }, { tags: "woman, ai generated, portrait" }, { tags: "generative, art" }, { tags: "midjourney" }, { imageWidth: 640 }, { largeImageURL: "" }]) assert.equal(versCandidatePixabay({ ...hit, ...ecart }, "q"), null, JSON.stringify(ecart));
  for (const ok of ["brain, hair, maid", "said, paint", "regenerated forest"]) assert.equal(evoqueIA(ok), false, ok);
  for (const ia of ["AI-generated portrait", "Stable Diffusion", "DALL-E", "aiart city", "aigenerated"]) assert.ok(evoqueIA(ia), ia);
});

test("Flickr : licences commerciales sans ND ni SA, grande taille exigée, IA écartée, crédit CC BY", () => {
  const photo = { id: "55", owner: "1@N0", ownername: "Jo", title: "Desk", tags: "desk study", license: "4", description: { _content: "<b>My</b> desk" }, url_m: "m", url_l: "l", width_l: 1024, height_l: 683, url_c: "c", width_c: 800, height_c: 533 };
  const c = versCandidateFlickr(photo, "desk");
  assert.deepEqual([c.id, c.rendu, c.apercu, c.largeur, c.licence, c.auteur, c.lienPhoto, c.alt], ["flickr:55", "l", "m", 1024, "CC BY 2.0", "Jo", "https://www.flickr.com/photos/1@N0/55", "Desk — My desk"]);
  assert.match(c.licence, /^cc[ -]by/i); // crédité dans la légende par carrousel.mjs
  assert.equal(versCandidateFlickr({ ...photo, url_h: "h", width_h: 1600, height_h: 1067 }, "q").rendu, "h");
  assert.equal(versCandidateFlickr({ ...photo, url_l: undefined }, "q").rendu, "c");
  for (const [lic, nom] of [["11", "CC BY 4.0"], ["9", "CC0"], ["10", "Public domain"], ["7", "No known copyright restrictions"], ["8", "United States Government Work"]]) assert.equal(versCandidateFlickr({ ...photo, license: lic }, "q").licence, nom);
  for (const ecart of [{ license: "0" }, { license: "5" }, { license: "6" }, { license: "2" }, { license: "12" }, { license: "13" }, { url_l: undefined, url_c: undefined }, { tags: "aiart midjourney" }, { title: "AI generated city" }, { description: { _content: "Made with Stable Diffusion" } }]) {
    assert.equal(versCandidateFlickr({ ...photo, ...ecart }, "q"), null, JSON.stringify(ecart));
  }
});

test("Wellcome : licence relue sur l'image, sujets hors ton écartés, identifiant tiré de l'URL IIIF", () => {
  const image = (license, title) => ({ id: "z1", aspectRatio: 0.8, source: { id: "w1", title }, locations: [{ url: "https://iiif.wellcomecollection.org/image/V0008408/info.json", license: { id: license }, locationType: { id: "iiif-image" } }] });
  const c = versCandidateWellcome(image("cc-by", "Brain: base"), "brain");
  assert.deepEqual([c.id, c.licence, c.hauteur], ["wellcome:V0008408", "CC BY 4.0", 2000]);
  for (const x of [image("cc-by-nc", "Brain"), image("pdm", "Brain of an idiot"), { ...image("pdm", "Brain"), locations: [] }]) assert.equal(versCandidateWellcome(x, "brain"), null);
});

test("cache des recherches : une requête déjà faite n'est pas refaite, un résultat vide n'est pas gardé", async () => {
  const d = mkdtempSync(join(tmpdir(), "cache-images-"));
  try {
    let n = 0;
    const chercher = async () => (n++, [{ id: "x" }]);
    await avecCache("unsplash", "book", { n: 30 }, chercher, d);
    assert.deepEqual(await avecCache("unsplash", "book", { n: 30 }, chercher, d), [{ id: "x" }]);
    assert.equal(n, 1);
    const vide = async () => (n++, []);
    await avecCache("unsplash", "rien", {}, vide, d);
    await avecCache("unsplash", "rien", {}, vide, d);
    assert.equal(n, 3);
    // Durée limitée (Pixabay) : une recherche trop ancienne est refaite.
    await avecCache("pixabay", "book", {}, chercher, d, 3600_000);
    await avecCache("pixabay", "book", {}, chercher, d, 3600_000);
    assert.equal(n, 4);
    const vieux = (Date.now() - 2 * 3600_000) / 1000;
    utimesSync(cheminRecherche("pixabay", "book", {}, d), vieux, vieux);
    await avecCache("pixabay", "book", {}, chercher, d, 3600_000);
    assert.equal(n, 5);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("déclarations Unsplash : en file, sans doublon, reprises quand le quota revient", async () => {
  const d = mkdtempSync(join(tmpdir(), "file-"));
  try {
    for (const u of ["a", "b", "a"]) aDeclarer(u, d);
    const plein = rep(403, { "x-ratelimit-remaining": "0" });
    const suite = [{ ...rep(200), ok: true }, plein];
    assert.deepEqual(await declarerTelechargements("c", { dossier: d, appel: async () => suite.shift() }), { faits: 1, reste: 1 });
    assert.deepEqual(await declarerTelechargements("c", { dossier: d, attendre: true, pause: async () => {}, appel: async () => ({ ...rep(200), ok: true }) }), { faits: 1, reste: 0 });
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("quotas : Unsplash attend le retour du quota, Wikimedia respecte Retry-After et passe une requête à la fois", async () => {
  const pauses = [];
  const suite = [rep(403, { "x-ratelimit-remaining": "0" }), rep(200)];
  const r = await requeteUnsplash("u", "c", { appel: async () => suite.shift(), pause: async (ms) => pauses.push(ms) });
  assert.equal(r.status, 200);
  assert.deepEqual(pauses, [300_000]);
  assert.equal((await requeteUnsplash("u", "c", { appel: async () => rep(403), pause: async () => {} })).status, 403); // clé refusée : pas d'attente

  let enCours = 0, max = 0;
  const reponses = [rep(429, { "retry-after": "7" }), rep(200), rep(200)];
  const attentes = [];
  const appel = async () => { max = Math.max(max, ++enCours); await new Promise((f) => setTimeout(f, 5)); enCours--; return reponses.shift(); };
  const o = { appel, pause: async (ms) => attentes.push(ms) };
  const deux = await Promise.all([requeteWikimedia("a", o), requeteWikimedia("b", o)]);
  assert.deepEqual(deux.map((x) => x.status), [200, 200]);
  assert.equal(max, 1);
  assert.ok(attentes.includes(7000));
  assert.equal((await requeteWikimedia("c", { appel: async () => rep(429, { "retry-after": "600" }), pause: async () => {} })).status, 429);
  assert.equal(originalCommons("https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Nom.jpg/1920px-Nom.jpg?utm=1"), "https://upload.wikimedia.org/wikipedia/commons/8/8a/Nom.jpg");
});

test("Openverse : HTTP 429 attend Retry-After et réessaie, une requête à la fois, jamais plus de 5 minutes", async () => {
  let enCours = 0, max = 0;
  const reponses = [rep(429, { "retry-after": "12" }), rep(200), rep(200)];
  const attentes = [];
  const appel = async () => { max = Math.max(max, ++enCours); await new Promise((f) => setTimeout(f, 5)); enCours--; return reponses.shift(); };
  const o = { appel, pause: async (ms) => attentes.push(ms) };
  const deux = await Promise.all([requeteOpenverse("a", o), requeteOpenverse("b", o)]);
  assert.deepEqual(deux.map((x) => x.status), [200, 200]);
  assert.equal(max, 1);
  assert.deepEqual(attentes, [12_000]);

  // Sans Retry-After : 60 s par essai, puis le 429 est rendu tel quel avant de dépasser 5 minutes.
  const pauses = [];
  let appels = 0;
  const r = await requeteOpenverse("c", { appel: async () => (appels++, rep(429)), pause: async (ms) => pauses.push(ms) });
  assert.equal(r.status, 429);
  assert.deepEqual(pauses, [60_000, 60_000, 60_000, 60_000, 60_000]);
  assert.equal(appels, 6);
  // Délai demandé trop long (quota du jour) : aucune attente.
  const sans = [];
  assert.equal((await requeteOpenverse("d", { appel: async () => rep(429, { "retry-after": "3600" }), pause: async (ms) => sans.push(ms) })).status, 429);
  assert.deepEqual(sans, []);
});
