import assert from "node:assert/strict";
import { test } from "node:test";

import { acteurDe, marquesDesPages, motDeMarque } from "./marques.mjs";

const TEXTE = "Struggling to learn a new language? With our tutor, speak like a native from day one.";
const pub = (pageId, annonceur, champs = {}) => ({ pageId, annonceur, texte: `texte propre à la page ${pageId}, assez long pour compter`, creation: null, ...champs });

test("plusieurs pages au même mot propre et au même texte ne font qu'une marque", () => {
  const m = marquesDesPages([
    pub("1", "Langla: AI Language Tutor", { texte: TEXTE }), pub("2", "Langla Fluent with AI", { texte: TEXTE, creation: "asset:9" }),
    pub("3", "Langla Learn Languages with AI", { creation: "asset:9" }),
  ]);
  assert.deepEqual([...m.values()], ["Langla", "Langla", "Langla"]);
});

test("un nom proche sans texte commun, ou un texte commun sous deux noms, ne fusionne pas", () => {
  const m = marquesDesPages([
    pub("1", "The Rundown"), pub("2", "The Nation"), pub("3", "English Bites"), pub("4", "English Pro"),
    pub("5", "Mark Tilbury", { texte: TEXTE }), pub("6", "Iman Gadzhi", { texte: TEXTE }),
  ]);
  assert.deepEqual([...m.values()], ["The Rundown", "The Nation", "English Bites", "English Pro", "Mark Tilbury", "Iman Gadzhi"]);
});

test("un texte court ou un mot courant en tête ne suffit pas", () => {
  const m = marquesDesPages([
    pub("1", "Karteto Pro", { texte: "Essayez gratuitement" }), pub("2", "Karteto Kids", { texte: "Essayez gratuitement" }),
    pub("3", "AI Language Tutor", { texte: TEXTE }), pub("4", "AI Photo Studio", { texte: TEXTE }),
  ]);
  assert.equal(new Set(m.values()).size, 4);
  assert.equal(motDeMarque("App AI"), null);
});

test("deux pages au nom identique sont une marque, et gardent ce nom", () => {
  assert.deepEqual([...marquesDesPages([pub("1", "Headway App"), pub("2", "Headway app")]).values()], ["Headway App", "Headway App"]);
});

test("sans marque connue, l'acteur est l'annonceur", () => {
  assert.equal(acteurDe({ annonceur: "@robin" }), "@robin");
  assert.equal(acteurDe({ annonceur: "Langla: Your AI Tutor", marque: "Langla" }), "Langla");
});
