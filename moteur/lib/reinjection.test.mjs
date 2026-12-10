import assert from "node:assert/strict";
import { test } from "node:test";

import { reinjecterVerbatim } from "./reinjection.mjs";

test("réinjection : chaque phrase dans son segment, verbatim ajouté sans toucher à entend", () => {
  const chrono = [
    { debut_s: 0, fin_s: 3, entend: "musique", texte_ecran: "A" },
    { debut_s: 3, fin_s: 6, entend: "voix", texte_ecran: "B" },
  ];
  const trans = [
    { start: 0.5, end: 2.5, text: "bonjour à tous" },
    { start: 3.2, end: 5.0, text: "voici la méthode" },
  ];
  const r = reinjecterVerbatim(chrono, trans);
  assert.equal(r[0].verbatim, "bonjour à tous");
  assert.equal(r[1].verbatim, "voici la méthode");
  assert.equal(r[0].entend, "musique"); // champ du modèle intact
});

test("réinjection : phrase à cheval → segment du plus grand recouvrement", () => {
  const chrono = [
    { debut_s: 0, fin_s: 3 },
    { debut_s: 3, fin_s: 6 },
  ];
  // phrase 2–5 : 1 s dans seg0 (2→3), 2 s dans seg1 (3→5) → seg1.
  const r = reinjecterVerbatim(chrono, [{ start: 2, end: 5, text: "à cheval" }]);
  assert.equal(r[0].verbatim, "");
  assert.equal(r[1].verbatim, "à cheval");
});

test("réinjection : phrase de durée nulle rattachée par contenance de l'instant", () => {
  const chrono = [{ debut_s: 0, fin_s: 3 }, { debut_s: 3, fin_s: 6 }];
  const r = reinjecterVerbatim(chrono, [{ start: 4, end: 4, text: "ponctuel" }]);
  assert.equal(r[1].verbatim, "ponctuel");
});

test("réinjection : phrase hors chronologie ignorée ; plusieurs phrases concaténées dans l'ordre", () => {
  const chrono = [{ debut_s: 0, fin_s: 5 }];
  const r = reinjecterVerbatim(chrono, [
    { start: 0.1, end: 1, text: "un" },
    { start: 1.1, end: 2, text: "deux" },
    { start: 20, end: 22, text: "hors" },
  ]);
  assert.equal(r[0].verbatim, "un deux");
});

test("réinjection : transcription vide → verbatim vides, chronologie préservée", () => {
  const chrono = [{ debut_s: 0, fin_s: 3, voit: "x" }];
  const r = reinjecterVerbatim(chrono, []);
  assert.equal(r[0].verbatim, "");
  assert.equal(r[0].voit, "x");
});
