import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ajouterEntonnoir, ajouterPosts, ajouterReleves, idDepuisUrl, infosSortie, lireRegistre, modifierPost, prochainId, relevesDus, dateDepuisUrl, postDuLien, ajouterApparitions, lireApparitions } from "./registre.mjs";
import { cheminsCompte } from "../lib/chemins.mjs";
import { isoParis, versIso } from "./posts.mjs";

const post = (extra = {}) => ({
  id: "kairn-tiktok-en-20261013-1", canal: "tiktok-en", plateforme: "tiktok", langue: "en",
  statut: "publie", prevu_le: null, publie_le: "2026-10-13T18:41:00+02:00",
  url: "https://www.tiktok.com/@inonear.outtheother/photo/7560000000000000000", id_plateforme: "7560000000000000000",
  format: "carrousel", cadre: "4-erreurs", cible: "etudiants",
  hook: { famille: "contradiction", fin: "Correction d'erreur ou idée reçue", texte: "4 things that stop you from remembering what you study" },
  angle: null, sujet: "ce qui empêche de retenir", slides: 7, produit: { position: 4 }, variantes: ["couverture-gravure"],
  cycle: null, bloc: null, sortie: null, script: null, ...extra,
});

const avecDossier = (f) => () => {
  const dossier = mkdtempSync(join(tmpdir(), "registre-"));
  try { f(dossier); } finally { rmSync(dossier, { recursive: true, force: true }); }
};

test("ajouterPosts : écrit une ligne par post, refuse un doublon, une valeur hors liste et un canal incohérent", avecDossier((dossier) => {
  ajouterPosts("kairn", [post()], { dossier });
  assert.equal(readFileSync(join(dossier, "registre.jsonl"), "utf8").trim().split("\n").length, 1);
  assert.throws(() => ajouterPosts("kairn", [post()], { dossier }), /déjà au registre/);
  assert.throws(() => ajouterPosts("kairn", [post({ id: "kairn-tiktok-en-20261013-2", cadre: "inconnu" })], { dossier }), /cadre hors liste/);
  assert.throws(() => ajouterPosts("kairn", [post({ id: "kairn-tiktok-en-20261013-3", langue: "fr" })], { dossier }), /ne correspondent pas au canal/);
  assert.throws(() => ajouterPosts("kairn", [post({ id: "kairn-tiktok-en-20261013-4", url: null })], { dossier }), /date et une URL/);
}));

test("à blanc : rien n'est écrit", avecDossier((dossier) => {
  ajouterPosts("kairn", [post()], { dossier, aBlanc: true });
  assert.deepEqual(lireRegistre("kairn", { dossier }), []);
}));

test("modifierPost passe un post prévu à publié ; prochainId compte par canal et par jour", avecDossier((dossier) => {
  ajouterPosts("kairn", [post({ statut: "prevu", prevu_le: "2026-10-13T18:00:00+02:00", publie_le: null, url: null, id_plateforme: null })], { dossier });
  assert.equal(prochainId("kairn", "tiktok-en", "2026-10-13", lireRegistre("kairn", { dossier })), "kairn-tiktok-en-20261013-2");
  const url = "https://www.tiktok.com/@inonear.outtheother/photo/7561111111111111111";
  const p = modifierPost("kairn", "kairn-tiktok-en-20261013-1", (x) => ({ ...x, statut: "publie", publie_le: "2026-10-13T18:41:00+02:00", url, id_plateforme: idDepuisUrl(url) }), { dossier });
  assert.equal(p.id_plateforme, "7561111111111111111");
  assert.equal(lireRegistre("kairn", { dossier })[0].statut, "publie");
}));

test("ajouterReleves : post inconnu refusé, vues en baisse refusées, passage de slide décroissant exigé", avecDossier((dossier) => {
  ajouterPosts("kairn", [post()], { dossier });
  const r = { post: "kairn-tiktok-en-20261013-1", le: "2026-10-19T17:00:00+02:00", age_h: 142, origine: "manuel", vues: 5046, likes: 338, commentaires: 0, partages: 6, enregistrements: 107, prive: { passage_slide: [78], temps_moyen_s: null, sources: null } };
  ajouterReleves("kairn", [r], { dossier });
  assert.throws(() => ajouterReleves("kairn", [{ ...r, post: "absent" }], { dossier }), /absent du registre/);
  assert.throws(() => ajouterReleves("kairn", [{ ...r, le: "2026-10-20T17:00:00+02:00", vues: 10 }], { dossier }), /vues </);
  assert.throws(() => ajouterReleves("kairn", [{ ...r, le: "2026-10-21T17:00:00+02:00", prive: { ...r.prive, passage_slide: [50, 60] } }], { dossier }), /décroît/);
}));

