import assert from "node:assert/strict";
import { test } from "node:test";

import { enrichir, contrastesInNiche, ecartPrefiltreNiveau1, enNicheN1 } from "./arret-a.mjs";

const JOUR = 86_400_000;
const t = (jours) => Date.UTC(2026, 8, 29) - jours * JOUR;
const CATS = { langues: { type: "niche" }, hors_niche: { type: "hors" }, indetermine: { type: "indetermine" } };

test("enNicheN1 : oui/partiel dans la niche, non hors", () => {
  assert.equal(enNicheN1({ dans_niche: "oui" }), true);
  assert.equal(enNicheN1({ dans_niche: "partiel" }), true);
  assert.equal(enNicheN1({ dans_niche: "non" }), false);
  assert.equal(enNicheN1(undefined), false);
});

test("enrichir : lift via médiane glissante + statut d'âge + jugement niveau 1", () => {
  const contenus = [
    { id: "a", dateMs: t(20), metriques: { vues: 1000 }, isPinned: false, jours: 20, format: "video" },
    { id: "b", dateMs: t(22), metriques: { vues: 100 }, isPinned: false, jours: 22, format: "video" },
    { id: "c", dateMs: t(24), metriques: { vues: 100 }, isPinned: false, jours: 24, format: "video" },
  ];
  const niveau1 = { a: { dans_niche: "oui", sous_niche: "langues" }, b: { dans_niche: "non", sous_niche: "hors_niche" } };
  const e = enrichir(contenus, niveau1, { n: 10, ageMin: 7 });
  const a = e.find((x) => x.id === "a");
  assert.equal(a.med, 100); // médiane des voisins b,c
  assert.equal(a.lift, 10);
  assert.equal(a.statut, "reussite");
  assert.equal(a.dansNiche, true);
  assert.equal(e.find((x) => x.id === "b").dansNiche, false);
});

test("contrastesInNiche : ne prend que les contenus dans la niche", () => {
  const enrichis = [
    { id: "r", lift: 5, statut: "reussite", dansNiche: true },
    { id: "f", lift: 0.2, statut: "flop", dansNiche: true },
    { id: "hors", lift: 9, statut: "reussite", dansNiche: false }, // exclu
  ];
  const c = contrastesInNiche(enrichis, 0.5);
  assert.ok(c.hauts.includes("r"));
  assert.ok(c.bas.includes("f"));
  assert.ok(!c.hauts.includes("hors") && !c.bas.includes("hors"));
});

test("écart pré-filtre / niveau 1 : taux de désaccord dans la niche vs hors", () => {
  const classifications = [
    { id: "1", categorie: "langues", legende: "x" }, // pré: in
    { id: "2", categorie: "hors_niche", legende: "y" }, // pré: hors
    { id: "3", categorie: "langues", legende: "z" }, // pré: in
    { id: "4", categorie: "indetermine", legende: "w" }, // pré: hors (indétermine ni coeur ni niche)
  ];
  const niveau1 = {
    "1": { dans_niche: "oui" }, // in/in accord
    "2": { dans_niche: "oui" }, // hors/in désaccord
    "3": { dans_niche: "non" }, // in/hors désaccord
    // 4 non jugé → ignoré
  };
  const r = ecartPrefiltreNiveau1(classifications, niveau1, CATS);
  assert.equal(r.compares, 3);
  assert.equal(r.accord, 1);
  assert.equal(r.desaccord, 2);
  assert.ok(Math.abs(r.tauxDesaccord - 2 / 3) < 1e-9);
});
