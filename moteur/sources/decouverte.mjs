// moteur/sources/decouverte.mjs
// Découverte quotidienne par mots-clés (PLAN-2026-12 §6.5, tâche 2.6). Chaque jour, sous le plafond de
// veille.yaml (quotidien.decouverte) ou le budget adaptatif qui le remplace (sources/budget-jour.mjs) :
//   1. sonder les mots-clés dus : vidéos (clockworks), puis posts photo (scrapingmonkey) sur les mêmes mots, chacun
//      avec sa rotation ; les cases langue × cible à tour de rôle, la moins fournie en fiches d'abord ;
//   2. ranger les résultats par cible et par langue de public (claude -p, lib/tri-cibles.mjs) et tenir le bilan de
//      chaque mot-clé : statut (actif, surveillé, retiré) et rendement (fort, moyen, nul), qui règle sa prochaine sonde ;
//   3. pour un contenu jamais vu qui sert une cible, ou qui pourrait en servir une (« incertaine »), au-dessus du
//      plancher de vues : collecter la base de son créateur s'il est inconnu. Toute la base est triée et jugée aux
//      critères v3 (sources/gagnants-trouves.mjs, traiterCreateur), pas seulement la vidéo trouvée. Les cibles
//      prioritaires (compte.yaml : en test, ou priorite_veille) passent d'abord, chacune à son tour, la moins fournie en
//      fiches en tête, quel que soit le réglage du budget. Sans budget, le contenu attend son tour, `attente_jours` au
//      plus. Arrivées, jugements et expirations sont comptés par cible (sources/candidats.mjs) ;
//   4. re-relever par URL les contenus en train de percer, à J+2 et J+7 (lib/vus.mjs), et les juger à nouveau ;
//   5. compléter les gagnants en file (Whisper, commentaires) avec ce qui leur est réservé.
// Un de nos propres posts rendu par une recherche n'est ni trié ni jugé : il est noté dans le suivi de nos posts, avec le
// mot-clé et sa position (stats/registre.mjs, ajouterApparitions).
// Une cible « aucune » ou un public d'une autre langue que celles du compte arrête un contenu ; rien d'autre.
// Point de départ des mots-clés : comptes/<compte>/banc/mots-cles-valides.yaml (banc d'essai), plus les candidats
// proposés chaque semaine (mots-cles-proposes.yaml, sources/hebdo.mjs), moins les `exclus` de mots-cles.yaml,
// plus ses mots-clés `sans_banc`. État dans
// donnees/brut/tiktok/decouverte.json ; bases des créateurs dans donnees/brut/tiktok/bases/<créateur>.json.
// Les fonctions de décision sont pures ; executerDecouverte seule appelle Apify et claude -p, et seulement hors
// dry-run. Chaque dépense est notée (lib/depenses.mjs) : un second passage le même jour n'a que le reste.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

