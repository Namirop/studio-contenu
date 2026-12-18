import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { utimesSync } from "node:fs";
import { pexafy, versCandidatePexafy } from "./pexafy.mjs";
import { versCandidateWellcome } from "./wellcome.mjs";
import { aDeclarer, avecCache, cheminRecherche, declarerTelechargements, requeteUnsplash } from "./recherches.mjs";
import { originalCommons, requeteWikimedia } from "./commons.mjs";

const rep = (status, entetes = {}) => ({ status, headers: { get: (k) => entetes[k] ?? null } });

test("Pexafy : photo libre dans la forme commune, banque d'origine gardée, licence non libre écartée", async () => {
  const p = { photo_id: "p1", urls: { small: "s", regular: "r", large: "l" }, width: 4000, height: 6000, source: "Pexels", license_type: "free", photographer_full_name: "Ron Lach", photographer_url: "u", source_image_url: "page", source_description: "Teen reading in bed" };
  const c = versCandidatePexafy(p, "a teen reading in bed");
  assert.deepEqual([c.id, c.source, c.banque, c.apercu, c.rendu, c.auteur, c.lienPhoto, c.alt], ["pexafy:p1", "pexafy", "Pexels", "s", "l", "Ron Lach", "page", "Teen reading in bed"]);
  assert.equal(versCandidatePexafy({ ...p, license_type: "editorial" }, "q"), null);
  assert.equal(versCandidatePexafy({ ...p, urls: {} }, "q"), null);
  let url = null;
  const r = await pexafy("a long sentence", { cle: "k", orientation: "carre", appel: async (u) => ((url = u), { ok: true, json: async () => ({ data: [p] }) }) });
  assert.equal(r.length, 1);
  assert.equal(url.searchParams.get("orientation"), "square");
  assert.equal(url.searchParams.get("license_type"), "free");
  await assert.rejects(pexafy("q", { cle: "k", appel: async () => ({ ok: false, status: 429 }) }), /quota/);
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
    // Durée limitée : une recherche trop ancienne est refaite.
    await avecCache("pexafy", "book", {}, chercher, d, 3600_000);
    await avecCache("pexafy", "book", {}, chercher, d, 3600_000);
    assert.equal(n, 4);
    const vieux = (Date.now() - 2 * 3600_000) / 1000;
    utimesSync(cheminRecherche("pexafy", "book", {}, d), vieux, vieux);
    await avecCache("pexafy", "book", {}, chercher, d, 3600_000);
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
