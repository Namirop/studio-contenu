import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cheminsCompte } from "../lib/chemins.mjs";
import { validerCarrousel } from "./gabarit.mjs";
import { controlerScience } from "./references.mjs";
import { exemplesScience } from "./redaction.mjs";

const d = cheminsCompte("kairn").exemplesScience;
const index = JSON.parse(readFileSync(join(d, "index.json"), "utf8"));

test("exemples science : deux par langue fournis au modèle, tous valides et sans erreur de rigueur", () => {
  for (const langue of ["fr", "en"]) {
    assert.equal(index[langue].au_modele.length, 2);
    assert.ok(index[langue].au_modele.every((f) => index[langue].tous.includes(f)));
    for (const f of index[langue].tous) {
      const c = validerCarrousel(JSON.parse(readFileSync(join(d, langue, f), "utf8")));
      assert.equal(c.gabarit, "science");
      assert.equal(c.langue, langue);
      assert.deepEqual(controlerScience(c, null).erreurs, [], `${langue}/${f}`);
    }
    const textes = exemplesScience(langue);
    assert.equal(textes.length, 2);
    assert.ok(textes.every((t) => !t.includes('"image"')), "texte seul, sans images");
  }
});
