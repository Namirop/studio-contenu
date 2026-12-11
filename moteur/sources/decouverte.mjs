// moteur/sources/decouverte.mjs
// Découverte quotidienne par mots-clés (PLAN-2026-12 §6.5, tâche 2.6). Chaque jour, sous le plafond de
// veille.yaml (quotidien.decouverte) :
//   1. sonder les mots-clés dus (recherche TikTok, clockworks) : les candidats jamais sondés d'abord, puis les dus
//      par rendement, avec au moins une sonde par case langue × cible ;
//   2. ranger les résultats par cible (claude -p, lib/tri-cibles.mjs) et tenir le bilan de chaque mot-clé :
//      statut (actif, surveillé, retiré) et rendement (fort, moyen, nul), qui règle sa prochaine sonde ;
//   3. pour les contenus pertinents jamais vus, collecter la base de leur créateur s'il est inconnu et que le
//      contenu dépasse le plancher de vues, puis statuer avec les critères gagnant v3 (sources/gagnants.mjs) ;
//   4. re-relever par URL les contenus en train de percer, à J+2 et J+7 (lib/vus.mjs).
// Point de départ des mots-clés : comptes/<compte>/banc/mots-cles-valides.yaml (banc d'essai). État tenu dans
// donnees/brut/tiktok/decouverte.json ; bases des créateurs dans donnees/brut/tiktok/bases/<créateur>.json.
// Les fonctions de décision sont pures ; executerDecouverte seule appelle Apify et claude -p, et seulement hors
// dry-run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

