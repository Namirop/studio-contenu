import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  aAnalyser, ecrireVus, enregistrerCollecte, lireVus, marquerAnalyses, nombreACollecter, registreVide, rerelevesDus, surveiller,
} from "./vus.mjs";

const c = (id, createur = "a") => ({ id, annonceur: `@${createur}`, lien: `https://www.tiktok.com/@${createur}/video/${id}` });

test("première collecte d'un compte à la taille de sa base, puis les plus récents", () => {
  let r = registreVide();
  assert.equal(nombreACollecter("a", r, { premiere: 30, suivantes: 10 }), 30);
  r = enregistrerCollecte(r, { contenus: [c("1")], comptesCollectes: ["a"], le: "2026-12-01" });
  assert.equal(nombreACollecter("a", r, { premiere: 30, suivantes: 10 }), 10);
  // Un contenu vu par une recherche par mot-clé ne compte pas comme collecte de son compte.
  r = enregistrerCollecte(r, { contenus: [c("9", "b")], le: "2026-12-02" });
  assert.equal(nombreACollecter("b", r, { premiere: 30, suivantes: 10 }), 30);
});

test("première vue gardée, dernière vue mise à jour ; un contenu analysé ne l'est jamais deux fois", () => {
  let r = enregistrerCollecte(registreVide(), { contenus: [c("1"), c("2")], le: "2026-12-01" });
  r = enregistrerCollecte(r, { contenus: [c("1")], le: "2026-12-05" });
  assert.deepEqual([r.contenus["1"].premiere_vue, r.contenus["1"].derniere_vue], ["2026-12-01", "2026-12-05"]);
  r = marquerAnalyses(r, ["1"], "2026-12-05");
  assert.deepEqual(aAnalyser([c("1"), c("2")], r).map((x) => x.id), ["2"]);
  r = marquerAnalyses(r, ["1"], "2026-12-09");
  assert.equal(r.contenus["1"].analyse_le, "2026-12-05");
  r = enregistrerCollecte(r, { contenus: [c("1")], le: "2026-12-10" });
  assert.equal(r.contenus["1"].analyse_le, "2026-12-05");
});

test("re-relevés : J+2 puis J+7 pour les contenus surveillés, pas avant, pas deux fois", () => {
  let r = enregistrerCollecte(registreVide(), { contenus: [c("1"), c("2")], le: "2026-12-01T10:00:00Z" });
  r = surveiller(r, ["1"]);
  const sans = new Map();
  assert.deepEqual(rerelevesDus(r, sans, new Date("2026-12-02T10:00:00Z")), []);
  assert.deepEqual(rerelevesDus(r, sans, new Date("2026-12-03T10:00:00Z")).map((d) => [d.id, d.echeance]), [["1", 2]]);
  const apresJ2 = new Map([["1", { le: "2026-12-03T11:00:00Z" }]]);
  assert.deepEqual(rerelevesDus(r, apresJ2, new Date("2026-12-05T10:00:00Z")), []);
  assert.deepEqual(rerelevesDus(r, apresJ2, new Date("2026-12-08T10:00:00Z")).map((d) => d.echeance), [7]);
  assert.deepEqual(rerelevesDus(surveiller(r, ["1"], false), sans, new Date("2026-12-08T10:00:00Z")), []);
});

test("registre : écrit puis relu à l'identique", () => {
  const f = join(mkdtempSync(join(tmpdir(), "vus-")), "vus.json");
  const r = enregistrerCollecte(registreVide(), { contenus: [c("1")], comptesCollectes: ["a"], le: "2026-12-01" });
  ecrireVus(r, f);
  assert.deepEqual(lireVus(f), r);
});
