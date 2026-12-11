// lib/mestests.mjs
// Boucle de retour : tests.csv, rempli à la main, liste les angles testés en contenu organique
// et leurs résultats. Le rapport les affiche tels quels, sans les interpréter.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { normaliserTexte } from "./pubs.mjs";

export const COLONNES_TESTS = [
  "date",
  "angle_teste",
  "id_pub_source",
  "lien_post",
  "vues",
  "enregistrements",
  "visites_profil",
  "commentaires",
];

/** L'angle d'une ligne, qu'on l'ait saisi par sa clé (« douleur ») ou son libellé (« Douleur »). */
export function reconnaitreAngle(saisie, angles) {
  const s = normaliserTexte(saisie);
  if (!s) return null;
  for (const [cle, { libelle }] of Object.entries(angles)) {
    if (s === normaliserTexte(cle.replace(/_/g, " ")) || s === normaliserTexte(libelle)) return cle;
  }
  return null;
}

/** Tests saisis dans tests.csv ; `angles` = angles de la veille du compte (veille.yaml). */
export function lireMesTests(racine, angles) {
  const chemin = join(racine, "tests.csv");
  if (!existsSync(chemin)) return [];
  const lignes = readFileSync(chemin, "utf8").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const [entete, ...donnees] = lignes;
  const separateur = entete.includes(";") ? ";" : ",";
  const colonnes = entete.split(separateur).map((c) => c.trim());
  return donnees.map((ligne) => {
    const valeurs = ligne.split(separateur).map((v) => v.trim());
    const test = Object.fromEntries(colonnes.map((c, i) => [c, valeurs[i] ?? ""]));
    return { ...test, angle: reconnaitreAngle(test.angle_teste, angles) };
  });
}
