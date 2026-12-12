// moteur/sources/decouverte.mjs
// Découverte quotidienne par mots-clés (PLAN-2026-12 §6.5, tâche 2.6). Chaque jour, sous le plafond de
// veille.yaml (quotidien.decouverte) :
//   1. sonder les mots-clés dus (recherche TikTok, clockworks) : les candidats jamais sondés d'abord, puis les dus
//      par rendement, avec au moins une sonde par case langue × cible ;
//   2. ranger les résultats par cible (claude -p, lib/tri-cibles.mjs) et tenir le bilan de chaque mot-clé :
//      statut (actif, surveillé, retiré) et rendement (fort, moyen, nul), qui règle sa prochaine sonde ;
//   3. pour les contenus pertinents jamais vus, collecter la base de leur créateur s'il est inconnu et que le
//      contenu dépasse le plancher de vues, puis statuer avec les critères gagnant v3 (sources/gagnants.mjs) ; un
//      contenu dont la base n'a pas pu être collectée ce jour attend son tour, `attente_jours` au plus ;
//   4. re-relever par URL les contenus en train de percer, à J+2 et J+7 (lib/vus.mjs), et les juger à nouveau.
// Un gagnant part dans la file des fiches de savoir/ (sources/gagnants-trouves.mjs).
// Point de départ des mots-clés : comptes/<compte>/banc/mots-cles-valides.yaml (banc d'essai), plus les candidats
// proposés chaque semaine (mots-cles-proposes.yaml, sources/hebdo.mjs), moins les `exclus` de mots-cles.yaml. État dans
// donnees/brut/tiktok/decouverte.json ; bases des créateurs dans donnees/brut/tiktok/bases/<créateur>.json.
// Les fonctions de décision sont pures ; executerDecouverte seule appelle Apify et claude -p, et seulement hors
// dry-run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

