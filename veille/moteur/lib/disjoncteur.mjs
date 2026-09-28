// moteur/lib/disjoncteur.mjs
// Arrêt immédiat du banc si une étape coûte beaucoup plus que prévu, ou si une même requête boucle
// sur l'échec. Deux gardes indépendantes ; toute violation lève ErreurDisjoncteur, qui arrête
// l'exécution (leçon Kairn : un dérapage de coût ou une boucle d'échecs doit couper, pas insister).

export class ErreurDisjoncteur extends Error {
  constructor(message) {
    super(message);
    this.name = "ErreurDisjoncteur";
  }
}

export function creerDisjoncteur({ seuilDepassement, echecsMax }) {
  const echecs = new Map();
  return {
    /** Compare coût réel et estimation d'une étape ; coupe au-delà de +seuilDepassement. */
    verifierCout(etape, estimeUsd, reelUsd) {
      if (estimeUsd <= 0) return;
      const plafond = estimeUsd * (1 + seuilDepassement);
      if (reelUsd > plafond + 1e-9) {
        throw new ErreurDisjoncteur(
          `Étape « ${etape} » : coût réel ${reelUsd.toFixed(4)} $ dépasse ` +
            `l'estimation +${Math.round(seuilDepassement * 100)} % (${plafond.toFixed(4)} $). Arrêt.`,
        );
      }
    },
    /** Note un échec pour une requête ; coupe quand elle atteint echecsMax échecs. */
    noterEchec(cle) {
      const n = (echecs.get(cle) ?? 0) + 1;
      echecs.set(cle, n);
      if (n >= echecsMax) {
        throw new ErreurDisjoncteur(`Requête « ${cle} » : ${n} échecs. Arrêt (boucle probable).`);
      }
      return n;
    },
    /** Une requête finalement réussie remet son compteur d'échecs à zéro. */
    noterSucces(cle) {
      echecs.delete(cle);
    },
  };
}
