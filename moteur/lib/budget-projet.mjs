// moteur/lib/budget-projet.mjs
// Compteur de coûts du banc et plafonds. Même structure que lib/budget.mjs de la veille, mais
// AUCUN calcul de coût modèle : le coût réel est fourni par l'appelant (usage accounting
// d'OpenRouter par appel, Groq à la durée, Apify au coût du run). couts.json est propre au banc,
// séparé de celui de la veille. Trois plafonds tenus en même temps : par exécution, par jour, et
// plafond dur de toute la phase.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const usd = (montant) => `${montant.toFixed(2)} $`;

const POSTES = ["apify", "groq", "modeles"];
const totalEntree = (e) => POSTES.reduce((s, p) => s + (e[p] ?? 0), 0);

/** Cumuls déjà dépensés (jour et phase entière) lus dans le journal, avant l'exécution courante. */
export function lireCumuls(dataDir, date, fichier = "couts.json") {
  const chemin = join(dataDir, fichier);
  const journal = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : [];
  const duJour = journal.filter((e) => e.date === date);
  return {
    executions: journal.length,
    banc: journal.reduce((s, e) => s + totalEntree(e), 0),
    jour: duJour.reduce((s, e) => s + totalEntree(e), 0),
  };
}

/**
 * Budget d'une exécution. `reste()` et `peut(montant)` respectent les trois plafonds à la fois :
 * par exécution, par jour (cumul du jour inclus) et plafond dur du banc (cumul de la phase inclus).
 */
export function creerBudget(plafonds, cumuls = { jour: 0, banc: 0 }) {
  const lignes = { apify: 0, groq: 0, modeles: 0 };
  const total = () => lignes.apify + lignes.groq + lignes.modeles;
  const reste = () =>
    Math.max(
      0,
      Math.min(
        plafonds.usdParExecution - total(),
        plafonds.usdParJour - cumuls.jour - total(),
        plafonds.plafondBancUsd - cumuls.banc - total(),
      ),
    );
  return {
    lignes,
    total,
    reste,
    peut: (montant) => montant <= reste() + 1e-9,
    ajouter(poste, montant) {
      if (!(poste in lignes)) throw new Error(`poste de coût inconnu : ${poste}`);
      lignes[poste] += montant;
    },
  };
}

/**
 * Journalise l'exécution (coût réel par poste) et rend les cumuls mis à jour. `extra` (optionnel)
 * ajoute des champs à l'entrée — p. ex. `apifyParCle` pour savoir ce que chaque compte Apify a consommé.
 */
export function journaliserCouts(dataDir, { date, lignes, extra = {}, fichier = "couts.json" }) {
  const chemin = join(dataDir, fichier);
  mkdirSync(dirname(chemin), { recursive: true });
  const journal = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : [];
  journal.push({
    date,
    apify: lignes.apify ?? 0,
    groq: lignes.groq ?? 0,
    modeles: lignes.modeles ?? 0,
    ...extra,
  });
  writeFileSync(chemin, JSON.stringify(journal, null, 1));
  return lireCumuls(dataDir, date);
}
