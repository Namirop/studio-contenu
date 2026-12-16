import assert from "node:assert/strict";
import { test } from "node:test";
import { cleExemple, enBulle, insecables, lireExemple, questionsAffichees } from "./exemple.mjs";

test("lireExemple : la première ligne de la section, null si elle est vide ou absente", () => {
  assert.equal(lireExemple("# V\r\n\r\n## Exemple\r\n\r\n- « a » veut dire « b ».\r\n\r\n## Script final\r\n1. x"), "« a » veut dire « b ».");
  assert.equal(lireExemple("## Exemple\n\n## Script final\n1. x"), null);
  assert.equal(lireExemple("## Script final\n1. x"), null);
});

test("cleExemple : une phrase ou une langue différente ne partage jamais un cache", () => {
  assert.equal(cleExemple("« a »", "fr"), cleExemple("« a »", "fr"));
  assert.notEqual(cleExemple("« a »", "fr"), cleExemple("« a ! »", "fr"));
  assert.notEqual(cleExemple("« a »", "fr"), cleExemple("« a »", "en"));
});

test("enBulle : l'idée et son sens ; une phrase sans définition tient en une ligne", () => {
  assert.deepEqual(enBulle("« I'm rooting for you » veut dire « je te soutiens »."), { titre: "« I'm rooting for you »", sous: "= je te soutiens" });
  assert.deepEqual(enBulle("Le miel ne se périme jamais."), { titre: "Le miel ne se périme jamais" });
});

test("questionsAffichees : quatre au plus, le trou montré, aucun mot changé", () => {
  const q = questionsAffichees({ langue: "fr", questions: [{ format: "CLOZE", texte: "x", payload: { sentence: "« I'm ____ for you »" } }, { format: "MCQ", texte: "Que veut dire « a » ?" }, ...Array(4).fill({ format: "EXPLAIN", texte: "e" })] });
  assert.equal(q.length, 4);
  assert.deepEqual(q[0], { format: "Texte à trou", texte: insecables("« I'm ___ for you »") });
  assert.equal(q[1].texte.replace(/\u00a0/g, " "), "Que veut dire « a » ?");
});
