// lib/motscles.mjs
// Exploration mesurée des mots-clés.
//
// La config liste des candidats par pays ; leur sort est tenu dans donnees/mots-cles.json :
//   - un candidat jamais essayé est sondé (plafond bas de pubs), par vagues ;
//   - après le tri, son taux de pubs utiles (pertinentes et dans la langue du pays) décide :
//     au-dessus de seuilPromotion il passe « actif » (collecte normale), sous seuilRetrait il est
//     « retiré » (jamais retesté, son taux reste noté), entre les deux il reste « à surveiller »
//     et il est resondé à l'exécution suivante ;
//   - quand une vague rapporte moins de seuilSaturation de pubs utiles jamais vues, le balayage
//     est saturé : plus aucune sonde dans ce pays.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function ouvrirMotsCles(racine) {
  const chemin = join(racine, "donnees", "mots-cles.json");
  const etat = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
  const pour = (pays) => (etat[pays] ??= { sature: null, mots: {}, vagues: [] });

  return {
    etat,
    pour,
    /**
     * Mots à chercher dans ce pays : `normaux` (actifs, collecte normale) et `sondes` (nouvelle
     * vague et mots à surveiller, plafond de sonde).
     */
    planifier(pays, candidats, exploration) {
      const e = pour(pays);
      const normaux = candidats.filter((m) => e.mots[m]?.statut === "actif");
      const aSurveiller = candidats.filter((m) => e.mots[m]?.statut === "surveille");
      const jamaisEssayes = candidats.filter((m) => !e.mots[m]);
      const vague = e.sature ? [] : jamaisEssayes.slice(0, exploration.vagueTaille);
      return { normaux, sondes: [...aSurveiller, ...vague], vague, enAttente: e.sature ? [] : jamaisEssayes.slice(vague.length) };
    },
    /**
     * `stats` : Map(mot → { total, utiles, nouvellesUtiles }) pour les mots sondés cette fois.
     * Rend le bilan de la vague : `{ changements, saturation }`.
     */
    evaluer(pays, stats, vague, exploration, date) {
      const e = pour(pays);
      const changements = [];
      for (const [mot, s] of stats) {
        const taux = s.total ? s.utiles / s.total : 0;
        const statut = taux >= exploration.seuilPromotion ? "actif" : taux < exploration.seuilRetrait ? "retire" : "surveille";
        const avant = e.mots[mot]?.statut ?? "nouveau";
        e.mots[mot] = { statut, taux: arrondi(taux), total: s.total, utiles: s.utiles, nouvellesUtiles: s.nouvellesUtiles, date };
        changements.push({ mot, avant, statut, taux, ...s });
      }
      let saturation = null;
      const deLaVague = vague.map((m) => stats.get(m)).filter(Boolean);
      if (deLaVague.length) {
        const total = deLaVague.reduce((n, s) => n + s.total, 0);
        const nouvelles = deLaVague.reduce((n, s) => n + s.nouvellesUtiles, 0);
        const taux = total ? nouvelles / total : 0;
        e.vagues.push({ date, mots: vague, total, nouvellesUtiles: nouvelles, taux: arrondi(taux) });
        if (taux < exploration.seuilSaturation) e.sature = { date, taux: arrondi(taux) };
        saturation = { taux, sature: taux < exploration.seuilSaturation, total, nouvelles };
      }
      return { changements, saturation };
    },
    sauver() {
      writeFileSync(chemin, JSON.stringify(etat, null, 1));
    },
  };
}

const arrondi = (x) => Math.round(x * 1000) / 1000;
