import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { lireMesTests, reconnaitreAngle } from "./mestests.mjs";
import { lireVeilleCompte } from "./veille-compte.mjs";
import { ouvrirMotsCles } from "./motscles.mjs";
import { typeImage } from "./video.mjs";

const EXPLORATION = { vagueTaille: 3, seuilPromotion: 0.3, seuilRetrait: 0.1, seuilSaturation: 0.1 };

function dossierTemporaire() {
  const d = mkdtempSync(join(tmpdir(), "veille-"));
  mkdirSync(join(d, "donnees"));
  return d;
}

test("mots-clés : promotion, retrait, à resonder, puis vague suivante", () => {
  const d = dossierTemporaire();
  try {
    const mc = ouvrirMotsCles(d);
    const candidats = ["a", "b", "c", "d"];
    const plan = mc.planifier("FR", candidats, EXPLORATION);
    assert.deepEqual(plan.sondes, ["a", "b", "c"]);
    assert.deepEqual(plan.enAttente, ["d"]);

    const stats = new Map([
      ["a", { total: 20, utiles: 8, nouvellesUtiles: 5 }],
      ["b", { total: 20, utiles: 1, nouvellesUtiles: 1 }],
      ["c", { total: 20, utiles: 3, nouvellesUtiles: 0 }],
    ]);
    const { changements, saturation } = mc.evaluer("FR", stats, ["a", "b", "c"], EXPLORATION, "2026-09-24");
    assert.deepEqual(changements.map((c) => c.statut), ["actif", "retire", "surveille"]);
    assert.equal(saturation.sature, false);

    const suite = mc.planifier("FR", candidats, EXPLORATION);
    assert.deepEqual(suite.normaux, ["a"]);
    assert.deepEqual(suite.sondes, ["c", "d"]);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("mots-clés : une vague sans nouveauté utile sature le balayage", () => {
  const d = dossierTemporaire();
  try {
    const mc = ouvrirMotsCles(d);
    const stats = new Map([["a", { total: 40, utiles: 30, nouvellesUtiles: 2 }]]);
    const { saturation } = mc.evaluer("US", stats, ["a"], EXPLORATION, "2026-09-24");
    assert.equal(saturation.sature, true);
    assert.deepEqual(mc.planifier("US", ["a", "z"], EXPLORATION).sondes, []);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("mes tests : lecture du CSV et reconnaissance de l'angle par clé ou libellé", () => {
  const d = dossierTemporaire();
  try {
    writeFileSync(
      join(d, "tests.csv"),
      "﻿date;angle_teste;id_pub_source;lien_post;vues;enregistrements;visites_profil;commentaires\r\n" +
        "2026-10-01;Douleur;123;https://t/1;1200;40;12;3\r\n2026-10-03;preuve chiffrée;456;;800;10;4;0\r\n",
    );
    const tests = lireMesTests(d, lireVeilleCompte("kairn").angles);
    assert.equal(tests.length, 2);
    assert.equal(tests[0].angle, "douleur");
    assert.equal(tests[1].angle, "preuve_chiffree");
    assert.equal(tests[0].vues, "1200");
    assert.equal(reconnaitreAngle("inconnu", lireVeilleCompte("kairn").angles), null);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});

test("type d'image lu dans la signature du fichier, pas dans l'en-tête HTTP", () => {
  assert.equal(typeImage(Buffer.from("89504e470d0a1a0a", "hex")), "image/png");
  assert.equal(typeImage(Buffer.from("ffd8ffe0", "hex")), "image/jpeg");
  assert.equal(typeImage(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP")])), "image/webp");
  assert.equal(typeImage(Buffer.from("3c68746d6c", "hex")), null);
});
