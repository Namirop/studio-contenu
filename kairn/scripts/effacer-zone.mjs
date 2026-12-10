// scripts/effacer-zone.mjs — couverture animée « effacement d'une zone » : seule une partie de
// l'image de couverture (ex. le cerveau d'une gravure) pâlit vers le papier, le reste ne bouge pas.
// Le contour est relevé à la main, en pixels sur un aperçu de 800 px de large de fonds/01.jpg.
// Rend les chemins des étapes, à passer à : node carrousel.mjs animer <dossier> --images <étapes>
//   node scripts/effacer-zone.mjs <dossier> <contour.json>
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
const K = join(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(K + "/package.json")("playwright");

const d = resolve(process.argv[2]); // relatif au dossier courant
const base = join(d, "fonds", "01.jpg");
const sortie = join(d, "fonds", "effacement");
mkdirSync(sortie, { recursive: true });
const [W, H] = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", base]).toString().trim().split(",").map(Number);
const k = W / 800;
const contour = JSON.parse(readFileSync(resolve(process.argv[3]), "utf8")).map(([x, y]) => [x * k, y * k]);

// 1. Le masque : blanc dans le contour, flou pour un bord doux.
const nav = await chromium.launch();
const page = await nav.newPage();
await page.setContent(`<canvas id="c" width="${W}" height="${H}"></canvas><script>
const g = document.getElementById("c").getContext("2d");
g.fillStyle = "#000"; g.fillRect(0, 0, ${W}, ${H});
g.filter = "blur(12px)"; g.fillStyle = "#fff"; g.beginPath();
${JSON.stringify(contour)}.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
g.closePath(); g.fill(); document.title = "ok";
</script>`);
await page.waitForFunction(() => document.title === "ok");
const masque = join(sortie, "masque.png");
await page.locator("#c").screenshot({ path: masque });
await nav.close();

// 2. Les étapes : la version pâlie ne s'applique que sous le masque.
const etapes = [0.45, 0.75, 0.93].map((f, i) => {
  const chemin = join(sortie, `cerveau-${i + 1}.png`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", base, "-i", masque, "-filter_complex",
    `[0]format=gray[a];[0]format=gray,lutrgb=r='val+(255-val)*${f}':g='val+(255-val)*${f}':b='val+(255-val)*${f}',format=gray[b];[1]format=gray,scale=${W}:${H}[m];[a][b][m]maskedmerge`,
    chemin]);
  return chemin;
});
console.log(etapes.join(","));
