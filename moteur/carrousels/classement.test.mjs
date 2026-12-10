import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { classerCandidates, ordonner } from "./classement.mjs";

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
