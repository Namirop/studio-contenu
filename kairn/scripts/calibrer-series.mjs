// scripts/calibrer-series.mjs
// Refait le carrousel « séries » à partir de son JSON, par-dessus les photos d'origine
// (traitement « aucun » : les originaux portent déjà voile + dégradé), puis fabrique des
// planches de comparaison côte à côte (origine | rendu) pour caler la typographie.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { validerCarrousel } from "../lib/gabarit.mjs";
import { rendreCarrousel } from "../lib/rendu.mjs";
import { cheminsCompte } from "../../moteur/lib/chemins.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..");
const EXEMPLES = cheminsCompte("kairn").exemplesMemo;
const ORIG = join(EXEMPLES, "séries", "tiktok");
const SORTIE = process.argv[2] || join(process.env.TEMP || "/tmp", "cal-series");
mkdirSync(SORTIE, { recursive: true });

const carrousel = validerCarrousel(JSON.parse(readFileSync(join(EXEMPLES, "séries.json"), "utf8")));
const origs = [1, 2, 3, 4, 5, 6].map((n) => join(ORIG, `tiktok-0${n}-1080x1440.png`));

// Calage : on rend le texte sur fond plat sombre (pas de plaque) pour comparer proprement la
// typographie et le positionnement, sans le texte d'origine qui se superposerait.
console.log("Rendu…");
const { fichiers } = await rendreCarrousel(carrousel, { formats: ["tiktok"], plaques: {}, dossier: SORTIE, traitement: "aucun" });
const plaques = { tiktok: origs };

// Planches côte à côte : origine | rendu, avec un filet entre les deux.
const GAP = 16;
for (let i = 0; i < 6; i++) {
  const a = PNG.sync.read(readFileSync(plaques.tiktok[i]));
  const b = PNG.sync.read(readFileSync(fichiers[i].chemin));
  const w = a.width + GAP + b.width;
  const h = Math.max(a.height, b.height);
  const out = new PNG({ width: w, height: h });
  out.data.fill(0);
  PNG.bitblt(a, out, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, out, 0, 0, b.width, b.height, a.width + GAP, 0);
  const chemin = join(SORTIE, `cmp-0${i + 1}.png`);
  writeFileSync(chemin, PNG.sync.write(out));
  console.log("planche", chemin);
}
console.log("OK →", SORTIE);