test("postDuLien : le lien TikTok donne le canal et l'heure, le premier post prévu du jour répond", () => {
  const lien = (compte, iso) => `https://www.tiktok.com/${compte}/photo/${(BigInt(Date.parse(iso) / 1000) << 32n) + 7n}`;
  const prevu = (id, canal, prevu_le) => ({ id, canal, statut: "prevu", prevu_le, id_plateforme: null });
  const posts = [prevu("b", "tiktok-fr", "2026-12-14T18:30:00+01:00"), prevu("a", "tiktok-fr", "2026-12-14T14:00:00+01:00"), prevu("c", "tiktok-en", "2026-12-14T18:30:00+01:00")];
  const canaux = { "tiktok-fr": { plateforme: "tiktok", compte: "@moi" }, "tiktok-en": { plateforme: "tiktok", compte: "@me" }, "instagram-fr": { plateforme: "instagram", compte: null } };
  const trouver = (url, p = posts) => postDuLien(url, { posts: p, canaux, jourDe: (d) => d.toISOString().slice(0, 10) });
  const url = lien("@moi", "2026-12-14T13:21:05Z");
  assert.deepEqual([trouver(url).post.id, trouver(url).le.toISOString()], ["a", "2026-12-14T13:21:05.000Z"]);
  assert.equal(trouver(lien("@Me", "2026-12-14T17:31:00Z")).post.id, "c");
  assert.equal(trouver(url, posts.filter((p) => p.id !== "a")).post.id, "b");
  assert.throws(() => trouver(url, [{ ...posts[1], id_plateforme: idDepuisUrl(url), statut: "publie" }]), /déjà au registre/);
  assert.throws(() => trouver(lien("@moi", "2026-12-19T13:00:00Z")), /aucun post prévu sur tiktok-fr le 2026-12-19/);
  assert.throws(() => trouver(lien("@autre", "2026-12-14T13:00:00Z")), /pas un canal/);
  assert.throws(() => trouver("https://www.instagram.com/p/Abc/"), /publier <id> <url>/);
  assert.equal(dateDepuisUrl("https://www.tiktok.com/@x/video/7696193480837598496").toISOString(), "2026-10-13T16:41:21.000Z");
});

test("ajouterEntonnoir : un jour et une source une fois, source connue", avecDossier((dossier) => {
  ajouterEntonnoir("kairn", [{ jour: "2026-12-16", arrivee: "tt-fr", visites: 41, essais: 6, inscriptions: 1 }], { dossier });
  assert.throws(() => ajouterEntonnoir("kairn", [{ jour: "2026-12-16", arrivee: "tt-fr", visites: 1, essais: 0, inscriptions: 0 }], { dossier }), /déjà présent/);
  assert.throws(() => ajouterEntonnoir("kairn", [{ jour: "2026-12-16", arrivee: "yt-fr", visites: 1, essais: 0, inscriptions: 0 }], { dossier }), /arrivée hors liste/);
}));

test("relevesDus : dernière échéance atteinte sans relevé pris après elle, un post une fois", () => {
  const p = post();
  const t = (s) => new Date(s);
  assert.deepEqual(relevesDus("kairn", t("2026-10-14T10:00:00+02:00"), { posts: [p], releves: [] }), []);
  assert.equal(relevesDus("kairn", t("2026-10-14T19:00:00+02:00"), { posts: [p], releves: [] })[0].echeance, 1);
  const pris = [{ post: p.id, le: "2026-10-19T17:00:00+02:00" }];
  assert.deepEqual(relevesDus("kairn", t("2026-10-19T18:00:00+02:00"), { posts: [p], releves: pris }), []);
  assert.equal(relevesDus("kairn", t("2026-12-10T12:00:00+01:00"), { posts: [p], releves: pris })[0].echeance, 30);
});

test("dates : heure de Paris sans fuseau, décalage d'été et d'hiver", () => {
  assert.equal(versIso("2026-10-13T18:41"), "2026-10-13T18:41:00+02:00");
  assert.equal(versIso("2026-12-14T09:05"), "2026-12-14T09:05:00+01:00");
  assert.equal(versIso("2026-12-14T09:05:00+01:00"), "2026-12-14T09:05:00+01:00");
  assert.equal(isoParis(new Date("2026-12-10T12:00:00Z")), "2026-12-10T13:00:00+01:00");
  assert.equal(idDepuisUrl("https://www.instagram.com/p/Cx1_ab-2/"), "Cx1_ab-2");
});

const SORTIE_20_10 = "fr/2026-10-20-4-erreurs-de-revision-que-font-meme-les-bons-eleves";
test("infosSortie : nombre de slides et position du produit lus dans slides.json", { skip: !existsSync(join(cheminsCompte("kairn").sorties, SORTIE_20_10)) && "sorties hors git absentes" }, () => {
  assert.deepEqual(infosSortie("kairn", SORTIE_20_10), { slides: 7, position: 4 });
  assert.equal(infosSortie("kairn", "fr/n-existe-pas"), null);
});

test("apparitions de nos posts : une ligne par date, post et recherche ; canal inconnu refusé", avecDossier((dossier) => {
  const a = { le: "2026-12-15T10:00:00.000Z", post: null, id_plateforme: "1", url: "https://www.tiktok.com/@x/photo/1", canal: "tiktok-fr", motcle: "retenir", langue: "fr", recherche: "photo", position: 4, resultats: 10, vues: 653 };
  assert.equal(ajouterApparitions("kairn", [a], { dossier }).length, 1);
  assert.equal(ajouterApparitions("kairn", [a, { ...a, motcle: "autre" }], { dossier }).length, 1);
  assert.deepEqual(lireApparitions("kairn", { dossier }).map((x) => x.motcle), ["retenir", "autre"]);
  assert.throws(() => ajouterApparitions("kairn", [{ ...a, canal: "inconnu", id_plateforme: "2" }], { dossier }), /canal/);
}));
