// moteur/lib/hooks-stats.mjs
// Statistiques de l'étude « hooks » (pures) : traits binaires, contraste réussites vs flops, lift intra-créateur,
// niveau (règles habituelles de calcul.replication), confiance.
//
// Deux lectures complémentaires par trait :
//   1. CONTRASTE réussites / flops : part du trait chez les réussites vs chez les flops (tous créateurs confondus),
//      rapport des deux parts, test exact de Fisher, intervalle par bootstrap PAR CRÉATEUR (on rééchantillonne les
//      créateurs, pas les vidéos : les vidéos d'un même compte ne sont pas indépendantes) ; et le sens de l'écart
//      compte par compte (↑ = plus fréquent chez ses réussites que chez ses flops).
//   2. LIFT INTRA-CRÉATEUR sur toutes les vidéos : lift médian (vues / médiane glissante du compte) des vidéos avec le trait
//      divisé par celui des vidéos sans, par créateur (≥ 5 de chaque côté), puis niveau par calcul.replication
//      (réplique / tendance / à éviter / signature / non concluant : règles de la veille, en deux moitiés de comptes).

import { mediane } from "./performance.mjs";
import { replication } from "./calcul.mjs";

/** Test exact de Fisher bilatéral sur [[a, b], [c, d]] (somme des probabilités ≤ celle observée). */
export function fisher(a, b, c, d) {
  const n = a + b + c + d;
  const lf = [0]; for (let i = 1; i <= n; i++) lf.push(lf[i - 1] + Math.log(i));
  const lc = (nn, k) => lf[nn] - lf[k] - lf[nn - k];
  // P(x) = C(a+b, x) C(c+d, a+c-x) / C(n, a+c)
  const p = (x) => Math.exp(lc(a + b, x) + lc(c + d, a + c - x) - lc(n, a + c));
  const lo = Math.max(0, a + c - (c + d)), hi = Math.min(a + b, a + c);
  const pObs = p(a);
  let somme = 0;
  for (let x = lo; x <= hi; x++) { const px = p(x); if (px <= pObs * (1 + 1e-9)) somme += px; }
  return Math.min(1, somme);
}

/** Test du signe bilatéral exact : k succès sur n (p = 0,5). */
export function signe(k, n) {
  if (!n) return null;
  const lc = (nn, kk) => { let r = 0; for (let i = 1; i <= kk; i++) r += Math.log((nn - kk + i) / i); return r; };
  const pk = (x) => Math.exp(lc(n, x) - n * Math.LN2);
  const m = Math.max(k, n - k);
  let p = 0; for (let x = m; x <= n; x++) p += pk(x);
  return Math.min(1, 2 * p);
}

