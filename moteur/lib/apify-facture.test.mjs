import assert from "node:assert/strict";
import { test } from "node:test";

import { factureRun } from "./apify.mjs";

const run = (usageTotalUsd, result) => ({ usageTotalUsd, chargedEventCounts: { result, "actor-start": 1 }, pricingInfo: { pricingPerEvent: { actorChargeEvents: { result: { eventPriceUsd: 0.0037 }, "actor-start": { eventPriceUsd: 0.001 } } } } });

test("facture d'un run : incomplète tant que les résultats ne sont pas comptés", () => {
  assert.deepEqual(factureRun(run(0.001, 0), 10), { complete: false, montant: 0.001 });
  assert.deepEqual(factureRun(run(0.001, 10), 10), { complete: false, montant: 0.001 });
  assert.deepEqual(factureRun(run(0.038, 10), 10), { complete: true, montant: 0.038 });
  assert.deepEqual(factureRun({ usageTotalUsd: 0.2 }, 10), { complete: true, montant: 0.2 });
  assert.deepEqual(factureRun({}, 10), { complete: false, montant: null });
});
