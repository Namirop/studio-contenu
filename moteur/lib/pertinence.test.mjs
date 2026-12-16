import assert from "node:assert/strict";
import { test } from "node:test";

import { classerAngles, repartition } from "./angles.mjs";
import { consigneComplete, trierComplet, trierPertinence } from "./pertinence.mjs";

const pub = (annonceur) => ({ annonceur, representante: { texte: "Learn faster", titre: "", cta: "" }, analyse: { hook: "A racing simulator", promesse: "piloter une voiture", cible: "bricoleurs", video: null }, mesures: null });

test("premier tri : un doute et un oubli sont gardés, seul un hors sujet prouvé par le texte sort", async () => {
  const appel = async () => ({ resultat: { resultats: [{ n: 0, langue: "EN", verdict: "doute" }, { n: 1, langue: "fr", verdict: "hors_sujet" }] } });
  const { decisions } = await trierPertinence({ messages: ["a", "b", "c"].map((annonceur) => ({ annonceur, texte: "x" })), consigne: "x", appel });
  assert.deepEqual(decisions, [{ pertinent: true, langue: "en" }, { pertinent: false, langue: "fr" }, { pertinent: true, langue: "xx" }]);
});

test("second tri : le modèle reçoit la consigne du compte, la promesse et la cible ; un oubli rend null", async () => {
  let recu = "";
  // « a » est hors sujet à chaque lecture ; « b » n'est jamais citée, même redemandée.
  const appel = async (d) => { recu += d.consigne; return { resultat: { resultats: d.consigne.includes("annonceur : a") ? [{ n: 1, sujet: "maquette", pertinent: false, motif: "bricolage" }] : [] } }; };
  const { avis } = await trierComplet({ gagnants: [pub("a"), pub("b")], consigne: "CONSIGNE DU COMPTE", appel });
  assert.deepEqual(avis, [{ pertinent: false, motif: "bricolage" }, null]);
  for (const t of ["CONSIGNE DU COMPTE", "promesse : piloter une voiture", "cible : bricoleurs"]) assert.ok(recu.includes(t), t);
});

test("second tri : hors sujet à la première lecture, pas à la seconde : la pub reste", async () => {
  const reponses = [false, true];
  const appel = async () => { const pertinent = reponses.shift(); return { resultat: { resultats: [{ n: 1, sujet: "x", pertinent, motif: pertinent ? null : "outil" }] } }; };
  assert.deepEqual((await trierComplet({ gagnants: [pub("a")], consigne: "x", appel })).avis, [{ pertinent: true, motif: null }]);
});

test("second tri : les exclusions propres au contenu s'ajoutent à la consigne", () => {
  assert.equal(consigneComplete({ consigne: "BASE\n", contenu: { version: 1, exclusions: [] } }), "BASE");
  assert.equal(consigneComplete({ consigne: "BASE", contenu: { version: 2, exclusions: ["outil de travail"] } }), "BASE\n- outil de travail ;");
});

test("second tri : une pub oubliée par le modèle est redemandée une fois", async () => {
  const reponses = [[1], [1]];
  const appel = async () => ({ resultat: { resultats: reponses.shift().map((n) => ({ n, sujet: "x", pertinent: true, motif: null })) } });
  assert.equal((await trierComplet({ gagnants: [pub("a"), pub("b")], consigne: "x", appel })).avis.filter(Boolean).length, 2);
  assert.equal(reponses.length, 0);
});

test("second tri : un échec garde les pubs", async () => {
  assert.deepEqual((await trierComplet({ gagnants: [pub("a")], consigne: "x", appel: async () => { throw new Error("panne"); } })).avis, [null]);
});

test("angles : un angle hors de la liste est refusé, la répartition va du plus gros au plus petit", async () => {
  const angles = { rapidite: { libelle: "Rapide", exemple: "x" }, autre: { libelle: "Autre", exemple: "y" } };
  const rendre = (angle) => async () => ({ resultat: { resultats: [{ n: 1, angle, angle_precision: "x" }] } });
  assert.deepEqual((await classerAngles([pub("a")], angles, { appel: rendre("rapidite") })).angles, [{ angle: "rapidite", angle_precision: null }]);
  assert.deepEqual((await classerAngles([pub("a")], angles, { appel: rendre("methode") })).angles, [null]);
  assert.deepEqual(repartition(["b", "a", "b"]).map((r) => [r.cle, r.n]), [["b", 2], ["a", 1]]);
});
