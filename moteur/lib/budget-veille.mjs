// lib/budget.mjs
// Plafond de coût d'une exécution, tous services confondus (Apify, Claude, Groq), et journal des
// coûts pour le cumul du mois.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function creerBudget(plafondUsd) {
  const lignes = { apify: 0, claude: 0, groq: 0 };
  const total = () => lignes.apify + lignes.claude + lignes.groq;
  return {
    plafond: plafondUsd,
    lignes,
    total,
    reste: () => Math.max(0, plafondUsd - total()),
    peut: (montant) => total() + montant <= plafondUsd + 1e-9,
    ajouter(poste, montant) {
      lignes[poste] += montant;
    },
  };
}

export const usd = (montant) => `${montant.toFixed(2)} $`;

/** Coût moyen mesuré de l'analyse d'un contenu, selon son format (Claude, et Groq pour une vidéo). */
export function estimerAnalyse(format, couts, videoActive) {
  const e = couts.estimationsUsd;
  if (format === "video") return videoActive ? e.video : e.image;
  if (format === "image" || format === "carrousel") return e.image;
  return e.texte;
}

/** Coût réel d'un appel Claude, lu dans `usage`, au prix du modèle appelé. */
export function coutClaude(usage, modele, couts) {
  const prix = couts.claude[modele];
  if (!prix || !usage) return 0;
  const entree =
    (usage.input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0) * 1.25 +
    (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (entree * prix.entreeUsdParMTok + (usage.output_tokens ?? 0) * prix.sortieUsdParMTok) / 1e6;
}

/** Ajoute l'exécution au journal des coûts et rend le cumul du mois en cours. */
export function journaliserCouts(racine, { date, lignes, inscrire = true }) {
  const chemin = join(racine, "donnees", "couts.json");
  const journal = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : [];
  if (inscrire) {
    journal.push({ date, ...lignes });
    writeFileSync(chemin, JSON.stringify(journal, null, 1));
  }
  const mois = date.slice(0, 7);
  const duMois = journal.filter((e) => e.date.startsWith(mois));
  const somme = (poste) => duMois.reduce((s, e) => s + (e[poste] ?? 0), 0);
  return {
    executions: duMois.length,
    apify: somme("apify"),
    claude: somme("claude"),
    groq: somme("groq"),
    total: somme("apify") + somme("claude") + somme("groq"),
  };
}
