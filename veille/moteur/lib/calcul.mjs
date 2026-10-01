// moteur/lib/calcul.mjs
// Calcul du lift par catégorie (fiche §7), PUR (aucun modèle). Pour chaque axe et chaque créateur :
// lift = performance médiane des contenus de la catégorie (lift vs médiane glissante) divisée par
// celle des contenus DU MÊME CRÉATEUR hors catégorie. Plus les traits (lifts intra-créateur), le
// croisé hook × sujet, et la déclinabilité d'un type de hook (nb de sujets couverts + lift). Avec
// 2-3 créateurs, aucune réplication : tout est marqué NON CONCLUANT par l'appelant.

import { mediane } from "./performance.mjs";

export const AXES = ["hook", "sujet", "structure", "format"];
const valeurDe = (c, champ) => (AXES.includes(champ) ? c[champ] : c.traits?.[champ]);

/** Ratio de lifts médians entre deux groupes ; null si l'un est vide. */
export function ratioLift(dans, hors) {
  const md = mediane(dans.map((c) => c.lift).filter((x) => x != null));
  const mh = mediane(hors.map((c) => c.lift).filter((x) => x != null));
  return md != null && mh ? md / mh : null;
}

/**
 * Lifts d'un créateur sur un champ (axe ou trait) : pour chaque valeur, effectif, lift médian dans
 * la catégorie, hors catégorie, et leur ratio. `contenus` = ceux d'UN créateur, avec `lift`.
 */
export function liftsCreateurChamp(contenus, champ) {
  const avecLift = contenus.filter((c) => c.lift != null);
  const valeurs = [...new Set(avecLift.map((c) => valeurDe(c, champ)).filter((v) => v != null))];
  return valeurs
    .map((val) => {
      const dans = avecLift.filter((c) => valeurDe(c, champ) === val);
      const hors = avecLift.filter((c) => valeurDe(c, champ) !== val);
      // `n` = effectif de la catégorie ; `nHors` = effectif du complément (pour exiger un minimum des DEUX côtés).
      return { valeur: val, n: dans.length, nHors: hors.length, liftDans: mediane(dans.map((c) => c.lift)), ratio: ratioLift(dans, hors) };
    })
    .sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0));
}

/** Deux moitiés déterministes des créateurs (tri par nom, index pair / impair) — pour la réplication §4.4. */
export function deuxMoities(createurs) {
  const tri = [...createurs].sort();
  return [tri.filter((_, i) => i % 2 === 0), tri.filter((_, i) => i % 2 === 1)];
}

/**
 * Réplication (fiche §4.4) : un pattern n'est retenu que s'il tient chez PLUSIEURS créateurs, et,
 * contre le hasard, dans les DEUX moitiés des créateurs. Pour chaque valeur d'un axe, on calcule le
 * lift intra-créateur (catégorie vs reste), en n'acceptant un créateur que si les DEUX côtés ont au
 * moins `minEffectif` contenus. Un pattern « réplique » si, dans chaque moitié, ≥ 2 créateurs le
 * portent ET leur lift médian y est > 1. `parCreateur` : map compte → contenus classés + enrichis.
 */
export function replication(parCreateur, champ, { minEffectif = 5 } = {}) {
  const createurs = Object.keys(parCreateur);
  const [moitieA, moitieB] = deuxMoities(createurs);
  const moitieDe = (c) => (moitieA.includes(c) ? "A" : "B");
  // Ratio intra-créateur par (créateur, valeur), seulement si les deux côtés ont ≥ minEffectif.
  const parValeur = new Map();
  for (const c of createurs) {
    for (const l of liftsCreateurChamp(parCreateur[c], champ)) {
      if (l.ratio == null || l.n < minEffectif || l.nHors < minEffectif) continue;
      if (!parValeur.has(l.valeur)) parValeur.set(l.valeur, []);
      parValeur.get(l.valeur).push({ createur: c, moitie: moitieDe(c), ratio: l.ratio, n: l.n });
    }
  }
  const out = [];
  for (const [valeur, obs] of parValeur) {
    const a = obs.filter((o) => o.moitie === "A");
    const b = obs.filter((o) => o.moitie === "B");
    const medA = mediane(a.map((o) => o.ratio));
    const medB = mediane(b.map((o) => o.ratio));
    const replique = a.length >= 2 && b.length >= 2 && medA > 1 && medB > 1;
    out.push({
      valeur, nCreateurs: obs.length, ratioMedian: mediane(obs.map((o) => o.ratio)),
      moitieA: { n: a.length, median: medA }, moitieB: { n: b.length, median: medB }, replique,
    });
  }
  return out.sort((x, y) => Number(y.replique) - Number(x.replique) || (y.ratioMedian ?? 0) - (x.ratioMedian ?? 0));
}

