import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { versCandidateOpenverse } from "./openverse.mjs";
import { avecCache, requeteUnsplash } from "./recherches.mjs";
import { originalCommons, requeteWikimedia } from "./commons.mjs";

const rep = (status, entetes = {}) => ({ status, headers: { get: (k) => entetes[k] ?? null } });

test("Openverse : domaine public et CC0 seulement, photo assez large, StockSnap seulement", () => {
  const base = { id: "a", license: "cc0", source: "stocksnap", provider: "stocksnap", width: 2000, height: 3000, url: "u", foreign_landing_url: "p", creator: "X", title: "Book" };
  assert.deepEqual([versCandidateOpenverse(base, "q").id, versCandidateOpenverse(base, "q").licence], ["openverse:a", "CC0"]);
  for (const ecart of [{ license: "by-sa" }, { license: "by" }, { width: 400 }, { source: "flickr" }, { mature: true }]) assert.equal(versCandidateOpenverse({ ...base, ...ecart }, "q"), null);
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
