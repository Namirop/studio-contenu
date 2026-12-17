// lib/historique.mjs
// Historique local, séparé par langue (donnees/<langue>/) : images déjà utilisées (aucune
// réutilisation d'un carrousel à l'autre sur un même compte) et sujets déjà traités. Lecture du
// dossier photos-perso/ (photos taguées, prioritaires quand elles collent).

import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { cheminsCompte } from "../lib/chemins.mjs";

const C = cheminsCompte("kairn");
const DOSSIER = (racine, langue) => join(C.historique, langue);
const CHEMIN = (racine, langue) => join(DOSSIER(racine, langue), "images-utilisees.json");
const CHEMIN_SUJETS = (racine, langue) => join(DOSSIER(racine, langue), "sujets.json");

const lireJson = (c) => (existsSync(c) ? JSON.parse(readFileSync(c, "utf8")) : []);

/**
 * Ensemble des ids d'images déjà utilisées dans cette langue (à exclure des nouvelles recherches). `saufSujet` : les
 * images de ce sujet restent permises (un carrousel refait peut reprendre ses propres photos).
 */
export function chargerHistorique(racine, langue = "fr", { saufSujet = null } = {}) {
  const c = CHEMIN(racine, langue);
  if (!existsSync(c)) return new Set();
  const journal = JSON.parse(readFileSync(c, "utf8"));
  return new Set(journal.filter((e) => !saufSujet || e.sujet !== saufSujet).map((e) => e.id));
}

/** Ajoute des images à l'historique de la langue (avec le sujet et la date). */
export function enregistrerUtilisees(racine, candidates, sujet, date, langue = "fr") {
  const c = CHEMIN(racine, langue);
  mkdirSync(DOSSIER(racine, langue), { recursive: true });
  const journal = lireJson(c);
  const connus = new Set(journal.map((e) => e.id));
  for (const cand of candidates) {
    if (cand && !connus.has(cand.id)) {
      journal.push({ id: cand.id, source: cand.source, sujet, date, auteur: cand.auteur });
      connus.add(cand.id);
    }
  }
  writeFileSync(c, JSON.stringify(journal, null, 1));
}

/** Sujets déjà traités dans cette langue : [{ sujet, type, date, dossier, refs? }]. */
export function chargerSujets(racine, langue = "fr") {
  return lireJson(CHEMIN_SUJETS(racine, langue));
}

/** Enregistre (ou met à jour, même dossier) un sujet traité dans l'historique de la langue. */
export function enregistrerSujet(racine, langue, entree) {
  const c = CHEMIN_SUJETS(racine, langue);
  mkdirSync(DOSSIER(racine, langue), { recursive: true });
  const journal = lireJson(c).filter((e) => e.dossier !== entree.dossier);
  journal.push(entree);
  writeFileSync(c, JSON.stringify(journal, null, 1));
}

/**
 * Candidates issues de photos-perso/ dont les tags recoupent les mots des requêtes de la slide.
 * Format attendu : photos-perso/index.json = [{ fichier, tags:[...], credit? }].
 * Chemin local dans `rendu`/`apercu` (le rendu sait charger un fichier local comme un URL).
 */
export function candidatesPerso(racine, requetes) {
  const dossier = C.photosPerso;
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
