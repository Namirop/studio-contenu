import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { estMotOutil, grouper } from "./groupes.ts";

const g = (texte: string) => grouper(texte.split(" ")).map((x) => x.join(" "));

test("on coupe sur la ponctuation, jamais après un mot outil", () => {
  assert.deepEqual(g("Enregistrer, c'est pas apprendre. C'est reporter."), ["Enregistrer,", "c'est pas apprendre.", "C'est reporter."]);
  assert.deepEqual(g("Cinq minutes par jour, et ce que t'as vu, tu le gardes."), ["Cinq minutes par jour,", "et ce que t'as vu,", "tu le gardes."]);
});

test("un bloc trop long est recoupé là où le mot de gauche n'est pas un mot outil", () => {
  const r = grouper("Dès qu'un TikTok t'apprend un truc".split(" "));
  for (const groupe of r.slice(0, -1)) assert.ok(!estMotOutil(groupe[groupe.length - 1]), groupe.join(" "));
  assert.ok(r.every((x) => x.length <= 6));
});

test("aucune fin de groupe sur un mot outil sur les 9 lignes de la vidéo 1", () => {
  const edl = JSON.parse(readFileSync(new URL("../../../../videos/1/derush/edl.json", import.meta.url), "utf8"));
  for (const l of edl.lignes) {
    const groupes = grouper(l.mots.map((m: { mot: string }) => m.mot));
    console.log(l.numero, groupes.map((x) => x.join(" ")).join(" | "));
    for (const groupe of groupes) assert.ok(!estMotOutil(groupe[groupe.length - 1]), `${l.numero} : ${groupe.join(" ")}`);
  }
});
