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

/**
 * Coût moyen mesuré de l'analyse d'un contenu, selon son format (Claude, et Whisper pour une vidéo). `payante` : la
 * tâche « analyse » passe par un canal payant (modeles.json) ; sinon il ne reste que Whisper, si `transcrire`. Pur.
 */
export function estimerAnalyse(format, couts, videoActive, { payante = true, transcrire = true } = {}) {
  const e = couts.estimationsUsd;
  if (!payante) return format === "video" && videoActive && transcrire ? e.transcription : 0;
  if (format === "video") return videoActive ? e.video : e.image;
  if (format === "image" || format === "carrousel") return e.image;
  return e.texte;
}

/** Prix de la transcription d'une vidéo mesurée (lib/video.mjs), au tarif du service qui l'a faite. Pur. */
export const prixTranscription = (mesures, couts) => (!mesures?.transcription ? 0 : (mesures.duree_s / 3600) * (mesures.transcription_backend === "openrouter" ? couts.openrouterSttUsdParHeure : couts.groqUsdParHeure));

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
