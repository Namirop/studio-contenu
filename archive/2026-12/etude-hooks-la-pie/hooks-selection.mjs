// moteur/lib/hooks-selection.mjs
// Réussites et flops de l'étude « hooks » (définition de Romain, remplace « 15 % du haut / du bas ») :
//   réussite = vues ≥ ×hi la médiane glissante de son créateur ; flop = vues ≤ ×lo (et ≥ ageMin jours : une vidéo trop jeune
//   n'est pas encore un flop) ; entre les deux = normale ;
//   plafond : au plus `cap` réussites et `cap` flops par créateur (les plus extrêmes), le nombre écarté est compté ;
//   un créateur sans réussite ou sans flop est signalé, pas forcé.
// La médiane glissante et le lift viennent de format-suite.performances (10 vidéos voisines dans le temps du même compte,
// hors épinglées et hors < 7 j). Pur : aucun appel payant.

import { performances, chargerProjet } from "./format-suite.mjs";

export const SEUILS = {
  x2: { hi: 2, lo: 0.5, libelle: "×2 / ×0,5" },
  x3: { hi: 3, lo: 1 / 3, libelle: "×3 / ×0,33" },
};

/** Sélection par créateur. Rend { parCompte: {compte: {...}}, reussites:[ids], flops:[ids] }. */
export function selectionnerHooks(dataDir, config, { hi = 2, lo = 0.5, cap = 10, ageMin = config.pilote.flopAgeMinJours } = {}) {
  const P = chargerProjet(dataDir, config);
  const perf = performances(dataDir, config, P);
  const parCompte = {};
  const reussites = [];
  const flops = [];
  for (const x of P.comptes) {
    const items = perf[x.compte].filter((i) => i.lift != null);
    const r = items.filter((i) => i.lift >= hi).sort((a, b) => b.lift - a.lift);
    const f = items.filter((i) => i.lift <= lo && i.jours >= ageMin).sort((a, b) => a.lift - b.lift);
    const gardeR = r.slice(0, cap);
    const gardeF = f.slice(0, cap);
    const n = (fn) => items.filter(fn).length;
    parCompte[x.compte] = {
      compte: x.compte,
      nVideos: items.length,
      exclusLift: !!x.etat.exclusLift,
      repartition: {
        x2: n((i) => i.lift >= 2), x3: n((i) => i.lift >= 3), x5: n((i) => i.lift >= 5),
        normales: n((i) => i.lift < hi && !(i.lift <= lo && i.jours >= ageMin)),
        flop05: n((i) => i.lift <= 0.5 && i.jours >= ageMin), flop033: n((i) => i.lift <= 1 / 3 && i.jours >= ageMin),
        enAttente: n((i) => i.lift <= lo && i.jours < ageMin),
      },
      reussites: gardeR.map((i) => i.id),
      flops: gardeF.map((i) => i.id),
      ecartees: { reussites: r.length - gardeR.length, flops: f.length - gardeF.length },
      signal: r.length === 0 ? "aucune réussite" : f.length === 0 ? "aucun flop" : null,
      lifts: Object.fromEntries(items.map((i) => [i.id, { lift: i.lift, vues: i.vues, med: i.med, jours: i.jours }])),
    };
    reussites.push(...gardeR.map((i) => i.id));
    flops.push(...gardeF.map((i) => i.id));
  }
  return { hi, lo, cap, ageMin, parCompte, reussites, flops };
}
