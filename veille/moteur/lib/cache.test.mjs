// moteur/lib/cache.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerCache } from "./cache.mjs";

const cle = { contenu: "video-1", modele: "anthropic/claude-haiku-4.5", mode: "a", versionPrompt: "1" };

test("un appel en cache n'est pas refait", async () => {
  const dir = mkdtempSync(join(tmpdir(), "moteur-cache-"));
  try {
    const cache = creerCache(dir);
    let appels = 0;
    const produire = async () => {
      appels += 1;
      return { valeur: { hook: "premiers mots" }, coutUsd: 0.01 };
    };

    const r1 = await cache.obtenir(cle, produire);
    assert.equal(r1.cache, false);
    assert.equal(appels, 1);

    const r2 = await cache.obtenir(cle, produire);
    assert.equal(r2.cache, true);
    assert.equal(appels, 1); // pas rappelé : c'est l'idempotence
    assert.deepEqual(r2.valeur, { hook: "premiers mots" });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("une clé différente relance l'appel", async () => {
  const dir = mkdtempSync(join(tmpdir(), "moteur-cache-"));
  try {
    const cache = creerCache(dir);
    let appels = 0;
    const produire = async () => ({ valeur: ++appels, coutUsd: 0 });

    await cache.obtenir(cle, produire);
    await cache.obtenir({ ...cle, mode: "b" }, produire); // mode différent → autre clé
    await cache.obtenir({ ...cle, versionPrompt: "2" }, produire); // prompt différent → autre clé
    assert.equal(appels, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("lire rend null en absence, la valeur après écriture", () => {
  const dir = mkdtempSync(join(tmpdir(), "moteur-cache-"));
  try {
    const cache = creerCache(dir);
    assert.equal(cache.lire(cle), null);
    cache.ecrire(cle, { ok: true }, 0.02);
    assert.deepEqual(cache.lire(cle), { ok: true });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
