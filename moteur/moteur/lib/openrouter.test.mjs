// moteur/lib/openrouter.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { appelerModele, ErreurFormat, ErreurIndispo } from "./openrouter.mjs";

const schema = z.object({ hook: z.string() });
const reponseOk = (contenu, cost = 0.0012) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content: JSON.stringify(contenu) } }], usage: { cost }, provider: "Google", model: "x" }),
});
const reponseStatut = (status) => ({ ok: false, status, json: async () => ({ error: "indispo" }) });

function fauxFetch(sequence) {
  let i = 0;
  const appels = [];
  globalThis.fetch = async (_url, opts) => {
    appels.push(JSON.parse(opts.body));
    const r = sequence[Math.min(i, sequence.length - 1)];
    i += 1;
    if (r instanceof Error) throw r;
    return r;
  };
  return appels;
}

test("réponse valide : rend la valeur validée + coût réel", async () => {
  fauxFetch([reponseOk({ hook: "salut" }, 0.0034)]);
  const r = await appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1 });
  assert.deepEqual(r.valeur, { hook: "salut" });
  assert.equal(r.coutUsd, 0.0034);
});

test("JSON invalide → ErreurFormat (pas de retry)", async () => {
  const appels = fauxFetch([{ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "pas du json" } }], usage: {} }) }]);
  await assert.rejects(() => appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1 }), ErreurFormat);
  assert.equal(appels.length, 1); // un seul appel : un échec de format ne se réessaie pas
});

test("schéma non respecté → ErreurFormat", async () => {
  fauxFetch([reponseOk({ autre: 1 })]);
  await assert.rejects(() => appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1 }), ErreurFormat);
});

test("429 puis 200 : réessaie et réussit (indispo ≠ disqualifiant)", async () => {
  const appels = fauxFetch([reponseStatut(429), reponseOk({ hook: "ok" })]);
  const r = await appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1 });
  assert.equal(r.valeur.hook, "ok");
  assert.equal(appels.length, 2);
});

test("503 persistant → ErreurIndispo après essaisMax", async () => {
  const appels = fauxFetch([reponseStatut(503)]);
  await assert.rejects(() => appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1, essaisMax: 3 }), ErreurIndispo);
  assert.equal(appels.length, 3);
});

test("retryFormat : JSON invalide puis valide → réussit, reessaisFormat=1", async () => {
  const appels = fauxFetch([
    { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "pas du json" } }], usage: {} }) },
    reponseOk({ hook: "ok" }),
  ]);
  const r = await appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1, retryFormat: 2 });
  assert.equal(r.valeur.hook, "ok");
  assert.equal(r.reessaisFormat, 1);
  assert.equal(appels.length, 2);
});

test("retryFormat épuisé → ErreurFormat", async () => {
  fauxFetch([{ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "nope" } }], usage: {} }) }]);
  await assert.rejects(() => appelerModele({ cle: "k", modele: "m", messages: [], schema, baseDelaiMs: 1, retryFormat: 1 }), ErreurFormat);
});

test("flex ajoute le routage provider prix + fallback", async () => {
  const appels = fauxFetch([reponseOk({ hook: "ok" })]);
  await appelerModele({ cle: "k", modele: "google/gemini-3.7-flash", messages: [], schema, flex: true, baseDelaiMs: 1 });
  assert.deepEqual(appels[0].provider, { sort: "price", allow_fallbacks: true });
  assert.equal(appels[0].reasoning.enabled, false);
  assert.equal(appels[0].usage.include, true);
});
