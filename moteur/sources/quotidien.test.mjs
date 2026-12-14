import { test } from "node:test";
import assert from "node:assert/strict";

import { argumentsPubsMeta, creditTotal, lignePassage, pubsMetaDues } from "./quotidien.mjs";

const reglages = { depuis: "2026-12-14", intervalle_jours: 14, plafond_passage_usd: 1.5 };
const le = (jour) => new Date(`${jour}T08:00:00`);
const passage = (jour, erreur) => ({ poste: "pubs_meta", le: le(jour).toISOString(), ...(erreur ? { erreur } : {}) });

test("pubs Meta : un lundi sur deux à partir du 14/12, sans glisser", () => {
  const dues = (jour, passages = []) => pubsMetaDues(le(jour), reglages, passages).dues;
  const faits = [passage("2026-12-14"), passage("2026-12-28")];
  assert.deepEqual(["2026-12-12", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-11"].map((j) => dues(j)), [false, true, false, true, true]);
  assert.deepEqual(["2026-12-14", "2026-12-15", "2026-12-28", "2026-12-29", "2027-01-11"].map((j) => dues(j, faits)), [false, false, false, false, true]);
  assert.equal(pubsMetaDues(le("2026-12-21"), reglages, faits).prochaine, "2026-12-28");
  assert.equal(pubsMetaDues(le("2026-12-12"), reglages, []).prochaine, "2026-12-14");
});

test("pubs Meta : une échéance manquée se rattrape dans la semaine, deux essais au plus, la suivante ne bouge pas", () => {
  const dues = (jour, passages) => pubsMetaDues(le(jour), reglages, passages).dues;
  assert.equal(dues("2026-12-16", []), true); // PC éteint lundi et mardi
  assert.equal(dues("2026-12-15", [passage("2026-12-14", "quota")]), true);
  assert.equal(dues("2026-12-16", [passage("2026-12-14", "quota"), passage("2026-12-15", "quota")]), false);
  assert.equal(dues("2026-12-28", [passage("2026-12-16")]), true);
});

test("ligne du journal : coût arrondi, erreur et détails seulement s'ils existent", () => {
  assert.deepEqual(lignePassage("x", "decouverte", { cout: 0.12345, nouveauxGagnants: [{ id: "1" }] }), { le: "x", poste: "decouverte", cout: 0.123, nouveauxGagnants: [{ id: "1" }] });
  assert.deepEqual(lignePassage("x", "pubs_meta", { erreur: "e" }), { le: "x", poste: "pubs_meta", cout: 0, nouveauxGagnants: [], erreur: "e" });
});

test("pubs Meta lancées sous le plafond du passage ; crédit total sur les clés lisibles", () => {
  assert.deepEqual(argumentsPubsMeta({ compte: "kairn", plafond: 1.5, transcription: 0, minutes: 30, dryRun: true }), ["--sources", "meta_ads", "--plafond", "1.5", "--transcription-max", "0", "--minutes-max", "30", "--compte", "kairn", "--dry-run"]);
  assert.equal(creditTotal([{ reste: 2 }, { reste: null }, { reste: 3.5 }]), 5.5);
  assert.equal(creditTotal([{ reste: null }]), null);
});
