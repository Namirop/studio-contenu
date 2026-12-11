import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { ajouterReleves, derniersReleves, lireReleves, nouvelles, observationDepuisContenu, serie } from "./releves-contenus.mjs";
import { depuisTiktok } from "./sources/tiktok.mjs";

const item = (id, vues, extra = {}) => ({
  id, text: "x", createTimeISO: "2026-12-01T10:00:00.000Z", playCount: vues, diggCount: 1, collectCount: 2, shareCount: 3, commentCount: 4,
  authorMeta: { name: "createur", fans: 500 }, webVideoUrl: `https://www.tiktok.com/@createur/video/${id}`, hashtags: [{ name: "anglais" }, { name: "" }], ...extra,
});

test("observation : compteurs, abonnés, hashtags lus dans le brut, slides réelles d'un carrousel", () => {
  const video = observationDepuisContenu(depuisTiktok(item("1", 100), "FR", new Date("2026-12-10")), { le: "2026-12-10T08:00:00Z", origine: "tiktok:compte:createur" });
  assert.deepEqual([video.vues, video.enregistrements, video.abonnes, video.slides, video.createur], [100, 2, 500, null, "createur"]);
  assert.deepEqual(video.hashtags, ["anglais"]);
  const carrousel = depuisTiktok(item("2", 50, { isSlideshow: true, slideshowImageLinks: [{ downloadLink: "a" }, { downloadLink: "b" }, { downloadLink: "c" }] }), "FR", new Date("2026-12-10"));
  const o = observationDepuisContenu(carrousel, { le: "2026-12-10T08:00:00Z", origine: "base", texteCouverture: "3 erreurs" });
  assert.equal(o.slides, 3);
  assert.equal(o.texte_couverture, "3 erreurs");
});

test("ajout seul : une collecte ajoute des lignes, n'écrase rien, et ne double pas un même instant", () => {
  const f = join(mkdtempSync(join(tmpdir(), "releves-")), "releves.jsonl");
  const o = (id, le, vues) => ({ plateforme: "tiktok", id, le, vues });
  assert.equal(ajouterReleves([o("1", "2026-12-01T00:00:00Z", 10), o("2", "2026-12-01T00:00:00Z", 5)], f), 2);
  assert.equal(ajouterReleves([o("1", "2026-12-01T00:00:00Z", 10), o("1", "2026-12-03T00:00:00Z", 40)], f), 1);
  const tout = lireReleves(f);
  assert.equal(tout.length, 3);
  assert.deepEqual(serie(tout, "1").map((x) => x.vues), [10, 40]);
  assert.equal(derniersReleves(tout).get("1").vues, 40);
  assert.deepEqual(nouvelles([o("3", "a", 1), o("3", "a", 1)], []).length, 1);
});
