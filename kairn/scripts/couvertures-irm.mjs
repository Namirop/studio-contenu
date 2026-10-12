#!/usr/bin/env node
// scripts/couvertures-irm.mjs — banque des couvertures « scan » : les dix réseaux cérébraux de la
// figure 1 de Heine et al. (2012), recadrés en deux coupes (sagittale + axiale) côte à côte dans un
// cadre blanc sur fond noir. Sert de couverture fixe et d'images pour la couverture animée.
//
// Source : https://commons.wikimedia.org/wiki/File:Heine2012x3010.png (CC BY 3.0 — créditer
// « Heine et al., 2012 » avec la licence, ce que fait la légende). Sortie : donnees/couvertures/irm/
// (hors dépôt, régénérable).
//   node scripts/couvertures-irm.mjs

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { USER_AGENT } from "../lib/commons.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE = join(RACINE, "donnees", "couvertures", "irm");
const ORIGINAL = join(SORTIE, "heine-2012-original.png");
const URL_ORIGINAL = "https://upload.wikimedia.org/wikipedia/commons/3/36/Heine2012x3010.png";

// La figure (3010 px de large) : deux rangées de cinq réseaux, trois coupes par réseau. Mesures
// relevées sur une réduction à 1920 px ; seules les coupes sagittale (milieu) et axiale (bas) servent.
const K = 3010 / 1920;
const COLONNES = [[20, 382], [398, 758], [776, 1136], [1154, 1515], [1534, 1893]];
const RANGEES = [
  { sagittal: [372, 218], axial: [612, 215] }, // rangée du haut
  { sagittal: [1253, 218], axial: [1490, 215] }, // rangée du bas
];
export const RESEAUX = [
  "default-mode", "executive-control-left", "executive-control-right", "salience", "sensorimotor",
  "auditory", "visual-medial", "visual-lateral", "visual-occipital", "cerebellum",
];

async function telecharger() {
  if (existsSync(ORIGINAL)) return;
  const r = await fetch(URL_ORIGINAL, { headers: { "User-Agent": USER_AGENT } });
  if (!r.ok) throw new Error(`téléchargement de la figure : HTTP ${r.status}`);
  writeFileSync(ORIGINAL, Buffer.from(await r.arrayBuffer()));
}

function decoupes(i) {
  const [x0, x1] = COLONNES[i % 5];
  const { sagittal: [ys, hs], axial: [ya, ha] } = RANGEES[Math.floor(i / 5)];
  const box = (y, h) => ({ x: x0 * K, y: y * K, w: (x1 - x0) * K, h: h * K });
  return { sag: box(ys, hs), axi: box(ya, ha) };
}

async function main() {
  mkdirSync(SORTIE, { recursive: true });
  await telecharger();
  const data = readFileSync(ORIGINAL).toString("base64");
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage();
  try {
    // L'image source est chargée une seule fois ; chaque réseau est dessiné dans le même canevas.
    await page.setContent(`<body style="margin:0;background:#000"><canvas id="c"></canvas><script>
window.source = new Image();
window.source.onload = () => { document.title = "pret"; };
window.source.src = "data:image/png;base64,${data}";
</script></body>`);
    await page.waitForFunction(() => document.title === "pret", null, { timeout: 120000 });
    for (const [i, nom] of RESEAUX.entries()) {
      await page.evaluate(({ sag, axi }) => {
        const h = 620, ws = sag.w * h / sag.h, wa = axi.w * h / axi.h;
        const padX = 80, padY = 230, W = ws + wa + 2 * padX, H = h + 2 * padY;
        const c = document.getElementById("c"); c.width = W; c.height = H;
        const g = c.getContext("2d");
        g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
        g.drawImage(window.source, sag.x, sag.y, sag.w, sag.h, padX, padY, ws, h);
        g.drawImage(window.source, axi.x, axi.y, axi.w, axi.h, padX + ws, padY, wa, h);
        g.strokeStyle = "#fff"; g.lineWidth = 4;
        g.strokeRect(padX, padY, ws + wa, h);
        g.beginPath(); g.moveTo(padX + ws, padY); g.lineTo(padX + ws, padY + h); g.stroke();
      }, decoupes(i));
      const chemin = join(SORTIE, `${String(i + 1).padStart(2, "0")}-${nom}.png`);
      await page.locator("#c").screenshot({ path: chemin });
      console.log(chemin);
    }
  } finally {
    await navigateur.close();
  }
}

main().catch((e) => { console.error(`Erreur : ${e.message}`); process.exit(1); });
