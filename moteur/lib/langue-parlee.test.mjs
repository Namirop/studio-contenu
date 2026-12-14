import assert from "node:assert/strict";
import { test } from "node:test";

import { codeLangue, createursAExclure, motifLangue } from "./langue-parlee.mjs";

const regle = { langues: ["fr", "en"], exemptees: ["langues"] };

test("langue de Whisper : nom anglais ou code, inconnue = null", () => {
  assert.deepEqual(["french", "EN", "Haitian Creole", "swahili", "klingon", "", undefined].map(codeLangue), ["fr", "en", "ht", "sw", null, null, null]);
});

test("motif : une langue hors du compte, sauf dans la cible qui l'enseigne ; langue inconnue, pas de verdict", () => {
  assert.match(motifLangue("sw", { ...regle, cible: "culture-g" }), /langue parlée : swahili/);
  for (const [l, cible] of [["ru", "langues"], ["fr", "culture-g"], ["en", "etudiants"], [null, "culture-g"]]) assert.equal(motifLangue(l, { ...regle, cible }), null);
});

test("à exclure : une langue étrangère suffit, ou deux transcriptions inexploitables ; ni série, ni déjà exclu", () => {
  const f = (id, createur, o = {}) => ({ type: "contenu", id, createur, cible: "culture-g", matiere_douteuse: "x", ...o });
  const fiches = [f("1", "a", { langue_parlee: "sw" }), f("2", "b"), f("3", "c"), f("4", "c", { langue_parlee: "en" }), f("5", "Parti", { langue_parlee: "sw" }), f("6", "d", { langue_parlee: "sw", matiere_douteuse: undefined }), { type: "serie", createur: "e" }];
  assert.deepEqual(createursAExclure(fiches, { ...regle, exclus: new Set(["parti"]) }), [
    { createur: "c", fiches: ["3", "4"], langues: [], raison: "2 transcriptions inexploitables" },
    { createur: "a", fiches: ["1"], langues: ["sw"], raison: "parle swahili d'après Whisper" },
  ]);
});
