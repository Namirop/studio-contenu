// moteur/lib/scoring.mjs
// Lecture de la grille or (or-a-remplir.md, section A) et scoring des sorties factuelles contre
// elle : exact / partiel / faux + inventions comptées à part. Règle texte incrusté : principal
// exigé, secondaire ([sec.]) neutre (ni exigé, ni invention). Le jugement des champs libres (T1
// hook/structure, T3) se fait à l'aveugle par Romain (fichier séparé), pas ici.

import { readFileSync } from "node:fs";

// Colonnes de la table (après split sur « | » : index 1 = #, 2 = id, …).
const COL = { id: 2, premiers_mots: 6, texte: 7, visage: 8, nb_plans: 9, promesse: 10, dans_niche: 11, sous_niche: 12 };

/** Parse la section A de la grille or → { id → { premiers_mots, texte, visage, nb_plans, ... } }. */
export function chargerOr(cheminMd) {
  const contenu = readFileSync(cheminMd, "utf8");
  const sectionA = contenu.split("## B.")[0]; // avant la section commentaires
  const or = {};
  for (const ligne of sectionA.split("\n")) {
    if (!ligne.startsWith("|")) continue;
    const c = ligne.split("|").map((x) => x.trim());
    if (!/^\d+$/.test(c[COL.id] ?? "")) continue; // lignes de données seulement
    or[c[COL.id]] = {
      id: c[COL.id],
      premiers_mots: c[COL.premiers_mots],
      texte: c[COL.texte],
      visage: c[COL.visage],
      nb_plans: c[COL.nb_plans],
      promesse: c[COL.promesse],
      dans_niche: c[COL.dans_niche],
      sous_niche: c[COL.sous_niche],
    };
  }
  return or;
}

/** Normalise pour comparer : minuscules, sans ponctuation ni accents, espaces réduits. */
export function normaliser(t) {
  return (t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Recouvrement de tokens entre deux textes (Jaccard sur les mots) : 1 = identique, 0 = disjoint. */
export function recouvrement(a, b) {
  const ma = new Set(normaliser(a).split(" ").filter(Boolean));
  const mb = new Set(normaliser(b).split(" ").filter(Boolean));
  if (!ma.size || !mb.size) return 0;
  let inter = 0;
  for (const w of ma) if (mb.has(w)) inter += 1;
  return inter / new Set([...ma, ...mb]).size;
}

/** Rappel : fraction des mots du corrigé (attendu) présents dans la sortie (rendu). */
export function rappel(attendu, rendu) {
  const ma = new Set(normaliser(attendu).split(" ").filter(Boolean));
  const mb = new Set(normaliser(rendu).split(" ").filter(Boolean));
  if (!ma.size) return 0;
  let inter = 0;
  for (const w of ma) if (mb.has(w)) inter += 1;
  return inter / ma.size;
}

/**
 * exact / partiel / faux sur le rappel des mots du corrigé (le modèle doit reproduire le texte or ;
 * ce qu'il ajoute est compté à part en invention, pas ici). Champs verbatim (premiers_mots, texte).
 */
export function verdictTexte(attendu, rendu) {
  const r = rappel(attendu, rendu);
  if (r >= 0.7) return "exact";
  if (r >= 0.3) return "partiel";
  return "faux";
}

/** Enlève de la valeur or les segments marqués [sec.] (texte secondaire, neutre au scoring). */
export function principalSeul(texteOr) {
  return (texteOr ?? "")
    .split(";")
    .filter((p) => !/\[sec\.\]/i.test(p))
    .join(" ; ")
    .replace(/\(.*?\)/g, " ") // notes entre parenthèses (ex. « graphique statique… »)
    .trim();
}
