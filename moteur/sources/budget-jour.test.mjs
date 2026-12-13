import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { afficherBudget, budgetDecouverte, budgetNote, chargesFixes, noterBudget } from "./budget-jour.mjs";
import { pubsMetaPrevues } from "./quotidien.mjs";

const prix = { parVideo: 0.0037, parRun: 0.001 };
const reglagesSuivis = { jours: [2, 5], jours_lents: [2], contenus: 10, plafond_passage_usd: 0.8, fiches_usd: 0.2 };
const lundi = new Date("2026-12-14T08:00:00");

test("postes fixes jour par jour : première collecte plus chère, comptes lents, plafonds", () => {
  const c = chargesFixes({ maintenant: lundi, jours: 8, postsParJour: 4, plafondPosts: 0.15, suivis: [{ nombre: 30, lent: false }, { nombre: 10, lent: true }], reglagesSuivis, metaDues: (d) => d.getDate() === 14, plafondMeta: 1.5, prix });
  assert.deepEqual(c.map((x) => x.pubs_meta), [1.5, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(c.map((x) => Math.round(x.comptes_suivis * 1000) / 1000), [0, 0.35, 0, 0, 0.238, 0, 0, 0]);
  assert.ok(Math.abs(c[0].nos_posts - 0.0602) < 1e-9);
  const beaucoup = chargesFixes({ maintenant: lundi, jours: 2, postsParJour: 400, plafondPosts: 0.15, suivis: Array(60).fill({ nombre: 10, lent: false }), reglagesSuivis, metaDues: () => false, plafondMeta: 1.5, prix });
  assert.deepEqual([beaucoup[0].nos_posts, beaucoup[1].comptes_suivis], [0.15, 0.8]);
});

test("pubs Meta à venir : aujourd'hui si elles sont dues, ensuite aux seules échéances", () => {
  const r = { depuis: "2026-12-14", intervalle_jours: 14 };
  const prevues = (jour, maintenant) => pubsMetaPrevues(new Date(`${jour}T08:00:00`), new Date(`${maintenant}T08:00:00`), r, []);
  assert.deepEqual(["2026-12-14", "2026-12-15", "2026-12-28"].map((j) => prevues(j, "2026-12-13")), [true, false, true]);
  assert.equal(prevues("2026-12-16", "2026-12-16"), true); // rattrapage
});

test("calcul impossible : réglage fixe et raison ; budget du jour noté une fois", () => {
  const b = budgetDecouverte({ compte: "kairn", maintenant: lundi, credits: [{ nom: "K1", reste: 5, limite: 5, fin: "2027-01-10T23:59:59.999Z" }, { nom: "K2", reste: null }], metaDues: () => false, note: null });
  assert.deepEqual([b.parts, b.calcul], [null, null]);
  assert.match(afficherBudget(b, { plafondJour: 2, fixe: 0.6 })[0], /impossible : .*K2.*Réglage fixe \(0\.60 \$/);
  assert.match(budgetDecouverte({ compte: "kairn", maintenant: lundi, credits: [], metaDues: () => false, note: null }).motif, /aucune clé/);
  const f = join(mkdtempSync(join(tmpdir(), "budget-")), "b.jsonl");
  assert.equal(budgetNote(lundi, f), null);
  noterBudget({ jour: "2026-12-14", budget: 1.2 }, f);
  assert.equal(budgetNote(lundi, f).budget, 1.2);
  assert.equal(budgetNote(new Date("2026-12-15T08:00:00"), f), null);
});

test("calcul complet sur le compte : répartition dans le budget, affichage ligne par clé", () => {
  const credits = ["A", "B"].map((nom) => ({ nom, reste: 5, limite: 5, fin: "2027-01-10T23:59:59.999Z" }));
  const b = budgetDecouverte({ compte: "kairn", maintenant: lundi, credits, metaDues: () => false, note: null });
  const p = b.repartition.parts;
  assert.ok(p.sondes_usd + p.photos_usd + p.bases_usd + p.rereleves_usd + p.fiches_usd <= p.plafond_usd + 1e-9);
  const L = afficherBudget(b, { plafondJour: 2, fixe: 0.6 });
  assert.equal(L.filter((l) => /^ {2}[AB] /.test(l)).length, 2);
  // Second passage du jour : le budget du premier fait foi.
  assert.equal(budgetDecouverte({ compte: "kairn", maintenant: lundi, credits, metaDues: () => false, note: { budget: 0.07 } }).calcul.budget, 0.07);
});
