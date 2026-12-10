// moteur/lib/niveau0.mjs
// Niveau 0 (fiche §5), features gratuites calculées par le code, sans modèle : ratios aux vues,
// heure et jour de publication (dans le fuseau de l'audience), longueur de la légende, hashtags
// extraits de la légende (le champ hashtags dédié n'est pas fiable), âge du contenu.

const JOURS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Hashtags tirés du texte de la légende (le champ dédié de l'API est incomplet). En minuscules. */
export function hashtagsDeLegende(texte) {
  return [...(texte ?? "").matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());
}

/**
 * Features niveau 0 d'un contenu au format commun (depuisTiktok), enrichi de `dateMs` (timestamp
 * complet du post, l'ISO `debut` ne garde que la date). `tz` : fuseau de l'audience (FR par défaut).
 * Rend ratios aux vues, heure (0-23) et jour (0=dim…6=sam) de publication, longueur de légende
 * (en points de code), hashtags et âge.
 */
export function niveau0(contenu, { tz = "Europe/Paris" } = {}) {
  const m = contenu.metriques ?? {};
  const vues = m.vues || 0;
  const ratio = (x) => (vues ? (x || 0) / vues : 0);
  const dateMs = contenu.dateMs ?? Date.parse(contenu.debut);
  const d = new Date(dateMs);
  const heure = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(d));
  const jourNom = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
  const texte = contenu.texte ?? "";
  return {
    ratios: {
      enregistrements: ratio(m.enregistrements),
      partages: ratio(m.partages),
      commentaires: ratio(m.commentaires),
      likes: ratio(m.likes),
    },
    heure,
    jour: JOURS[jourNom] ?? null,
    jourNom,
    longueurLegende: Array.from(texte).length,
    hashtags: hashtagsDeLegende(texte),
    jours: contenu.jours,
  };
}
