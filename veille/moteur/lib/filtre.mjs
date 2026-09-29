// moteur/lib/filtre.mjs
// Filtre de pertinence des comptes (fiche §4.2), partie CALCUL (pure, testable) : à partir des
// classifications par contenu (catégorie + confiance) et de la taxonomie de la niche (config
// §4.1), calcule le profil d'un compte — part dans la niche, sous-niche dominante, décision.
// La collecte des métadonnées et l'appel au modèle de classement vivent ailleurs (orchestration) :
// ici, rien de payant.

/** Type d'une catégorie d'après la taxonomie ; une catégorie inconnue est traitée comme indéterminée. */
export function typeCategorie(categorie, categories) {
  return categories[categorie]?.type ?? "indetermine";
}

/**
 * Décision du filtre à partir des parts déjà calculées (fiche §4.2) :
 *   - trop d'indéterminés (après 2e regard) → « a_regarder » (jugement humain) ;
 *   - sinon 60 / 30 % sur la part dans la niche ;
 *   - un compte dominé par l'adjacent (productivité) ne peut pas être « retenu ».
 */
export function decider({ partDansNiche, partIndetermine, adjacentDomine }, seuils) {
  if (partIndetermine > seuils.indetermineMax) return "a_regarder";
  let d = partDansNiche >= seuils.seuilRetenu ? "retenu" : partDansNiche >= seuils.seuilAregarder ? "a_regarder" : "ecarte";
  if (d === "retenu" && adjacentDomine) d = "a_regarder";
  return d;
}

/**
 * Profil d'un compte à partir des classifications de ses contenus.
 * `classifications` : [{ categorie, confiance }]. `categories` : map de la config (nom → {type}).
 * Part dans la niche = (cœur + niche) / (tout sauf indéterminé). L'adjacent compte au dénominateur
 * mais pas au numérateur ; l'indéterminé ne pèse dans aucun des deux (fiche §4.2).
 */
export function profilCompte(classifications, categories, seuils) {
  const parCategorie = {};
  const parType = { coeur: 0, niche: 0, adjacent: 0, hors: 0, indetermine: 0 };
  for (const c of classifications) {
    const cat = c.categorie;
    parCategorie[cat] = (parCategorie[cat] ?? 0) + 1;
    parType[typeCategorie(cat, categories)]++;
  }
  const nTotal = classifications.length;
  const nIndetermine = parType.indetermine;
  const denom = nTotal - nIndetermine; // contenus classés, hors indéterminés
  const dansNiche = parType.coeur + parType.niche;
  const partDansNiche = denom > 0 ? dansNiche / denom : 0;
  const partIndetermine = nTotal > 0 ? nIndetermine / nTotal : 0;
  const partAdjacent = denom > 0 ? parType.adjacent / denom : 0;
  const partHors = denom > 0 ? parType.hors / denom : 0;
  const adjacentDomine = partAdjacent > partDansNiche && partAdjacent > partHors;

  // Sous-niche dominante et autres sous-niches présentes : parmi les catégories « dans la niche »
  // (cœur + niche), la plus fréquente d'abord.
  const dansNicheCats = Object.entries(parCategorie)
    .filter(([cat]) => ["coeur", "niche"].includes(typeCategorie(cat, categories)))
    .sort((a, b) => b[1] - a[1]);
  const sousNicheDominante = dansNicheCats[0]?.[0] ?? null;
  const autresSousNiches = dansNicheCats.slice(1).map(([cat, n]) => ({ categorie: cat, n }));

  return {
    nTotal,
    nIndetermine,
    partIndetermine,
    denom,
    dansNiche,
    partDansNiche,
    partAdjacent,
    partHors,
    adjacentDomine,
    parCategorie,
    parType,
    sousNicheDominante,
    autresSousNiches,
    deuxiemeRegardRequis: partIndetermine > seuils.indetermineMax,
    decision: decider({ partDansNiche, partIndetermine, adjacentDomine }, seuils),
  };
}
