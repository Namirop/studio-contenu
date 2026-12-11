import assert from "node:assert/strict";
import { test } from "node:test";

import { comptesACollecter } from "./collecter-bases.mjs";

test("comptes à collecter : un par créateur à base faible, borné par son témoin le plus récent", () => {
  const t = (compte, date, statut) => ({ compte, statut, contenu: { dateMs: Date.parse(date) } });
  const temoins = [t("a", "2026-09-01", "base_faible"), t("a", "2026-09-10", "base_faible"), t("b", "2026-09-01", "gagnant_portee"), t("c", "2026-07-01", "base_faible")];
  const r = comptesACollecter(temoins, (x) => x.statut, 30);
  assert.deepEqual(r.map((c) => [c.compte, c.avantLe]), [["a", "2026-10-10"], ["c", "2026-07-31"]]);
});