import { BRUT_TIKTOK, cheminsBanc } from "../lib/chemins.mjs";
import { clesApify, creerGestionnaireCles } from "../lib/apify-cles.mjs";
import { coutRun, lancerRun } from "../lib/apify.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { ajouterReleves, derniersReleves, lireReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { AUCUNE, trierParCible } from "../lib/tri-cibles.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { ecrireVus, enregistrerCollecte, lireVus, rerelevesDus, surveiller } from "../lib/vus.mjs";
import { STATUTS, STATUTS_GAGNANTS, lireCriteres, plancherDe, statutsCreateur } from "./gagnants.mjs";
import { estimer, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_ETAT = join(BRUT_TIKTOK, "decouverte.json");
export const DOSSIER_BASES = join(BRUT_TIKTOK, "bases");
const ACTOR = "clockworks~tiktok-scraper";
const PLAFOND_MIN_RUN = 0.5; // clockworks refuse un plafond de run plus bas ; la facture reste à l'item
const JOUR = 86_400_000;
const RANG_RENDEMENT = { fort: 0, moyen: 1, nul: 2 };
export const PAYS = { fr: "FR", en: "US" };

export const cleMot = (m) => `${m.langue}|${m.requete}`;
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
 * Sondes du jour sous `budget` : au plus `candidatsMax` candidats, puis les mots-clés dus, le meilleur dû de chaque
 * case d'abord (aucune case affamée), puis les autres par rendement et ancienneté. Rend { sondes, reportes, cout }.
 */
export function planDecouverte({ etat, maintenant, coutSonde, budget, candidatsMax, rotation }) {
  const dus = Object.values(etat.mots).map((m) => ({ m, quand: prochaineSonde(m, rotation) })).filter((x) => x.quand != null && x.quand <= maintenant);
  const candidats = dus.filter((x) => x.m.statut === "candidat").slice(0, candidatsMax).map((x) => x.m);
  const autres = dus.filter((x) => x.m.statut !== "candidat")
    .sort((a, b) => RANG_RENDEMENT[rendement(a.m.sondes)] - RANG_RENDEMENT[rendement(b.m.sondes)] || a.quand - b.quand)
    .map((x) => x.m);
  const ordre = [...candidats];
  const couvertes = new Set(ordre.map(caseDe));
  for (const m of autres) if (!couvertes.has(caseDe(m))) { ordre.push(m); couvertes.add(caseDe(m)); }
  for (const m of autres) if (!ordre.includes(m)) ordre.push(m);
  const n = Math.max(0, Math.floor((budget + 1e-9) / coutSonde));
  return { sondes: ordre.slice(0, n), reportes: ordre.slice(n), cout: Math.min(n, ordre.length) * coutSonde };
}

/**
 * Bilan d'une sonde : résultats, part dans la cible du mot-clé, contenus pertinents (dans cette cible) jamais vus,
 * créateurs jamais vus parmi eux. `tri` : { id: cible } ; `vusAvant` : ids déjà vus avant la sonde ;
 * `createursConnus` : Set des créateurs déjà connus.
 */
export function bilanSonde({ contenus, tri, mot, vusAvant, createursConnus }) {
  const dansCible = contenus.filter((c) => tri[c.id] === mot.cible);
  const nouveaux = dansCible.filter((c) => !vusAvant.has(c.id));
  return {
    n: contenus.length,
    part: contenus.length ? dansCible.length / contenus.length : 0,
    pertinents: dansCible.length,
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

/** Contenu au format des critères gagnant (sources/gagnants.mjs) depuis le format commun. Pur. */
export const versCriteres = (c) => ({
  ...c, dateMs: Date.parse(c.debut), isPinned: Boolean(c.isPinned),
  vues: c.metriques?.vues ?? 0, enregistrements: c.metriques?.enregistrements ?? 0, partages: c.metriques?.partages ?? 0,
});

/**
 * Créateurs dont il faut collecter la base : auteurs d'un contenu pertinent jamais vu qui dépasse le plancher de
 * vues de sa langue, sans base encore valide ; le plus vu d'abord, `max` au plus. `bases` : { créateur: { le } }.
 */
export function basesADemander({ pertinents, bases, maintenant, criteres, validiteJours, max }) {
  const valide = (b) => b && maintenant - Date.parse(b.le) < validiteJours * JOUR;
  const parCreateur = new Map();
  for (const c of pertinents) {
    const a = sansArobase(c.annonceur);
    if (valide(bases[a]) || (c.metriques?.vues ?? 0) < plancherDe(c.langue, criteres)) continue;
    if (!parCreateur.has(a) || parCreateur.get(a).metriques.vues < c.metriques.vues) parCreateur.set(a, c);
  }
  return [...parCreateur.entries()].sort((x, y) => y[1].metriques.vues - x[1].metriques.vues).slice(0, max).map(([createur, c]) => ({ createur, langue: c.langue }));
}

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
    out.push({ contenu: c, statut: s.statut, ratio: s.ratio });
  }
  return out;
}

export const estGagnant = (statut) => STATUTS_GAGNANTS.has(statut);

// ---------------------------------------------------------------------------------------------
// Lecture, écriture, appels (impur)
// ---------------------------------------------------------------------------------------------

const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const ecrireJson = (f, x) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
export const lireEtat = () => lireJson(FICHIER_ETAT, { mots: {} });
export const lireBase = (createur) => lireJson(join(DOSSIER_BASES, `${createur}.json`), null);

/** État de la découverte du compte, après fusion des mots-clés validés par le banc. */
export function etatDuCompte(compte) {
  const fichier = join(cheminsBanc(compte).dir, "mots-cles-valides.yaml");
  if (!existsSync(fichier)) throw new Error(`${fichier} absent : lancer d'abord outils/banc-motscles.mjs rapport`);
  // Date du sondage du banc : le dernier relevé d'origine « banc: ».
  const leBanc = lireReleves().filter((o) => o.origine?.startsWith("banc:")).map((o) => o.le).sort().at(-1) ?? new Date().toISOString();
  return fusionnerValides(lireEtat(), parse(readFileSync(fichier, "utf8")), leBanc);
}

/** Plan du jour, sans rien dépenser : sondes, re-relevés dus, budget des bases, coût maximal. */
export function planDuJour({ compte, maintenant = new Date() }) {
  const reglages = lireVeilleCompte(compte).quotidien?.decouverte;
  if (!reglages) throw new Error("section quotidien.decouverte absente de veille.yaml");
  const prix = prixClockworks();
  const etat = etatDuCompte(compte);
  const coutSonde = estimer(reglages.resultats_par_sonde, 1, prix);
  const plan = planDecouverte({ etat, maintenant: maintenant.getTime(), coutSonde, budget: reglages.sondes_usd, candidatsMax: reglages.candidats_max, rotation: reglages.rotation });
  const reNb = Math.max(0, Math.floor((reglages.rereleves_usd - prix.parRun) / prix.parVideo));
  const rereleves = rerelevesDus(lireVus(), derniersReleves(lireReleves()), maintenant).slice(0, reNb);
  const coutBase = estimer(reglages.base_contenus, 1, prix);
  // Une base ne se demande que pour un contenu trouvé par une sonde du jour.
  const basesMax = plan.sondes.length ? Math.floor((reglages.bases_usd + 1e-9) / coutBase) : 0;
  const coutRereleves = rereleves.length ? estimer(rereleves.length, 1, prix) : 0;
  return { etat, reglages, prix, coutSonde, coutBase, basesMax, plan, rereleves, coutMax: plan.cout + basesMax * coutBase + coutRereleves };
}

async function runClockworks(g, entree, maxItems, plafond) {
  const run = await lancerRun({ token: g.courante().token, gestionnaire: g, actor: ACTOR, entree, maxItems, plafondUsd: Math.max(PLAFOND_MIN_RUN, plafond), garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 10 * 60_000 });
  const cout = await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId);
  return { items: run.items, cout: cout ?? plafond };
}

