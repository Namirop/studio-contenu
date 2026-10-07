// moteur/lib/extraction.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { instantsHook, grilleMosaique, debitParole, analyser } from "./extraction.mjs";

// --- Parties pures (toujours testées) --------------------------------------------------------

test("instantsHook : 9 images à 3/s sur 0–3 s, du 0 à 2.67 s", () => {
  const t = instantsHook(3, 3);
  assert.equal(t.length, 9);
  assert.equal(t[0], 0);
  assert.equal(t[1], 0.33);
  assert.equal(t.at(-1), 2.67);
});

test("grilleMosaique : 9 → 3×3, 6 → 3×2, 4 → 2×2", () => {
  assert.deepEqual(grilleMosaique(9), { colonnes: 3, lignes: 3 });
  assert.deepEqual(grilleMosaique(6), { colonnes: 3, lignes: 2 });
  assert.deepEqual(grilleMosaique(4), { colonnes: 2, lignes: 2 });
});

test("debitParole : mots par seconde de parole, silences exclus", () => {
  const segments = [
    { start: 0, end: 2, text: "un deux trois quatre" }, // 4 mots en 2 s
    { start: 5, end: 7, text: "cinq six" }, // 2 mots en 2 s
  ];
  const d = debitParole(segments);
  assert.equal(d.mots, 6);
  assert.equal(d.dureeParoleS, 4); // 2 + 2, pas 7
  assert.equal(d.motsParSeconde, 1.5); // 6 / 4
});

test("debitParole : sans transcription, tout à zéro", () => {
  assert.deepEqual(debitParole(null), { mots: 0, dureeParoleS: 0, motsParSeconde: 0 });
  assert.deepEqual(debitParole([]), { mots: 0, dureeParoleS: 0, motsParSeconde: 0 });
});

// --- Intégration (ffmpeg + python), sautée si les outils manquent ---------------------------

const dispo = (cmd, args) => {
  try {
    execFileSync(cmd, args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const outils = dispo("ffmpeg", ["-version"]) && dispo("python", ["--version"]);
const veille = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test(
  "analyser : 9 images de hook aux bons instants + mosaïque construite",
  { skip: outils ? false : "ffmpeg/python absents" },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "moteur-extraction-"));
    try {
      const video = join(dir, "test.mp4");
      // Vidéo synthétique verticale de 4 s (pas d'appel réseau, pas de Groq).
      execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "testsrc=duration=4:size=320x568:rate=30", "-pix_fmt", "yuv420p", video], { stdio: "ignore" });
      const { mesures, mosaique } = await analyser({ video, sortieDir: join(dir, "out"), racineVideo: veille, reglages: { transcrire: false } });
      assert.equal(mesures.hook_images.length, 9);
      assert.deepEqual(mesures.hook_images.map((f) => f.t), instantsHook(3, 3));
      assert.equal(typeof mesures.nb_plans_hook, "number");
      assert.ok(mosaique && existsSync(mosaique), "la mosaïque doit exister");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
);
