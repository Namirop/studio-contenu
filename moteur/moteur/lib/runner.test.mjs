import assert from "node:assert/strict";
import { test } from "node:test";
import { texte0_3DepuisMots } from "./runner.mjs";

test("texte0_3DepuisMots : concatène les mots < 3 s en gardant les espaces de tête", () => {
  const mots = [
    { start: 0, end: 0.06, word: " Je" },
    { start: 0.06, end: 0.2, word: " ne" },
    { start: 0.2, end: 0.5, word: " comprends" },
    { start: 2.9, end: 3.2, word: " pas" }, // début < 3 : inclus
    { start: 3.1, end: 3.4, word: " pourquoi" }, // début ≥ 3 : exclu
  ];
  assert.equal(texte0_3DepuisMots(mots), "Je ne comprends pas");
});

test("texte0_3DepuisMots : apostrophes recollées (join sans séparateur)", () => {
  const mots = [
    { start: 0.1, end: 0.3, word: " c" },
    { start: 0.3, end: 0.5, word: "'est" },
    { start: 0.5, end: 0.8, word: " tout" },
  ];
  assert.equal(texte0_3DepuisMots(mots), "c'est tout");
});

test("texte0_3DepuisMots : vide si aucun mot avant 3 s, ou liste vide", () => {
  assert.equal(texte0_3DepuisMots([{ start: 5, end: 6, word: " tard" }]), "");
  assert.equal(texte0_3DepuisMots([]), "");
  assert.equal(texte0_3DepuisMots(null), "");
});
