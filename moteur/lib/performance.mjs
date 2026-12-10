// moteur/lib/performance.mjs
// Performance relative d'un contenu face à son créateur (fiche §5), partie CALCUL (pure) :
//   - médiane glissante : les N contenus les plus proches dans le temps, hors épinglés et hors
//     contenus trop jeunes (< ageMinJours) ;
//   - règle d'âge à trois états : réussite (au-dessus de la médiane, à tout âge), flop (en dessous
//     et assez vieux), en attente (en dessous mais trop jeune pour trancher) ;
//   - contrastés : les pct du haut (réussites) et du bas (flops) d'un créateur, déjà filtrés « dans
//     la niche » par l'appelant.

/** Médiane d'une liste de nombres (copie triée) ; null si vide. */
export function mediane(valeurs) {
  const v = [...valeurs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/**
 * Médiane glissante des vues pour `cible` : parmi les autres contenus du créateur, non épinglés et
 * d'au moins `ageMinJours` jours (fiche §5 : « ≥ 7 j pour entrer dans la médiane »), les `n` plus
 * proches dans le temps de la cible. `null` si aucun voisin éligible.
 * Contenus attendus : { id, dateMs, vues, isPinned, jours }.
 */
export function medianeGlissante(cible, tous, { n, ageMinJours }) {
  const voisins = tous
    .filter((c) => c.id !== cible.id && !c.isPinned && c.jours >= ageMinJours)
    .sort((a, b) => Math.abs(a.dateMs - cible.dateMs) - Math.abs(b.dateMs - cible.dateMs))
    .slice(0, n);
  return voisins.length ? mediane(voisins.map((c) => c.vues)) : null;
}

/** Lift = vues rapportées à la médiane glissante du créateur ; null si pas de médiane. */
export function lift(vues, medianeGliss) {
  return medianeGliss ? vues / medianeGliss : null;
}

/**
 * Règle d'âge à trois états (fiche §5) :
 *   - au-dessus de sa médiane (lift ≥ 1) → « reussite », à tout âge ;
 *   - en dessous et ≥ ageMinJours → « flop » ;
 *   - en dessous mais plus jeune → « en_attente » (trop tôt pour trancher).
 * `lift === null` (pas de médiane, p. ex. créateur trop peu fourni) → « en_attente ».
 */
export function statutAge({ jours, lift }, ageMinJours) {
  if (lift == null) return "en_attente";
  if (lift >= 1) return "reussite";
  return jours >= ageMinJours ? "flop" : "en_attente";
}

/**
 * Contrastés d'un créateur (fiche §5) : les `pct` du haut (réussites, lift décroissant) et les
 * `pct` du bas (flops, lift croissant), sur les seuls contenus tranchés (réussite ou flop) ; les
 * « en_attente » sont exclus. L'appelant a déjà restreint aux contenus dans la niche.
 * `items` : [{ id, lift, statut }]. Rend { hauts: [...ids], bas: [...ids] } sans recouvrement.
 */
export function contrastes(items, pct) {
  const tranches = items.filter((i) => (i.statut === "reussite" || i.statut === "flop") && i.lift != null);
  const nCote = Math.min(Math.ceil(pct * tranches.length), Math.floor(tranches.length / 2));
  if (nCote <= 0) return { hauts: [], bas: [] };
  const parLift = [...tranches].sort((a, b) => b.lift - a.lift);
  return {
    hauts: parLift.slice(0, nCote).map((i) => i.id),
    bas: parLift.slice(-nCote).reverse().map((i) => i.id), // du plus bas au moins bas
  };
}
