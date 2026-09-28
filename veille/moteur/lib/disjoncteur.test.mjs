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

test("scénario runner : coupe quand le cumul de colonne (échecs compris) dépasse l'estimation de +50 %", () => {
  // Reproduit la surveillance du runner : estimeCol, cumul des coûts réels (appels OK + appels
  // échoués/tronqués, désormais comptés), verifierCout après chaque coût.
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  const estimeCol = 1.0;
  let cumul = 0;
  const ajouter = (cout) => {
    cumul += cout;
    d.verifierCout("colonne", estimeCol, cumul);
  };
  assert.doesNotThrow(() => ajouter(0.4)); // 0,4
  assert.doesNotThrow(() => ajouter(0.4)); // 0,8
  assert.doesNotThrow(() => ajouter(0.3)); // 1,1 (appel tronqué compté), encore < 1,5
  assert.throws(() => ajouter(0.5), ErreurDisjoncteur); // 1,6 > 1,5 → coupe
});

test("les compteurs d'échec sont indépendants par requête", () => {
  const d = creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 });
  d.noterEchec("req-C");
  d.noterEchec("req-D");
  assert.equal(d.noterEchec("req-C"), 2);
});
