import assert from "node:assert/strict";
import { test } from "node:test";
import { mouvement, planifier, pointInteret, zoomVisage } from "./mouvements.mjs";

const CFG = { zoomDe: 1, zoomA: 1.08, panZoom: 1.06, decentrage: 0.06 };

test("planifier : jamais deux fois le même mouvement d'affilée, tous les types présents", () => {
  const interets = Array.from({ length: 40 }, (_, i) => ({ x: [0.2, 0.5, 0.8][i % 3], y: [0.3, 0.5, 0.7][i % 2] }));
  const plan = planifier(interets, CFG);
  plan.forEach((m, i) => i && assert.notEqual(m.type, plan[i - 1].type));
  assert.equal(new Set(plan.map((m) => m.type)).size, 7);
});

test("planifier : panoramique dirigé vers le point d'intérêt décentré", () => {
  const plan = planifier([{ x: 0.5, y: 0.5 }, { x: 0.85, y: 0.5 }], CFG);
  assert.equal(plan[1].type, "pan-gd");
  assert.equal(planifier([{ x: 0.5, y: 0.5 }, { x: 0.15, y: 0.5 }], CFG)[1].type, "pan-dg");
});

test("mouvement : amplitudes douces, fenêtre toujours dans l'image", () => {
  for (const t of ["zoom-avant", "zoom-arriere", "pan-gd", "pan-dg", "pan-hb", "pan-bh", "diagonale"]) {
    const m = mouvement(t, { cfg: CFG, interet: { x: 0.9, y: 0.1 } });
    for (const v of [m.fx0, m.fx1, m.fy0, m.fy1]) assert.ok(v >= 0 && v <= 1);
    for (const z of [m.z0, m.z1]) assert.ok(z >= 1 && z <= 1.08);
  }
});

test("pointInteret : barycentre des contours", () => {
  const w = 20;
  const h = 20;
  const px = new Uint8Array(w * h);
  for (let y = 4; y < 8; y++) for (let x = 13; x < 17; x++) px[y * w + x] = 255;
  const p = pointInteret(px, w, h);
  assert.ok(p.x > 0.6 && p.y < 0.4);
});

test("differencierDoublons : la répétition d'une image change de mouvement (zoom avant sur le visage de préférence)", async () => {
  const { differencierDoublons } = await import("./mouvements.mjs");
  const interets = Array.from({ length: 6 }, () => ({ x: 0.5, y: 0.5 }));
  const plan = planifier(interets, CFG);
  const cles = ["a", "b", "c", "d", "e", "b"]; // image 6 = image 2
  const r = differencierDoublons(plan, cles, interets, CFG);
  assert.equal(r.changes.length, 1);
  assert.notEqual(r.plan[5].type, r.plan[1].type);
  assert.notEqual(r.plan[5].type, r.plan[4].type);
  if (r.plan[5].type === "zoom-avant") assert.equal(r.plan[5].fy0, 0.3);
});

test("zoom vers le visage : 1 → zoomVisage, visage ramené vers le centre sans sortir de l'image", () => {
  const m = zoomVisage({ x: 0.5, y: 0.3 }, { zoomVisage: 1.3 });
  assert.equal(m.z0, 1);
  assert.equal(m.z1, 1.3);
  assert.equal(m.fx1, 0.5);
  assert.equal(m.fy1, 0); // visage haut : fenêtre collée en haut (le visage passe de 30 % à 39 % de la hauteur)
  assert.ok(Math.abs(zoomVisage({ x: 0.7, y: 0.5 }, { zoomVisage: 1.3 }).fx1 - 1) < 1e-9);
});
