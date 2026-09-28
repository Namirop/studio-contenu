// moteur/lib/taches.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { taches, schemaT1, schemaT2, schemaT4 } from "./taches.mjs";

test("les 4 tâches ont un schéma convertible en JSON Schema (response_format)", () => {
  for (const t of Object.values(taches)) {
    assert.doesNotThrow(() => z.toJSONSchema(t.schema), `toJSONSchema échoue pour ${t.id}`);
    assert.ok(t.maxSortie > 0 && t.candidats.length > 0);
  }
});

test("schéma T1 : accepte une sortie valide, refuse un sous_niche hors énumération", () => {
  const ok = schemaT1.safeParse({
    premiers_mots: "salut", promesse: "p", hook: "h", sujet: "s", structure: ["a"],
    seconde_promesse_tenue: 3, dans_niche: "oui", sous_niche: "revision",
  });
  assert.ok(ok.success);
  assert.ok(!schemaT1.safeParse({ ...ok.data, sous_niche: "maths" }).success);
});

test("schéma T2 : texte_incruste = liste {texte, instant_s}", () => {
  assert.ok(schemaT2.safeParse({ visage_premiere_image: true, texte_incruste: [{ texte: "x", instant_s: 0 }], cadrage: "gros plan", hook_visuel: "h" }).success);
  assert.ok(!schemaT2.safeParse({ visage_premiere_image: "oui", texte_incruste: [], cadrage: "", hook_visuel: "" }).success);
});

test("schéma T4 : catégorie contrainte à l'énumération", () => {
  assert.ok(schemaT4.safeParse({ commentaires: [{ index: 0, categorie: "reaction" }], citations: ["a"] }).success);
  assert.ok(!schemaT4.safeParse({ commentaires: [{ index: 0, categorie: "autre" }], citations: [] }).success);
});
