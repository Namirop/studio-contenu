import assert from "node:assert/strict";
import { test } from "node:test";

import { blocPub, langueEcartee, languesAdressees } from "./langue-adressee.mjs";

const pub = (annonceur, champs = {}) => ({
  annonceur, representante: { texte: "Unlock the beauty of German", titre: "", cta: "Install now" },
  analyse: { hook: "kochen", video: { hook_ecrit: null, structure: [{ debut_s: 0, fin_s: 3, etape: "mot répété" }] } },
  mesures: { transcription: [{ start: 0, end: 1, text: "kochen" }] }, ...champs,
});

test("une langue hors de celles du compte écarte la pub ; indécise ou inconnue, elle reste", () => {
  assert.equal(langueEcartee("ar", ["fr", "en"]), "ar");
  for (const l of ["fr", "en", "xx", null, undefined]) assert.equal(langueEcartee(l, ["fr", "en"]), null);
});

test("le modèle reçoit les paroles et les textes à l'écran, pas seulement le texte de la pub", () => {
  const bloc = blocPub(pub("SpeakUp"), 1);
  for (const t of ["paroles : kochen", "mot répété", "Unlock the beauty of German", "Install now"]) assert.ok(bloc.includes(t), t);
  assert.ok(blocPub(pub("Image", { mesures: null, analyse: { hook: "STUDY", video: null } }), 2).includes("paroles : (aucune)"));
});

/** Canal simulé : chaque appel rend la réponse suivante, une liste de [n, langue]. */
const canal = (...reponses) => async () => ({ resultat: { resultats: reponses.shift().map(([n, adressee]) => ({ n, enseignee: "de", adressee })) } });
const attendues = ["fr", "en"];

test("les verdicts reviennent dans l'ordre ; un oubli du modèle rend null", async () => {
  const { langues } = await languesAdressees([pub("a"), pub("b"), pub("c")], { attendues, appel: canal([[2, "AR"], [1, "en"]], [[1, "ar"]]) });
  assert.deepEqual(langues, ["en", "ar", null]);
});

test("une langue qui écarte la pub est relue seule : en désaccord, la pub est gardée", async () => {
  const { langues } = await languesAdressees([pub("a"), pub("b")], { attendues, appel: canal([[1, "hi"], [2, "fr"]], [[1, "en"]]) });
  assert.deepEqual(langues, ["xx", "fr"]);
  assert.equal(langueEcartee(langues[0], attendues), null);
});

test("un lot en échec garde ses pubs", async () => {
  const appel = async () => { throw new Error("panne"); };
  assert.deepEqual((await languesAdressees([pub("a")], { attendues, appel })).langues, [null]);
});
