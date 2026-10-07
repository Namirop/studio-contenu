// moteur/lib/budget-postes.mjs
// Budget à plafonds PAR FAMILLE pour un projet (fiche lapiedetective §9 : Apify 8 $, OpenRouter 9 $). Même
// interface que creerBudget (lignes, total, reste, peut, ajouter) pour réutiliser le code existant,
// plus peutPoste(poste, montant). « openrouter » couvre les modèles ET la transcription (whisper via
// OpenRouter, poste « groq » du journal). Les cumuls viennent de couts.json : plafonds sur tout le projet.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const familleDe = (poste) => (poste === "apify" ? "apify" : "openrouter");

/** Cumuls déjà dépensés par famille (apify / openrouter) dans le journal du projet. */
export function lireCumulsPostes(dataDir, fichier = "couts.json") {
  const chemin = join(dataDir, fichier);
  const journal = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : [];
  return journal.reduce(
    (a, e) => ({ apify: a.apify + (e.apify ?? 0), openrouter: a.openrouter + (e.groq ?? 0) + (e.modeles ?? 0) }),
    { apify: 0, openrouter: 0 },
  );
}

/** `plafonds` = { apify, openrouter } (USD, tout le projet) ; `cumuls` = lireCumulsPostes(). */
export function creerBudgetPostes(plafonds, cumuls = { apify: 0, openrouter: 0 }) {
  const lignes = { apify: 0, groq: 0, modeles: 0 };
  const depense = (fam) => (fam === "apify" ? lignes.apify : lignes.groq + lignes.modeles);
  const resteFamille = (fam) => Math.max(0, plafonds[fam] - cumuls[fam] - depense(fam));
  return {
    lignes,
    total: () => lignes.apify + lignes.groq + lignes.modeles,
    resteFamille,
    // Interface commune : `reste`/`peut` sans poste = la plus contrainte des deux familles (prudent).
    reste: () => Math.min(resteFamille("apify"), resteFamille("openrouter")),
    peut: (montant) => montant <= Math.min(resteFamille("apify"), resteFamille("openrouter")) + 1e-9,
    peutPoste: (poste, montant) => montant <= resteFamille(familleDe(poste)) + 1e-9,
    ajouter(poste, montant) {
      if (!(poste in lignes)) throw new Error(`poste de coût inconnu : ${poste}`);
      lignes[poste] += montant;
    },
  };
}
