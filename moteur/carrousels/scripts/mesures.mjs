// scripts/mesures.mjs — repère les blocs de texte (bandes verticales, marge gauche) dans un PNG.
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";

function analyser(chemin) {
  const p = PNG.sync.read(readFileSync(chemin));
  const { width: w, height: h, data } = p;
  const estAccent = (r, g, b) => g > 150 && g > r * 1.03 && g > b * 1.25 && r - b > 30;
  const estBlanc = (r, g, b) => r > 205 && g > 205 && b > 190 && Math.abs(r - g) < 16 && Math.abs(g - b) < 26;

  console.log(`\n=== ${chemin.split(/[\\/]/).pop()} (${w}x${h}) ===`);
  console.log("y%    | accent | blanc  | xmin(txt)");
  const bande = 24;
  for (let y0 = 0; y0 < h; y0 += bande) {
    let a = 0, bl = 0, xmin = w;
    for (let y = y0; y < Math.min(h, y0 + bande); y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const acc = estAccent(r, g, b), bla = estBlanc(r, g, b);
        if (acc) a++;
        if (bla) bl++;
        if ((acc || bla) && x < xmin) xmin = x;
      }
    }
    // n'affiche que les bandes qui contiennent du texte marqué
    if (a + bl > 200) {
      const pct = String(Math.round((y0 / h) * 100)).padStart(3);
      console.log(`${pct}% (${String(y0).padStart(4)}) | ${String(a).padStart(6)} | ${String(bl).padStart(6)} | ${xmin === w ? "-" : xmin}`);
    }
  }
}

const args = process.argv.slice(2);
if (args.some((a) => a.toLowerCase().endsWith(".png"))) {
  // Chemins explicites.
  for (const a of args.filter((a) => a.toLowerCase().endsWith(".png"))) analyser(a);
} else {
  const base = args[0] || "exemples/séries/tiktok";
  for (const n of args.slice(1).length ? args.slice(1) : ["01", "02", "06"]) {
    analyser(`${base}/tiktok-${n}-1080x1440.png`);
  }
}
