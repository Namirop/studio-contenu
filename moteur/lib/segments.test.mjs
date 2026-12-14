import assert from "node:assert/strict";
import { test } from "node:test";

import { estGrossiere, segmentsFins } from "./segments.mjs";

const mots = (...l) => l.map(([start, end, word]) => ({ start, end, word }));
const long = [{ start: 0, end: 29, text: "Le premier, c'est Friends. Il aide les débutants. Et enfin le meilleur" }];
const M = mots([0.1, 0.3, " Le"], [0.3, 0.8, " premier,"], [0.9, 1, " c"], [1, 1.2, "'est"], [1.2, 1.9, " Friends."], [2.4, 2.6, " Il"], [2.6, 3, " aide"], [3, 3.2, " les"], [3.2, 4, " débutants."], [21.5, 21.7, " Et"], [21.7, 22, " enfin"], [22, 22.2, " le"], [22.2, 23, " meilleur"]);

test("un bloc de trente secondes se recoupe en phrases à leur seconde, depuis les mots", () => {
  assert.deepEqual(segmentsFins(long, M), [
    { start: 0.1, end: 1.9, text: "Le premier, c'est Friends." },
    { start: 2.4, end: 4, text: "Il aide les débutants." },
    { start: 21.5, end: 23, text: "Et enfin le meilleur" },
  ]);
});

test("une pause ou une phrase trop longue coupe aussi ; un nombre à virgule ou un mot en morceaux ne coupe pas", () => {
  const r = segmentsFins([{ start: 0, end: 30, text: "un deux 3.8 cm trois" }], mots([0, 1, " un"], [1, 2, " deux"], [4, 4.2, " 3."], [4.2, 4.4, "8"], [4.4, 5, " cm"], [5, 18, " trois"]));
  assert.deepEqual(r.map((s) => s.text), ["un deux", "3.8 cm trois"]);
});

test("segments gardés tels quels : déjà fins, sans mots, ou mots troués", () => {
  const fins = [{ start: 0, end: 4, text: "Bonjour." }];
  assert.equal(segmentsFins(fins, M), fins);
  assert.equal(segmentsFins(long, []), long);
  assert.equal(segmentsFins(long, M.slice(0, 3)), long);
  assert.equal(segmentsFins(null, M), null);
});

test("une minute sans ponctuation ni pause se recoupe assez pour ne plus être jugée grossière", () => {
  const sans = Array.from({ length: 120 }, (_, i) => ({ start: i / 2, end: (i + 1) / 2, word: ` mot${i}` }));
  const r = segmentsFins([{ start: 0, end: 60, text: sans.map((m) => m.word).join("") }], sans);
  assert.ok(r.length >= 6 && !estGrossiere(r) && Math.max(...r.map((s) => s.end - s.start)) <= 11, JSON.stringify(r.map((s) => s.end - s.start)));
});
