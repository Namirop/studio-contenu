import assert from "node:assert/strict";
import { test } from "node:test";

import { planifierFiltre, estimerFiltreApify, proposerCreateur2, selectionnerEquilibre } from "./pilote.mjs";

const PRIX = { clockworks: { parRun: 0.001, parVideo: 0.0037 } };
const config = {
  pilote: { createur1: "robin.stud", candidatsCreateur2: ["a", "b", "robin.stud"], metadataParCompte: 50 },
};

test("planifierFiltre : dédoublonne createur1, garde l'ordre, estime l'Apify par compte", () => {
  const plan = planifierFiltre(config, PRIX);
  assert.deepEqual(plan.map((p) => p.compte), ["robin.stud", "a", "b"]); // robin dédoublonné
  assert.equal(plan[0].estCreateur1, true);
  assert.equal(plan[1].estCreateur1, false);
  assert.equal(plan[0].estimationApify, 0.001 + 50 * 0.0037);
  assert.ok(Math.abs(estimerFiltreApify(plan) - 3 * (0.001 + 50 * 0.0037)) < 1e-9);
});

// Même forme que l'enregistrement réel : la décision est SOUS profil (pas au niveau racine).
const profil = (compte, part, decision, sous = "langues") => ({
  compte,
  profil: { partDansNiche: part, sousNicheDominante: sous, decision },
});

test("proposerCreateur2 : meilleur retenu par part dans la niche, createur1 exclu", () => {
  const profils = [
    profil("robin.stud", 0.95, "retenu"),
    profil("a", 0.7, "retenu"),
    profil("b", 0.82, "retenu"),
    profil("c", 0.4, "a_regarder"),
  ];
  const r = proposerCreateur2(profils, "robin.stud");
  assert.equal(r.propose, "b"); // 0.82 > 0.70 ; robin (0.95) exclu car createur1
  assert.equal(r.classement[0].compte, "b");
});

test("proposerCreateur2 : aucun candidat retenu → propose null", () => {
  const profils = [profil("robin.stud", 0.9, "retenu"), profil("a", 0.5, "a_regarder"), profil("b", 0.2, "ecarte")];
  const r = proposerCreateur2(profils, "robin.stud");
  assert.equal(r.propose, null);
});

test("selectionnerEquilibre : tourniquet entre sous-niches, meilleurs d'abord, écarte les non-retenus", () => {
  const p = (compte, sn, part, decision = "retenu") => ({ compte, sousNicheDominante: sn, partDansNiche: part, decision });
  const profils = [
    p("l1", "langues", 0.9), p("l2", "langues", 0.8), p("l3", "langues", 0.7),
    p("r1", "revision", 0.95), p("r2", "revision", 0.6),
    p("x", "lecture", 0.5, "a_regarder"), // non retenu, exclu
  ];
  const r = selectionnerEquilibre(profils, 4);
  assert.equal(r.length, 4);
  assert.ok(!r.some((c) => c.compte === "x")); // les non-retenus exclus
  // tourniquet : 1 langues (meilleur), 1 revision, puis 2e langues, 2e revision.
  assert.deepEqual(r.map((c) => c.compte), ["l1", "r1", "l2", "r2"]);
});
