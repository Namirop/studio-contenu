import assert from "node:assert/strict";
import { test } from "node:test";

import { jourDePublication } from "./posts.mjs";

test("jour de publication : un post parti après minuit compte pour la veille", () => {
  assert.equal(jourDePublication(new Date("2026-12-14T22:30:00Z")), "2026-12-14"); // 23 h 30
  assert.equal(jourDePublication(new Date("2026-12-14T23:10:00Z")), "2026-12-14"); // 0 h 10 le 15
  assert.equal(jourDePublication(new Date("2026-12-15T17:30:00Z")), "2026-12-15"); // 18 h 30 le 15
});
