import assert from "node:assert/strict";
import { test } from "node:test";
import { agreger, familleDa, traitsDa } from "./carrousels-rapport.mjs";

const lecture = (note_da, textes) => ({ note_da, style_visuel: "", slides: textes.map((texte, i) => ({ n: i + 1, texte, visuel: "" })) });

test("traitsDa : page claire, gravure et source sur la plupart des slides du milieu", () => {
  const kairn = lecture("page claire éditoriale, gravure anatomique en encart", ["Couv", "Retrieval practice (Roediger, 2006)", "Spacing works, study shows", "fin"]);
  assert.deepEqual(traitsDa(kairn), { pageClaire: true, gravure: true, sources: true });
  assert.deepEqual(traitsDa(lecture("photo plein cadre, texte blanc", ["a", "b", "c"])), { pageClaire: false, gravure: false, sources: false });
});

test("familleDa et agreger : familles par compte, couvertures classées par vues ÷ médiane", () => {
  assert.equal(familleDa(lecture("capture d'app sur fond uni", [])), "capture d'app ou de notes");
  const posts = [
    { compte: "a", id: "1", carrousel: true, rapport: 3, vues: 900, lecture: lecture("tier list en tableau", ["T1"]) },
    { compte: "b", id: "2", carrousel: true, rapport: 1, vues: 100, lecture: lecture("tableau de classement", ["T2"]) },
  ];
  const r = agreger(posts);
  assert.equal(r.familles["tier list ou tableau"].comptes, 2);
  assert.equal(r.topCouvertures[0].couverture, "T1");
});
