import assert from "node:assert/strict";
import { test } from "node:test";

import { classerAngles, repartition } from "./angles.mjs";
import { consigneComplete, trierComplet } from "./pertinence.mjs";

const pub = (annonceur) => ({ annonceur, representante: { texte: "Learn faster", titre: "", cta: "" }, analyse: { hook: "A racing simulator", promesse: "piloter une voiture", cible: "bricoleurs", video: null }, mesures: null });

test("second tri : le modèle reçoit la consigne du compte, la promesse et la cible ; un oubli rend null", async () => {
  let recu;
  const appel = async (d) => { recu = d.consigne; return { resultat: { resultats: [{ n: 1, sujet: "maquette", pertinent: false, motif: "bricolage" }] } }; };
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

test("second tri : un échec garde les pubs", async () => {
  assert.deepEqual((await trierComplet({ gagnants: [pub("a")], consigne: "x", appel: async () => { throw new Error("panne"); } })).avis, [null]);
});

test("angles : un angle hors de la liste est refusé, la répartition va du plus gros au plus petit", async () => {
  const angles = { rapidite: { libelle: "Rapide", exemple: "x" }, autre: { libelle: "Autre", exemple: "y" } };
  const rendre = (angle) => async () => ({ resultat: { resultats: [{ n: 1, angle }] } });
  assert.deepEqual(await classerAngles([pub("a")], angles, { appel: rendre("rapidite") }), ["rapidite"]);
  await assert.rejects(classerAngles([pub("a")], angles, { appel: rendre("methode") }));
  assert.deepEqual(repartition(["b", "a", "b"]).map((r) => [r.cle, r.n]), [["b", 2], ["a", 1]]);
});
