// moteur/carrousels/scripts/aligner-jetons.mjs
// Réaligne comptes/<compte>/da/jetons.json sur le code de l'app (couleurs, polices), d'après sa table `source`.
//   node moteur/carrousels/scripts/aligner-jetons.mjs              # montre les écarts, n'écrit rien
//   node moteur/carrousels/scripts/aligner-jetons.mjs --ecrire     # réécrit jetons.json
//   … --app <chemin>   dépôt de l'app, si ce n'est pas source.depot_app (relatif à la racine du studio)
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { cheminsCompte, RACINE_STUDIO } from "../../lib/chemins.mjs";
import { alignerJetons } from "../jetons-app.mjs";

const arg = (nom) => {
  const i = process.argv.indexOf(nom);
  return i === -1 ? undefined : process.argv[i + 1];
};

const fichier = join(cheminsCompte(arg("--compte") ?? "kairn").da, "jetons.json");
const jetons = JSON.parse(readFileSync(fichier, "utf8"));
const depot = resolve(RACINE_STUDIO, arg("--app") ?? jetons.source.depot_app);
const css = readFileSync(join(depot, jetons.source.couleurs_css), "utf8");
const polices = readFileSync(join(depot, jetons.source.polices_module), "utf8");

const { jetons: suivant, ecarts } = alignerJetons(jetons, css, polices);
console.log(ecarts.length ? ecarts.map((e) => `  ${e}`).join("\n") : "  Aucun écart : les jetons suivent déjà l'app.");

if (process.argv.includes("--ecrire") && ecarts.length) {
  writeFileSync(fichier, `${JSON.stringify(suivant, null, 2)}\n`);
  console.log(`Écrit : ${fichier}`);
} else if (ecarts.length) {
  console.log("Rien n'est écrit. Relance avec --ecrire.");
}
