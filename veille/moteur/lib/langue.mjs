// moteur/lib/langue.mjs
// Détection FR / EN d'une légende, par marqueurs (mots fréquents + accents), sans dépendance ni appel
// payant. Sert au pré-filtrage des candidats (écarter les non-francophones) et au critère de langue
// du filtre §4.2 (retenu seulement si ≥ 70 % des légendes sont en français).

const FR = /\b(le|la|les|un|une|des|du|et|est|pour|avec|ton|ta|tes|comment|pourquoi|vous|tu|ne|pas|que|qui|sur|dans|mon|ma|je|tout|plus|ça|voici|apprends|apprendre|réviser|révise|méthode|leçon|cours|fiche|astuce|conseil|secret|mémoriser|retenir)\b/gi;
const EN = /\b(the|you|your|with|how|why|this|that|english|learn|study|book|read|and|for|are|what|when|don't|i'm|it's|of|to|in|my|we|they|make|do|about|from)\b/gi;
const ACCENTS = /[éèêàâçîïôùûëœ]/gi;

/** Score FR d'un texte : marqueurs FR (mots ×2 + accents) sur (FR + EN). null si aucun marqueur. */
export function scoreFrTexte(texte) {
  const t = texte ?? "";
  const fr = (t.match(FR) ?? []).length * 2 + (t.match(ACCENTS) ?? []).length;
  const en = (t.match(EN) ?? []).length * 2;
  return fr + en === 0 ? null : fr / (fr + en);
}

/**
 * Part de légendes en français sur une liste : chaque texte scorable est « français » si son score
 * ≥ seuil. Rend { part, nScorables, nFrancais } ; `part` sur les seuls textes scorables (les vides /
 * emojis seuls ne comptent pas).
 */
export function partFrancais(textes, seuilTexte = 0.5) {
  const scores = (textes ?? []).map(scoreFrTexte).filter((s) => s != null);
  const nFrancais = scores.filter((s) => s >= seuilTexte).length;
  return { part: scores.length ? nFrancais / scores.length : null, nScorables: scores.length, nFrancais };
}
