// Tableau v1 / v2 du suivi des vidéos publiées : médiane des vues, des % restants à 1, 2 et 3 s et du % regardé en moyenne.
//   node suivi-hook.mjs [--fichier <mes-posts.json>] [--json]
// À lancer après ~10 vidéos v2. Source : ../moteur/projets/lapiedetective/donnees/mes-posts.json (champs version_hook,
// restant_1s, restant_2s, restant_3s, regardeMoyenPct par vidéo). Avec peu de vidéos, « (n=…) » signale le nombre de valeurs
// renseignées : une médiane sur moins de 3 valeurs n'est qu'une indication.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { comparerVersions, tableau } from "./lib/suivi.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const i = argv.indexOf("--fichier");
const fichier = i >= 0 ? resolve(argv[i + 1]) : join(ICI, "..", "moteur", "projets", "lapiedetective", "donnees", "mes-posts.json");
const { videos } = JSON.parse(readFileSync(fichier, "utf8"));
if (argv.includes("--json")) console.log(JSON.stringify(comparerVersions(videos), null, 1));
else {
  console.log(tableau(videos));
  const v2 = videos.filter((v) => v.version_hook === "v2").length;
  if (v2 < 10) console.log(`\n${v2} vidéo(s) en hook v2 sur les ~10 prévues pour comparer : à prendre comme une indication.`);
}
