import assert from "node:assert/strict";
import { test } from "node:test";

import { AUCUNE, INCERTAINE, blocContenu, cibleEn, consigneTri, estPertinent, lots, trierParCible, vuPar } from "./tri-cibles.mjs";

const compte = { marque: { langues: ["fr", "en"] }, cibles: { langues: { public: { fr: "apprenants de langues" }, geste: { fr: "le vocabulaire" } }, lecteurs: { public: { fr: "lecteurs" }, geste: { fr: "lire" } } } };
const veille = { pertinence: { consigne: "x\n- les enfants" }, decouverte: { consignes_cibles: { lecteurs: "ceux qui lisent" } } };
const contenu = (id, o = {}) => ({ id, annonceur: `@${id}`, texte: "légende", hashtags: ["h"], langue: "fr", transcription: null, ...o });

test("consigne : cibles du compte, « incertaine » faute d'information, jamais « aucune » par défaut", () => {
  const c = consigneTri({ cibles: compte.cibles, langues: ["fr", "en"], exclusions: "- les enfants", consignesCibles: { lecteurs: "ceux qui lisent" } });
  assert.match(c, /- langues : apprenants de langues \(geste : le vocabulaire\)\n- lecteurs : ceux qui lisent/);
  assert.match(c, /ne réponds jamais « aucune » faute d'information/);
  assert.doesNotMatch(c, /cas de doute/);
  assert.match(c, /ignore les paroles et juge sur la légende/);
  assert.match(c, /\(fr, en ou autre\)/);
});

test("le modèle voit la légende jusqu'à 2 000 caractères, les hashtags et 1 500 caractères de paroles", () => {
  const c = contenu("a", { texte: `${"é".repeat(1999)}Z${"w".repeat(50)}`, transcription: [{ text: "p".repeat(1499) }, { text: "Qrs" }] });
  const b = blocContenu(c, 3);
  assert.match(b, /^VIDÉO 3\ncréateur : @a/);
  assert.ok(b.includes(`${"é".repeat(1999)}Z\n`) && !b.includes("w"));
  assert.ok(b.includes("hashtags : h") && !b.includes("Qrs"));
  assert.match(blocContenu(contenu("a", { texte: "" }), 1), /légende : \(vide\)[\s\S]*paroles : \(non disponibles\)/);
  // Second tri : parole entière et textes lus à l'écran.
  const complet = blocContenu({ ...c, format: "carrousel", ecrits: "- slide 1 : titre" }, 1, true);
  assert.ok(complet.includes("Qrs") && complet.includes("slide par slide) : - slide 1 : titre"));
  assert.deepEqual([vuPar(c), vuPar(contenu("b")), vuPar(c, true)], ["légende + sous-titres", "légende seule", "contenu complet"]);
});

test("lots de dix, sans doublon", () => {
  const l = lots([...Array.from({ length: 23 }, (_, i) => contenu(String(i))), contenu("0")]);
  assert.deepEqual(l.map((x) => x.length), [10, 10, 3]);
});

test("tri : sous-titres lus avant, langue du public à part, un contenu oublié par le modèle reste « incertaine »", async () => {
  const lus = [];
  const sousTitres = async (c) => { lus.push(c.id); return c.id === "a" ? [{ text: "hello" }] : null; };
  let vu;
  const appel = async (a) => { vu = a; return { resultat: { resultats: [{ n: 1, cible: "langues", langue: "en" }, { n: 2, cible: AUCUNE, langue: "fr" }] } }; };
  const contenus = [contenu("a", { transcription: undefined }), contenu("b", { transcription: undefined }), contenu("c")];
  const t = await trierParCible({ contenus, compte, veille, appel, sousTitres });
  assert.deepEqual(lus.sort(), ["a", "b"]);
  assert.match(vu.consigne, /paroles : hello/);
  assert.deepEqual(t, {
    a: { cible: "langues", langue: "en", vu: "légende + sous-titres" },
    b: { cible: AUCUNE, langue: "fr", vu: "légende seule" },
    c: { cible: INCERTAINE, langue: "fr", vu: "légende seule" },
  });
  assert.equal(contenus[0].transcription[0].text, "hello");
});

test("une vidéo en anglais ne sert pas la case française, mais reste pertinente", () => {
  const t = { cible: "langues", langue: "en" };
  assert.deepEqual([cibleEn(t, "fr"), cibleEn(t, "en"), estPertinent(t)], ["autre", "langues", true]);
  assert.deepEqual([cibleEn({ cible: AUCUNE, langue: "en" }, "fr"), cibleEn(undefined, "fr")], [AUCUNE, null]);
  assert.deepEqual([estPertinent({ cible: INCERTAINE, langue: "fr" }), estPertinent({ cible: "langues", langue: "autre" })], [false, false]);
});
