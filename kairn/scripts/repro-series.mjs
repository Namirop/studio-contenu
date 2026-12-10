// scripts/repro-series.mjs — rend le texte du carrousel « séries » PAR-DESSUS les photos
// d'origine (les originaux portent déjà voile + dégradé, d'où traitement « aucun »), puis
// fabrique les planches origine | reproduction.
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
const SORTIE = process.argv[2] || join(process.env.TEMP || "/tmp", "repro-series");
mkdirSync(SORTIE, { recursive: true });

const carrousel = validerCarrousel(JSON.parse(readFileSync(join(EXEMPLES, "séries.json"), "utf8")));
const origs = [1, 2, 3, 4, 5, 6].map((n) => join(ORIG, `tiktok-0${n}-1080x1440.png`));

const { fichiers } = await rendreCarrousel(carrousel, {
  formats: ["tiktok"],
  plaques: { tiktok: origs },
  dossier: SORTIE,
  traitement: "aucun",
});

const GAP = 16;
for (let i = 0; i < 6; i++) {
  const a = PNG.sync.read(readFileSync(origs[i]));
  const b = PNG.sync.read(readFileSync(fichiers[i].chemin));
  const out = new PNG({ width: a.width + GAP + b.width, height: Math.max(a.height, b.height) });
  out.data.fill(0);
  PNG.bitblt(a, out, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, out, 0, 0, b.width, b.height, a.width + GAP, 0);
  writeFileSync(join(SORTIE, `repro-0${i + 1}.png`), PNG.sync.write(out));
}
console.log("OK →", SORTIE);
