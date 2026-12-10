// moteur/lib/hooks-regles.mjs
// Point 4 de l'étude « hooks » : retrouver d'où viennent les règles du brief et les remesurer.
//   - « pas de chiffre ou de prix dans le hook » et « pas d'objet du quotidien nommé dans les 3 premières secondes » :
//     étiquettes de la passe 2 (traits chiffre_hook et objet_quotidien_3s, rapport.md §3) ;
//   - « le réseau de mascottes en costume s'essouffle » : vues médianes des 10 premières vidéos vs les 30 dernières (rapport.md §7).
// Pur : lit les fichiers déjà produits, aucun appel payant.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { mediane } from "./performance.mjs";

const lire = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null);

/** Comptes du « réseau à mascotte en costume » d'après le rapport du 04/10 (hibou, furet, tuyau-robot, renard). */
export const RESEAU_MASCOTTE = ["loeil.du.hibou4", "lefutetfute", "lesbonstuyaux3", "user857623571"];

/** Corrélation de rang de Spearman (sans correction d'ex æquo fine : suffisant pour un signe et un ordre de grandeur). */
export function spearman(x, y) {
  const rang = (v) => { const idx = v.map((a, i) => [a, i]).sort((p, q) => p[0] - q[0]); const r = Array(v.length); idx.forEach(([, i], k) => { r[i] = k + 1; }); return r; };
  if (x.length < 4) return null;
  const rx = rang(x), ry = rang(y), n = x.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}

/**
 * Trajectoire par compte : médiane des vues des 10 premières vidéos (métadonnées « premieres », ou les 10 plus anciennes si
 * historique complet) vs les 30 dernières ; et trois contrôles de l'effet d'âge :
 *   med30_ge14 : médiane des 30 dernières hors vidéos de moins de 14 jours (encore en croissance) ;
 *   rho : corrélation date de publication / vues parmi les vidéos de ≥ 7 jours (pente au sein des 30 dernières) ;
 *   jours30 : étendue de temps couverte par les 30 dernières vidéos.
 */
export function trajectoires(dataDir, comptes, maintenantMs) {
  return comptes.map((compte) => {
    const pil = lire(join(dataDir, "pilote", `${compte}.json`));
    const prem = lire(join(dataDir, "premieres", `${compte}.json`));
    const derniers = [...(pil?.contenus ?? [])].sort((a, b) => a.dateMs - b.dateMs);
    const vues = (c) => c.metriques?.vues ?? 0;
    const complet = !prem;
    const premieres10 = complet ? derniers.slice(0, 10) : [...(prem.contenus ?? [])].sort((a, b) => a.dateMs - b.dateMs).slice(0, 10);
    const med10 = mediane(premieres10.map(vues));
    const med30 = mediane(derniers.map(vues));
    const ages = derniers.map((c) => (maintenantMs - c.dateMs) / 86_400_000);
    const ge14 = derniers.filter((_, i) => ages[i] >= 14);
    const ge7 = derniers.filter((_, i) => ages[i] >= 7);
    return {
      compte, reseau: RESEAU_MASCOTTE.includes(compte), historiqueComplet: complet, n10: premieres10.length, n30: derniers.length,
      med10, med30, ratio: med10 ? med30 / med10 : null,
      med30_ge14: ge14.length >= 5 ? mediane(ge14.map(vues)) : null, nGe14: ge14.length,
      ratio_ge14: med10 && ge14.length >= 5 ? mediane(ge14.map(vues)) / med10 : null,
      rho: spearman(ge7.map((c) => c.dateMs), ge7.map(vues)), nGe7: ge7.length,
      jours30: derniers.length ? Math.round((derniers.at(-1).dateMs - derniers[0].dateMs) / 86_400_000) : null,
      ageMedianPremieres: Math.round(mediane(premieres10.map((c) => (maintenantMs - c.dateMs) / 86_400_000))),
      ageMedian30: Math.round(mediane(ages)),
    };
  });
}
