import assert from "node:assert/strict";
import { test } from "node:test";
import { listesFermees, lireCompte, validerCompte } from "./compte.mjs";

test("compte kairn : 4 canaux, 3 cibles en test + etudiants pour l'historique", () => {
  const c = lireCompte("kairn");
  assert.deepEqual(Object.keys(c.canaux).sort(), ["instagram-en", "instagram-fr", "tiktok-en", "tiktok-fr"]);
  const enTest = Object.entries(c.cibles).filter(([, x]) => x.statut === "test").map(([id]) => id).sort();
  assert.deepEqual(enTest, ["enregistreurs", "langues", "lecteurs"]);
  assert.equal(c.cibles.etudiants.statut, "historique");
  assert.deepEqual(Object.values(c.canaux).map((x) => x.arrivee).sort(), ["ig-en", "ig-fr", "tt-en", "tt-fr"]);
});

test("listes fermées : cadres, familles de hook et variantes du registre", () => {
  const l = listesFermees(lireCompte("kairn"));
  assert.ok(l.cadres.includes("4-erreurs") && l.cadres.includes("tier-list"));
  assert.deepEqual(l.familles_hook, ["question", "promesse", "contradiction", "defi", "etiquette", "recit"]);
});

test("validerCompte refuse une langue de canal absente de la marque et deux arrivées identiques", () => {
  const c = structuredClone(lireCompte("kairn"));
  c.marque.langues = ["fr"];
  assert.throws(() => validerCompte(c), /langue en absente/);
  const d = structuredClone(lireCompte("kairn"));
  d.canaux["instagram-fr"].arrivee = "tt-fr";
  assert.throws(() => validerCompte(d), /même arrivée/);
});
