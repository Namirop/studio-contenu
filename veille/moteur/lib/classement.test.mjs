import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";

import { schemaClassement, promptClassement, texteContenus, schemaNiveau1, promptNiveau1 } from "./classement.mjs";

const NICHE = {
  description: "apprendre et retenir",
  categories: {
    langues: { type: "niche", desc: "vocabulaire, langue" },
    revision: { type: "niche", desc: "révisions, examens" },
    hors_niche: { type: "hors", desc: "vlog, humour" },
    indetermine: { type: "indetermine", desc: "illisible" },
  },
};

test("schéma de classement : accepte une catégorie connue, refuse une inconnue", () => {
  const s = schemaClassement(NICHE.categories);
  assert.ok(s.safeParse({ classements: [{ index: 0, categorie: "langues", confiance: 0.9 }] }).success);
  assert.ok(!s.safeParse({ classements: [{ index: 0, categorie: "maths", confiance: 0.9 }] }).success);
  assert.ok(!s.safeParse({ classements: [{ index: 0, categorie: "langues", confiance: 2 }] }).success);
});

test("schéma convertible en JSON Schema (response_format OpenRouter)", () => {
  assert.doesNotThrow(() => z.toJSONSchema(schemaClassement(NICHE.categories)));
});

test("prompt : liste toutes les catégories de la config", () => {
  const p = promptClassement(NICHE);
  for (const cat of Object.keys(NICHE.categories)) assert.ok(p.includes(cat), `manque ${cat}`);
});

test("texteContenus : numérote, aplatit et tronque les légendes", () => {
  const t = texteContenus([{ texte: "ma  méthode\nde révision" }, { texte: "" }]);
  assert.equal(t, "0. ma méthode de révision\n1. (sans légende)");
});

test("schéma Niveau 1 : T1 + dans_niche + sous_niche (taxonomie config) + confiance", () => {
  const s = schemaNiveau1(NICHE.categories);
  const ok = {
    premiers_mots: "salut", promesse: "apprendre vite", hook: "question", sujet: "anglais",
    structure: ["hook", "corps"], dans_niche: "oui", sous_niche: "langues", confiance: 0.8,
  };
  assert.ok(s.safeParse(ok).success);
  assert.ok(!s.safeParse({ ...ok, sous_niche: "maths" }).success); // hors taxonomie
  assert.ok(!s.safeParse({ ...ok, dans_niche: "peut-etre" }).success);
  assert.ok(!s.safeParse({ ...ok, confiance: 1.5 }).success);
  assert.doesNotThrow(() => z.toJSONSchema(s));
  assert.ok(promptNiveau1(NICHE).includes("langues"));
});
