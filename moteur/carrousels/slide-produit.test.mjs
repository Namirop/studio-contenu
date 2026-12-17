import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appliquerProduit, contenuProduit, rangDuPost } from "./slide-produit.mjs";
import { slideProduit } from "../lib/produit.mjs";

const cal = { jours: [
  { posts: [{ langue: "fr", sujet: "L1" }, { langue: "en", sujet: "R1" }, { langue: "fr", sujet: "L2" }] },
  { posts: [{ langue: "fr", sujet: "L3" }, { langue: "en", sujet: "R2" }] },
] };

test("rang du post : sa place parmi les posts de sa langue au calendrier", () => {
  assert.equal(rangDuPost(cal, "L2", "fr"), 1);
  assert.equal(rangDuPost(cal, "R2", "en"), 1);
  assert.equal(rangDuPost(cal, "X9", "fr"), null);
});

test("slide produit : titre et question tournent d'un post à l'autre, le corps dit ce que la cible colle", () => {
  const dossier = mkdtempSync(join(tmpdir(), "questions-"));
  for (const k of [1, 2]) writeFileSync(join(dossier, `lecteurs-fr-question-cadree-${k}-mobile.png`), "");
  const a = contenuProduit({ langue: "fr", cible: "lecteurs", plan: "L1" }, { cal, dossier });
  const b = contenuProduit({ langue: "fr", cible: "lecteurs", plan: "L2" }, { cal, dossier });
  assert.notEqual(a.titre, b.titre);
  assert.notEqual(a.capture, b.capture);
  assert.match(a.corps, /^Colle tes notes de lecture dans Kairn\. Il en tire des questions/);
  assert.doesNotMatch(a.titre, /#1|Pour le/);
});

test("slide produit EN : « your notes » se reprend par « them », une liste par « the list »", () => {
  assert.match(contenuProduit({ langue: "en", cible: "lecteurs", plan: "R1" }, { cal }).corps, /reading notes into Kairn\. It turns them into questions/);
  assert.match(contenuProduit({ langue: "en", cible: "langues", plan: "R1" }, { cal }).corps, /It turns the list into questions/);
  for (const c of ["langues", "lecteurs", "enregistreurs", "etudiants"]) {
    const r = slideProduit("kairn", "en", c);
    assert.doesNotMatch(`${r.colle} ${r.suite}`, /notes.*It turns it\b/);
  }
});

test("appliquerProduit pose titre, corps et capture sur la slide produit", () => {
  const c = { langue: "fr", cible: "langues", plan: "L1", slides: [{ type: "couverture" }, { type: "produit", renvoi: 1, titre: ["Pour le #1"], corps: "x" }] };
  appliquerProduit(c, { cal });
  assert.equal(c.slides[1].titre.length, 1);
  assert.match(c.slides[1].corps, /^Colle ta liste de vocabulaire dans Kairn\./);
  assert.match(c.slides[1].capture, /^langues-fr-question-cadree/);
});
