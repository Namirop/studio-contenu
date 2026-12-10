import assert from "node:assert/strict";
import { test } from "node:test";
import { lireProduit, produitPourLangue, validerProduit } from "./produit.mjs";
import { lireCompte } from "./compte.mjs";

test("produit kairn : une version française et une version anglaise, un dépôt par cible", () => {
  const p = lireProduit("kairn");
  const cibles = Object.keys(lireCompte("kairn").cibles).sort();
  assert.deepEqual(Object.keys(p.depots.fr).sort(), cibles);
  assert.deepEqual(Object.keys(p.depots.en).sort(), cibles);
  const en = produitPourLangue("kairn", "en");
  assert.match(en.fait, /spaced repetition/);
  assert.equal(en.voix.adresse, "you");
});

test("interdits revus : plus d'interdit sur la version anglaise, qui existe", () => {
  for (const langue of ["fr", "en"]) {
    const p = produitPourLangue("kairn", langue);
    assert.ok(!p.interdits.some((x) => /anglais|english/i.test(x)));
    assert.ok(!p.mots_interdits.some((x) => /anglais|english/i.test(x)));
  }
});

test("validerProduit refuse un dépôt pour une cible inconnue et une cible sans dépôt", () => {
  const p = structuredClone(lireProduit("kairn"));
  p.depots.fr.inconnue = "x";
  delete p.depots.en.langues;
  assert.throws(() => validerProduit(p, Object.keys(lireCompte("kairn").cibles)), /inconnue.*\n.*langues manque/s);
});
