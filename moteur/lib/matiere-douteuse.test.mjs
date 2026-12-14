import assert from "node:assert/strict";
import { test } from "node:test";

import { jugerMatiere, sansParole } from "./matiere-douteuse.mjs";

const c = (id, text) => ({ id, texte: "Le hibou", transcription: text === null ? [] : [{ start: 0, end: 3, text }] });

test("sans parole : musique et génériques ne comptent pas, une phrase courte si", () => {
  for (const t of ["♪ Music Playing ♪", "[Musique]", "Sous-titrage Société Radio-Canada", "Thank you for watching", ""]) assert.ok(sansParole(t), t);
  for (const t of ["Comment tu dis cafetière en anglais?", "♪ intro ♪ Voici trois idées pour retenir."]) assert.ok(!sansParole(t), t);
});

test("un doute ne tient que confirmé ; sans transcription ou sans réponse, pas de verdict", async () => {
  const appels = [];
  const appel = async ({ consigne }) => {
    const seul = !consigne.includes("VIDÉO 2");
    appels.push(seul);
    const douteuse = (n) => ({ n, verdict: "douteuse", motif: "sans rapport avec le hibou" });
    if (!seul) return { resultat: { resultats: [douteuse(1), douteuse(2), { n: 3, verdict: "fiable", motif: "clair" }] } };
    return { resultat: { resultats: [consigne.includes("limite") ? { n: 1, verdict: "fiable", motif: "clair" } : douteuse(1)] } };
  };
  const r = await jugerMatiere([c("a", "I am very happy to share my experience"), c("b", "un cas limite un peu haché"), c("d", "le hibou vole la nuit sans bruit"), c("e", "le modèle oublie cette vidéo"), c("f", null), c("g", "♪ Music ♪")], { appel });
  assert.deepEqual(r, { a: "sans rapport avec le hibou", b: null, d: null, g: "aucune parole dans la transcription : musique ou générique seulement" });
  assert.deepEqual(appels, [false, true, true]);
});
