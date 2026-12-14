// moteur/lib/calcul.mjs
// Calcul du lift par catégorie (fiche §7), PUR (aucun modèle). Pour chaque axe et chaque créateur :
// lift = performance médiane des contenus de la catégorie (lift vs médiane glissante) divisée par
// celle des contenus DU MÊME CRÉATEUR hors catégorie. Plus les traits (lifts intra-créateur), le
// croisé hook × sujet, et la déclinabilité d'un type de hook (nb de sujets couverts + lift). Avec
// 2-3 créateurs, aucune réplication : tout est marqué NON CONCLUANT par l'appelant.

import { mediane } from "./performance.mjs";

export const AXES = ["hook", "sujet", "structure", "format"];
const valeurDe = (c, champ) => (AXES.includes(champ) ? c[champ] : c.traits?.[champ]);

// Bornes de winsorisation du ratio de lifts : un complément qui performe près de zéro fait exploser
// le ratio (×164 observés) sans que ce soit interprétable. On borne à ×10 / ×0,1 et on IGNORE
// (null) un complément dont la médiane de lift est quasi nulle — denominateur dégénéré.
export const RATIO_BORNES = { bas: 0.1, haut: 10 };
export const LIFT_COMPLEMENT_MIN = 0.05;

/** Ratio de lifts médians entre deux groupes, winsorisé à [0,1 ; 10] ; null si un groupe est vide ou dégénéré. */
export function ratioLift(dans, hors) {
  const md = mediane(dans.map((c) => c.lift).filter((x) => x != null));
  const mh = mediane(hors.map((c) => c.lift).filter((x) => x != null));
  if (md == null || mh == null || mh < LIFT_COMPLEMENT_MIN) return null;
  return Math.min(RATIO_BORNES.haut, Math.max(RATIO_BORNES.bas, md / mh));
}

/**
 * Lifts d'un créateur sur un champ (axe ou trait) : pour chaque valeur, effectif, lift médian dans
 * la catégorie, hors catégorie, et leur ratio. `contenus` = ceux d'UN créateur, avec `lift`.
 */
