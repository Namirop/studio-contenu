import assert from "node:assert/strict";
import { test } from "node:test";

import { createursDuBanc, listeMarkdown, videosPourFile } from "./reprendre-banc.mjs";

const v = (id, nom, vues, o = {}) => ({ id, annonceur: `@${nom}`, texte: `légende | ${id}`, lien: `https://t/${id}`, langue: "fr", motcle: "retenir", metriques: { vues }, ...o });
const plancher = (l) => ({ fr: 10000, en: 25000 })[l];
const cibles = ["lecteurs", "memoire"];
const videos = [v("1", "a", 50000), v("1", "a", 50000), v("2", "a", 90000), v("3", "a", 200), v("4", "b", 12000), v("5", "c", 9000), v("6", "d", 99000), v("7", "e", 70000)];
const tri = {
  1: { cible: "lecteurs", langue: "fr" }, 2: { cible: "langues", langue: "fr" }, 3: { cible: "lecteurs", langue: "fr" },
  4: { cible: "memoire", langue: "en" }, 5: { cible: "lecteurs", langue: "fr" }, 6: { cible: "lecteurs", langue: "autre" }, 7: { cible: "incertaine", langue: "fr" },
};

test("créateurs du banc : meilleure vidéo dans la cible voulue, part sur toutes ses vidéos, plancher de la langue", () => {
  const r = createursDuBanc(videos, tri, { cibles, plancher });
  assert.deepEqual(r.map((c) => [c.createur, c.cible, c.langue, c.video.id, c.dansCible, c.total, c.auPlancher]), [
    ["a", "lecteurs", "fr", "1", 2, 3, true], // sa vidéo langues, plus vue, ne compte que dans le total
    ["b", "memoire", "en", "4", 1, 1, false], // 12 000 vues : sous le plancher anglais
    ["c", "lecteurs", "fr", "5", 1, 1, false],
  ]);
  const md = listeMarkdown(r, { cibles, planchers: { fr: 10000, en: 25000 }, note: (c) => (c.createur === "a" ? "déjà suivi" : "") });
  assert.match(md, /## Au-dessus du plancher \(1\)[^]*\| @a \| fr \| 50 000 \| 2 sur 3 \| \[légende \/ 1\]\(https:\/\/t\/1\) \| déjà suivi \|[^]*## Sous le plancher \(2\)/);
});

test("vidéos pour la file : les cibles voulues au-dessus du plancher, avec leur mot-clé et leurs paroles", () => {
  const r = videosPourFile(videos, tri, { cibles, plancher, paroles: (id) => [{ text: id }] });
  assert.deepEqual(r.map((x) => [x.id, x.cible, x.langue, x.public, x.mot, x.transcription]), [["1", "lecteurs", "fr", "fr", "fr|retenir", [{ text: "1" }]]]);
});
