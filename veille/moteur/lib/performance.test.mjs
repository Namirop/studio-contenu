import assert from "node:assert/strict";
import { test } from "node:test";

import { mediane, medianeGlissante, lift, statutAge, contrastes } from "./performance.mjs";

const JOUR = 86_400_000;
const t = (jours) => Date.UTC(2026, 8, 29) - jours * JOUR; // dateMs à partir de l'âge

test("médiane", () => {
  assert.equal(mediane([10, 20, 30]), 20);
  assert.equal(mediane([10, 20, 30, 40]), 25);
  assert.equal(mediane([]), null);
});

test("médiane glissante : N plus proches dans le temps, hors épinglés et hors trop jeunes", () => {
  const cible = { id: "c", dateMs: t(20), vues: 999, isPinned: false, jours: 20 };
  const tous = [
    cible,
    { id: "a", dateMs: t(18), vues: 100, isPinned: false, jours: 18 }, // proche
    { id: "b", dateMs: t(22), vues: 200, isPinned: false, jours: 22 }, // proche
    { id: "loin", dateMs: t(200), vues: 5000, isPinned: false, jours: 200 }, // lointain
    { id: "pin", dateMs: t(19), vues: 1, isPinned: true, jours: 19 }, // épinglé, exclu
    { id: "jeune", dateMs: t(3), vues: 1, isPinned: false, jours: 3 }, // < 7 j, exclu
  ];
  // n=2 → voisins a (100) et b (200) → médiane 150. La cible, l'épinglé et le jeune sont exclus.
  assert.equal(medianeGlissante(cible, tous, { n: 2, ageMinJours: 7 }), 150);
  // n=3 → a, b, loin → médiane 200.
  assert.equal(medianeGlissante(cible, tous, { n: 3, ageMinJours: 7 }), 200);
});

test("médiane glissante : null si aucun voisin éligible", () => {
  const cible = { id: "c", dateMs: t(2), vues: 10, isPinned: false, jours: 2 };
  const tous = [cible, { id: "jeune", dateMs: t(1), vues: 5, isPinned: false, jours: 1 }];
  assert.equal(medianeGlissante(cible, tous, { n: 10, ageMinJours: 7 }), null);
});

test("lift", () => {
  assert.equal(lift(300, 100), 3);
  assert.equal(lift(300, null), null);
});

test("règle d'âge : réussite à tout âge, flop seulement si assez vieux, sinon en attente", () => {
  assert.equal(statutAge({ jours: 1, lift: 2 }, 7), "reussite"); // jeune mais au-dessus
  assert.equal(statutAge({ jours: 1, lift: 0.4 }, 7), "en_attente"); // jeune et en dessous
  assert.equal(statutAge({ jours: 30, lift: 0.4 }, 7), "flop"); // vieux et en dessous
  assert.equal(statutAge({ jours: 30, lift: 1 }, 7), "reussite"); // pile à la médiane
  assert.equal(statutAge({ jours: 30, lift: null }, 7), "en_attente"); // pas de médiane
});

test("contrastés : haut et bas par lift, en_attente exclus, sans recouvrement", () => {
  const items = [
    { id: "r1", lift: 5, statut: "reussite" },
    { id: "r2", lift: 3, statut: "reussite" },
    { id: "r3", lift: 1.2, statut: "reussite" },
    { id: "f1", lift: 0.8, statut: "flop" },
    { id: "f2", lift: 0.5, statut: "flop" },
    { id: "f3", lift: 0.2, statut: "flop" },
    { id: "att", lift: 0.6, statut: "en_attente" }, // exclu
  ];
  // 6 tranchés, pct 0.3 → ceil(1.8)=2 par côté.
  const c = contrastes(items, 0.3);
  assert.deepEqual(c.hauts, ["r1", "r2"]);
  assert.deepEqual(c.bas, ["f3", "f2"]); // du plus bas au moins bas
  assert.ok(!c.hauts.some((id) => c.bas.includes(id)));
});

test("contrastés : jeu trop petit, pas de recouvrement (nCote borné à la moitié)", () => {
  const items = [
    { id: "r1", lift: 3, statut: "reussite" },
    { id: "f1", lift: 0.3, statut: "flop" },
  ];
  const c = contrastes(items, 0.15); // ceil(0.3)=1, borné à floor(2/2)=1
  assert.deepEqual(c.hauts, ["r1"]);
  assert.deepEqual(c.bas, ["f1"]);
});