/** Croisé hook × sujet : effectif et lift médian par couple, pour repérer un hook qui marche sur des sujets variés. */
export function hookParSujet(contenus) {
  const m = new Map();
  for (const c of contenus.filter((x) => x.lift != null)) {
    const cle = `${c.hook} ||| ${c.sujet}`;
    if (!m.has(cle)) m.set(cle, []);
    m.get(cle).push(c);
  }
  return [...m.entries()].map(([cle, arr]) => {
    const [hook, sujet] = cle.split(" ||| ");
    return { hook, sujet, n: arr.length, liftMedian: mediane(arr.map((c) => c.lift)) };
  });
}

/**
 * Déclinabilité d'un type de hook (fiche §7) : nombre de sujets DIFFÉRENTS sur lesquels il est
 * employé, et son lift médian par sujet. Un hook porté sur plusieurs sujets avec un lift qui tient
 * est « déclinable ». Calculé tous créateurs confondus (à interpréter avec prudence, 2-3 comptes).
 */
export function declinabilite(contenus) {
  const parHook = new Map();
  for (const c of contenus.filter((x) => x.lift != null)) {
    if (!parHook.has(c.hook)) parHook.set(c.hook, []);
    parHook.get(c.hook).push(c);
  }
  return [...parHook.entries()]
    .map(([hook, arr]) => {
      const sujets = [...new Set(arr.map((c) => c.sujet))];
      const parSujet = sujets.map((s) => ({ sujet: s, n: arr.filter((c) => c.sujet === s).length, lift: mediane(arr.filter((c) => c.sujet === s).map((c) => c.lift)) }));
      return { hook, nContenus: arr.length, nSujets: sujets.length, liftMedian: mediane(arr.map((c) => c.lift)), parSujet };
    })
    .sort((a, b) => b.nSujets - a.nSujets);
}

const TRAITS = ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];

const JOUR = 86_400_000;
/** Lift médian et effectif par fenêtre d'âge (fiche §4.6) : 0–30 j, 30–90 j, 90–365 j, > 365 j. */
export function liftParFenetre(contenus, aujourdhuiMs) {
  const bornes = [[0, 30], [30, 90], [90, 365], [365, Infinity]];
  return bornes.map(([min, max]) => {
    const arr = contenus.filter((c) => c.lift != null && c.dateMs != null).filter((c) => {
      const j = (aujourdhuiMs - c.dateMs) / JOUR;
      return j >= min && j < max;
    });
    return { min, max, n: arr.length, lift: mediane(arr.map((c) => c.lift)) };
  });
}

/**
 * Étiquette de fraîcheur d'un pattern (fiche §4.6) à partir de ses fenêtres d'âge et de sa fréquence
 * récente (part des contenus < 90 j). montant : récent et efficace, encore peu répandu ; saturé : très
 * répandu récemment mais lift en baisse ; déclinant : efficace avant, moins maintenant ; stable : sinon.
 */
export function etiquetteFraicheur(fenetres, partRecente) {
  const recent = mediane([fenetres[0], fenetres[1]].flatMap((f) => (f.lift != null ? [f.lift] : [])));
  const ancien = mediane([fenetres[2], fenetres[3]].flatMap((f) => (f.lift != null ? [f.lift] : [])));
  if (recent == null || ancien == null) return "—";
  if (recent >= ancien * 1.15) return partRecente < 0.4 ? "montant" : "stable";
  if (recent <= ancien * 0.85) return partRecente >= 0.4 ? "saturé" : "déclinant";
  return "stable";
}

/** Catégorie de hook dominante d'un créateur (la plus fréquente). */
export function hookDominant(contenus) {
  const n = new Map();
  for (const c of contenus) n.set(c.hook, (n.get(c.hook) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Lifts des traits STRATIFIÉS (fiche §7 corrigée) : parmi les seuls contenus du hook dominant du
 * créateur (ex. les « Techniques illégales » de robin), pour séparer l'effet du trait de la signature
 * (tous ces contenus partagent le même hook). Rend { hookDominant, nSousEnsemble, traits: {trait: [...]} }.
 */
export function liftsTraitStratifie(contenus) {
  const hook = hookDominant(contenus);
  const sous = contenus.filter((c) => c.hook === hook);
  const traits = {};
  for (const t of TRAITS) traits[t] = liftsCreateurChamp(sous, t);
  return { hookDominant: hook, nSousEnsemble: sous.length, traits };
}

/** Lifts par créateur et par axe/trait, à partir des contenus classés + enrichis (lift). */
export function calculerParCreateur(contenusParCreateur) {
  const champs = [...AXES, "public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];
  const out = {};
  for (const [createur, contenus] of Object.entries(contenusParCreateur)) {
    out[createur] = {};
    for (const ch of champs) out[createur][ch] = liftsCreateurChamp(contenus, ch);
  }
  return out;
}
