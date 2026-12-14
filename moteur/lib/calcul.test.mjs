import assert from "node:assert/strict";
import { test } from "node:test";

import { ratioLift, liftsCreateurChamp, hookParSujet, declinabilite, hookDominant, liftsTraitStratifie, deuxMoities, replication, liftParFenetre, etiquetteFraicheur, familleDe, tenueCategorie, replicationSansUn } from "./calcul.mjs";

const c = (id, lift, hook, sujet, adresse_tu) => ({ id, lift, hook, sujet, traits: { adresse_tu } });

test("ratioLift : médiane dans / hors, winsorisé à [0,1 ; 10], complément dégénéré ignoré", () => {
  assert.equal(ratioLift([{ lift: 4 }, { lift: 6 }], [{ lift: 1 }, { lift: 1 }]), 5);
  assert.equal(ratioLift([{ lift: 4 }], []), null);
  assert.equal(ratioLift([{ lift: 100 }], [{ lift: 1 }]), 10); // borné à ×10
  assert.equal(ratioLift([{ lift: 0.001 }], [{ lift: 1 }]), 0.1); // borné à ×0,1
  assert.equal(ratioLift([{ lift: 5 }], [{ lift: 0.01 }]), null); // complément à médiane ~nulle → ignoré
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
// Créateur dont la catégorie X a un ratio ciblé = lift(X) / lift(Y), avec n=6, nHors=6.
const blocR = (lx, ly) => [
  ...Array.from({ length: 6 }, (_, i) => ({ id: `x${lx}_${i}`, lift: lx, hook: "X", sujet: "s", traits: {} })),
  ...Array.from({ length: 6 }, (_, i) => ({ id: `y${ly}_${i}`, lift: ly, hook: "Y", sujet: "s", traits: {} })),
];

test("replication : un pattern tenu dans les deux moitiés réplique ; son inverse non", () => {
  const rep = replication({ a: bloc("X"), b: bloc("X"), c: bloc("X"), d: bloc("X") }, "hook", { minEffectif: 5 });
  const X = rep.find((r) => r.valeur === "X");
  assert.equal(X.nCreateurs, 4);
  assert.deepEqual([X.moitieA.n, X.moitieB.n], [2, 2]); // A = {a,c}, B = {b,d}
  assert.deepEqual([X.moitieA.nSup, X.moitieA.nInf], [2, 0]); // 2 créateurs > 1, 0 < 1
  assert.equal(X.totalSup, 4);
  assert.equal(X.replique, true);
  assert.equal(X.niveau, "réplique");
  const Y = rep.find((r) => r.valeur === "Y"); // ratio 0.25 partout (4 créateurs, 100 % ↓)
  assert.deepEqual([Y.moitieA.nSup, Y.moitieA.nInf], [0, 2]); // tous < 1
  assert.equal(Y.replique, false);
  assert.equal(Y.niveau, "sous_moyenne"); // ≥ 4 créateurs, ≥ 60 % ↓
  assert.equal(rep[0].valeur, "X"); // les répliquants d'abord
});

// Un créateur dont la catégorie X a le ratio voulu (lift X / lift Y), n=6 et nHors=6.
const mk = (spec) => Object.fromEntries(Object.entries(spec).map(([nom, r]) => [nom, blocR(r, 1)]));

test("niveau (règle corrigée) : réplique exige ≥2 ↑ ET ↑>↓ dans CHAQUE moitié + lift global > 1", () => {
  // adresse_tu-like : 4 ↑ / 7 ↓, lift global ≤ 1 → PAS réplique ; majorité ↓ → sous_moyenne.
  const sousMoyenne = replication(mk({ a: 2, b: 0.5, c: 2, d: 0.5, e: 2, f: 0.5, g: 2, h: 0.5, i: 0.5, j: 0.5, k: 0.5 }), "hook", { minEffectif: 5 }).find((r) => r.valeur === "X");
  assert.deepEqual([sousMoyenne.totalSup, sousMoyenne.totalInf], [4, 7]);
  assert.equal(sousMoyenne.replique, false);
  assert.equal(sousMoyenne.niveau, "sous_moyenne");

  // 7 ↑ / 7 ↓, une moitié avec ↑ ≤ ↓ → PAS réplique ; 50 % ↑ → ni tendance ni sous_moyenne → non concluant.
  const nc = replication(mk({ a: 2, c: 2, e: 2, g: 2, i: 0.5, k: 0.5, m: 0.5, b: 2, d: 2, f: 2, h: 0.5, j: 0.5, l: 0.5, n: 0.5 }), "hook", { minEffectif: 5 }).find((r) => r.valeur === "X");
  assert.deepEqual([nc.totalSup, nc.totalInf], [7, 7]);
  assert.equal(nc.replique, false);
  assert.equal(nc.niveau, "non concluant");

  // A = 5 ↑ / 1 ↓ (ok), B = 2 ↑ / 3 ↓ (↑ ≤ ↓) → pas réplique ; 7/11 = 64 % ↑, lift > 1 → tendance.
  const tend = replication(mk({ a: 2, b: 2, c: 2, d: 2, e: 2, f: 0.5, g: 2, h: 0.5, i: 2, j: 0.5, k: 0.5 }), "hook", { minEffectif: 5 }).find((r) => r.valeur === "X");
  assert.deepEqual([tend.moitieA.nSup, tend.moitieA.nInf], [5, 1]);
  assert.deepEqual([tend.moitieB.nSup, tend.moitieB.nInf], [2, 3]);
  assert.equal(tend.replique, false);
  assert.equal(tend.niveau, "tendance");
});

test("replication : règle STRICTE — 1↑/1↓ par moitié (médiane > 1) ne réplique PAS", () => {
  // A = {a,c}, B = {b,d}. Chaque moitié : un créateur ↑ (ratio 3) et un ↓ (ratio 0.5), médiane 1.75 > 1.
  const rep = replication({ a: blocR(3, 1), c: blocR(0.5, 1), b: blocR(3, 1), d: blocR(0.5, 1) }, "hook", { minEffectif: 5 });
  const X = rep.find((r) => r.valeur === "X");
  assert.deepEqual([X.moitieA.nSup, X.moitieA.nInf], [1, 1]);
  assert.deepEqual([X.moitieB.nSup, X.moitieB.nInf], [1, 1]);
  assert.ok(X.moitieA.median > 1 && X.moitieB.median > 1); // l'ancienne règle aurait dit "réplique"
  assert.equal(X.replique, false); // la stricte exige ≥ 2 ↑ par moitié
  assert.equal(X.niveau, "non concluant"); // 2 ↑ / 4 = 50 % < 60 %
});

test("replication : niveaux tendance et signature", () => {
  // tendance : 4 créateurs, 3 ↑ (≥ 60 %), mais pas 2 ↑ dans CHAQUE moitié → pas réplique.
  const tend = replication({ a: blocR(3, 1), c: blocR(3, 1), b: blocR(3, 1), d: blocR(0.5, 1) }, "hook", { minEffectif: 5 }).find((r) => r.valeur === "X");
  assert.equal(tend.totalSup, 3);
  assert.equal(tend.replique, false); // A = {a,c} 2↑, B = {b,d} 1↑1↓ → B n'a pas 2 ↑
  assert.equal(tend.niveau, "tendance");
  // signature : un seul créateur, lift ≥ ×2.
  const sig = replication({ seul: blocR(4, 1) }, "hook", { minEffectif: 5 }).find((r) => r.valeur === "X");
  assert.equal(sig.nCreateurs, 1);
  assert.equal(sig.niveau, "signature");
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

test("liftParFenetre : trois fenêtres (0–30 / 30–90 / 90–365 j)", () => {
  const J = 86_400_000;
  const now = 1_000 * J;
  const contenus = [
    { lift: 3, dateMs: now - 10 * J }, { lift: 3, dateMs: now - 20 * J }, // 0–30 j
    { lift: 1, dateMs: now - 200 * J }, { lift: 1, dateMs: now - 300 * J }, // 90–365 j
  ];
  const f = liftParFenetre(contenus, now);
  assert.equal(f.length, 3);
  assert.deepEqual([f[0].n, f[0].lift], [2, 3]);
  assert.deepEqual([f[2].n, f[2].lift], [2, 1]);
});

// Fenêtres { récent 0–30, milieu 30–90, ancien 90–365 } pour tester l'étiquette directement.
const fen = (recent, milieu, ancien) => [
  { min: 0, max: 30, n: 1, lift: recent },
  { min: 30, max: 90, n: 1, lift: milieu },
  { min: 90, max: 365, n: 1, lift: ancien },
];
test("etiquetteFraicheur : montant / stable / déclinant / saturé (brief §4.6)", () => {
  // montant : récent nettement > ancien et encore peu répandu
  assert.equal(etiquetteFraicheur(fen(2.1, 1.0, 1.1), { repanduRecent: false }), "montant");
  // même profil mais très répandu récemment → ni montant ni saturé → stable (Promesse)
  assert.equal(etiquetteFraicheur(fen(2.1, 1.0, 1.1), { repanduRecent: true }), "stable");
  // récent encore fort (2,3) bien que < ancien (3,4) → efficace partout = stable, PAS saturé (Témoignage)
  assert.equal(etiquetteFraicheur(fen(2.3, 1.2, 3.4), { repanduRecent: true }), "stable");
  // récent retombé sous la médiane ET très répandu récemment → saturé
  assert.equal(etiquetteFraicheur(fen(0.7, 0.7, 0.5), { repanduRecent: true }), "saturé");
  // récent retombé sous la médiane, peu répandu → déclinant
  assert.equal(etiquetteFraicheur(fen(0.6, 0.9, 1.2), { repanduRecent: false }), "déclinant");
});

test("replication : un écart de taux (neutre 0) suit les mêmes règles de niveau", () => {
  const mk = (createur, n, dansGagnants, horsGagnants) => [
    ...Array.from({ length: n }, (_, i) => ({ id: `${createur}d${i}`, hook: "q", lift: 1, g: i < dansGagnants })),
    ...Array.from({ length: n }, (_, i) => ({ id: `${createur}h${i}`, hook: "x", lift: 1, g: i < horsGagnants })),
  ];
  const taux = (cs) => cs.filter((c) => c.g).length / cs.length;
  const ecart = (dans, hors) => taux(dans) - taux(hors);
  const par = Object.fromEntries(["a", "b", "c", "d"].map((c) => [c, mk(c, 5, 3, 1)]));
  const q = replication(par, "hook", { ecart, neutre: 0, fort: 0.2 }).find((r) => r.valeur === "q");
  assert.equal(q.niveau, "réplique");
  const x = replication(par, "hook", { ecart, neutre: 0, fort: 0.2 }).find((r) => r.valeur === "x");
  assert.equal(x.niveau, "sous_moyenne");
});

test("familleDe et tenueCategorie", () => {
  const axes = { hook: { question: ["Question intrigante", "Question directe"], recit: ["Témoignage"] } };
  assert.equal(familleDe(axes, "hook", "Question directe"), "question");
  assert.equal(familleDe(axes, "hook", "autre"), null);
  const regle = { contenus_min: 10, createurs_min: 2, createurs_mesurables_min: 2, effectif_cote: 5 };
  const cree = (n, nDans) => Array.from({ length: n }, (_, i) => ({ hook: i < nDans ? "question" : "recit", lift: 1 }));
  const par = { a: cree(10, 5), b: cree(10, 5), c: [...cree(3, 3), { hook: "question", lift: null }] };
  assert.deepEqual(tenueCategorie(par, "hook", "question", regle), { contenus: 13, createurs: 3, mesurables: 2, tient: true });
  assert.equal(tenueCategorie(par, "hook", "question", { ...regle, createurs_mesurables_min: 3 }).tient, false);
});

test("aucun créateur seul ne décide d'un niveau : il redescend s'il ne survit pas à un retrait", () => {
  // Chaque créateur : 5 contenus X au lift donné, 5 autres à 1.
  const jeu = (lifts) => Object.fromEntries(Object.entries(lifts).map(([c, l]) => [c, [...Array(5)].flatMap(() => [{ hook: "X", lift: l }, { hook: "Y", lift: 1 }])]));
  const x = (lifts) => { const r = replicationSansUn(jeu(lifts), "hook").find((o) => o.valeur === "X"); return [r.niveauBrut, r.niveau, r.decisifs]; };
  // 3 créateurs sur 5 au-dessus : sans l'un d'eux, 2 sur 4 ne suffisent plus.
  assert.deepEqual(x({ a: 3, b: 3, c: 3, d: 0.5, e: 0.5 }), ["tendance", "non concluant", ["a", "b", "c"]]);
  // Un volume énorme chez un créateur ne change pas son poids : toujours une voix.
  const gros = jeu({ a: 0.5, b: 3, c: 3, d: 3, e: 3, f: 3, g: 3 });
  gros.a = Array(40).fill(gros.a).flat();
  assert.equal(replicationSansUn(gros, "hook").find((o) => o.valeur === "X").niveau, replicationSansUn(jeu({ a: 0.5, b: 3, c: 3, d: 3, e: 3, f: 3, g: 3 }), "hook").find((o) => o.valeur === "X").niveau);
  // Unanimité large : tient.
  assert.deepEqual(x({ a: 3, b: 3, c: 3, d: 3, e: 3, f: 3 }), ["réplique", "réplique", []]);
  // Sous la moyenne chez tous : tient ; à un créateur près : ne tient pas.
  assert.deepEqual(x({ a: 0.5, b: 0.5, c: 0.5, d: 0.5, e: 0.5 }).slice(0, 2), ["sous_moyenne", "sous_moyenne"]);
  assert.deepEqual(x({ a: 3, b: 3, c: 0.5, d: 0.5, e: 0.5 }).slice(0, 2), ["sous_moyenne", "non concluant"]);
});
