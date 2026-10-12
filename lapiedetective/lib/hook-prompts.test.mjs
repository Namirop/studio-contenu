import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NB_IMAGES_TITRE } from "./hook.mjs";
import { lireBlocs, prompt } from "./scenes.mjs";
import { consigneVerification, noterDefaut } from "./verification.mjs";

const blocsCommuns = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "blocs-communs.md"), "utf8");

test("prompts : plus de consigne « place libre en haut » (testée puis retirée le 08/10), cadrage inchangé", () => {
  const blocs = lireBlocs(blocsCommuns);
  for (const fond of ["[DÉCOR] A hall.", "[FOND UNI] The magpie waves."]) {
    const p = prompt({ type: "P", scene: fond }, blocs);
    assert.ok(!/top quarter/i.test(p));
    assert.ok(p.includes(blocs.cadrage));
  }
});

test("le titre fixe ne couvre que les 3 premières images", () => {
  assert.equal(NB_IMAGES_TITRE, 3);
});

test("haut_occupe : mineur partout, bloquant seulement pour l'image 1 (même en image stricte)", () => {
  const d = { code: "haut_occupe", niveau: "bloquant", detail: "le visage touche la bande du titre", remarquable: true };
  assert.equal(noterDefaut(d, false).effectif, "mineur");
  assert.equal(noterDefaut(d, true).effectif, "mineur"); // images 2 et 3 : strictes, mais ce défaut reste mineur
  assert.equal(noterDefaut(d, true, { premiere: true }).effectif, "bloquant");
  assert.equal(noterDefaut({ ...d, remarquable: false }, true, { premiere: true }).effectif, "mineur"); // test des 1,5 s
});

test("consigne de vérification : haut_occupe seulement avec un titre fixe, bloquant à l'image 1 seulement", () => {
  const base = { type: "P", phrase: "x", scene: "[DÉCOR] A hall." };
  assert.ok(!consigneVerification({ ...base, numero: 1 }).includes("haut_occupe"));
  assert.match(consigneVerification({ ...base, numero: 1, titreFixe: true }), /\[haut_occupe\][^\n]*BLOQUANT pour cette image n° 1/);
  assert.match(consigneVerification({ ...base, numero: 2, titreFixe: true }), /\[haut_occupe\][^\n]*MINEUR/);
});