export function liftsCreateurChamp(contenus, champ, { ecart = ratioLift } = {}) {
  const avecLift = contenus.filter((c) => c.lift != null);
  const valeurs = [...new Set(avecLift.map((c) => valeurDe(c, champ)).filter((v) => v != null))];
  return valeurs
    .map((val) => {
      const dans = avecLift.filter((c) => valeurDe(c, champ) === val);
      const hors = avecLift.filter((c) => valeurDe(c, champ) !== val);
      // `n` = effectif de la catégorie ; `nHors` = effectif du complément (pour exiger un minimum des DEUX côtés).
      return { valeur: val, n: dans.length, nHors: hors.length, liftDans: mediane(dans.map((c) => c.lift)), ratio: ecart(dans, hors) };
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
 * `ecart` mesure la catégorie contre son complément chez un créateur (par défaut le ratio de lifts
 * médians) ; `neutre` est la valeur « sans effet » de cette mesure et `fort` le seuil d'une signature.
 * Le rejeu des critères (outils/rejouer-criteres.mjs) passe un écart de taux de gagnants (neutre 0).
 */
export function replication(parCreateur, champ, { minEffectif = 5, ecart = ratioLift, neutre = 1, fort = 2 } = {}) {
  const createurs = Object.keys(parCreateur);
  const [moitieA, moitieB] = deuxMoities(createurs);
  const moitieDe = (c) => (moitieA.includes(c) ? "A" : "B");
  // Ratio intra-créateur par (créateur, valeur), seulement si les deux côtés ont ≥ minEffectif.
  const parValeur = new Map();
  for (const c of createurs) {
    for (const l of liftsCreateurChamp(parCreateur[c], champ, { ecart })) {
      if (l.ratio == null || l.n < minEffectif || l.nHors < minEffectif) continue;
      if (!parValeur.has(l.valeur)) parValeur.set(l.valeur, []);
      parValeur.get(l.valeur).push({ createur: c, moitie: moitieDe(c), ratio: l.ratio, n: l.n });
    }
  }
  const resume = (arr) => ({
    n: arr.length,
    nSup: arr.filter((o) => o.ratio > neutre).length, // créateurs où le pattern SURperforme
    nInf: arr.filter((o) => o.ratio < neutre).length, // créateurs où il SOUSperforme
    median: mediane(arr.map((o) => o.ratio)),
  });
  const RANG = { réplique: 4, tendance: 3, signature: 2, "non concluant": 1, sous_moyenne: 0 };
  const out = [];
  for (const [valeur, obs] of parValeur) {
    const a = resume(obs.filter((o) => o.moitie === "A"));
    const b = resume(obs.filter((o) => o.moitie === "B"));
    const nCreateurs = obs.length;
    const totalSup = a.nSup + b.nSup;
    const totalInf = a.nInf + b.nInf;
    const ratioMedian = mediane(obs.map((o) => o.ratio));
    const liftOk = (ratioMedian ?? neutre) > neutre;
    // réplique (fiche §4.4) : dans CHAQUE moitié, ≥ 2 créateurs ↑ ET plus de ↑ que de ↓, et lift
    // médian global > 1 (un pattern à lift global ≤ 1 ne « réplique » pas, même avec 2 ↑ par moitié).
    const replique = a.nSup >= 2 && a.nSup > a.nInf && b.nSup >= 2 && b.nSup > b.nInf && liftOk;
    let niveau;
    if (replique) niveau = "réplique";
    else if (nCreateurs >= 4 && totalSup / nCreateurs >= 0.6 && liftOk) niveau = "tendance";
    else if (nCreateurs >= 4 && totalInf / nCreateurs >= 0.6) niveau = "sous_moyenne"; // majorité ↓
    else if (nCreateurs === 1 && (ratioMedian ?? neutre) >= fort) niveau = "signature"; // un seul créateur, fort
    else niveau = "non concluant";
    out.push({ valeur, nCreateurs, ratioMedian, totalSup, totalInf, moitieA: a, moitieB: b, replique, niveau, observations: obs });
  }
  return out.sort((x, y) => RANG[y.niveau] - RANG[x.niveau] || (y.ratioMedian ?? 0) - (x.ratioMedian ?? 0));
}

const SENS = { réplique: 2, tendance: 1, "non concluant": 0, sous_moyenne: -1 };

/**
 * Niveau d'une catégorie qui ne dépend d'aucun créateur seul : on refait le calcul en retirant chaque créateur à son tour.
 *   - au-dessus de la moyenne : le plus haut niveau que tous les retraits laissent tenir (une réplique qu'un retrait ramène à
 *     tendance devient tendance), sinon « non concluant » ;
 *   - « sous_moyenne » : gardé si tous les retraits le confirment, sinon « non concluant ».
 * Un plafond sur la part des contenus d'un créateur n'y suffit pas : dans `replication`, chacun a déjà une voix, quel que
 * soit son nombre de vidéos ; c'est une voix qui fait passer un seuil. Rend les lignes de `replication`, avec `niveau`
 * remplacé, `niveauBrut`, et `decisifs` : les créateurs dont le retrait affaiblit le niveau brut. « signature » (un seul
 * créateur, par définition) ne change pas. Pur.
 */
export function replicationSansUn(parCreateur, champ, opts = {}) {
  const createurs = Object.keys(parCreateur);
  const retraits = createurs.map((c) => [c, new Map(replication(Object.fromEntries(Object.entries(parCreateur).filter(([k]) => k !== c)), champ, opts).map((r) => [r.valeur, r.niveau]))]);
  return replication(parCreateur, champ, opts).map((r) => {
    const brut = SENS[r.niveau];
    if (!brut) return { ...r, niveauBrut: r.niveau, decisifs: [] }; // non concluant, ou signature
    const apres = retraits.map(([c, m]) => [c, SENS[m.get(r.valeur)] ?? 0]);
    const affaiblit = (s) => (brut > 0 ? s < brut : s >= 0);
    const tenu = brut > 0 ? Math.max(0, Math.min(brut, ...apres.map(([, s]) => s))) : apres.some(([, s]) => affaiblit(s)) ? 0 : brut;
    return { ...r, niveau: Object.keys(SENS).find((n) => SENS[n] === tenu), niveauBrut: r.niveau, decisifs: apres.filter(([, s]) => affaiblit(s)).map(([c]) => c) };
  });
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
/** Lift médian et effectif par fenêtre d'âge (fiche §4.6) : 0–30 j, 30–90 j, 90–365 j. */
export function liftParFenetre(contenus, aujourdhuiMs) {
  const bornes = [[0, 30], [30, 90], [90, 365]];
  return bornes.map(([min, max]) => {
    const arr = contenus.filter((c) => c.lift != null && c.dateMs != null).filter((c) => {
      const j = (aujourdhuiMs - c.dateMs) / JOUR;
      return j >= min && j < max;
    });
    return { min, max, n: arr.length, lift: mediane(arr.map((c) => c.lift)) };
  });
}

const SEUIL_EFFICACE = 1; // lift ≥ 1 = au-dessus de la médiane glissante du créateur (pattern efficace)
const HAUSSE_NETTE = 1.3; // « nettement supérieur » : lift récent ≥ 1,3× le lift ancien

/**
 * Étiquette de fraîcheur d'un pattern (fiche §4.6), sur ses fenêtres d'âge (récent = 0–30 j, ancien =
 * 90–365 j) et `repanduRecent` (le pattern est-il très répandu récemment, jugé par l'appelant sur le
 * volume). Un pattern dont le lift récent est encore efficace et n'a pas flambé isolément est
 * « efficace partout » = stable, même s'il était plus fort autrefois (≠ saturé).
 *   - saturé    : lift récent retombé sous la médiane (plus efficace) ET très répandu récemment ;
 *   - déclinant : lift récent retombé sous la médiane, sans être répandu ;
 *   - montant   : lift récent nettement supérieur au lift ancien ET encore peu répandu ;
 *   - stable    : récent encore efficace, sans flambée récente isolée.
 */
export function etiquetteFraicheur(fenetres, { repanduRecent = false } = {}) {
  const recent = fenetres[0].lift ?? fenetres[1].lift;
  const ancien = fenetres[2].lift ?? fenetres[1].lift;
  if (recent == null || ancien == null) return "—";
  if (recent < SEUIL_EFFICACE) return repanduRecent ? "saturé" : "déclinant"; // lift en baisse
  if (recent >= ancien * HAUSSE_NETTE && !repanduRecent) return "montant";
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

/**
 * Famille d'une étiquette fine selon la grille regroupée d'un domaine (savoir/domaines/<domaine>/grille.yaml,
 * clé `axes`). null si l'étiquette n'a pas de famille (« autre », étiquette inconnue) : elle sort du calcul.
 */
export function familleDe(axesGrille, axe, etiquette) {
  for (const [famille, etiquettes] of Object.entries(axesGrille[axe] ?? {})) if (etiquettes.includes(etiquette)) return famille;
  return null;
}

/**
 * Règle de tenue d'une catégorie (PLAN §6.4) : assez de contenus, chez assez de créateurs, dont assez sont
 * mesurables (au moins `effectif_cote` contenus dans la catégorie ET hors d'elle). Seuls les contenus à lift
 * non nul comptent : ce sont ceux qui entrent dans le calcul. Rend les effectifs et `tient`.
 */
export function tenueCategorie(parCreateur, champ, valeur, regle) {
  let contenus = 0, createurs = 0, mesurables = 0;
  for (const cs of Object.values(parCreateur)) {
    const eval_ = cs.filter((c) => c.lift != null);
    const dans = eval_.filter((c) => valeurDe(c, champ) === valeur).length;
    if (!dans) continue;
    contenus += dans;
    createurs++;
    if (dans >= regle.effectif_cote && eval_.length - dans >= regle.effectif_cote) mesurables++;
  }
  const tient = contenus >= regle.contenus_min && createurs >= regle.createurs_min && mesurables >= regle.createurs_mesurables_min;
  return { contenus, createurs, mesurables, tient };
}
