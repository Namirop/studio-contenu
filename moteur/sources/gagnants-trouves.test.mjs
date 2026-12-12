import assert from "node:assert/strict";
import { test } from "node:test";

import { accueillirGagnants } from "./gagnants-trouves.mjs";

const g = (id, o = {}) => ({ id, createur: "a", langue: "fr", cible: "langues", decouvert_par: "mot-cle", le: "2026-12-14T07:00:00Z", jugement: { statut: "gagnant_portee", ratio: 6 }, contenu: { id, format: "video", lien: `https://t/${id}`, texte: "t", hashtags: ["h"], motcle: "m", sousTitres: null }, ...o });

/** Services simulés : ce qui a été appelé, et avec quel plafond. */
function simuler({ fiches = {}, file = {}, vtt = {} } = {}) {
  const vu = { releves: [], videos: [], commentaires: [], file: [], archives: [] };
  return { vu, s: {
    fiches: () => new Map(Object.entries(fiches)), file: () => file, relever: (chemin) => vu.releves.push(chemin),
    sousTitres: async (c) => vtt[c.id] ?? null,
    videos: async ({ gagnants, plafond }) => { vu.videos.push([gagnants.map((x) => x.id), plafond]); return { parId: { 2: { transcription: [{ start: 0, end: 1, text: "bonjour" }], plans: [] } }, cout: 0.01 }; },
    commentaires: async ({ gagnants, plafond }) => { vu.commentaires.push([gagnants.map((x) => x.id), plafond]); return { parId: { 1: [{ texte: "super", likes: 3 }] }, cout: 0.02 }; },
    mettreEnFile: async (l) => vu.file.push(...l), archiver: (l) => vu.archives.push(...l),
  } };
}

test("gagnants : une fiche existante reçoit un relevé, un nouveau entre en file avec transcription et commentaires", async () => {
  const { vu, s } = simuler({ fiches: { 9: "f9.md" }, file: { 8: {} }, vtt: { 1: [{ start: 0, end: 1, text: "salut" }] } });
  const r = await accueillirGagnants({ gagnants: [g("1"), g("1"), g("2"), g("8"), g("9")], compte: "kairn", gestionnaire: {}, plafond: 0.1, s });
  assert.deepEqual(r.nouveaux.map((x) => x.id), ["1", "2"]);
  assert.ok(Math.abs(r.cout - 0.03) < 1e-9);
  assert.deepEqual(vu.releves, ["f9.md"]);
  assert.deepEqual(vu.videos, [[["2"], 0.1]]); // seule la vidéo sans sous-titres est transcrite
  assert.ok(Math.abs(vu.commentaires[0][1] - 0.09) < 1e-9);
  assert.deepEqual(vu.file.map((x) => [x.id, x.transcription[0].text, x.commentaires.length]), [["1", "salut", 1], ["2", "bonjour", 0]]);
  assert.deepEqual([vu.archives[0].motcle, vu.archives[0].commentaires], ["m", ["super"]]);
});

test("gagnants : sans budget, la fiche se fait sans appel payant", async () => {
  const { vu, s } = simuler();
  const r = await accueillirGagnants({ gagnants: [g("1")], compte: "kairn", gestionnaire: {}, plafond: 0, s });
  assert.deepEqual([r.cout, vu.videos.length, vu.commentaires.length, vu.file.length], [0, 0, 0, 1]);
});