import { BRUT_TIKTOK, RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { ajouterReleves, derniersReleves, lireReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { AUCUNE, trierParCible } from "../lib/tri-cibles.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { RERELEVES_JOURS, TOLERANCE_MS, ecrireVus, enregistrerCollecte, lireVus, rerelevesDus, surveiller } from "../lib/vus.mjs";
import { lireSousTitres } from "../savoir/depuis-veille.mjs";
import { STATUTS, STATUTS_GAGNANTS, lireCriteres, plancherDe, statutsCreateur } from "./gagnants.mjs";
import { accueillirGagnants, jugementDe, resumeGagnant, runClockworks } from "./gagnants-trouves.mjs";
import { estimer, gestionnaire, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_ETAT = join(BRUT_TIKTOK, "decouverte.json");
export const DOSSIER_BASES = join(BRUT_TIKTOK, "bases");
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
  const dus = Object.values(etat.mots).map((m) => ({ m, quand: prochaineSonde(m, rotation) })).filter((x) => x.quand != null && x.quand <= maintenant + TOLERANCE_MS);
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
    const cle = `${g.langue}|${g.motcle}`;
    if (!g.motcle || !mots[cle]) continue;
    const sondes = [...mots[cle].sondes];
    if (sondes.length) sondes[sondes.length - 1] = { ...sondes.at(-1), nouveauxGagnants: (sondes.at(-1).nouveauxGagnants ?? 0) + 1 };
    mots[cle] = { ...mots[cle], sondes, dernier_gagnant: g.le };
  }
  return { ...etat, mots };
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
  const lireYaml = (f) => (existsSync(f) ? parse(readFileSync(f, "utf8")) ?? {} : {});
  const { exclus } = lireYaml(join(RACINE_STUDIO, "comptes", compte, "mots-cles.yaml"));
  const proposes = lireYaml(join(cheminsBanc(compte).dir, "mots-cles-proposes.yaml"));
  return appliquerExclus(fusionnerValides(fusionnerValides(lireEtat(), lireYaml(fichier), leBanc), proposes, leBanc), exclus);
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
  // Une base se demande pour un contenu trouvé par une sonde du jour, ou en attente depuis un passage précédent.
  const basesMax = plan.sondes.length || Object.keys(etat.attente_base ?? {}).length ? Math.floor((reglages.bases_usd + 1e-9) / coutBase) : 0;
  const coutRereleves = rereleves.length ? estimer(rereleves.length, 1, prix) : 0;
  return { etat, reglages, prix, coutSonde, coutBase, basesMax, plan, rereleves, coutMax: plan.cout + basesMax * coutBase + coutRereleves };
}

const compact = (c) => ({ id: c.id, annonceur: c.annonceur, texte: c.texte, debut: c.debut, jours: c.jours, format: c.format, lien: c.lien, hashtags: c.hashtags, images: c.images, imageUrl: c.imageUrl, sousTitres: c.sousTitres ?? null, metriques: c.metriques, langue: c.langue, cible: c.cible, motcle: c.motcle ?? null });

/** Appels extérieurs du passage, remplaçables en test. */
const servicesReels = { run: runClockworks, gestionnaire, trier: trierParCible, sousTitres: lireSousTitres, accueillir: accueillirGagnants };

/**
 * Passage de découverte. `dryRun` (défaut) : imprime le plan et son coût, ne dépense rien. Sinon : sondes, tri,
 * bases, statuts, re-relevés, sous le plafond du jour. L'état est écrit après chaque étape payée. Rend
 * { cout, nouveauxGagnants, percees, journal }.
 */
export async function executerDecouverte({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log, services = servicesReels } = {}) {
  const p = planDuJour({ compte, maintenant });
  const { reglages, prix } = p;
  const enAttente = Object.keys(p.etat.attente_base ?? {}).length;
  log(`Découverte : ${p.plan.sondes.length} sondes à ${p.coutSonde.toFixed(3)} $ (${p.plan.reportes.length} dues reportées), ${p.basesMax} bases au plus à ${p.coutBase.toFixed(3)} $ (${enAttente} contenus en attente de base), ${p.rereleves.length} re-relevés ; coût maximal ${p.coutMax.toFixed(3)} $ (plafond ${reglages.plafond_usd} $).`);
  for (const m of p.plan.sondes) log(`  sonde ${m.langue}/${m.cible} « ${m.type === "hashtag" ? "#" : ""}${m.requete} » (${m.statut}, rendement ${rendement(m.sondes)})`);
  if (dryRun) return { cout: 0, nouveauxGagnants: [], percees: [], journal: [], plan: p };

  const veille = lireVeilleCompte(compte);
  const criteres = lireCriteres(compte);
  const cpt = lireCompte(compte);
  const g = await services.gestionnaire(compte);
  const le = maintenant.toISOString();
  let etat = { attente_base: {}, percees: {}, ...p.etat };
  let vus = lireVus();
  const sauver = () => { ecrireJson(FICHIER_ETAT, etat); ecrireVus(vus); };
  const vusAvant = new Set(Object.keys(vus.contenus ?? {}));
  const createursConnus = new Set([...Object.keys(vus.comptes ?? {}), ...veille.tiktok.comptes]);
  let cout = 0;
  const journal = [];
  const erreurs = [];
  const echec = (poste, quoi, e) => { const erreur = String(e.message).slice(0, 160); erreurs.push(`${poste} ${quoi} : ${erreur}`); journal.push({ poste, quoi, erreur }); log(`  ${poste} ${quoi} : échec (${erreur})`); };

  for (const m of p.plan.sondes) {
    if (cout + p.coutSonde > reglages.sondes_usd + 1e-9) break;
    const entree = m.type === "hashtag" ? { hashtags: [m.requete], resultsPerPage: reglages.resultats_par_sonde } : { searchQueries: [m.requete], searchSection: "/video", resultsPerPage: reglages.resultats_par_sonde };
    let contenus;
    try {
      const run = await services.run(g, entree, reglages.resultats_par_sonde, p.coutSonde);
      cout += run.cout;
      contenus = run.items.map((i) => ({ ...depuisTiktok(i, PAYS[m.langue], maintenant), langue: m.langue, motcle: m.requete })).filter((c) => !c.publicite);
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: `decouverte:${m.requete}` })));
      const tri = await services.trier({ contenus, compte: cpt, veille });
      const bilan = bilanSonde({ contenus, tri, mot: m, vusAvant, createursConnus });
      etat.mots[cleMot(m)] = apresSonde(m, bilan, { le, cout: run.cout }, veille.decouverte);
      for (const c of contenus.filter((x) => tri[x.id] && tri[x.id] !== AUCUNE && !vusAvant.has(x.id))) {
        // Sans base et sous le plancher, il ne peut pas être gagnant de portée : on n'attend pas sa base.
        if (!lireBase(sansArobase(c.annonceur)) && (c.metriques?.vues ?? 0) < plancherDe(c.langue, criteres)) continue;
        etat.attente_base[c.id] = { depuis: le, contenu: compact({ ...c, cible: tri[c.id] }), transcription: await services.sousTitres(c) };
      }
      vus = enregistrerCollecte(vus, { contenus, le });
      journal.push({ poste: "sonde", motcle: m.requete, langue: m.langue, cible: m.cible, cout: run.cout, ...bilan });
      sauver();
    } catch (e) {
      echec("sonde", `« ${m.requete} »`, e);
      // Sans tri, une sonde payée ne sert à rien : on ne paie pas les suivantes.
      if (contenus) break;
    }
  }

  // Bases des créateurs inconnus dont un contenu pertinent dépasse le plancher, du jour ou en attente.
  const limite = maintenant.getTime() - reglages.attente_jours * JOUR;
  etat.attente_base = Object.fromEntries(Object.entries(etat.attente_base).filter(([, a]) => Date.parse(a.depuis) >= limite));
  const candidats = Object.values(etat.attente_base).map((a) => a.contenu);
  const bases = {};
  for (const a of new Set(candidats.map((c) => sansArobase(c.annonceur)))) {
    const b = lireBase(a);
    if (b && maintenant - Date.parse(b.le) < reglages.base_validite_jours * JOUR) bases[a] = b;
  }
  let coutBases = 0;
  for (const { createur, langue } of basesADemander({ pertinents: candidats, bases, maintenant: maintenant.getTime(), criteres, validiteJours: reglages.base_validite_jours, max: p.basesMax })) {
    if (coutBases + p.coutBase > reglages.bases_usd + 1e-9) break;
    try {
      const run = await services.run(g, { profiles: [createur], resultsPerPage: reglages.base_contenus, profileSorting: "latest" }, reglages.base_contenus, p.coutBase);
      coutBases += run.cout;
      const contenus = run.items.map((i) => ({ ...depuisTiktok(i, PAYS[langue], maintenant), isPinned: Boolean(i.isPinned), langue }));
      bases[createur] = { createur, langue, le, contenus };
      ecrireJson(join(DOSSIER_BASES, `${createur}.json`), bases[createur]);
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: `base:${createur}` })));
      vus = enregistrerCollecte(vus, { contenus, comptesCollectes: [createur], le });
      journal.push({ poste: "base", createur, cout: run.cout, contenus: contenus.length });
      sauver();
    } catch (e) { echec("base", `@${createur}`, e); }
  }
  cout += coutBases;

  // Statuts v3 des contenus dont le créateur a une base ; jugés, ils quittent l'attente.
  const aAccueillir = [];
  const percees = [];
  const recevoir = (s, transcription) => {
    const c = s.contenu;
    if (estGagnant(s.statut)) aAccueillir.push({ id: c.id, createur: sansArobase(c.annonceur), langue: c.langue, cible: c.cible, decouvert_par: c.decouvert_par ?? (etat.mots[`${c.langue}|${c.motcle}`]?.type === "hashtag" ? "hashtag" : "mot-cle"), le, jugement: s.jugement, contenu: c, transcription });
    else if (s.statut === STATUTS.PERCEE) { percees.push(c.id); etat.percees[c.id] = compact(c); if (c.decouvert_par) etat.percees[c.id].decouvert_par = c.decouvert_par; }
  };
  const juges = statuerPertinents(candidats, bases, criteres);
  for (const s of juges) recevoir(s, etat.attente_base[s.contenu.id].transcription);
  vus = surveiller(vus, percees);
  sauver();

  // Re-relevés J+2 et J+7 des contenus en train de percer : jugés à nouveau, ils sortent de la surveillance une fois
  // gagnants ou après J+7.
  if (p.rereleves.length && cout + estimer(p.rereleves.length, 1, prix) <= reglages.plafond_usd + 1e-9) {
    try {
      const run = await services.run(g, { postURLs: p.rereleves.map((r) => r.url) }, p.rereleves.length, estimer(p.rereleves.length, 1, prix));
      cout += run.cout;
      const contenus = run.items.map((i) => { const d = etat.percees[String(i.id)] ?? {}; return { ...depuisTiktok(i, PAYS[d.langue] ?? null, maintenant), langue: d.langue, cible: d.cible, motcle: d.motcle, decouvert_par: d.decouvert_par }; });
      ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le, origine: "rereleve" })));
      vus = enregistrerCollecte(vus, { contenus, le });
      const suivis = contenus.filter((c) => c.langue);
      const basesPercees = Object.fromEntries(suivis.map((c) => [sansArobase(c.annonceur), lireBase(sansArobase(c.annonceur))]).filter(([, b]) => b));
      const finies = new Set(p.rereleves.filter((r) => r.echeance === Math.max(...RERELEVES_JOURS)).map((r) => r.id));
      for (const s of statuerPertinents(suivis, basesPercees, criteres)) {
        recevoir(s, null);
        if (estGagnant(s.statut)) finies.add(s.contenu.id);
      }
      vus = surveiller(vus, [...finies], false);
      for (const id of finies) delete etat.percees[id];
      journal.push({ poste: "rereleves", urls: p.rereleves.length, cout: run.cout });
      sauver();
    } catch (e) { echec("rereleves", `${p.rereleves.length} URL`, e); }
  }

  const accueil = await services.accueillir({ gagnants: aAccueillir, compte, gestionnaire: g, plafond: reglages.plafond_usd - cout });
  cout += accueil.cout;
  // L'attente ne se vide qu'une fois les gagnants en file : un arrêt avant les fait rejuger au passage suivant.
  for (const s of juges) delete etat.attente_base[s.contenu.id];
  const nouveauxGagnants = accueil.nouveaux.map(resumeGagnant);
  etat = crediterMots(etat, nouveauxGagnants);
  sauver();
  log(`Découverte : ${cout.toFixed(3)} $ dépensés, ${aAccueillir.length} gagnants dont ${nouveauxGagnants.length} nouveaux, ${percees.length} en train de percer, ${Object.keys(etat.attente_base).length} contenus en attente de base.`);
  return { cout, nouveauxGagnants, percees, journal, erreurs, plan: p };
}