/**
 * Passage de découverte. `dryRun` (défaut) : imprime le plan et son coût, ne dépense rien. Sinon : sondes, tri,
 * bases, statuts, re-relevés, sous le plafond du jour. Rend { cout, nouveauxGagnants, percees, journal }.
 */
export async function executerDecouverte({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log } = {}) {
  const p = planDuJour({ compte, maintenant });
  const { reglages, prix } = p;
  log(`Découverte : ${p.plan.sondes.length} sondes à ${p.coutSonde.toFixed(3)} $ (${p.plan.reportes.length} dues reportées), ${p.basesMax} bases au plus à ${p.coutBase.toFixed(3)} $, ${p.rereleves.length} re-relevés ; coût maximal ${p.coutMax.toFixed(3)} $ (plafond ${reglages.plafond_usd} $).`);
  for (const m of p.plan.sondes) log(`  sonde ${m.langue}/${m.cible} « ${m.type === "hashtag" ? "#" : ""}${m.requete} » (${m.statut}, rendement ${rendement(m.sondes)})`);
  if (dryRun) return { cout: 0, nouveauxGagnants: [], percees: [], journal: [], plan: p };

  const veille = lireVeilleCompte(compte);
  const criteres = lireCriteres(compte);
  const cpt = lireCompte(compte);
  const g = creerGestionnaireCles(clesApify(chargerEnv(), cpt.apify.ordre_cles));
  if (!g.courante()) throw new Error("aucune clé Apify : découverte impossible");
  const le = maintenant.toISOString();
  let etat = p.etat;
  let vus = lireVus();
  const vusAvant = new Set(Object.keys(vus.contenus ?? {}));
  const createursConnus = new Set([...Object.keys(vus.comptes ?? {}), ...veille.tiktok.comptes]);
  let cout = 0;
  const journal = [];
  const pertinents = [];

  for (const m of p.plan.sondes) {
    if (cout + p.coutSonde > reglages.sondes_usd + 1e-9) break;
    const entree = m.type === "hashtag" ? { hashtags: [m.requete], resultsPerPage: reglages.resultats_par_sonde } : { searchQueries: [m.requete], searchSection: "/video", resultsPerPage: reglages.resultats_par_sonde };
    try {
      const run = await runClockworks(g, entree, reglages.resultats_par_sonde, p.coutSonde * 1.5);
      cout += run.cout;
      const contenus = run.items.map((i) => ({ ...depuisTiktok(i, PAYS[m.langue], maintenant), langue: m.langue, motcle: m.requete })).filter((c) => !c.publicite);
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: `decouverte:${m.requete}` })));
      const tri = await trierParCible({ contenus, compte: cpt, veille });
      const bilan = bilanSonde({ contenus, tri, mot: m, vusAvant, createursConnus });
      etat.mots[cleMot(m)] = apresSonde(m, bilan, { le, cout: run.cout }, veille.decouverte);
      pertinents.push(...contenus.filter((c) => tri[c.id] && tri[c.id] !== AUCUNE && !vusAvant.has(c.id)).map((c) => ({ ...c, cible: tri[c.id] })));
      vus = enregistrerCollecte(vus, { contenus, le });
      journal.push({ poste: "sonde", motcle: m.requete, langue: m.langue, cible: m.cible, cout: run.cout, ...bilan });
    } catch (e) {
      journal.push({ poste: "sonde", motcle: m.requete, erreur: String(e.message).slice(0, 120) });
    }
  }

  // Bases des créateurs inconnus dont un contenu pertinent dépasse le plancher.
  const bases = {};
  for (const c of pertinents) { const a = sansArobase(c.annonceur); bases[a] ??= lireBase(a); }
  const aCollecter = basesADemander({ pertinents, bases: Object.fromEntries(Object.entries(bases).filter(([, b]) => b)), maintenant: maintenant.getTime(), criteres, validiteJours: reglages.base_validite_jours, max: p.basesMax });
  let coutBases = 0;
  for (const { createur, langue } of aCollecter) {
    if (coutBases + p.coutBase > reglages.bases_usd + 1e-9) break;
    try {
      const run = await runClockworks(g, { profiles: [createur], resultsPerPage: reglages.base_contenus, profileSorting: "latest", shouldDownloadSlideshowImages: false }, reglages.base_contenus, p.coutBase * 1.5);
      coutBases += run.cout;
      const contenus = run.items.map((i) => ({ ...depuisTiktok(i, PAYS[langue], maintenant), isPinned: Boolean(i.isPinned) }));
      bases[createur] = { createur, langue, le, contenus };
      ecrireJson(join(DOSSIER_BASES, `${createur}.json`), bases[createur]);
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: `base:${createur}` })));
      vus = enregistrerCollecte(vus, { contenus, comptesCollectes: [createur], le });
      journal.push({ poste: "base", createur, cout: run.cout, contenus: contenus.length });
    } catch (e) {
      journal.push({ poste: "base", createur, erreur: String(e.message).slice(0, 120) });
    }
  }
  cout += coutBases;

  // Statuts v3 des contenus pertinents dont le créateur a une base.
  const statues = statuerPertinents(pertinents, Object.fromEntries(Object.entries(bases).filter(([, b]) => b)), criteres);
  const nouveauxGagnants = statues.filter((s) => estGagnant(s.statut)).map((s) => ({ id: s.contenu.id, lien: s.contenu.lien, createur: sansArobase(s.contenu.annonceur), langue: s.contenu.langue, cible: s.contenu.cible, statut: s.statut, ratio: s.ratio, motcle: s.contenu.motcle, le }));
  const percees = statues.filter((s) => s.statut === STATUTS.PERCEE).map((s) => s.contenu.id);
  vus = surveiller(vus, percees);
  for (const g2 of nouveauxGagnants) {
    const k = Object.keys(etat.mots).find((cle) => cle === `${g2.langue}|${g2.motcle}`);
    const derniere = k && etat.mots[k].sondes.at(-1);
    if (derniere?.le === le) derniere.nouveauxGagnants = (derniere.nouveauxGagnants ?? 0) + 1;
  }

  // Re-relevés J+2 et J+7 des contenus en train de percer.
  if (p.rereleves.length && cout + estimer(p.rereleves.length, 1, prix) <= reglages.plafond_usd + 1e-9) {
    try {
      const run = await runClockworks(g, { postURLs: p.rereleves.map((r) => r.url), shouldDownloadSlideshowImages: false }, p.rereleves.length, estimer(p.rereleves.length, 1, prix) * 1.5);
      cout += run.cout;
      const contenus = run.items.map((i) => depuisTiktok(i, null, maintenant));
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: "rereleve" })));
      vus = enregistrerCollecte(vus, { contenus, le });
      journal.push({ poste: "rereleves", urls: p.rereleves.length, cout: run.cout });
    } catch (e) {
      journal.push({ poste: "rereleves", erreur: String(e.message).slice(0, 120) });
    }
  }

  ecrireJson(FICHIER_ETAT, etat);
  ecrireVus(vus);
  log(`Découverte : ${cout.toFixed(3)} $ dépensés, ${pertinents.length} contenus pertinents nouveaux, ${nouveauxGagnants.length} nouveaux gagnants, ${percees.length} en train de percer.`);
  return { cout, nouveauxGagnants, percees, journal, plan: p };
}
