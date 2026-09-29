import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";

import { schemaPasse2, promptPasse2, valeurFinale, CHAMPS } from "./passe2.mjs";

const GRILLE = {
  axes: {
    hook: [{ nom: "Techniques illégales", definition: "d" }, { nom: "Autre", definition: "d" }],
    sujet: [{ nom: "Révision", definition: "d" }, { nom: "Autre", definition: "d" }],
    structure: [{ nom: "Liste", definition: "d" }, { nom: "Autre", definition: "d" }],
    format: [{ nom: "Face caméra", definition: "d" }, { nom: "Carrousel", definition: "d" }, { nom: "Autre", definition: "d" }],
  },
  traits: {
    public: { valeurs: ["large", "cible", "tres_etroit"], desc: "d" },
    promesse: { valeurs: ["facilite", "rapidite", "aucune"], desc: "d" },
    ouverture: { valeurs: ["question", "affirmation"], desc: "d" },
    chiffre_hook: { desc: "d" }, mot_transgressif: { desc: "d" }, adresse_tu: { desc: "d" },
  },
};

test("schéma passe 2 : une catégorie par axe + traits, batché, convertible JSON Schema", () => {
  const s = schemaPasse2(GRILLE);
  const cl = {
    index: 0, hook: "Techniques illégales", sujet: "Révision", structure: "Liste", format: "Carrousel",
    traits: { public: "large", promesse: "facilite", ouverture: "question", chiffre_hook: true, mot_transgressif: false, adresse_tu: true },
  };
  assert.ok(s.safeParse({ classements: [cl] }).success);
  assert.ok(!s.safeParse({ classements: [{ ...cl, hook: "Inconnu" }] }).success); // hors grille
  assert.ok(!s.safeParse({ classements: [{ ...cl, traits: { ...cl.traits, public: "moyen" } }] }).success);
  assert.doesNotThrow(() => z.toJSONSchema(s));
});

test("prompt passe 2 : liste les catégories des 4 axes + les traits", () => {
  const p = promptPasse2({ description: "apprendre" }, GRILLE);
  assert.ok(p.includes("Techniques illégales") && p.includes("Carrousel"));
  for (const t of ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"]) assert.ok(p.includes(t));
});

test("valeurFinale : accord Luna/gemini gagne, sinon arbitrage Sonnet, sinon Luna", () => {
  assert.equal(valeurFinale("A", "A", "B"), "A"); // accord L/G l'emporte même si Sonnet diffère
  assert.equal(valeurFinale("A", "B", "C"), "C"); // désaccord → Sonnet
  assert.equal(valeurFinale("A", "B", null), "A"); // désaccord sans arbitrage → Luna
  assert.equal(valeurFinale(true, true, false), true);
});

test("CHAMPS : 4 axes + 6 traits", () => {
  assert.equal(CHAMPS.length, 10);
  for (const c of ["hook", "sujet", "structure", "format", "public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"]) assert.ok(CHAMPS.includes(c));
});
