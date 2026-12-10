import assert from "node:assert/strict";
import { test } from "node:test";
import { fusionner, rapprocher, releveDepuisCaptures, secondes } from "./lire-captures.mjs";

const lecture = (valeurs, extra = {}) => ({ ecran: "autre", valeurs, ...extra });

test("secondes : formats de TikTok Studio", () => {
  assert.equal(secondes("2h:06m:59s"), 7619);
  assert.equal(secondes("6m:12s"), 372);
  assert.equal(secondes("45s"), 45);
  assert.equal(secondes(null), null);
});

test("fusionner : liste coupée fondue dans la liste complète, valeurs contradictoires signalées, curseurs rassemblés", () => {
  const a = lecture({ sources: [{ nom: "For You", pct: 95 }], retention_curseur: { photo: 2, pct: 66 } });
  const b = lecture({ sources: [{ nom: "For You", pct: 95 }, { nom: "Other", pct: 2.7 }], retention_curseur: { photo: 6, pct: 12 }, vues: 945 });
  const { valeurs, ecarts } = fusionner([a, b]);
  assert.deepEqual(ecarts, []);
  assert.deepEqual(valeurs.sources, { "For You": 95, Other: 2.7 });
  assert.deepEqual(valeurs.retention, { 2: 66, 6: 12 });
  assert.deepEqual(fusionner([lecture({ vues: 945 }), lecture({ vues: 954 })]).ecarts, ["vues : 945 et 954"]);
});

test("rapprocher : par date à 5 minutes près, sinon par titre de couverture", () => {
  const posts = [{ id: "p1", publie_le: "2026-10-20T19:03:00+02:00", hook: { texte: "4 erreurs de révision que font même les bons élèves" } }];
  assert.equal(rapprocher({ publie_le_iso: "2026-10-20T19:05" }, posts).par, "date");
  assert.equal(rapprocher({ titre: "4 erreurs de revision que font meme les bons eleves" }, posts).par, "titre");
  assert.equal(rapprocher({ publie_le_iso: "2026-10-21T19:03" }, posts).post, null);
});

test("relevé de captures : passage en slide 2 depuis le curseur, audience à part, champs absents à null", () => {
  const post = { id: "p1", publie_le: "2026-10-20T19:03:00+02:00" };
  const r = releveDepuisCaptures(post, { maj_le_iso: "2026-12-09", vues: 945, temps_total_s: 7619, retention: { 2: 66, 6: 12 }, likes_par_photo: null, genre: { Male: 19, Female: 80, Other: 1 } });
  assert.equal(r.origine, "capture");
  assert.equal(r.le, "2026-12-09T23:59:00+01:00");
  assert.deepEqual(r.prive.passage_slide, [66]);
  assert.equal(r.prive.temps_moyen_s, 8.1);
  assert.equal(r.likes, null);
  assert.deepEqual(r.audience.genre, { Male: 19, Female: 80, Other: 1 });
});
