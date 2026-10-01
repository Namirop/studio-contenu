import assert from "node:assert/strict";
import { test } from "node:test";

import { ratioLift, liftsCreateurChamp, hookParSujet, declinabilite, hookDominant, liftsTraitStratifie, deuxMoities, replication, liftParFenetre, etiquetteFraicheur } from "./calcul.mjs";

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

test("deuxMoities : tri par nom, index pair / impair, déterministe", () => {
  const [a, b] = deuxMoities(["d", "a", "c", "b"]);
  assert.deepEqual(a, ["a", "c"]);
  assert.deepEqual(b, ["b", "d"]);
});

// 6 contenus de `hook` à lift 4 + 6 « Y » à lift 1 → la catégorie `hook` a n=6, nHors=6, ratio 4.
const bloc = (hook) => [
  ...Array.from({ length: 6 }, (_, i) => ({ id: `${hook}${i}`, lift: 4, hook, sujet: "s", traits: {} })),
  ...Array.from({ length: 6 }, (_, i) => ({ id: `y${i}`, lift: 1, hook: "Y", sujet: "s", traits: {} })),
];
const sansX = () => Array.from({ length: 12 }, (_, i) => ({ id: `y${i}`, lift: 1, hook: "Y", sujet: "s", traits: {} }));

test("replication : un pattern tenu dans les deux moitiés réplique ; son inverse non", () => {
  const rep = replication({ a: bloc("X"), b: bloc("X"), c: bloc("X"), d: bloc("X") }, "hook", { minEffectif: 5 });
  const X = rep.find((r) => r.valeur === "X");
  assert.equal(X.nCreateurs, 4);
  assert.deepEqual([X.moitieA.n, X.moitieB.n], [2, 2]); // A = {a,c}, B = {b,d}
  assert.equal(X.replique, true);
  const Y = rep.find((r) => r.valeur === "Y"); // ratio 0.25 partout
  assert.equal(Y.replique, false);
  assert.equal(rep[0].valeur, "X"); // les répliquants d'abord
});

test("replication : pattern cantonné à une moitié ne réplique pas (B < 2 créateurs)", () => {
  const rep = replication({ a: bloc("X"), c: bloc("X"), b: sansX(), d: sansX() }, "hook", { minEffectif: 5 });
  const X = rep.find((r) => r.valeur === "X");
  assert.deepEqual([X.moitieA.n, X.moitieB.n], [2, 0]);
  assert.equal(X.replique, false);
});

test("replication : exige l'effectif minimal des DEUX côtés", () => {
  // e : X n=6 mais nHors=3 (<5) → non compté ; a,c ok (n=6,nHors=6).
  const eTropPeuHors = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `x${i}`, lift: 4, hook: "X", sujet: "s", traits: {} })),
    ...Array.from({ length: 3 }, (_, i) => ({ id: `y${i}`, lift: 1, hook: "Y", sujet: "s", traits: {} })),
  ];
  const rep = replication({ a: bloc("X"), c: bloc("X"), e: eTropPeuHors }, "hook", { minEffectif: 5 });
  const X = rep.find((r) => r.valeur === "X");
  assert.equal(X.nCreateurs, 2); // e écarté
});

test("liftParFenetre + etiquetteFraicheur", () => {
  const J = 86_400_000;
  const now = 1_000 * J;
  const contenus = [
    { lift: 3, dateMs: now - 10 * J }, // 0–30 j
    { lift: 3, dateMs: now - 20 * J },
    { lift: 1, dateMs: now - 200 * J }, // 90–365 j
    { lift: 1, dateMs: now - 300 * J },
  ];
  const f = liftParFenetre(contenus, now);
  assert.equal(f[0].n, 2);
  assert.equal(f[0].lift, 3);
  assert.equal(f[2].n, 2);
  assert.equal(f[2].lift, 1);
  assert.equal(etiquetteFraicheur(f, 0.5), "stable"); // récent>ancien mais part récente ≥ 0.4
  assert.equal(etiquetteFraicheur(f, 0.1), "montant"); // récent fort, encore peu répandu
});
