// moteur/lib/collecte-jeu.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { planifierCollecte, estimerTotal, auditChamps, detecterEpinglees } from "./collecte-jeu.mjs";

const prix = { clockworks: { parRun: 0.001, parVideo: 0.0037 }, apidojo: { parVideo: 0.0003, parRun: 0 } };
const config = {
  collecte: {
    videosRomain: ["https://x/1", "https://x/2", "https://x/3"],
    principaux: ["a", "b"],
    contenusParPrincipal: 50,
    autreCreateur: "c",
    contenusAutre: 12,
  },
};

test("le plan met les vidéos de Romain en premier, puis les principaux, puis l'autre", () => {
  const plan = planifierCollecte(config, prix);
  assert.deepEqual(plan.map((a) => a.id), ["posts:romain", "profil:a", "profil:b", "profil:c"]);
  assert.ok(Math.abs(plan[0].estimation - (0.001 + 3 * 0.0037)) < 1e-9);
  assert.ok(Math.abs(plan[1].estimation - (0.001 + 50 * 0.0037)) < 1e-9);
  assert.ok(Math.abs(plan[3].estimation - (0.001 + 12 * 0.0037)) < 1e-9);
});

test("le total estimé reste sous le plafond de 0,50 $", () => {
  const total = estimerTotal(planifierCollecte(config, prix));
  assert.ok(total < 0.5, `total estimé ${total}`);
});

test("audit : un champ vide à plus de 10 % est bloquant, 0 compte comme rempli", () => {
  const bruts = [
    { playCount: 100, collectCount: 0, text: "salut" },
    { playCount: 200, text: "" }, // collectCount absent, légende vide
  ];
  const parChamp = Object.fromEntries(auditChamps(bruts).map((r) => [r.champ, r]));
  assert.equal(parChamp.vues.taux, 1); // 100 et 200
  assert.equal(parChamp.enregistrements.remplis, 1); // 0 est rempli, undefined non
  assert.equal(parChamp.enregistrements.nonNuls, 0); // aucun > 0
  assert.ok(parChamp.enregistrements.bloquant);
  assert.equal(parChamp.legende.remplis, 1); // "" ne compte pas
});

test("épinglées : détectées par drapeau et par rupture de l'ordre latest", () => {
  const bruts = [
    { id: 1, createTimeISO: "2026-08-01T00:00:00.000Z" }, // remontée : plus vieille en tête
    { id: 2, createTimeISO: "2026-09-10T00:00:00.000Z" },
    { id: 3, createTimeISO: "2026-09-05T00:00:00.000Z", isPinned: true },
  ];
  const r = detecterEpinglees(bruts);
  assert.equal(r.flagPresent, true);
  assert.deepEqual(r.parFlag, ["3"]);
  assert.deepEqual(r.parOrdre, ["1"]);
});
