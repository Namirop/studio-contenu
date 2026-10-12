import assert from "node:assert/strict";
import { test } from "node:test";
import { comparerVersions, mediane, tableau } from "./suivi.mjs";

const videos = [
  { numero: 1, version_hook: "v1", vues: 880, restant_1s: 64, restant_2s: 39, restant_3s: 28, regardeMoyenPct: 10 },
  { numero: 2, version_hook: "v1", vues: 909, restant_1s: 77, restant_2s: 50, restant_3s: 39, regardeMoyenPct: null },
  { numero: 3, version_hook: "v1", vues: 911, restant_1s: 70, restant_2s: 46, restant_3s: 40, regardeMoyenPct: 19 },
  { numero: 6, version_hook: "v2", vues: 1200, restant_1s: 80, restant_2s: 60, restant_3s: 50, regardeMoyenPct: 22 },
];

test("mediane : paire, impaire, valeurs absentes ignorées", () => {
  assert.equal(mediane([3, 1, 2]), 2);
  assert.equal(mediane([1, 2, 3, 4]), 2.5);
  assert.equal(mediane([null, undefined, 5]), 5);
  assert.equal(mediane([]), null);
});

test("comparerVersions : médianes par lot, valeurs renseignées comptées", () => {
  const [v1, v2] = comparerVersions(videos);
  assert.equal(v1.version, "v1");
  assert.equal(v1.n, 3);
  assert.equal(v1.vues.mediane, 909);
  assert.equal(v1.restant_2s.mediane, 46);
  assert.deepEqual(v1.regardeMoyenPct, { mediane: 14.5, n: 2 });
  assert.equal(v2.restant_1s.mediane, 80);
});

test("tableau : une ligne par version, n signalé quand < 3", () => {
  const t = tableau(videos);
  assert.match(t, /\| v1 \| 3 \(1, 2, 3\) \| 909 \| 70 % \| 46 % \| 39 % \| 14\.5 % \(n=2\) \|/);
  assert.match(t, /\| v2 \| 1 \(6\) \| 1200 \(n=1\) \|/);
});
