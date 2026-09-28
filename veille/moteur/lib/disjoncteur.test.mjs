// moteur/lib/disjoncteur.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { creerDisjoncteur, ErreurDisjoncteur } from "./disjoncteur.mjs";

test("le coût coupe au-delà de +50 %, pas en deçà", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  assert.doesNotThrow(() => d.verifierCout("T1", 0.1, 0.15)); // pile +50 %
  assert.doesNotThrow(() => d.verifierCout("T1", 0.1, 0.14));
  assert.throws(() => d.verifierCout("T1", 0.1, 0.16), ErreurDisjoncteur); // +60 %
});

test("une estimation nulle ou absente ne déclenche pas la garde de coût", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  assert.doesNotThrow(() => d.verifierCout("inconnu", 0, 5));
});

test("3 échecs de la même requête coupent", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  assert.equal(d.noterEchec("req-A"), 1);
  assert.equal(d.noterEchec("req-A"), 2);
  assert.throws(() => d.noterEchec("req-A"), ErreurDisjoncteur); // 3e échec
});

test("un succès remet le compteur d'échecs à zéro", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  d.noterEchec("req-B");
  d.noterEchec("req-B");
  d.noterSucces("req-B");
  assert.equal(d.noterEchec("req-B"), 1); // reparti de zéro
});

test("les compteurs d'échec sont indépendants par requête", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  d.noterEchec("req-C");
  d.noterEchec("req-D");
  assert.equal(d.noterEchec("req-C"), 2);
});
