// scripts/echantillon-couleurs.mjs — mesure les couleurs des PNG d'origine (calibrage DA).
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { join } from "node:path";
import { cheminsCompte } from "../../moteur/lib/chemins.mjs";

function charger(chemin) {
  return PNG.sync.read(readFileSync(chemin));
}
const hex = (r, g, b) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
const med = (arr) => (arr.length ? arr.slice().sort((a, b) => a - b)[arr.length >> 1] : -1);

function analyser(chemin) {
  const p = charger(chemin);
  const { width: w, height: h, data } = p;
  const accent = [[], [], []];
  const white = [[], [], []];
  const grey = [[], [], []];
  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const i = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (g > 150 && g > r * 1.03 && g > b * 1.25 && r - b > 30) {
        accent[0].push(r); accent[1].push(g); accent[2].push(b);
      } else if (r > 220 && g > 220 && b > 205 && Math.abs(r - g) < 14 && Math.abs(g - b) < 22) {
        white[0].push(r); white[1].push(g); white[2].push(b);
      } else if (r > 150 && r < 200 && Math.abs(r - g) < 10 && Math.abs(g - b) < 14) {
        grey[0].push(r); grey[1].push(g); grey[2].push(b);
      }
    }
  }
  const name = chemin.split(/[\\/]/).pop();
  console.log(`\n=== ${name} (${w}x${h}) ===`);
  console.log(`accent n=${accent[0].length}  rgb(${med(accent[0])},${med(accent[1])},${med(accent[2])})  ${hex(med(accent[0]), med(accent[1]), med(accent[2]))}`);
  console.log(`white  n=${white[0].length}  rgb(${med(white[0])},${med(white[1])},${med(white[2])})  ${hex(med(white[0]), med(white[1]), med(white[2]))}`);
  console.log(`grey   n=${grey[0].length}  rgb(${med(grey[0])},${med(grey[1])},${med(grey[2])})  ${hex(med(grey[0]), med(grey[1]), med(grey[2]))}`);

  // Profil vertical de luminance sur une colonne à gauche (x=40) : forme du dégradé du bas.
  const x = 40;
  const prof = [];
  for (let f = 0; f <= 10; f++) {
    const y = Math.min(h - 1, Math.round((h - 1) * f / 10));
    const i = (y * w + x) * 4;
    prof.push(`${Math.round((f / 10) * 100)}%:${data[i]},${data[i + 1]},${data[i + 2]}`);
  }
  console.log("colonne x=40 (haut→bas) :", prof.join("  "));
  // Pixel du coin bas-gauche (dégradé le plus sombre).
  const iBL = ((h - 2) * w + 2) * 4;
  console.log(`coin bas-gauche rgb(${data[iBL]},${data[iBL + 1]},${data[iBL + 2]})`);
}

const base = process.argv[2] || join(cheminsCompte("kairn").exemplesMemo, "séries", "tiktok");
for (const n of ["01", "02", "04", "06"]) analyser(`${base}/tiktok-${n}-1080x1440.png`);
