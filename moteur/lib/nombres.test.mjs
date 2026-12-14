import assert from "node:assert/strict";
import { test } from "node:test";

import { nombresEnChiffres, nombresEnLettres } from "./nombres.mjs";

test("nombres en lettres : français, anglais, ordinaux", () => {
  const cas = {
    "la règle du quatre-vingt-vingt": [80, 20], "quatre vingt vingt": [80, 20], "the eighty-twenty rule": [80, 20],
    "dix-sept, vingt et un, soixante-douze": [17, 21, 72], "quatre-vingt-dix-neuf pour cent": [99, 100],
    "cinq cents mots en deux mille vingt-six": [500, 2026], "mille neuf cent cinquante": [1950], "one hundred and five words": [105],
    "cinq six fois": [5, 6], "trois, quatre": [3, 4], "la première et la troisième technique": [1, 3], "rien à compter ici": [],
  };
  for (const [texte, attendu] of Object.entries(cas)) assert.deepEqual(nombresEnLettres(texte), attendu, texte);
});

test("nombres en chiffres : virgule, point et séparateur de milliers normalisés", () => {
  assert.deepEqual(nombresEnChiffres("f(2,7), 80-20, 1 000 mots en 2026 et 2x+3"), ["2.7", "80", "20", "1000", "2026", "2", "3"]);
});
