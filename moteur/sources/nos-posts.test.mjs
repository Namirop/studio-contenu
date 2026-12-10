import assert from "node:assert/strict";
import { test } from "node:test";
import { estimer, prixClockworks, releveDepuisItem } from "./nos-posts.mjs";
import { postDepuisLigne, rapprocher } from "../stats/importer.mjs";

const item = { id: "7560000000000000000", createTime: Date.parse("2026-10-13T18:41:30+02:00") / 1000, isSlideshow: true,
  authorMeta: { name: "inonear.outtheother" }, webVideoUrl: "https://www.tiktok.com/@inonear.outtheother/photo/7560000000000000000",
  playCount: 6100, diggCount: 400, commentCount: 1, shareCount: 9, collectCount: 120 };

test("estimer : prix clockworks par contenu et par run", () => {
  const p = prixClockworks();
  assert.equal(estimer(80, 2, p), 80 * p.parVideo + 2 * p.parRun);
  assert.ok(estimer(80, 2) < 0.5, "la collecte des deux profils tient sous le plafond");
});

test("rapprocher : même post à 5 minutes près, sinon rien ; relevé de collecte au format du registre", () => {
  const ligne = { canal: "tiktok-en", langue: "en", publie_le: "2026-10-13T18:41:00+02:00", cadre: "4-erreurs", cible: "etudiants",
    hook_famille: "contradiction", hook_fin: null, hook_texte: "4 things", sujet: "s", slides: 7, produit_position: 4, variantes: [], sortie: "en/x" };
  assert.equal(rapprocher(ligne, [item]), item);
  assert.equal(rapprocher({ ...ligne, publie_le: "2026-10-13T18:50:00+02:00" }, [item]), null);
  const post = postDepuisLigne("kairn", ligne, "kairn-tiktok-en-20261013-1", item.webVideoUrl);
  assert.equal(post.id_plateforme, item.id);
  const r = releveDepuisItem(post, item, "2026-12-10T12:00:00+01:00");
  assert.deepEqual([r.vues, r.likes, r.enregistrements, r.partages, r.origine], [6100, 400, 120, 9, "collecte"]);
  assert.equal(r.age_h, Math.round((Date.parse("2026-12-10T12:00:00+01:00") - Date.parse(ligne.publie_le)) / 36e5));
});

test("clesValides : une clé dont Apify ne reconnaît pas le compte est écartée, l'ordre est gardé", async () => {
  const { clesValides } = await import("./nos-posts.mjs");
  const lire = async (t) => (t === "mauvaise" ? { compte: null, reste: null } : { compte: `c-${t}`, reste: 5 });
  const r = await clesValides([{ nom: "K5", token: "mauvaise" }, { nom: "K4", token: "a" }, { nom: "K3", token: "b" }], lire);
  assert.deepEqual(r.valides.map((c) => c.nom), ["K4", "K3"]);
  assert.deepEqual(r.ecartees, ["K5"]);
});
