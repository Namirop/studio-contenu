// moteur/lib/budget-projet.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { creerBudget, lireCumuls, journaliserCouts } from "./budget-projet.mjs";

const plafonds = { plafondBancUsd: 5, usdParExecution: 2, usdParJour: 3 };

test("le plafond par exécution borne le reste", () => {
  const b = creerBudget(plafonds, { jour: 0, banc: 0 });
  assert.equal(b.reste(), 2); // limité par usdParExecution (2), pas par jour (3) ni banc (5)
  assert.ok(b.peut(2));
  assert.ok(!b.peut(2.01));
  b.ajouter("apify", 1.5);
  assert.equal(b.total(), 1.5);
  assert.equal(b.reste(), 0.5);
  assert.ok(!b.peut(0.6));
});

test("le cumul du jour et le cumul de la phase rognent le reste", () => {
  const b = creerBudget(plafonds, { jour: 2.5, banc: 2.5 });
  // reste = min(exec 2, jour 3-2.5=0.5, banc 5-2.5=2.5) = 0.5
  assert.equal(b.reste(), 0.5);
});

test("le plafond dur du banc l'emporte quand la phase est presque épuisée", () => {
  const b = creerBudget(plafonds, { jour: 0, banc: 4.8 });
  assert.ok(Math.abs(b.reste() - 0.2) < 1e-9); // min(2, 3, 5-4.8=0.2)
});

test("un poste de coût inconnu est refusé", () => {
  const b = creerBudget(plafonds);
  assert.throws(() => b.ajouter("openai", 0.1), /poste de coût inconnu/);
});

test("journaliser cumule par jour et sur toute la phase", () => {
  const dir = mkdtempSync(join(tmpdir(), "moteur-budget-"));
  try {
    assert.deepEqual(lireCumuls(dir, "2026-09-28"), { executions: 0, banc: 0, jour: 0 });
    journaliserCouts(dir, { date: "2026-09-28", lignes: { apify: 0.5, groq: 0.1, modeles: 0.2 } });
    journaliserCouts(dir, { date: "2026-09-29", lignes: { apify: 0.3, modeles: 0.4 } });
    const j28 = lireCumuls(dir, "2026-09-28");
    assert.equal(j28.executions, 2);
    assert.ok(Math.abs(j28.jour - 0.8) < 1e-9); // seul le 28
    assert.ok(Math.abs(j28.banc - 1.5) < 1e-9); // les deux jours
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
