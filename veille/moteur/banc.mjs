// moteur/banc.mjs
// Banc coût/qualité (Phase 0). Point d'entrée. Par défaut --dry-run : aucun appel payant ;
// --emettre pour dépenser. À ce stade (socle) : garde-fous, compteur, cache et disjoncteur en
// place ; les tâches T1–T4 arrivent aux commits suivants. Voir docs/phase-0-benchmark.md.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lireConfig, chargerCles } from "./lib/config.mjs";
import { creerBudget, lireCumuls, usd } from "./lib/budget.mjs";

const racine = dirname(fileURLToPath(import.meta.url));
const dataDir = join(racine, "..", "donnees", "moteur");

function analyserArgs(argv) {
  const emettre = argv.includes("--emettre");
  return { emettre, dryRun: !emettre };
}

const aujourdhui = () => new Date().toISOString().slice(0, 10);

function main() {
  const { dryRun } = analyserArgs(process.argv.slice(2));
  const config = lireConfig(racine);
  const cles = chargerCles(racine);
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  const budget = creerBudget(config.plafonds, cumuls);

  const lignes = [
    `Banc — niche « ${config.niche.nom} » (${config.niche.pays}/${config.niche.langue})`,
    `Mode : ${dryRun ? "dry-run (aucun appel payant)" : "émission (appels payants autorisés)"}`,
    `Plafonds : ${usd(config.plafonds.usdParExecution)}/exécution, ` +
      `${usd(config.plafonds.usdParJour)}/jour, ${usd(config.plafonds.plafondBancUsd)} pour la phase.`,
    `Déjà dépensé : ${usd(cumuls.jour)} aujourd'hui, ${usd(cumuls.banc)} sur la phase ` +
      `(${cumuls.executions} exécution(s)).`,
    `Reste disponible : ${usd(budget.reste())}.`,
    `Clé modèle (OpenRouter) : ${
      cles.openrouter ? "présente" : "absente — ok en dry-run, requise pour émettre des tâches modèles"
    }.`,
    `Comptes suivis : ${config.comptes.length}.`,
  ];
  console.log(lignes.join("\n"));
  console.log("\nSocle en place. Tâches T1–T4 non branchées (commits suivants).");
}

main();
