import assert from "node:assert/strict";
import { test } from "node:test";
import { estQuotaEpuise, clesApify, creerGestionnaireCles } from "./apify-cles.mjs";

test("estQuotaEpuise : 402 = épuisé", () => {
  assert.equal(estQuotaEpuise(402, {}), true);
});

test("estQuotaEpuise : 403 platform-feature-disabled = épuisé (plan gratuit à sec)", () => {
  // Signal réel du plan gratuit une fois le quota mensuel dépassé (observé 29/09 : les runs
  // sont refusés en 403, pas en 402 ; sans ce cas la bascule de clé ne se déclenchait pas).
  assert.equal(estQuotaEpuise(403, { error: { type: "platform-feature-disabled" } }), true);
});

test("estQuotaEpuise : types d'usage divers = épuisé", () => {
  for (const type of ["not-enough-usage", "usage-limit-exceeded", "monthly-usage-hard-limit"]) {
    assert.equal(estQuotaEpuise(400, { error: { type } }), true, type);
  }
});

test("estQuotaEpuise : erreur d'entrée / auth ≠ épuisé", () => {
  assert.equal(estQuotaEpuise(400, { error: { type: "invalid-input" } }), false);
  assert.equal(estQuotaEpuise(401, { error: { type: "token-not-found" } }), false);
  assert.equal(estQuotaEpuise(404, {}), false);
});

test("clesApify : ordre respecté, clés vides ignorées, fallback APIFY_TOKEN", () => {
  const env = { APIFY_TOKEN_2: " t2 ", APIFY_TOKEN_4: "", APIFY_TOKEN_3: "t3" };
  const cles = clesApify(env, ["APIFY_TOKEN_2", "APIFY_TOKEN_4", "APIFY_TOKEN_3"]);
  assert.deepEqual(cles.map((c) => c.nom), ["APIFY_TOKEN_2", "APIFY_TOKEN_3"]);
  assert.equal(cles[0].token, "t2"); // trim
  assert.deepEqual(clesApify({ APIFY_TOKEN: "x" }, []).map((c) => c.nom), ["APIFY_TOKEN"]);
});

test("creerGestionnaireCles : bascule dans l'ordre puis épuisement", () => {
  const g = creerGestionnaireCles([{ nom: "a", token: "1" }, { nom: "b", token: "2" }]);
  assert.equal(g.courante().nom, "a");
  assert.equal(g.epuise(), false);
  assert.equal(g.basculer().nom, "b");
  assert.equal(g.basculer(), null); // plus de clé
  assert.equal(g.epuise(), true);
});

test("creerGestionnaireCles : dépense cumulée par clé", () => {
  const g = creerGestionnaireCles([{ nom: "a", token: "1" }, { nom: "b", token: "2" }]);
  g.ajouterDepense("a", 0.19);
  g.ajouterDepense("a", 0.19);
  g.ajouterDepense("b", 0.1);
  assert.deepEqual(g.depenseParCle(), { a: 0.38, b: 0.1 });
});
