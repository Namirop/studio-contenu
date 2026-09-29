import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";

import { schemaGrille, promptGrille, formaterGrille } from "./grille.mjs";

const CONFIG = { niche: { description: "apprendre et retenir" }, pilote: { grille: { modele: "anthropic/claude-sonnet-5.5" } } };

test("schéma grille : 4 axes de catégories, convertible en JSON Schema", () => {
  const cat = { nom: "liste", definition: "N trucs pour X", exemples: [{ id: "1" }, { id: "2" }], nb: 12 };
  const ok = { hook: [cat], sujet: [cat], structure: [cat], format: [cat] };
  assert.ok(schemaGrille.safeParse(ok).success);
  assert.ok(!schemaGrille.safeParse({ hook: [cat] }).success); // axes manquants
  assert.doesNotThrow(() => z.toJSONSchema(schemaGrille));
});

test("prompt grille : sépare hook et sujet, nomme les 4 axes", () => {
  const p = promptGrille(CONFIG.niche);
  for (const mot of ["hook", "sujet", "structure", "format"]) assert.ok(p.includes(mot));
  assert.ok(/ne JAMAIS/i.test(p));
});

test("rendu grille : Markdown avec liens d'exemples et alerte « autre » > 10 %", () => {
  const grille = {
    hook: [
      { nom: "liste", definition: "N trucs", exemples: [{ id: "a" }], nb: 8 },
      { nom: "autre", definition: "reste", exemples: [], nb: 2 }, // 2/10 = 20 % > 10 %
    ],
    sujet: [], structure: [], format: [],
  };
  const md = formaterGrille({ grille, lienParId: { a: "https://tiktok.com/a" }, nContenus: 10 }, CONFIG);
  assert.ok(md.includes("[a](https://tiktok.com/a)"));
  assert.ok(/« autre » 20 %/.test(md));
  assert.ok(md.includes("## À revoir"));
});