/** Générateur pseudo-aléatoire déterministe (mulberry32) : bootstrap reproductible. */
export function alea(graine = 12345) {
  let t = graine >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

const part = (lignes, f) => { const v = lignes.map(f).filter((x) => x != null); return { n: v.length, k: v.filter(Boolean).length }; };

/**
 * Contraste d'un trait entre réussites (statut « haut ») et flops (« bas »).
 * `lignes` : lignes de la table avec `statut` (clé `cle`) ; `f` : ligne → booléen | null (inconnu).
 */
export function contraste(lignes, f, { cle = "statut", iterations = 2000, graine = 7 } = {}) {
  const R = lignes.filter((l) => l[cle] === "haut");
  const Fl = lignes.filter((l) => l[cle] === "bas");
  const r = part(R, f), fl = part(Fl, f);
  const shareR = r.n ? r.k / r.n : null, shareF = fl.n ? fl.k / fl.n : null;
  const ratio = shareR != null && shareF != null && shareF > 0 ? shareR / shareF : null;
  const p = r.n && fl.n ? fisher(r.k, r.n - r.k, fl.k, fl.n - fl.k) : null;
  // Par créateur : sens de l'écart (comptes avec ≥ 2 réussites ET ≥ 2 flops renseignés).
  const comptes = [...new Set(lignes.map((l) => l.compte))];
  const parCompte = [];
  for (const c of comptes) {
    const a = part(R.filter((l) => l.compte === c), f), b = part(Fl.filter((l) => l.compte === c), f);
    if (a.n >= 2 && b.n >= 2) parCompte.push({ compte: c, shareR: a.k / a.n, shareF: b.k / b.n, nR: a.n, nF: b.n });
  }
  const haut = parCompte.filter((x) => x.shareR > x.shareF).length;
  const bas = parCompte.filter((x) => x.shareR < x.shareF).length;
  // Bootstrap par créateur : on tire les comptes avec remise, on recalcule la différence de parts (plus stable que le rapport).
  const rnd = alea(graine);
  const acompte = new Map(comptes.map((c) => [c, { R: part(R.filter((l) => l.compte === c), f), F: part(Fl.filter((l) => l.compte === c), f) }]));
  const diffs = [];
  if (comptes.length >= 3 && r.n && fl.n) {
    for (let i = 0; i < iterations; i++) {
      let kr = 0, nr = 0, kf = 0, nf = 0;
      for (let j = 0; j < comptes.length; j++) { const s = acompte.get(comptes[Math.floor(rnd() * comptes.length)]); kr += s.R.k; nr += s.R.n; kf += s.F.k; nf += s.F.n; }
      if (nr && nf) diffs.push(kr / nr - kf / nf);
    }
    diffs.sort((x, y) => x - y);
  }
  const ic = diffs.length ? [diffs[Math.floor(0.025 * diffs.length)], diffs[Math.ceil(0.975 * diffs.length) - 1]] : null;
  const diff = shareR != null && shareF != null ? shareR - shareF : null;
  return { nR: r.n, kR: r.k, nF: fl.n, kF: fl.k, shareR, shareF, diff, ratio, p, ic, comptesComparables: parCompte.length, haut, bas, pSigne: signe(Math.max(haut, bas), haut + bas), parCompte };
}

/**
 * Confiance d'un contraste (règle écrite dans le rapport) :
 *   élevée  = p de Fisher < 0,05 ET intervalle par créateur qui exclut 0 ET ≥ 6 comptes départagés (parts différentes) dont ≥ 70 % vont dans le même sens ;
 *   moyenne = p < 0,05, ou (p < 0,15 ET intervalle excluant 0 ET ≥ 4 comptes départagés dont ≥ 70 % concordent) ;
 *   faible  = le reste ; « trop peu » si moins de 5 réussites ou 5 flops renseignés, ou moins de 8 vidéos porteuses du trait.
 */
export function confiance(c) {
  if (!c || c.nR < 5 || c.nF < 5) return "trop peu";
  if (c.kR + c.kF < 8) return "trop peu";
  const departages = c.haut + c.bas; // comptes ex æquo écartés
  const concord = departages ? Math.max(c.haut, c.bas) / departages : 0;
  const icExclutZero = Boolean(c.ic && (c.ic[0] > 0 || c.ic[1] < 0));
  if (c.p != null && c.p < 0.05 && icExclutZero && departages >= 6 && concord >= 0.7) return "élevée";
  if (c.p != null && c.p < 0.05) return "moyenne";
  if (c.p != null && c.p < 0.15 && icExclutZero && departages >= 4 && concord >= 0.7) return "moyenne";
  return "faible";
}

/**
 * Lift intra-créateur et niveau d'un trait binaire sur TOUTES les vidéos qui ont un lift (calcul.replication, ≥ 5 de chaque côté).
 * Rend { niveau, nCreateurs, lift (médian des ratios par créateur), haut, bas } pour la valeur « avec le trait », ou null.
 */
export function liftEtNiveau(lignes, f, { minEffectif = 5 } = {}) {
  const parCreateur = {};
  for (const l of lignes) {
    if (l.lift == null) continue;
    const v = f(l);
    if (v == null) continue;
    (parCreateur[l.compte] ??= []).push({ lift: l.lift, traits: { t: v } });
  }
  if (Object.keys(parCreateur).length < 2) return null;
  const rep = replication(parCreateur, "t", { minEffectif }).find((x) => x.valeur === true);
  if (!rep) return { niveau: "trop peu", nCreateurs: 0, lift: null, haut: 0, bas: 0 };
  return { niveau: rep.niveau, nCreateurs: rep.nCreateurs, lift: rep.ratioMedian, haut: rep.totalSup, bas: rep.totalInf };
}

export const NIVEAUX_LIBELLES = { "réplique": "réplique", tendance: "tendance", a_eviter: "à éviter", signature: "signature", "non concluant": "non concluant", "trop peu": "trop peu" };

/** Résumé numérique d'un groupe de lignes pour une variable continue. */
export function resumeContinu(lignes, f) {
  const v = lignes.map(f).filter((x) => x != null && Number.isFinite(x));
  return { n: v.length, mediane: v.length ? mediane(v) : null, moyenne: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null };
}
