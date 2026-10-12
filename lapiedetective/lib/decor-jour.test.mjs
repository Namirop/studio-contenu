import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserScene, lireBlocs, prompt } from "./scenes.mjs";

const blocs = {
  P: "P {SCENE}", N: "N {SCENE}", suffixe: "SUFFIXE", decor: "DECOR NUIT", decorJour: "DECOR JOUR", fondUni: "UNI", cadrage: "CADRAGE",
};

test("[DÉCOR JOUR] : mode de fond reconnu, bloc jour utilisé ; [DÉCOR] garde le bloc nocturne", () => {
  assert.equal(analyserScene("[DÉCOR JOUR] An empty room.").fond, "decor-jour");
  assert.equal(analyserScene("[DÉCOR] An empty room.").fond, "decor");
  assert.equal(analyserScene("[DECOR JOUR] x").fond, "decor-jour");
  assert.equal(analyserScene("[DÉCOR JOUR] An empty room.").texte, "An empty room.");
  assert.match(prompt({ type: "N", scene: "[DÉCOR JOUR] A room." }, blocs), /DECOR JOUR/);
  assert.match(prompt({ type: "N", scene: "[DÉCOR] A room." }, blocs), /DECOR NUIT/);
});

test("[DÉCOR JOUR] sans bloc jour : repli sur le bloc Décor", () => {
  assert.match(prompt({ type: "N", scene: "[DÉCOR JOUR] A room." }, { ...blocs, decorJour: null }), /DECOR NUIT/);
});

test("blocs-communs.md : bloc « Décor jour » lu", async () => {
  const { readFileSync } = await import("node:fs");
  const md = readFileSync(new URL("../blocs-communs.md", import.meta.url), "utf8");
  assert.match(lireBlocs(md).decorJour, /no night sky/);
});