import { BRUT_TIKTOK, RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { ciblesPrioritaires, lireCompte, nosComptes } from "../lib/compte.mjs";
import { depenseDuJour, noterDepense } from "../lib/depenses.mjs";
import { ajouterReleves, derniersReleves, lireReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { depuisPhoto, depuisTiktok } from "../lib/sources/tiktok.mjs";
import { AUCUNE, AUTRE_LANGUE, INCERTAINE, cibleEn, trierParCible } from "../lib/tri-cibles.mjs";
import { estExclu, horsCollecte, lireVeilleCompte } from "../lib/veille-compte.mjs";
import { RERELEVES_JOURS, TOLERANCE_MS, ecrireVus, enregistrerCollecte, lireVus, rerelevesDus, surveiller } from "../lib/vus.mjs";
import { estEcartee } from "../savoir/fiche.mjs";
import { listerFiches } from "../savoir/index.mjs";
import { ajouterApparitions, lireRegistre } from "../stats/registre.mjs";
import { noterCandidats } from "./candidats.mjs";
import { STATUTS, lireCriteres, plancherDe, statutsCreateur } from "./gagnants.mjs";
import { PAYS, accueillirGagnants, completerFile, estGagnant, jugementDe, lireBase, prixMatiere, resumeGagnant, runClockworks, runPhotos, traiterCreateur, versCriteres, versGagnant } from "./gagnants-trouves.mjs";
import { estimer, gestionnaire, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_ETAT = join(BRUT_TIKTOK, "decouverte.json");
const JOUR = 86_400_000;
/** Durée sur laquelle les cases de mots-clés passent à tour de rôle. */
const TOUR_JOURS = 7;
const RANG_RENDEMENT = { fort: 0, moyen: 1, nul: 2 };

/** Clé d'un mot-clé dans l'état. La recherche de photos d'une requête a sa propre entrée, donc sa propre rotation. */
export const cleMot = (m) => `${m.langue}|${m.requete}${m.type === "photo" ? "|photo" : ""}`;
const caseDe = (m) => `${m.langue}|${m.cible}`;
const sansArobase = (a) => String(a ?? "").replace(/^@/, "");

// ---------------------------------------------------------------------------------------------
// Décisions (pures)
// ---------------------------------------------------------------------------------------------

/**
 * État après fusion des mots-clés validés par le banc : un mot-clé déjà suivi garde son état ; un nouveau entre
 * avec le statut du banc et une sonde « banc » datée `leBanc` (il sera re-sondé selon sa rotation), ou comme
 * « candidat » sans sonde s'il n'a pas de statut. `valides` : { langue: { cible: [{ requete, type, statut }] } }.
 */
export function fusionnerValides(etat, valides, leBanc) {
  const mots = { ...(etat?.mots ?? {}) };
  for (const [langue, cibles] of Object.entries(valides ?? {})) {
    for (const [cible, liste] of Object.entries(cibles ?? {})) {
      for (const m of liste ?? []) {
        const cle = cleMot({ langue, requete: m.requete });
        if (mots[cle]) continue;
        mots[cle] = {
          langue, cible, requete: m.requete, type: m.type ?? "motcle", statut: m.statut ?? "candidat",
          sondes: m.statut ? [{ le: leBanc, origine: "banc", part: m.part_cible ?? null }] : [],
        };
      }
    }
  }
  return { ...(etat ?? {}), mots };
}

/** Mots-clés de mots-cles.yaml marqués `sans_banc` : { langue: { cible: [{ requete, type }] } }, sans statut, donc candidats. Pur. */
export const motsSansBanc = ({ exclus: _exclus, ...langues } = {}) => Object.fromEntries(Object.entries(langues).map(([langue, cibles]) => [
  langue, Object.fromEntries(Object.entries(cibles ?? {}).map(([cible, liste]) => [cible, (liste ?? []).filter((m) => m.sans_banc).map(({ requete, type }) => ({ requete, type }))])),
]));

/** Rendement d'un mot-clé sur ses 2 dernières sondes quotidiennes (la sonde du banc compte pour « moyen »). */
export function rendement(sondes) {
  const dernieres = (sondes ?? []).filter((s) => s.origine !== "banc").slice(-2);
  if (!dernieres.length) return "moyen";
  if (dernieres.some((s) => s.nouveauxGagnants > 0)) return "fort";
  if (dernieres.some((s) => s.nouveauxPertinents > 0)) return "moyen";
  return "nul";
}

/** Date (ms) de la prochaine sonde : tout de suite pour un candidat, jamais pour un retiré. */
export function prochaineSonde(mot, rotation) {
  if (mot.statut === "retire") return null;
  const derniere = mot.sondes?.at(-1);
  if (mot.statut === "candidat" || !derniere) return 0;
  const jours = mot.statut === "surveille" ? rotation.surveille : rotation[rendement(mot.sondes)];
  return Date.parse(derniere.le) + jours * JOUR;
}

/**
 * Recherches de photos : une entrée « photo » par mot-clé actif ou surveillé (hors hashtags), candidate à l'arrivée,
 * qui garde ensuite son propre état. Pur.
 */
export function avecPhotos(etat) {
  const mots = { ...etat.mots };
  for (const m of Object.values(etat.mots)) {
    if (m.type !== "motcle" || !["actif", "surveille"].includes(m.statut)) continue;
    const photo = { langue: m.langue, cible: m.cible, requete: m.requete, type: "photo", statut: "candidat", sondes: [] };
    mots[cleMot(photo)] ??= photo;
  }
  return { ...etat, mots };
}

const deType = (etat, photo) => ({ ...etat, mots: Object.fromEntries(Object.entries(etat.mots).filter(([, m]) => (m.type === "photo") === photo)) });

/**
 * Sondes du jour sous `budget`, les cases langue × cible à tour de rôle : une sonde par case avant d'en resonder une.
 * Le tour se compte sur TOUR_JOURS jours, sinon les cases les plus pauvres passeraient seules chaque jour ; à tour égal, la
 * case qui a le moins de fiches d'abord (`fiches` : { "fr|langues": n }), puis la plus anciennement sondée. Dans une case :
 * ses candidats (`candidatsMax` par jour, toutes cases confondues), puis par rendement et ancienneté. `enPremier` : cibles
 * dont les cases passent devant les autres à tour égal, avant le nombre de fiches. Rend { sondes, reportes, cout }. Pur.
 */
export function planDecouverte({ etat, maintenant, coutSonde, budget, candidatsMax, rotation, fiches = {}, enPremier = [] }) {
  const tous = Object.values(etat.mots);
  const sondesDe = Map.groupBy(tous.flatMap((m) => m.sondes.filter((s) => s.origine !== "banc").map((s) => ({ c: caseDe(m), le: Date.parse(s.le) }))), (x) => x.c);
  const enCandidat = (m) => m.statut === "candidat";
  const dus = tous.map((m) => ({ m, quand: prochaineSonde(m, rotation) })).filter((x) => x.quand != null && x.quand <= maintenant + TOLERANCE_MS)
    .sort((a, b) => enCandidat(b.m) - enCandidat(a.m) || RANG_RENDEMENT[rendement(a.m.sondes)] - RANG_RENDEMENT[rendement(b.m.sondes)] || a.quand - b.quand);
  const files = [...Map.groupBy(dus.map((x) => x.m), caseDe)].map(([c, mots]) => {
    const faites = (sondesDe.get(c) ?? []).map((x) => x.le);
    return { mots, rang: enPremier.includes(mots[0].cible) ? 0 : 1, fiches: fiches[c] ?? 0, derniere: Math.max(0, ...faites), tours: faites.filter((le) => le > maintenant - TOUR_JOURS * JOUR).length };
  });
  const ordre = [];
  let candidats = 0;
  for (;;) {
    const file = files.filter((f) => f.mots.length).sort((a, b) => a.tours - b.tours || a.rang - b.rang || a.fiches - b.fiches || a.derniere - b.derniere)[0];
    if (!file) break;
    const m = file.mots.shift();
    if (enCandidat(m) && candidats++ >= candidatsMax) continue;
    ordre.push(m);
    file.tours++;
  }
  const n = Math.max(0, Math.floor((budget + 1e-9) / coutSonde));
  return { sondes: ordre.slice(0, n), reportes: ordre.slice(n), cout: Math.min(n, ordre.length) * coutSonde };
}

/**
 * Bilan d'une sonde : résultats, part dans la cible du mot-clé, contenus pertinents (dans cette cible) jamais vus,
 * créateurs jamais vus parmi eux. Un résultat pour un autre public que la langue du mot-clé ne sert pas sa case.
 * `tri` : { id: { cible, langue } } ; `vusAvant` : ids déjà vus avant la sonde ;
 * `createursConnus` : Set des créateurs déjà connus.
 */
export function bilanSonde({ contenus, tri, mot, vusAvant, createursConnus }) {
  const dansCible = contenus.filter((c) => cibleEn(tri[c.id], mot.langue) === mot.cible);
  const nouveaux = dansCible.filter((c) => !vusAvant.has(c.id));
  return {
    n: contenus.length,
    part: contenus.length ? dansCible.length / contenus.length : 0,
    pertinents: dansCible.length,
    incertaines: contenus.filter((c) => tri[c.id]?.cible === INCERTAINE).length,
    autreLangue: contenus.filter((c) => cibleEn(tri[c.id], mot.langue) === AUTRE_LANGUE).length,
    nouveauxPertinents: nouveaux.length,
    nouveauxCreateurs: new Set(dansCible.map((c) => sansArobase(c.annonceur)).filter((a) => !createursConnus.has(a))).size,
  };
}

/**
 * Statut d'un mot-clé après une sonde (mêmes seuils que le banc, veille.yaml decouverte) : actif, surveillé, ou
 * retiré si la part dans la cible passe sous le seuil deux sondes de suite (une seule pour un candidat). Une cible
 * en surveillance seule plafonne à « surveille ». Pur.
 */
export function statutApresSonde(mot, bilan, seuils) {
  const sousSeuil = (s) => (s?.part ?? 0) < seuils.part_surveille_min;
  const precedente = (mot.sondes ?? []).filter((s) => s.origine !== "banc").at(-1);
  let statut;
  if (sousSeuil(bilan)) statut = mot.statut === "candidat" || !precedente || sousSeuil(precedente) ? "retire" : "surveille";
  else statut = bilan.part >= seuils.actif.part_cible_min && bilan.nouveauxCreateurs >= seuils.actif.nouveaux_createurs_min ? "actif" : "surveille";
  if (statut === "actif" && seuils.surveillance_seule?.[mot.cible]) statut = "surveille";
  return statut;
}

/** Mot-clé après une sonde : la sonde datée s'ajoute, le statut suit statutApresSonde. Pur. */
export const apresSonde = (mot, bilan, { le, cout, nouveauxGagnants = 0 }, seuils) => ({
  ...mot,
  statut: statutApresSonde(mot, bilan, seuils),
  sondes: [...(mot.sondes ?? []), { le, cout, nouveauxGagnants, ...bilan }],
});

/**
 * Créateurs dont il faudrait la base : auteurs d'un contenu pertinent qui dépasse le plancher de vues de sa langue, sans
 * base encore valide. Un créateur vu pour plusieurs cibles compte pour une prioritaire d'abord, puis pour celle qui a le
 * moins de fiches. `bases` : { créateur: { le } } ; `fiches` : { cible: n }. Rend [{ createur, langue, cible, vues }]. Pur.
 */
export function createursEnFile({ pertinents, bases, maintenant, criteres, validiteJours, prioritaires = new Set(), fiches = {} }) {
  const valide = (b) => b && maintenant - Date.parse(b.le) < validiteJours * JOUR;
  const ordre = (x, y) => rangCible(x.cible, prioritaires) - rangCible(y.cible, prioritaires) || (fiches[x.cible] ?? 0) - (fiches[y.cible] ?? 0) || y.metriques.vues - x.metriques.vues;
  const parCreateur = new Map();
  for (const c of pertinents) {
    const a = sansArobase(c.annonceur);
    if (valide(bases[a]) || (c.metriques?.vues ?? 0) < plancherDe(c.langue, criteres)) continue;
    if (!parCreateur.has(a) || ordre(c, parCreateur.get(a)) < 0) parCreateur.set(a, c);
  }
  return [...parCreateur].map(([createur, c]) => ({ createur, langue: c.langue, cible: c.cible, vues: c.metriques.vues }));
}

/** Rang d'une cible pour une base : prioritaire, puis « incertaine », qui peut en être une, puis les autres. Pur. */
const rangCible = (cible, prioritaires) => (prioritaires.has(cible) ? 0 : cible === INCERTAINE ? 1 : 2);

/**
 * Ordre des bases à payer : une file par cible prioritaire, servies à tour de rôle, une base chacune, en commençant par la
 * cible qui a le moins de fiches ; une file vide laisse sa place aux autres. Puis « incertaine », puis les autres cibles.
 * Les vues ne départagent qu'à l'intérieur d'une file : une cible abondante et très vue ne passe pas devant une rare. Pur.
 */
export function ordreDesBases(candidats, { prioritaires = new Set(), fiches = {} } = {}) {
  const parVues = [...candidats].sort((a, b) => b.vues - a.vues);
  const files = [...prioritaires].sort((a, b) => (fiches[a] ?? 0) - (fiches[b] ?? 0)).map((cible) => parVues.filter((c) => c.cible === cible));
  const out = [];
  while (files.some((f) => f.length)) for (const f of files) if (f.length) out.push(f.shift());
  for (const rang of [1, 2]) out.push(...parVues.filter((c) => rangCible(c.cible, prioritaires) === rang));
  return out;
}

/**
 * Bases à payer, dans l'ordre : `max` au rythme du jour ; les cibles prioritaires, en tête, peuvent aller jusqu'à
 * `maxPrioritaires`. Pur.
 */
export const choisirBases = (ordonnes, { max, maxPrioritaires = max, prioritaires = new Set() }) =>
  ordonnes.slice(0, Math.max(max, Math.min(maxPrioritaires, ordonnes.filter((c) => prioritaires.has(c.cible)).length)));

/**
 * Statut v3 de chaque contenu pertinent dont le créateur a une base : le contenu est jugé avec les contenus de la
 * base (sans doublon). Rend [{ contenu, statut, ratio }]. Pur.
 */
export function statuerPertinents(pertinents, bases, criteres) {
  const out = [];
  for (const c of pertinents) {
    const base = bases[sansArobase(c.annonceur)];
    if (!base) continue;
    const tous = [versCriteres(c), ...base.contenus.filter((b) => b.id !== c.id).map(versCriteres)];
    const [s] = statutsCreateur(tous, { langue: c.langue, criteres }).filter((x) => x.id === c.id);
    out.push({ contenu: c, statut: s.statut, ratio: s.ratio, jugement: jugementDe(s) });
  }
  return out;
}

/**
 * État où `exclus` (mots-cles.yaml : { langue, requete }) sont retirés, même proposés ou validés avant. Pur.
 */
export function appliquerExclus(etat, exclus) {
  const cles = new Set((exclus ?? []).map((e) => `${e.langue}|${e.requete.replace(/^#/, "").toLowerCase()}`));
  return { ...etat, mots: Object.fromEntries(Object.entries(etat.mots).map(([k, m]) => [k, cles.has(`${m.langue}|${m.requete.replace(/^#/, "").toLowerCase()}`) ? { ...m, statut: "retire" } : m])) };
}

/** Un nouveau gagnant trouvé par un mot-clé compte dans sa dernière sonde et date son dernier gagnant. Pur. */
export function crediterMots(etat, gagnants) {
  const mots = { ...etat.mots };
  for (const g of gagnants) {
    const cle = g.mot ?? `${g.langue}|${g.motcle}`;
    if (!(g.mot ?? g.motcle) || !mots[cle]) continue;
    const sondes = [...mots[cle].sondes];
    if (sondes.length) sondes[sondes.length - 1] = { ...sondes.at(-1), nouveauxGagnants: (sondes.at(-1).nouveauxGagnants ?? 0) + 1 };
    mots[cle] = { ...mots[cle], sondes, dernier_gagnant: g.le };
  }
  return { ...etat, mots };
}

/**
 * Nos posts parmi les résultats d'une sonde, avec leur position (1 = premier) : [{ proprietaire, apparition }], au format du
 * registre (stats/registre.mjs). `contenus` : tous les résultats, dans l'ordre rendu ; `nous` : ce que rend nosComptes ;
 * `postDe(compte, idPlateforme)` : son id au registre, ou null. Pur.
 */
export function apparitionsDeNosPosts(contenus, mot, { le, nous, postDe = () => null }) {
  return contenus.flatMap((c, i) => {
    const n = nous.get(sansArobase(c.annonceur).toLowerCase());
    if (!n?.canaux.tiktok) return [];
    return [{ proprietaire: n.compte, apparition: { le, post: postDe(n.compte, c.id), id_plateforme: c.id, url: c.lien, canal: n.canaux.tiktok, motcle: mot.requete, langue: mot.langue, recherche: mot.type === "motcle" || !mot.type ? "video" : mot.type, position: i + 1, resultats: contenus.length, vues: c.metriques?.vues ?? 0 } }];
  });
}

/** Le contenu continue dans l'entonnoir : il sert une cible ou pourrait en servir une, dans une langue du compte. Pur. */
export const poursuit = (t) => Boolean(t) && t.cible !== AUCUNE && t.langue !== AUTRE_LANGUE;

// ---------------------------------------------------------------------------------------------
// Lecture, écriture, appels (impur)
// ---------------------------------------------------------------------------------------------

const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const ecrireJson = (f, x) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
export const lireEtat = () => lireJson(FICHIER_ETAT, { mots: {} });

/** État de la découverte du compte, après fusion des mots-clés validés par le banc. */
export function etatDuCompte(compte) {
  const fichier = join(cheminsBanc(compte).dir, "mots-cles-valides.yaml");
  if (!existsSync(fichier)) throw new Error(`${fichier} absent : lancer d'abord outils/banc-motscles.mjs rapport`);
  // Date du sondage du banc : le dernier relevé d'origine « banc: ».
  const leBanc = lireReleves().filter((o) => o.origine?.startsWith("banc:")).map((o) => o.le).sort().at(-1) ?? new Date().toISOString();
  const lireYaml = (f) => (existsSync(f) ? parse(readFileSync(f, "utf8")) ?? {} : {});
  const manuelle = lireYaml(join(RACINE_STUDIO, "comptes", compte, "mots-cles.yaml"));
  const proposes = lireYaml(join(cheminsBanc(compte).dir, "mots-cles-proposes.yaml"));
  return appliquerExclus(avecPhotos([lireYaml(fichier), motsSansBanc(manuelle), proposes].reduce((etat, mots) => fusionnerValides(etat, mots, leBanc), lireEtat())), manuelle.exclus);
}

/** Crédite leurs mots-clés des gagnants « incertaine » à qui le second tri vient de donner une cible. */
export const crediterEtat = (gagnants) => ecrireJson(FICHIER_ETAT, crediterMots(lireEtat(), gagnants));

/** Bases encore valides des créateurs de `contenus` : { créateur: base }. */
function basesValides(contenus, maintenant, reglages) {
  const bases = {};
  for (const a of new Set(contenus.map((c) => sansArobase(c.annonceur)))) {
    const b = lireBase(a);
    if (b && maintenant - Date.parse(b.le) < reglages.base_validite_jours * JOUR) bases[a] = b;
  }
  return bases;
}

/** Fiches complètes de la base, par cible et par case langue × cible : { cibles: { langues: n }, cases: { "fr|langues": n } }. */
export function compterFiches(donnees = listerFiches().map((f) => f.donnees)) {
  const completes = donnees.filter((d) => d.type === "contenu" && !estEcartee(d));
  const compter = (cle) => Object.fromEntries([...Map.groupBy(completes, cle)].map(([k, l]) => [k, l.length]));
  return { cibles: compter((d) => d.cible), cases: compter((d) => `${d.langue}|${d.cible}`) };
}

/** Créateurs en file d'attente de base à `maintenant`, dans l'ordre où leurs bases seraient payées. */
export function fileDesBases({ compte, etat = etatDuCompte(compte), maintenant = new Date(), fiches = compterFiches() }) {
  const veille = lireVeilleCompte(compte);
  const reglages = veille.quotidien.decouverte;
  const exclus = horsCollecte(veille);
  const t = maintenant.getTime();
  const pertinents = Object.values(etat.attente_base ?? {}).filter((a) => Date.parse(a.depuis) >= t - reglages.attente_jours * JOUR).map((a) => a.contenu).filter((c) => !estExclu(exclus, c.annonceur));
  const choix = { prioritaires: ciblesPrioritaires(lireCompte(compte)), fiches: fiches.cibles };
  return ordreDesBases(createursEnFile({ pertinents, bases: basesValides(pertinents, t, reglages), maintenant: t, criteres: lireCriteres(compte), validiteJours: reglages.base_validite_jours, ...choix }), choix);
}

/** Coûts unitaires de la découverte. */
const coutsUnitaires = (reglages, prix) => ({
  coutSonde: estimer(reglages.resultats_par_sonde, 1, prix), coutPhoto: reglages.resultats_par_sonde * prix.photo.parResultat + prix.photo.parRun,
  coutBase: estimer(reglages.base_contenus, 1, prix),
});

/**
 * Ce que la découverte aurait à faire aujourd'hui si rien ne la bornait : mots-clés dus, créateurs en attente de base,
 * re-relevés ; avec les coûts unitaires. Sert à répartir le budget adaptatif (sources/budget-jour.mjs).
 */
export function besoinsDuJour({ compte, maintenant = new Date() }) {
  const reglages = lireVeilleCompte(compte).quotidien.decouverte;
  const prix = prixClockworks();
  const etat = etatDuCompte(compte);
  const fiches = compterFiches();
  const dues = (photo) => planDecouverte({ etat: deType(etat, photo), maintenant: maintenant.getTime(), coutSonde: 1, budget: Infinity, candidatsMax: photo ? Infinity : reglages.candidats_max, rotation: reglages.rotation, fiches: fiches.cases }).sondes.length;
  const enAttente = fileDesBases({ compte, etat, maintenant, fiches });
  const prioritaires = ciblesPrioritaires(lireCompte(compte));
  const rereleves = rerelevesDus(lireVus(), derniersReleves(lireReleves()), maintenant).length;
  return { ...coutsUnitaires(reglages, prix), sondesDues: dues(false), photosDues: dues(true), createursEnAttente: enAttente.length, prioritairesEnAttente: enAttente.filter((c) => prioritaires.has(c.cible)).length, coutRereleves: rereleves ? estimer(rereleves, 1, prix) : 0 };
}

/**
 * Plan du jour, sans rien dépenser. Chaque nature de dépense a sa part du plafond, moins ce qui est déjà parti
 * aujourd'hui. `parts` : parts du budget adaptatif, à la place de celles de veille.yaml. `limites` ({ sondes, photos, bases }) et `forcer` (sonder même ce qui n'est pas dû) servent au passage réduit.
 */
export function planDuJour({ compte, maintenant = new Date(), limites = {}, forcer = false, parts = null }) {
  const fixes = lireVeilleCompte(compte).quotidien?.decouverte;
  if (!fixes) throw new Error("section quotidien.decouverte absente de veille.yaml");
  const reglages = { ...fixes, ...parts };
  const prix = prixClockworks();
  const etat = etatDuCompte(compte);
  const fiches = compterFiches();
  const depense = depenseDuJour("decouverte", maintenant);
  const reste = (quoi, usd) => Math.max(0, Math.min(usd - (depense[quoi] ?? 0), reglages.plafond_usd - depense.total));
  const quand = forcer ? Number.MAX_SAFE_INTEGER : maintenant.getTime();
  const { coutSonde, coutPhoto, coutBase } = coutsUnitaires(reglages, prix);
  const couper = (plan, n, cout) => (n === undefined ? plan : { sondes: plan.sondes.slice(0, n), reportes: [...plan.sondes.slice(n), ...plan.reportes], cout: Math.min(n, plan.sondes.length) * cout });
  const videos = couper(planDecouverte({ etat: deType(etat, false), maintenant: quand, coutSonde, budget: reste("sonde", reglages.sondes_usd), candidatsMax: reglages.candidats_max, rotation: reglages.rotation, fiches: fiches.cases }), limites.sondes, coutSonde);
  const photos = couper(planDecouverte({ etat: deType(etat, true), maintenant: quand, coutSonde: coutPhoto, budget: reste("photo", reglages.photos_usd), candidatsMax: Infinity, rotation: reglages.rotation, fiches: fiches.cases, enPremier: reglages.photos_en_premier }), limites.photos, coutPhoto);
  const reNb = Math.max(0, Math.floor((reste("rereleve", reglages.rereleves_usd) - prix.parRun) / prix.parVideo));
  const rereleves = rerelevesDus(lireVus(), derniersReleves(lireReleves()), maintenant).slice(0, reNb);
  // Une base se demande pour un contenu trouvé par une sonde du jour, ou en attente depuis un passage précédent.
  const utile = videos.sondes.length + photos.sondes.length + Object.keys(etat.attente_base ?? {}).length > 0;
  const basesMax = utile ? Math.min(limites.bases ?? Infinity, Math.floor((reste("base", reglages.bases_usd) + 1e-9) / coutBase)) : 0;
  const coutRereleves = rereleves.length ? estimer(rereleves.length, 1, prix) : 0;
  const fichesUsd = reste("fiche", reglages.fiches_usd);
  const horsBases = videos.cout + photos.cout + coutRereleves + fichesUsd;
  // Budget adaptatif : les cibles prioritaires sont jugées le jour même, au-delà du rythme s'il le faut. Chaque base en
  // plus emporte la matière de ses fiches.
  const enPlus = utile && limites.bases === undefined && reglages.plafond_prioritaire_usd ? Math.floor((reglages.plafond_prioritaire_usd - depense.total - horsBases - basesMax * coutBase + 1e-9) / (coutBase + reglages.fiche_par_base_usd)) : 0;
  const basesPrioritairesMax = basesMax + Math.max(0, enPlus);
  return { etat, reglages, prix, coutSonde, coutPhoto, coutBase, basesMax, basesPrioritairesMax, fiches, videos, photos, rereleves, fichesUsd, dejaDepense: depense.total, coutMax: horsBases + basesMax * coutBase };
}

const compact = (c) => ({
  id: c.id, annonceur: c.annonceur, texte: c.texte, debut: c.debut, jours: c.jours, format: c.format, slides: c.slides ?? null, lien: c.lien, hashtags: c.hashtags, images: c.images, imageUrl: c.imageUrl,
  sousTitres: c.sousTitres ?? null, metriques: c.metriques, langue: c.langue, cible: c.cible, public: c.public ?? c.langue, vu: c.vu ?? null, motcle: c.motcle ?? null, mot: c.mot ?? null, ...(c.decouvert_par ? { decouvert_par: c.decouvert_par } : {}),
});

/** Entrée de l'attente de base pour un contenu trié, arrivé à la date `le`. Pur. */
export const enAttenteDeBase = (c, le) => ({ depuis: le, contenu: compact(c), transcription: c.transcription ?? null });

/** Appels extérieurs du passage, remplaçables en test. */
const servicesReels = { run: runClockworks, photos: runPhotos, gestionnaire, trier: trierParCible, traiterCreateur, accueillir: accueillirGagnants, completer: completerFile };

/** Répartition par cible des bases que paierait l'attente d'aujourd'hui, avant les trouvailles des sondes du jour. Pur. */
export function lignesBases(file, { basesMax, basesPrioritairesMax }, prioritaires) {
  const payees = new Set(choisirBases(file, { max: basesMax, maxPrioritaires: basesPrioritairesMax, prioritaires }));
  const parCible = [...Map.groupBy(file, (c) => c.cible)].map(([cible, l]) => `${cible} ${l.filter((c) => payees.has(c)).length} sur ${l.length}`);
  return [
    `bases pour l'attente, par cible : ${parCible.join(", ") || "personne n'attend"}.`,
    ...[...payees].map((c, i) => `  ${String(i + 1).padStart(2)}. ${c.cible.padEnd(13)} ${c.langue}  @${c.createur} (${c.vues} vues)`),
    `  avant les sondes du jour : les créateurs prioritaires qu'elles trouveront passeront avant les autres cibles, jusqu'à ${basesPrioritairesMax} bases en tout.`,
  ];
}

/**
 * Passage de découverte. `dryRun` (défaut) : imprime le plan et son coût, ne dépense rien. Sinon : sondes, tri,
 * bases, statuts, re-relevés, matière des fiches, sous le plafond du jour. L'état est écrit après chaque étape payée.
 * Rend { cout, nouveauxGagnants, percees, journal, erreurs }.
 */
export async function executerDecouverte({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log, limites = {}, forcer = false, parts = null, services = servicesReels } = {}) {
  const p = planDuJour({ compte, maintenant, limites, forcer, parts });
  const { reglages, prix } = p;
  const enAttente = Object.keys(p.etat.attente_base ?? {}).length;
  log(`Découverte : ${p.videos.sondes.length} sondes à ${p.coutSonde.toFixed(3)} $ (${p.videos.reportes.length} dues reportées), ${p.photos.sondes.length} recherches de photos à ${p.coutPhoto.toFixed(3)} $ (${p.photos.reportes.length} reportées), ${p.basesMax} bases au plus à ${p.coutBase.toFixed(3)} $${p.basesPrioritairesMax > p.basesMax ? `, jusqu'à ${p.basesPrioritairesMax} pour les cibles prioritaires` : ""} (${enAttente} contenus en attente de base), ${p.rereleves.length} re-relevés, ${p.fichesUsd.toFixed(2)} $ pour la matière des fiches.`);
  log(`  coût maximal ${p.coutMax.toFixed(3)} $, plafond du jour ${reglages.plafond_usd.toFixed(2)} $${p.dejaDepense ? `, déjà dépensé aujourd'hui ${p.dejaDepense.toFixed(3)} $` : ""}.`);
  const sondes = [...p.videos.sondes, ...p.photos.sondes];
  for (const m of sondes) log(`  ${m.type === "photo" ? "photos" : "sonde"} ${m.langue}/${m.cible} « ${m.type === "hashtag" ? "#" : ""}${m.requete} » (${m.statut}${m.statut === "candidat" ? "" : `, rendement ${rendement(m.sondes)}`})`);
  if (dryRun) for (const l of lignesBases(fileDesBases({ compte, etat: p.etat, maintenant, fiches: p.fiches }), p, ciblesPrioritaires(lireCompte(compte)))) log(`  ${l}`);
  if (dryRun) return { cout: 0, nouveauxGagnants: [], percees: [], journal: [], erreurs: [], plan: p };

  const veille = lireVeilleCompte(compte);
  const criteres = lireCriteres(compte);
  const cpt = lireCompte(compte);
  const nous = nosComptes();
  const exclus = horsCollecte(veille, nous);
  const registres = new Map();
  const postDe = (proprietaire, id) => {
    if (!registres.has(proprietaire)) registres.set(proprietaire, new Map(lireRegistre(proprietaire).map((x) => [x.id_plateforme, x.id])));
    return registres.get(proprietaire).get(id) ?? null;
  };
  const g = await services.gestionnaire(compte);
  const le = maintenant.toISOString();
  let etat = { attente_base: {}, percees: {}, ...p.etat };
  let vus = lireVus();
  const sauver = () => { ecrireJson(FICHIER_ETAT, etat); ecrireVus(vus); };
  const vusAvant = new Set(Object.keys(vus.contenus ?? {}));
  const createursConnus = new Set([...Object.keys(vus.comptes ?? {}), ...veille.tiktok.comptes]);
  let cout = 0;
  const payer = (quoi, detail, montant) => { cout += montant; noterDepense({ le, poste: "decouverte", quoi, detail, cout: montant }); };
  const journal = [];
  const erreurs = [];
  const echec = (poste, quoi, e, grave = true) => {
    const erreur = String(e.message).slice(0, 160);
    if (grave) erreurs.push(`${poste} ${quoi} : ${erreur}`);
    journal.push({ poste, quoi, erreur });
    log(`  ${poste} ${quoi} : échec (${erreur})`);
  };

  const prioritaires = ciblesPrioritaires(cpt);
  const enFile = () => fileDesBases({ compte, etat, maintenant, fiches: p.fiches });
  const evenement = (nom, { createur, cible, langue, vues }, plus = {}) => ({ le, evenement: nom, createur, cible, langue, vues, ...plus });
  const connusEnFile = new Set(enFile().map((c) => c.createur));

  for (const m of sondes) {
    const photo = m.type === "photo";
    let contenus;
    try {
      const n = reglages.resultats_par_sonde;
      const run = photo ? await services.photos(g, m, n, p.coutPhoto)
        : await services.run(g, m.type === "hashtag" ? { hashtags: [m.requete], resultsPerPage: n } : { searchQueries: [m.requete], searchSection: "/video", resultsPerPage: n }, n, p.coutSonde);
      payer(photo ? "photo" : "sonde", cleMot(m), run.cout);
      const rendus = run.items.map((i) => ({ ...(photo ? depuisPhoto : depuisTiktok)(i, PAYS[m.langue], maintenant), langue: m.langue, motcle: m.requete, mot: cleMot(m) }));
      for (const { proprietaire, apparition: a } of apparitionsDeNosPosts(rendus, m, { le, nous, postDe })) {
        ajouterApparitions(proprietaire, [a]);
        log(`  notre post ${a.url} sort en position ${a.position} sur ${a.resultats} pour « ${m.requete} »`);
      }
      contenus = rendus.filter((c) => !c.publicite && !estExclu(exclus, c.annonceur));
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: `decouverte:${cleMot(m)}` })));
      const tri = await services.trier({ contenus, compte: cpt, veille, secondAvis: (l) => plancherDe(l, criteres), origine: `decouverte:${cleMot(m)}` });
      const bilan = bilanSonde({ contenus, tri, mot: m, vusAvant, createursConnus });
      etat.mots[cleMot(m)] = apresSonde(m, bilan, { le, cout: run.cout }, veille.decouverte);
      for (const c of contenus.filter((x) => poursuit(tri[x.id]) && !vusAvant.has(x.id))) {
        Object.assign(c, { cible: tri[c.id].cible, langue: tri[c.id].langue, public: tri[c.id].langue, vu: tri[c.id].vu });
        // Sans base et sous le plancher de sa langue, il ne peut pas être gagnant de portée : on n'attend pas sa base.
        if (!lireBase(sansArobase(c.annonceur)) && (c.metriques?.vues ?? 0) < plancherDe(c.langue, criteres)) continue;
        etat.attente_base[c.id] = enAttenteDeBase(c, le);
      }
      const arrives = enFile().filter((c) => !connusEnFile.has(c.createur));
      for (const c of arrives) connusEnFile.add(c.createur);
      noterCandidats(arrives.map((c) => evenement("arrive", c, { mot: cleMot(m) })));
      vus = enregistrerCollecte(vus, { contenus, le });
      journal.push({ poste: photo ? "photo" : "sonde", motcle: m.requete, langue: m.langue, cible: m.cible, cout: run.cout, ...bilan });
      sauver();
    } catch (e) {
      if (!contenus && e.cout) payer("photo", cleMot(m), e.cout);
      // L'actor de photos échoue souvent : sa recherche reste due, ce n'est pas une alerte.
      echec(photo ? "photos" : "sonde", `« ${m.requete} »`, e, !photo || Boolean(contenus));
      // Sans tri, une sonde payée ne sert à rien : on ne paie pas les suivantes.
      if (contenus) break;
    }
  }

  // Bases des créateurs inconnus dont un contenu dépasse le plancher, du jour ou en attente ; toute la base est jugée.
  const limite = maintenant.getTime() - reglages.attente_jours * JOUR;
  const choix = { prioritaires, fiches: p.fiches.cibles };
  const tropVieux = Object.values(etat.attente_base).filter((a) => Date.parse(a.depuis) < limite && !estExclu(exclus, a.contenu.annonceur));
  etat.attente_base = Object.fromEntries(Object.entries(etat.attente_base).filter(([, a]) => Date.parse(a.depuis) >= limite && !estExclu(exclus, a.contenu.annonceur)));
  const encore = new Set(Object.values(etat.attente_base).map((a) => sansArobase(a.contenu.annonceur)));
  const expires = createursEnFile({ pertinents: tropVieux.map((a) => a.contenu), bases: basesValides(tropVieux.map((a) => a.contenu), maintenant.getTime(), reglages), maintenant: maintenant.getTime(), criteres, validiteJours: reglages.base_validite_jours, ...choix }).filter((c) => !encore.has(c.createur));
  noterCandidats(expires.map((c) => evenement("expire", c)));
  const candidats = Object.values(etat.attente_base).map((a) => a.contenu);
  const bases = basesValides(candidats, maintenant.getTime(), reglages);
  const aAccueillir = [];
  const percees = [];
  const enVeille = (c) => { percees.push(c.id); etat.percees[c.id] = compact(c); };
  // Arrivé sans base, il en a une depuis par les comptes suivis : jugé sans rien payer.
  const dejaLa = createursEnFile({ pertinents: candidats, bases: {}, maintenant: maintenant.getTime(), criteres, validiteJours: reglages.base_validite_jours, ...choix }).filter((c) => bases[c.createur] && Object.values(p.etat.attente_base ?? {}).some((a) => sansArobase(a.contenu.annonceur) === c.createur));
  noterCandidats(dejaLa.map((c) => evenement("juge", c, { cout: 0 })));
  const aPayer = choisirBases(enFile(), { max: p.basesMax, maxPrioritaires: p.basesPrioritairesMax, prioritaires });
  for (const { createur, langue, ...c } of aPayer) {
    try {
      const run = await services.run(g, { profiles: [createur], resultsPerPage: reglages.base_contenus, profileSorting: "latest" }, reglages.base_contenus, p.coutBase);
      payer("base", createur, run.cout);
      const r = await services.traiterCreateur({ createur, langue, items: run.items, le, maintenant, compte: cpt, veille, criteres, decouvertPar: "mot-cle", partMin: veille.quotidien.comptes_suivis.mise_en_veille.part_domaine_min });
      bases[createur] = r.base;
      noterCandidats([evenement("juge", { createur, langue, ...c }, { cout: run.cout, gagnants: r.gagnants.length })]);
      aAccueillir.push(...r.gagnants);
      r.percees.forEach((c) => enVeille({ ...c, langue: c.public ?? c.langue, decouvert_par: "mot-cle" }));
      ajouterReleves(r.contenus.map((c) => observationDepuisContenu(c, { le, origine: `base:${createur}` })));
      vus = enregistrerCollecte(vus, { contenus: r.contenus, comptesCollectes: [createur], le });
      journal.push({ poste: "base", createur, cible: c.cible, cout: run.cout, contenus: r.contenus.length, gagnants: r.gagnants.length, part_domaine: r.partDomaine });
      log(`  base @${createur} (${c.cible}) : ${r.contenus.length} contenus, ${r.gagnants.length} gagnants, ${r.partDomaine == null ? "?" : Math.round(r.partDomaine * 100)} % dans le domaine`);
      sauver();
    } catch (e) { echec("base", `@${createur}`, e); }
  }

  // Contenus trouvés par les sondes dont le créateur a une base ; jugés, ils quittent l'attente.
  const recevoir = ({ contenu: c, statut, jugement }, transcription) => {
    const decouvertPar = c.decouvert_par ?? (etat.mots[c.mot]?.type === "hashtag" ? "hashtag" : "mot-cle");
    if (estGagnant(statut)) aAccueillir.unshift(versGagnant({ contenu: c, jugement }, { createur: sansArobase(c.annonceur), decouvertPar, le, transcription }));
    else if (statut === STATUTS.PERCEE) enVeille(c);
  };
  const juges = statuerPertinents(candidats, bases, criteres);
  for (const s of juges) recevoir(s, etat.attente_base[s.contenu.id].transcription ?? undefined);
  vus = surveiller(vus, percees);
  sauver();

  // Re-relevés J+2 et J+7 des contenus en train de percer : jugés à nouveau, ils sortent de la surveillance une fois
  // gagnants ou après J+7.
  if (p.rereleves.length) {
    try {
      const run = await services.run(g, { postURLs: p.rereleves.map((r) => r.url) }, p.rereleves.length, estimer(p.rereleves.length, 1, prix));
      payer("rereleve", `${p.rereleves.length} URL`, run.cout);
      const contenus = run.items.map((i) => {
        const { langue, cible, public: pub, motcle, mot, decouvert_par } = etat.percees[String(i.id)] ?? {};
        return { ...depuisTiktok(i, PAYS[langue] ?? null, maintenant), langue, cible, public: pub, motcle, mot, decouvert_par };
      });
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: "rereleve" })));
      vus = enregistrerCollecte(vus, { contenus, le });
      const suivis = contenus.filter((c) => c.langue);
      const basesPercees = Object.fromEntries(suivis.map((c) => [sansArobase(c.annonceur), lireBase(sansArobase(c.annonceur))]).filter(([, b]) => b));
      const finies = new Set(p.rereleves.filter((r) => r.echeance === Math.max(...RERELEVES_JOURS)).map((r) => r.id));
      for (const s of statuerPertinents(suivis, basesPercees, criteres)) {
        recevoir(s);
        if (estGagnant(s.statut)) finies.add(s.contenu.id);
      }
      vus = surveiller(vus, [...finies], false);
      for (const id of finies) delete etat.percees[id];
      journal.push({ poste: "rereleves", urls: p.rereleves.length, cout: run.cout });
      sauver();
    } catch (e) { echec("rereleves", `${p.rereleves.length} URL`, e); }
  }

  const nouveaux = await services.accueillir(aAccueillir);
  // L'attente ne se vide qu'une fois les gagnants en file : un arrêt avant les fait rejuger au passage suivant.
  for (const s of juges) delete etat.attente_base[s.contenu.id];
  const nouveauxGagnants = nouveaux.map(resumeGagnant);
  etat = crediterMots(etat, nouveauxGagnants.filter((x) => x.cible !== INCERTAINE));
  sauver();
  try {
    const plafond = p.fichesUsd + Math.max(0, aPayer.length - p.basesMax) * (reglages.fiche_par_base_usd ?? 0);
    const f = await services.completer({ compte, gestionnaire: g, plafond, nombre: veille.quotidien.commentaires_par_fiche, prix: prixMatiere(veille.quotidien.commentaires.ordre) });
    payer("fiche", `${f.completes} gagnants`, f.cout);
    journal.push({ poste: "fiches", ...f });
    if (f.completes || f.enAttente) log(`  matière des fiches : ${f.completes} gagnants complétés, ${f.enAttente} attendent le passage suivant`);
  } catch (e) { echec("matière des fiches", "", e); }
  const enAttenteBase = Object.keys(etat.attente_base).length;
  log(`Découverte : ${cout.toFixed(3)} $ dépensés, ${nouveauxGagnants.length} nouveaux gagnants (dont ${nouveauxGagnants.filter((x) => x.cible === INCERTAINE).length} incertains), ${percees.length} en train de percer, ${enAttenteBase} contenus en attente de base${expires.length ? `, ${expires.length} créateurs expirés` : ""}.`);
  return { cout, nouveauxGagnants, percees, journal, erreurs, details: { en_attente_base: enAttenteBase, expires: expires.length }, plan: p };
}
