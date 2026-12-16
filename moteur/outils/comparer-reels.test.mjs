import assert from "node:assert/strict";
import { test } from "node:test";

import { commun, ecartsDeVues, estimerEtapes } from "./comparer-reels.mjs";

test("le coût prévu du test à deux mots-clés tient sous 0,30 $", () => {
  const total = Object.values(estimerEtapes({ mots: 2 })).reduce((s, x) => s + x, 0);
  assert.ok(total > 0.16 && total < 0.18, String(total));
});

test("écart des vues : seulement les reels rendus par les deux, avec leurs vues", () => {
  const a = [{ code: "x", vues: 100 }, { code: "y", vues: null }, { code: "z", vues: 5 }];
  assert.deepEqual(ecartsDeVues(a, [{ code: "x", vues: 90 }, { code: "y", vues: 3 }]), [{ code: "x", a: 100, b: 90, ecart: 0.1 }]);
});

test("détail d'un post : les vues d'Instagram avant le total, une mesure absente reste null", () => {
  const d = commun.details({ code: "x", play_count: 12, metrics: { ig_play_count: 10, save_count: null } });
  assert.deepEqual([d.vues, d.vuesTotales, d.enregistrements, d.partages], [10, 12, null, null]);
});
