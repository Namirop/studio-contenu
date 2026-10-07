// lib/historique.mjs
// Historique local des images déjà utilisées (aucune réutilisation d'un carrousel à l'autre)
// et lecture du dossier photos-perso/ (photos taguées, prioritaires quand elles collent).

import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const CHEMIN = (racine) => join(racine, "donnees", "images-utilisees.json");

/** Ensemble des ids d'images déjà utilisées (à exclure des nouvelles recherches). */
export function chargerHistorique(racine) {
  const c = CHEMIN(racine);
  if (!existsSync(c)) return new Set();
  const journal = JSON.parse(readFileSync(c, "utf8"));
  return new Set(journal.map((e) => e.id));
}

/** Ajoute des images à l'historique (avec le sujet et la date). */
export function enregistrerUtilisees(racine, candidates, sujet, date) {
  const c = CHEMIN(racine);
  mkdirSync(join(racine, "donnees"), { recursive: true });
  const journal = existsSync(c) ? JSON.parse(readFileSync(c, "utf8")) : [];
  const connus = new Set(journal.map((e) => e.id));
  for (const cand of candidates) {
    if (cand && !connus.has(cand.id)) {
      journal.push({ id: cand.id, source: cand.source, sujet, date, auteur: cand.auteur });
      connus.add(cand.id);
    }
  }
  writeFileSync(c, JSON.stringify(journal, null, 1));
}

/**
 * Candidates issues de photos-perso/ dont les tags recoupent les mots des requêtes de la slide.
 * Format attendu : photos-perso/index.json = [{ fichier, tags:[...], credit? }].
 * Chemin local dans `rendu`/`apercu` (le rendu sait charger un fichier local comme un URL).
 */
export function candidatesPerso(racine, requetes) {
  const dossier = join(racine, "photos-perso");
  const index = join(dossier, "index.json");
  if (!existsSync(index)) return [];
  let entrees;
  try {
    entrees = JSON.parse(readFileSync(index, "utf8"));
  } catch (e) {
    console.warn(`  ! photos-perso/index.json illisible : ${e.message}`);
    return [];
  }
  const mots = new Set(
    requetes
      .join(" ")
      .toLowerCase()
      .split(/[^a-zàâäéèêëîïôöùûüç0-9]+/)
      .filter((m) => m.length > 2),
  );
  const fichiers = new Set(readdirSync(dossier));
  const retenues = [];
  for (const e of entrees) {
    if (!e.fichier || !fichiers.has(e.fichier)) continue;
    const tags = (e.tags || []).map((t) => String(t).toLowerCase());
    if (!tags.some((t) => mots.has(t))) continue;
    const chemin = join(dossier, e.fichier);
    retenues.push({
      id: `perso:${e.fichier}`,
      source: "perso",
      requete: "photo perso",
      apercu: chemin,
      rendu: chemin,
      largeur: 0,
      hauteur: 0,
      auteur: e.credit || "photo perso (Romain)",
      lienAuteur: "",
      lienPhoto: "",
      telechargement: null,
      alt: tags.join(", "),
      perso: true,
    });
  }
  return retenues;
}
