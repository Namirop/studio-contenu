import assert from "node:assert/strict";
import { test } from "node:test";

import { ratioLift, liftsCreateurChamp, hookParSujet, declinabilite, hookDominant, liftsTraitStratifie } from "./calcul.mjs";

const c = (id, lift, hook, sujet, adresse_tu) => ({ id, lift, hook, sujet, traits: { adresse_tu } });

test("ratioLift : médiane dans / médiane hors, null si vide", () => {
  assert.equal(ratioLift([{ lift: 4 }, { lift: 6 }], [{ lift: 1 }, { lift: 1 }]), 5);
  assert.equal(ratioLift([{ lift: 4 }], []), null);
});

test("liftsCreateurChamp : lift d'une catégorie vs le reste du créateur (axe)", () => {
  const contenus = [
    c("1", 6, "illegal", "maths"), c("2", 4, "illegal", "anglais"),
    c("3", 1, "liste", "maths"), c("4", 1, "liste", "anglais"),
  ];
  const r = liftsCreateurChamp(contenus, "hook");
  const illegal = r.find((x) => x.valeur === "illegal");
  assert.equal(illegal.n, 2);
  assert.equal(illegal.liftDans, 5); // médiane 4,6
  assert.equal(illegal.ratio, 5); // 5 / médiane(1,1)=1
});

test("liftsCreateurChamp : trait booléen intra-créateur", () => {
  const contenus = [c("1", 8, "h", "s", true), c("2", 2, "h", "s", false)];
  const r = liftsCreateurChamp(contenus, "adresse_tu");
  const vrai = r.find((x) => x.valeur === true);
  assert.equal(vrai.ratio, 4); // 8 / 2
});

test("hookParSujet : effectif et lift médian par couple", () => {
  const t = hookParSujet([c("1", 3, "illegal", "maths"), c("2", 5, "illegal", "maths"), c("3", 2, "illegal", "anglais")]);
  const mm = t.find((x) => x.hook === "illegal" && x.sujet === "maths");
  assert.equal(mm.n, 2);
  assert.equal(mm.liftMedian, 4);
});

test("hook dominant + traits stratifiés dans le hook dominant", () => {
  const ct = (id, lift, hook, adresse_tu) => ({ id, lift, hook, sujet: "s", traits: { adresse_tu } });
  const contenus = [
    ct("1", 6, "illegal", true), ct("2", 4, "illegal", true), ct("3", 1, "illegal", false), ct("4", 1, "illegal", false),
    ct("5", 9, "liste", true), // hors hook dominant → ignoré par la strate
  ];
  assert.equal(hookDominant(contenus), "illegal");
  const s = liftsTraitStratifie(contenus);
  assert.equal(s.hookDominant, "illegal");
  assert.equal(s.nSousEnsemble, 4); // les 4 « illegal », pas le « liste »
  const vrai = s.traits.adresse_tu.find((x) => x.valeur === true);
  assert.equal(vrai.ratio, 5); // médiane(6,4)=5 / médiane(1,1)=1, DANS le hook dominant
});

test("déclinabilité : un hook sur plusieurs sujets", () => {
  const d = declinabilite([c("1", 3, "illegal", "maths"), c("2", 4, "illegal", "anglais"), c("3", 2, "liste", "maths")]);
  const illegal = d.find((x) => x.hook === "illegal");
  assert.equal(illegal.nSujets, 2);
  assert.equal(illegal.nContenus, 2);
});
