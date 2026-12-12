import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { motifsAlerte, poserAlerte } from "./alerte.mjs";

test("alerte : crédit sous le seuil ou illisible, postes en échec", () => {
  assert.deepEqual(motifsAlerte({ credit: 30, seuil: 5, erreurs: [] }), []);
  assert.match(motifsAlerte({ credit: 4.2, seuil: 5, erreurs: [] })[0], /4\.20 \$, sous le seuil de 5 \$/);
  assert.equal(motifsAlerte({ credit: null, seuil: 5, erreurs: ["decouverte : x"] }).length, 2);
});

test("alerte : le fichier est posé, puis retiré au passage sans problème", () => {
  const fichier = join(mkdtempSync(join(tmpdir(), "alerte-")), "a.txt");
  assert.equal(poserAlerte(["Crédit bas"], { le: "2026-12-14T07:00:00Z", journal: "j", fichier }), true);
  assert.match(readFileSync(fichier, "utf8"), /Crédit bas/);
  assert.equal(poserAlerte([], { le: "x", journal: "j", fichier }), false);
  assert.equal(existsSync(fichier), false);
});
