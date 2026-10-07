// lib/budget.mjs
// Plafond de coût par carrousel (Claude) et coût réel d'un appel lu dans `usage`.

export function creerBudget(plafondUsd) {
  let total = 0;
  return {
    plafond: plafondUsd,
    total: () => total,
    reste: () => Math.max(0, plafondUsd - total),
    /** Reste-t-il de la marge pour une dépense estimée à `montant` ? */
    peut: (montant) => total + montant <= plafondUsd + 1e-9,
    ajouter(montant) {
      total += montant;
      return total;
    },
    /** Lève si `montant` ferait dépasser le plafond. À appeler AVANT un appel payant. */
    verifier(montant, quoi) {
      if (total + montant > plafondUsd + 1e-9) {
        throw new Error(
          `plafond de coût dépassé (${usd(plafondUsd)}/carrousel) : ${quoi} ajouterait ${usd(montant)} au ${usd(total)} déjà engagé. ` +
            `Relever couts.plafondUsdParCarrousel dans config.json si c'est voulu.`,
        );
      }
    },
  };
}

export const usd = (m) => `${m.toFixed(3)} $`;

/** Coût réel d'un appel Claude, à partir de `usage` et du prix du modèle. */
export function coutClaude(usage, modele, prix) {
  const p = prix[modele];
  if (!p || !usage) return 0;
  const entree =
    (usage.input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0) * 1.25 +
    (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (entree * p.entreeUsdParMTok + (usage.output_tokens ?? 0) * p.sortieUsdParMTok) / 1e6;
}
