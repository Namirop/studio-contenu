import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ecrireAtomique } from "./montage.mjs";

const dossier = () => mkdtempSync(join(tmpdir(), "montage-"));

test("ecrireAtomique : écrit dans x.part.mp4 puis renomme en x.mp4", async () => {
  const d = dossier();
  const sortie = join(d, "01-abc.mp4");
  let temp;
  await ecrireAtomique(sortie, async (f) => { temp = f; writeFileSync(f, "ok"); });
  assert.equal(temp, join(d, "01-abc.part.mp4"));
  assert.equal(readFileSync(sortie, "utf8"), "ok");
  assert.deepEqual(readdirSync(d), ["01-abc.mp4"]);
});

test("ecrireAtomique : rendu interrompu → ni sortie tronquée, ni temporaire", async () => {
  const d = dossier();
  const sortie = join(d, "01-abc.mp4");
  await assert.rejects(ecrireAtomique(sortie, async (f) => { writeFileSync(f, "tronq"); throw new Error("ffmpeg"); }), /ffmpeg/);
  assert.equal(existsSync(sortie), false);
  assert.deepEqual(readdirSync(d), []);
});

test("ecrireAtomique : un échec garde la sortie précédente intacte", async () => {
  const d = dossier();
  const sortie = join(d, "coupe.mp4");
  writeFileSync(sortie, "ancienne");
  await assert.rejects(ecrireAtomique(sortie, async (f) => { writeFileSync(f, ""); throw new Error("ffmpeg"); }));
  assert.equal(readFileSync(sortie, "utf8"), "ancienne");
});
