import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { carrousels, CONSIGNE_VISION, estimerRejeu, exemplesDeConsigne, exemplesRecopies, lireVeille, SchemaLecture, SEUIL_EXEMPLE_RECOPIE } from "./carrousels.mjs";
import { lireCompte } from "../lib/compte.mjs";

test("rejeu : 8 comptes suivis, 60 jours, coût maximal par poste sous le plafond du compte", () => {
  const v = lireVeille("kairn");
  assert.equal(v.comptes.length, 8);
  assert.equal(v.fenetre_jours, 60);
  const { recherches, postes, total } = estimerRejeu(v);
  assert.equal(recherches.length, 8);
  assert.ok(postes.every((p) => p.usd >= 0));
  assert.ok(total <= lireCompte("kairn").plafonds.rejeu_carrousels_usd, `${total}`);
});

test("selectionner : gagnant si vues ≥ seuil × médiane du compte", () => {
  const p = (compte, vues) => ({ annonceur: compte, metriques: { vues } });
  const r = carrousels.selectionner({ posts: [p("@a", 100), p("@a", 100), p("@a", 300), p("@b", 10)], seuil: 2 });
  assert.deepEqual(r.map((x) => x.gagnant), [false, false, true, false]);
  assert.equal(r[2].rapport, 3);
});

test("schéma de lecture : note de DA exigée en plus des champs du 12/10", () => {
  assert.ok(SchemaLecture.shape.note_da);
  assert.ok(SchemaLecture.shape.style_visuel && SchemaLecture.shape.slides);
});

// Le rejeu du 10/12 avait une consigne qui citait « page claire éditoriale, gravure en encart » en premier exemple
// de note de DA : 73 lectures sur 221 l'ont recopiée mot pour mot. Échantillon : les 221 notes de ce rejeu.
const ANCIENNE_NOTE_DA = "- note_da : la famille de direction artistique en quelques mots (ex. « page claire éditoriale, gravure en encart », « photo plein cadre, texte blanc », « capture d'app sur fond uni », « tableau tier list »), puis ce qui la distingue.";
const NOTES_REJEU = JSON.parse(readFileSync(new URL("../lib/fixtures/notes-da-rejeu-2026-12.json", import.meta.url), "utf8"));

test("vision : l'ancienne consigne est détectée, deux de ses exemples recopiés dans plus de 10 % des lectures", () => {
  const r = exemplesRecopies(ANCIENNE_NOTE_DA, NOTES_REJEU);
  assert.deepEqual(r.map((x) => x.exemple), ["page claire éditoriale, gravure en encart", "capture d'app sur fond uni"]);
  assert.ok(r[0].part > 0.3);
});

test("vision : aucun exemple de la consigne n'est recopié dans plus de 10 % des lectures de l'échantillon", () => {
  assert.deepEqual(exemplesRecopies(CONSIGNE_VISION, NOTES_REJEU, SEUIL_EXEMPLE_RECOPIE), []);
  const ligne = CONSIGNE_VISION.split("\n").find((l) => l.startsWith("- note_da"));
  assert.deepEqual(exemplesDeConsigne(ligne), [], "la note de DA ne cite plus d'exemple");
});
