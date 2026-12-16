import { test } from "node:test";
import assert from "node:assert/strict";

import { comptesDus, enregistrerGagnants, estLent, listeProposes, plafonnerParCase, promouvoir, publicationDe } from "./comptes-suivis.mjs";

const JOUR = 86_400_000;
const maintenant = Date.parse("2026-12-15T08:00:00Z"); // un mardi
const reglages = {
  jours: [2, 5], jours_lents: [2], passages_lents: 4, contenus: 10, plafond_passage_usd: 0.8, max_par_case: 1,
  proposition: { gagnants_min: 2, fenetre_jours: 90, part_domaine_min: 0.6 },
  mise_en_veille: { sans_contenu_jours: 45, part_domaine_min: 0.3, sans_gagnant_jours: 90 },
};
const il = (j) => new Date(maintenant - j * JOUR).toISOString();
/** Gagnant découvert hier et publié il y a `j` jours. */
const g = (id, createur, cible = "langues", j = 1) => ({ id, createur, langue: "fr", cible, statut: "gagnant_portee", le: il(1), publie_le: il(j) });

test("gagnants : un inconnu devient candidat, un gagnant ne compte qu'une fois, cible la plus fréquente", () => {
  const e = enregistrerGagnants({}, [g("1", "a"), g("1", "a"), g("2", "a", "lecteurs"), g("3", "a", "lecteurs")]);
  assert.equal(e.comptes.a.statut, "candidat");
  assert.equal(e.comptes.a.gagnants.length, 3);
  assert.equal(e.comptes.a.cible, "lecteurs");
});

test("promotion : candidat → proposé avec 2 gagnants et 60 % dans le domaine ; décisions de Romain", () => {
  let e = enregistrerGagnants({}, [g("1", "a"), g("2", "a"), g("3", "b"), g("4", "b"), g("5", "c")]);
  e.comptes.a.part_domaine = 0.8;
  e.comptes.b.part_domaine = 0.4;
  e = promouvoir(e, { suivis: ["d"], refuses: ["c"], maintenant, reglages, langueDefaut: "fr" });
  assert.deepEqual(Object.fromEntries(Object.entries(e.comptes).map(([n, c]) => [n, c.statut])), { a: "propose", b: "candidat", c: "refuse", d: "suivi" });
});

test("proposition : c'est la publication des gagnants qui compte, pas leur découverte ; un compte muet n'est pas proposé", () => {
  let e = enregistrerGagnants({}, [g("1", "vieux", "langues", 1200), g("2", "vieux", "langues", 1300), g("3", "muet"), g("4", "muet"), g("5", "bon"), g("6", "bon")]);
  for (const [nom, j] of [["vieux", 2], ["muet", 60], ["bon", 2]]) Object.assign(e.comptes[nom], { part_domaine: 1, dernier_contenu: il(j) });
  const regles = { suivis: [], refuses: [], maintenant, reglages, langueDefaut: "fr" };
  e = promouvoir(e, regles);
  assert.deepEqual(Object.values(e.comptes).map((c) => c.statut), ["candidat", "candidat", "propose"]);
  // Proposé à tort, ou resté sans réponse jusqu'à ne plus convenir : il redevient candidat.
  e.comptes.vieux.statut = "propose";
  assert.equal(promouvoir(e, regles).comptes.vieux.statut, "candidat");
  assert.equal(promouvoir(e, regles).comptes.bon.statut, "propose");
});

test("date de publication : celle du contenu, sinon celle que porte l'id TikTok", () => {
  assert.equal(new Date(publicationDe({ id: "7106589053495069957" })).toISOString().slice(0, 10), "2022-06-07");
  assert.equal(publicationDe({ id: "7106589053495069957", publie_le: "2022-06-08" }), Date.parse("2022-06-08"));
});

test("mise en veille d'un suivi : sans contenu, hors domaine, sans gagnant depuis 90 jours", () => {
  const base = { statut: "suivi", langue: "fr", cible: "langues", gagnants: [g("1", "x", "langues", 10)], suivi_depuis: il(200) };
  const e = promouvoir({ comptes: {
    vide: { ...base, dernier_contenu: il(60) },
    hors: { ...base, dernier_contenu: il(2), part_domaine: 0.1 },
    muet: { ...base, dernier_contenu: il(2), gagnants: [g("1", "x", "langues", 120)] },
    bon: { ...base, dernier_contenu: il(2), part_domaine: 0.9 },
  } }, { suivis: ["vide", "hors", "muet", "bon"], refuses: [], maintenant, reglages, langueDefaut: "fr" });
  assert.deepEqual(Object.fromEntries(Object.entries(e.comptes).map(([n, c]) => [n, c.statut])), { vide: "en_veille", hors: "en_veille", muet: "en_veille", bon: "suivi" });
});

test("plafond par case : le moins rentable passe en veille", () => {
  const e = plafonnerParCase({ comptes: { a: { statut: "suivi", langue: "fr", cible: "langues", gagnants: [g("1", "a")] }, b: { statut: "suivi", langue: "fr", cible: "langues", gagnants: [] } } }, 1, maintenant);
  assert.equal(e.comptes.a.statut, "suivi");
  assert.equal(e.comptes.b.statut, "en_veille");
});

test("fréquence : mardi et vendredi, un compte lent le mardi seulement, pas deux fois le même jour", () => {
  const lent = { statut: "suivi", passages: [1, 2, 3, 4].map((j) => ({ le: il(j * 3), nouveauxGagnants: 0 })) };
  const vif = { statut: "suivi", passages: [{ le: il(3), nouveauxGagnants: 1 }] };
  const fait = { statut: "suivi", passages: [{ le: new Date(maintenant).toISOString(), nouveauxGagnants: 0 }] };
  assert.equal(estLent(lent, 4), true);
  assert.deepEqual(comptesDus({ comptes: { lent, vif, fait } }, maintenant, reglages), ["lent", "vif"]);
  const vendredi = maintenant + 3 * JOUR;
  assert.deepEqual(comptesDus({ comptes: { lent, vif } }, vendredi, reglages), ["vif"]);
});

test("liste des proposés ; un gagnant encore incertain ne compte pas pour son créateur", () => {
  assert.deepEqual(enregistrerGagnants({}, [g("1", "a", "incertaine")]).comptes, {});
  const md = listeProposes({ comptes: { a: { statut: "propose", langue: "fr", cible: "langues", part_domaine: 0.8, propose_le: il(0), gagnants: [{ ...g("1", "a"), lien: "https://t/1" }] } } }, "kairn");
  assert.match(md, /## @a — fr \/ langues/);
  assert.match(md, /https:\/\/t\/1/);
});
