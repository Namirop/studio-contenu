import { test } from "node:test";
import assert from "node:assert/strict";

import { argumentsPubsMeta, creditTotal, lignePassage, pubsMetaDues } from "./quotidien.mjs";

const JOUR = 86_400_000;
const lundi = Date.parse("2026-12-14T07:00:00Z");
const reglages = { jour: 1, intervalle_jours: 14, plafond_passage_usd: 1.5 };

test("pubs Meta : un lundi sur deux, un passage en échec ne compte pas", () => {
  assert.equal(pubsMetaDues(lundi, reglages, []), true);
  assert.equal(pubsMetaDues(lundi + JOUR, reglages, []), false);
  const il = (j, erreur) => ({ poste: "pubs_meta", le: new Date(lundi - j * JOUR).toISOString(), ...(erreur ? { erreur } : {}) });
  assert.equal(pubsMetaDues(lundi, reglages, [il(7)]), false);
  assert.equal(pubsMetaDues(lundi, reglages, [il(14)]), true);
  assert.equal(pubsMetaDues(lundi, reglages, [il(7, "quota")]), true);
});

test("ligne du journal : coût arrondi, erreur et détails seulement s'ils existent", () => {
  assert.deepEqual(lignePassage("x", "decouverte", { cout: 0.12345, nouveauxGagnants: [{ id: "1" }] }), { le: "x", poste: "decouverte", cout: 0.123, nouveauxGagnants: [{ id: "1" }] });
  assert.deepEqual(lignePassage("x", "pubs_meta", { erreur: "e" }), { le: "x", poste: "pubs_meta", cout: 0, nouveauxGagnants: [], erreur: "e" });
});

test("pubs Meta lancées sous le plafond du passage ; crédit total sur les clés lisibles", () => {
  assert.deepEqual(argumentsPubsMeta({ compte: "kairn", plafond: 1.5, dryRun: true }), ["--sources", "meta_ads", "--plafond", "1.5", "--compte", "kairn", "--dry-run"]);
  assert.equal(creditTotal([{ reste: 2 }, { reste: null }, { reste: 3.5 }]), 5.5);
  assert.equal(creditTotal([{ reste: null }]), null);
});
