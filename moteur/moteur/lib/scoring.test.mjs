// moteur/lib/scoring.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chargerOr, normaliser, recouvrement, verdictTexte, principalSeul } from "./scoring.mjs";

const or = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "projets", "kairn", "donnees", "or-a-remplir.md");

test("chargerOr lit les 14 lignes de la grille et un id connu", () => {
  const g = chargerOr(or);
  assert.equal(Object.keys(g).length, 14);
  const robin = g["7642009435614842145"];
  assert.equal(robin.visage, "oui");
  assert.equal(robin.dans_niche, "oui");
  assert.equal(robin.sous_niche, "révision");
});

test("verdictTexte : exact / partiel / faux (rappel des mots du corrigé)", () => {
  assert.equal(verdictTexte("apprendre les maths vite", "apprendre les maths vite"), "exact");
  assert.equal(verdictTexte("apprendre les maths rapidement avec quatre techniques", "apprendre les maths"), "partiel");
  assert.equal(verdictTexte("apprendre les maths", "combien ça coûte"), "faux");
});

test("normaliser ignore casse, accents, ponctuation", () => {
  assert.equal(normaliser("Peut-être ; Maybe !"), "peut etre maybe");
});

test("principalSeul retire les segments [sec.] et les notes entre parenthèses", () => {
  const p = principalSeul("Peut-être ; Maybe (principal) ; École [sec.] ; @hola_en_francais [sec.]");
  assert.ok(p.includes("Maybe"));
  assert.ok(!p.includes("École"));
  assert.ok(!p.includes("hola"));
});

test("recouvrement : identiques = 1, disjoints = 0", () => {
  assert.equal(recouvrement("le chat noir", "le chat noir"), 1);
  assert.equal(recouvrement("le chat", "un chien"), 0);
});
