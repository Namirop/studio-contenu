import assert from "node:assert/strict";
import { test } from "node:test";

import { repartir } from "./rapport.mjs";

test("le plafond de lignes vaut pour la marque, pas pour chaque page", () => {
  const lignes = [1, 2, 3, 4].map((n) => ({ annonceur: `Langla ${n}`, marque: "Langla" }));
  const { principal, annexe } = repartir([...lignes, { annonceur: "Karteto", marque: "Karteto" }, { annonceur: "@robin" }], 3);
  assert.equal(principal.length, 5);
  assert.deepEqual(annexe.map((l) => l.annonceur), ["Langla 4"]);
});
