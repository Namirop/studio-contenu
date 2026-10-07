import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { corrigerGrille, estAutre } from "./format.mjs";

const cat = (nom, nb, ex = [nom]) => ({ nom, definition: `déf ${nom}`, nb, exemples: ex.map((id) => ({ id })) });

test("estAutre : seulement le nom exact « autre » (« d'autres astuces » n'en est pas une)", () => {
  assert.equal(estAutre({ nom: "Autre" }), true);
  assert.equal(estAutre({ nom: " autre " }), true);
  assert.equal(estAutre({ nom: "Appel à s'abonner pour d'autres astuces" }), false);
});

test("corrigerGrille : fusion (nb additionnés, 2 exemples, à la place de la première) et renommage", () => {
  const g = { hook_visuel: [cat("A", 20, ["a1", "a2"]), cat("X", 3), cat("R", 5, ["r1"]), cat("B", 6)], sujet: [cat("Histoire", 2)] };
  const r = corrigerGrille(g, [
    { type: "fusion", axe: "hook_visuel", de: ["A", "R", "B"], vers: "Mascotte", definition: "d" },
    { type: "renommer", axe: "sujet", de: "Histoire", vers: "Destins", definition: "d2" },
  ]);
  assert.deepEqual(r.hook_visuel.map((c) => [c.nom, c.nb]), [["Mascotte", 31], ["X", 3]]);
  assert.deepEqual(r.hook_visuel[0].exemples, [{ id: "a1" }, { id: "a2" }]);
  assert.deepEqual(r.hook_visuel[0].fusionDe, ["A", "R", "B"]);
  assert.equal(r.sujet[0].nom, "Destins");
  assert.equal(r.sujet[0].ancienNom, "Histoire");
  assert.equal(g.hook_visuel.length, 4); // l'original n'est pas modifié
});

test("corrigerGrille : une catégorie citée absente lève (jamais appliquée en silence)", () => {
  assert.throws(() => corrigerGrille({ fin: [cat("A", 1)] }, [{ type: "renommer", axe: "fin", de: "Z", vers: "Y" }]), /absente/);
});

test("le fichier de corrections du projet lapiedetective est bien formé", () => {
  const f = join(import.meta.dirname, "..", "..", "projets", "lapiedetective", "corrections-grille-v1.json");
  const { corrections } = JSON.parse(readFileSync(f, "utf8"));
  assert.ok(corrections.length >= 8);
  for (const c of corrections) assert.ok(["fusion", "renommer"].includes(c.type) && c.axe && c.vers);
});

test("segmentsVersGroupes : segments de rupture → une étiquette par vidéo (trou = version précédente)", async () => {
  const { segmentsVersGroupes } = await import("./format.mjs");
  assert.deepEqual(segmentsVersGroupes([{ de: 0, a: 7 }, { de: 8, a: 9 }], 10), [..."AAAAAAAABB"]);
  assert.deepEqual(segmentsVersGroupes([{ de: 0, a: 2 }, { de: 5, a: 6 }], 7), [..."AAAAABB"]);
  assert.deepEqual(segmentsVersGroupes([{ de: 0, a: 29 }], 3), [..."AAA"]);
});
