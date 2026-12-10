import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classerCandidates, enTete, ordonner } from "./classement.mjs";
import { imagesAEviter } from "../lib/compte.mjs";
import { messageImages } from "./redaction.mjs";

const config = { moteur: { redaction: "cli", classement: "cli", secours: "api" }, modeles: { classement: "claude-haiku-4-5" }, couts: { estimationsUsd: { classementParSlide: 0.02 } } };
const slide = { type: "mecanisme", numero: 1, nom: "n", titre: ["t"], corps: "c", refs: ["x"] };

test("classement par claude -p : aperçus posés sur disque, ordre du modèle, candidates oubliées à la fin", async () => {
  const d = mkdtempSync(join(tmpdir(), "cand-"));
  try {
    const c = ["a", "b", "c"].map((id) => { const f = join(d, `${id}.jpg`); writeFileSync(f, "x"); return { id, apercu: f, source: "unsplash" }; });
    let vu;
    const appel = async (o) => { vu = { ...o, fichiers: readdirSync(o.cwd).sort() }; return { resultat: { classement: [{ id: "c", note: 9, raison: "r" }, { id: "a", note: 4, raison: "r" }] } }; };
    const { ordre, notes } = await classerCandidates(slide, c, "consigne", { client: null, config, gabarit: "science", appelCli: appel });
    assert.deepEqual(ordre.map((x) => x.id), ["c", "a", "b"]);
    assert.equal(notes.get("c").note, 9);
    assert.deepEqual(vu.outils, ["Read"]);
    assert.deepEqual(vu.fichiers, ["01.jpg", "02.jpg", "03.jpg"]);
    assert.match(vu.consigne, /id=b — fichier 02\.jpg/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test("CLI en échec sans clé API : erreur claire, aucun appel payant", async () => {
  const c = [{ id: "a", apercu: "x" }, { id: "b", apercu: "y" }];
  await assert.rejects(classerCandidates(slide, c, "", { client: null, config, appelCli: async () => { throw new Error("hors ligne"); } }), /pas de secours par l'API/);
});

test("ordonner : un id cité deux fois ne duplique pas la candidate", () => {
  const c = [{ id: "a" }, { id: "b" }];
  assert.deepEqual(ordonner(c, [{ id: "b" }, { id: "b" }]).ordre.map((x) => x.id), ["b", "a"]);
});

test("images à éviter : la consigne du classement porte la liste de la cible, une cible sans liste ne change rien", async () => {
  const eviter = imagesAEviter("kairn", "langues");
  assert.deepEqual(eviter, ["salle de classe", "cartes de vocabulaire", "fiches"]);
  const d = mkdtempSync(join(tmpdir(), "cand-"));
  try {
    const c = ["a", "b"].map((id) => { const f = join(d, `${id}.jpg`); writeFileSync(f, "x"); return { id, apercu: f, source: "unsplash" }; });
    const consignes = [];
    const appel = async (o) => { consignes.push(o.consigne); return { resultat: { classement: [] } }; };
    await classerCandidates(slide, c, "brief", { client: null, config, eviter, appelCli: appel });
    await classerCandidates(slide, c, "brief", { client: null, config, eviter: imagesAEviter("kairn", "etudiants"), appelCli: appel });
    await classerCandidates(slide, c, "brief", { client: null, config, appelCli: appel });
    assert.match(consignes[0], /IMAGES À ÉCARTER pour ce public : salle de classe ; cartes de vocabulaire ; fiches\./);
    assert.doesNotMatch(consignes[1], /ÉCARTER/);
    assert.equal(consignes[1], consignes[2]);
  } finally { rmSync(d, { recursive: true, force: true }); }
  assert.equal(enTete(slide, "brief", []), enTete(slide, "brief"));
  assert.deepEqual(imagesAEviter("kairn", "lecteurs"), ["salle de classe", "élèves"]);
  assert.deepEqual(imagesAEviter("kairn", "texte libre d'un vieux carrousel"), []);
});

test("images à éviter : le message des requêtes d'images porte la même liste", () => {
  const avec = messageImages({ sujet: "s", cible: "enregistreurs" }, "Slide 1");
  assert.match(avec, /IMAGES À ÉVITER pour ce public : salle de classe ; élèves\./);
  assert.equal(messageImages({ sujet: "s", cible: "etudiants" }, "Slide 1"), "Carrousel « s » :\nSlide 1");
  assert.equal(messageImages({ sujet: "s" }, "Slide 1"), "Carrousel « s » :\nSlide 1");
});
