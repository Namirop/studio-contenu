import assert from "node:assert/strict";
import { test } from "node:test";

import { niveau0, hashtagsDeLegende } from "./niveau0.mjs";

test("hashtags tirés de la légende, en minuscules", () => {
  assert.deepEqual(hashtagsDeLegende("révise bien #Bac #Révision2026 fin #FYP"), ["bac", "révision2026", "fyp"]);
  assert.deepEqual(hashtagsDeLegende(""), []);
  assert.deepEqual(hashtagsDeLegende(null), []);
});

test("niveau 0 : ratios aux vues, heure/jour dans le fuseau FR, longueur, âge", () => {
  const contenu = {
    texte: "ma méthode #bac 🎓",
    dateMs: Date.parse("2026-08-04T06:01:53.000Z"), // mardi ; 08:01 heure de Paris (été, UTC+2)
    jours: 20,
    metriques: { vues: 1000, likes: 100, enregistrements: 250, partages: 50, commentaires: 30 },
  };
  const f = niveau0(contenu, { tz: "Europe/Paris" });
  assert.equal(f.ratios.enregistrements, 0.25);
  assert.equal(f.ratios.likes, 0.1);
  assert.equal(f.ratios.commentaires, 0.03);
  assert.equal(f.heure, 8);
  assert.equal(f.jourNom, "Tue");
  assert.equal(f.jour, 2);
  assert.equal(f.jours, 20);
  assert.deepEqual(f.hashtags, ["bac"]);
  assert.equal(f.longueurLegende, Array.from("ma méthode #bac 🎓").length);
});

test("niveau 0 : zéro vue → ratios nuls, pas de division par zéro", () => {
  const f = niveau0({ texte: "x", debut: "2026-09-01", jours: 1, metriques: { vues: 0, likes: 5 } });
  assert.equal(f.ratios.likes, 0);
});
