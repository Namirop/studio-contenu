import assert from "node:assert/strict";
import { test } from "node:test";
import { carrousels, estimerRejeu, lireVeille, SchemaLecture } from "./carrousels.mjs";
import { lireCompte } from "../lib/compte.mjs";

test("rejeu : 8 comptes suivis, 60 jours, coût maximal par poste sous le plafond du compte", () => {
  const v = lireVeille("kairn");
  assert.equal(v.comptes.length, 8);
  assert.equal(v.fenetre_jours, 60);
  const { recherches, postes, total } = estimerRejeu(v);
  assert.equal(recherches.length, 8);
  assert.ok(postes.every((p) => p.usd >= 0));
  assert.ok(total <= lireCompte("kairn").plafonds.rejeu_carrousels_usd, `${total}`);
});

test("selectionner : gagnant si vues ≥ seuil × médiane du compte", () => {
  const p = (compte, vues) => ({ annonceur: compte, metriques: { vues } });
  const r = carrousels.selectionner({ posts: [p("@a", 100), p("@a", 100), p("@a", 300), p("@b", 10)], seuil: 2 });
  assert.deepEqual(r.map((x) => x.gagnant), [false, false, true, false]);
  assert.equal(r[2].rapport, 3);
});

test("schéma de lecture : note de DA exigée en plus des champs du 12/10", () => {
  assert.ok(SchemaLecture.shape.note_da);
  assert.ok(SchemaLecture.shape.style_visuel && SchemaLecture.shape.slides);
});
