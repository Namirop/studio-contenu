import assert from "node:assert/strict";
import { test } from "node:test";
import { scoreFrTexte, partFrancais } from "./langue.mjs";

test("scoreFrTexte : FR élevé, EN bas, null si sans marqueur", () => {
  assert.ok(scoreFrTexte("Voici ma méthode pour réviser et tout retenir") > 0.7);
  assert.ok(scoreFrTexte("Learn this English phrase to study better") < 0.3);
  assert.equal(scoreFrTexte("🎓📚✨"), null);
});

test("partFrancais : part sur les seuls textes scorables (≥70 %)", () => {
  const r = partFrancais(["ma méthode de révision", "apprends l'anglais avec moi", "learn english now", "📚"]);
  assert.equal(r.nScorables, 3); // l'emoji seul exclu
  assert.equal(r.nFrancais, 2);
  assert.ok(Math.abs(r.part - 2 / 3) < 1e-9);
});
