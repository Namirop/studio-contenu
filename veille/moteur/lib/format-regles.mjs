// moteur/lib/format-regles.mjs
// Règles PURES des projets « format » (fiche projets/images-ia/fiche.md §3-§4, §7.1) : quoi collecter
// par compte, période gardée sur un changement de format, versions de DA, contrastés. Aucun appel.

import { contrastes, mediane } from "./performance.mjs";

const EST_FORMAT = (f) => f === "conforme" || f === "variante";

/**
 * Règle des 40 contenus (§3) : si le compte a `seuil` contenus ou moins AU TOTAL (épinglés compris),
 * on les prend tous et il est `historique_complet` ; sinon les `contenusParCompte` plus récents.
 * `total` = authorMeta.video (0/absent = inconnu → règle normale).
 */
export function planCompte({ total, contenusParCompte, seuil }) {
  const complet = Number.isFinite(total) && total > 0 && total <= seuil;
  return { historiqueComplet: complet, nombre: complet ? total : contenusParCompte };
}

/** Suites de même classe (F = conforme/variante, H = hors_format) : [{ classe, debut, fin }]. */
function suites(classes) {
  const out = [];
  classes.forEach((c, i) => {
    const d = out.at(-1);
    if (d && d.classe === c) d.fin = i;
    else out.push({ classe: c, debut: i, fin: i });
  });
  return out;
}
const longueur = (s) => s.fin - s.debut + 1;

/**
 * Changement de format (§4) sur une suite CHRONOLOGIQUE [{ id, format }]. Les suites de moins de
 * `blocMin` vidéos sont du bruit (une vidéo hors format isolée ne coupe pas) : elles sont absorbées
 * par la précédente (ou la suivante en tête). S'il reste des blocs F et H, il y a changement : on ne
 * garde que le bloc F le plus fourni (à égalité, le plus récent). `seuilTropPeu` : moins de vidéos
 * conformes ou variantes dans la période gardée → `tropPeu` (rapport sans lift).
 * Rend { changement, sens, garde: [ids], debut, fin, nAnalysables, tropPeu }.
 */
export function periodeFormat(sequence, { blocMin = 3, seuilTropPeu = 15 } = {}) {
  if (!sequence.length) return { changement: false, sens: null, garde: [], debut: null, fin: null, nAnalysables: 0, tropPeu: true };
  const brutes = suites(sequence.map((v) => (EST_FORMAT(v.format) ? "F" : "H")));
  // Absorption du bruit, puis fusion des voisins devenus de même classe.
  const lissees = [];
  for (const s of brutes) {
    const prec = lissees.at(-1);
    if (prec && (longueur(s) < blocMin || prec.classe === s.classe)) prec.fin = s.fin;
    else lissees.push({ ...s });
  }
  if (lissees.length > 1 && longueur(lissees[0]) < blocMin) {
    lissees[1].debut = lissees[0].debut;
    lissees.shift();
  }
  const blocsF = lissees.filter((s) => s.classe === "F");
  const nF = (s) => sequence.slice(s.debut, s.fin + 1).filter((v) => EST_FORMAT(v.format)).length;
  const changement = blocsF.length > 0 && lissees.some((s) => s.classe === "H");
  let bloc = blocsF[0] ?? null;
  for (const s of blocsF) if (nF(s) >= nF(bloc)) bloc = s; // à égalité : le plus récent (dernier)
  if (!bloc) return { changement: false, sens: "jamais_au_format", garde: [], debut: null, fin: null, nAnalysables: 0, tropPeu: true };
  const iBloc = lissees.indexOf(bloc);
  const sens = !changement ? null
    : lissees.length > 2 ? "multiple"
    : iBloc === lissees.length - 1 ? "vers_format" : "hors_du_format";
  const garde = sequence.slice(bloc.debut, bloc.fin + 1).map((v) => v.id);
  const nAnalysables = nF(bloc);
  return { changement, sens, garde, debut: sequence[bloc.debut].id, fin: sequence[bloc.fin].id, nAnalysables, tropPeu: nAnalysables < seuilTropPeu };
}

/**
 * Versions de DA (§4) depuis les groupes CHRONOLOGIQUES de DA (une étiquette par vidéo, ex. « A »,
 * « B », attribuée par le modèle au compte). Une nouvelle version ne commence que si le nouveau groupe
 * tient au moins `persistanceMin` vidéos d'affilée ; un écart plus court garde la version courante.
 * Rend { versions: ["v1", …], changements: [{ index, de, vers }] }.
 */
export function versionsDa(groupes, { persistanceMin = 3 } = {}) {
  const versions = [];
  const changements = [];
  let courant = null;
  let n = 0;
  for (let i = 0; i < groupes.length; i++) {
    const g = groupes[i];
    if (courant === null) { courant = g; n = 1; }
    else if (g !== courant) {
      let k = i;
      while (k < groupes.length && groupes[k] === g) k++;
      if (k - i >= persistanceMin) {
        changements.push({ index: i, de: `v${n}`, vers: `v${n + 1}` });
        courant = g;
        n += 1;
      }
    }
    versions.push(`v${n}`);
  }
  return { versions, changements };
}

/** Contrastés (§7.1) : 20 % du haut et 20 % du bas par créateur, au lieu des 15 % de Kairn. */
export const contrastesFormat = (items, pct = 0.2) => contrastes(items, pct);

/**
 * Première vidéo qui décolle (§7.4) : dans l'ordre de publication, la première dont les vues atteignent
 * `ratio` × la médiane de ses voisines (jusqu'à `voisins` de chaque côté, elle exclue ; au moins 2
 * voisines). `demarrageRapide` = elle est parmi les `rangRapide` premières vidéos du compte (« a explosé dès
 * ses premières vidéos », à signaler). Rend { index, rapport, demarrageRapide } ou null.
 */
export function premierDecollage(vues, { ratio = 3, voisins = 3, rangRapide = 5 } = {}) {
  for (let i = 0; i < vues.length; i++) {
    const v = [...vues.slice(Math.max(0, i - voisins), i), ...vues.slice(i + 1, i + 1 + voisins)];
    if (v.length < 2) continue;
    const m = mediane(v);
    if (m > 0 && vues[i] >= ratio * m) return { index: i, rapport: vues[i] / m, demarrageRapide: i < rangRapide };
  }
  return null;
}
