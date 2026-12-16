// moteur/sources/quotidien.mjs
// Commande quotidienne de la veille (PLAN-2026-12 §6.6, tâche 2.8), lancée par `node veille.mjs quotidien`. Elle
// décide ce qui est dû ce jour et le lance, chaque poste sous son plafond :
//   - découverte par mots-clés : chaque jour (sources/decouverte.mjs), sous le budget que permet le crédit Apify
//     (sources/budget-jour.mjs) ou, à défaut, sous son réglage fixe ;
//   - comptes suivis : leurs jours de passage, mardi et vendredi par défaut (sources/comptes-suivis.mjs) ;
//   - fiches : chaque nouveau gagnant devient une fiche de savoir/, gratuite (savoir/depuis-veille.mjs) ;
//   - promotion des comptes : gratuite, liste des proposés régénérée ;
//   - relecture, si veille.yaml l'active : chaque nouvelle fiche relue par un autre modèle (savoir/relire.mjs), avis sur les
//     comptes proposés (savoir/avis-comptes.mjs) ; gratuite ;
//   - pubs Meta : un lundi sur deux à partir de `depuis` (veille.yaml quotidien.pubs_meta), par la veille complète `veille.mjs
//     --sources meta_ads`, sous le plafond du passage ;
//   - nos posts : chaque jour, les relevés dus par URL (sources/nos-posts.mjs) ;
//   - hebdo : au premier passage de la semaine, bilan et propositions de mots-clés (sources/hebdo.mjs) ;
//   - commit des fiches (savoir/commit.mjs).
// Un seul passage à la fois (lib/verrou.mjs), borné à `duree_max_min` ; un second passage le même jour ne dispose que de
// ce qui reste des plafonds (lib/depenses.mjs). `suspendus` (veille.yaml) met des postes en pause.
// À la fin, le crédit Apify total est relu : sous `alerte_credit_usd`, ou si un poste a échoué, une alerte est posée
// sur le Bureau (lib/alerte.mjs).
// Les fréquences s'ajustent dans les postes : rotation des mots-clés selon leur rendement, comptes lents.
// `--dry-run` imprime le plan du jour et son coût sans rien dépenser. Hors dry-run, chaque poste lancé écrit une
// ligne dans donnees/journaux/passages.jsonl (coût, nouveaux gagnants, erreur éventuelle).

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { motifsAlerte, poserAlerte } from "../lib/alerte.mjs";
import { factureDesRuns, runsLances } from "../lib/apify.mjs";
import { RACINE_STUDIO, dossierVeille } from "../lib/chemins.mjs";
import { appelerTache } from "../lib/modeles.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { FICHIER_DEPENSES, jourDe } from "../lib/depenses.mjs";
import { alerteCredit, clesAAjouter } from "../lib/budget-adaptatif.mjs";
import { PROJET_DEFAUT } from "../lib/projet.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { commiterFiches, essayerPush } from "../savoir/commit.mjs";
import { releverCommentaires } from "../savoir/commentaires.mjs";
import { ecrireFichesEnAttente, lireFile } from "../savoir/depuis-veille.mjs";
import { relireFiches } from "../savoir/relire.mjs";
import { donnerAvis } from "../savoir/avis-comptes.mjs";
import { executerComptesSuivis, lireComptes, promouvoirComptes } from "./comptes-suivis.mjs";
import { afficherBudget, budgetDecouverte, noterBudget } from "./budget-jour.mjs";
import { besoinPourTout, bilanCandidats, lignesCandidats, lireCandidats, rythme } from "./candidats.mjs";
import { crediterEtat, executerDecouverte, fileDesBases } from "./decouverte.mjs";
import { ecarterDesBases, resumeGagnant } from "./gagnants-trouves.mjs";
import { executerHebdo, hebdoDu, phraseBesoin } from "./hebdo.mjs";
import { credits, releverPostsDus } from "./nos-posts.mjs";

export const FICHIER_PASSAGES = join(RACINE_STUDIO, "donnees", "journaux", "passages.jsonl");
const JOUR = 86_400_000;
const MINUTE = 60_000;
const RATTRAPAGE_JOURS = 6;
/** Temps gardé après les fiches pour les postes qui suivent (pubs Meta, nos posts, bilan, commit). */
const RESERVE_MIN = 40;
/** Temps laissé à la veille Meta pour finir l'analyse en cours et écrire son rapport. */
const MARGE_META_MIN = 10;
/** Le gardien n'arrête le processus que si un appel bloque au-delà de la durée maximale. */
const MARGE_GARDIEN_MIN = 45;

/**
 * Les pubs Meta sont-elles dues ? Échéances : `depuis`, puis tous les `intervalle_jours`. Une échéance manquée ou en échec
 * se rattrape dans les RATTRAPAGE_JOURS qui suivent, deux essais au plus ; la suivante ne bouge pas. Rend { dues,
 * echeance, prochaine } en jours locaux. Pur.
 */
export function pubsMetaDues(maintenant, reglages, passages) {
  const jourUtc = (j) => Date.parse(`${j}T00:00:00Z`);
  const enJour = (t) => new Date(t).toISOString().slice(0, 10);
  const aujourdhui = jourUtc(jourDe(maintenant));
  const depuis = jourUtc(reglages.depuis);
  const pas = reglages.intervalle_jours * JOUR;
  if (aujourdhui < depuis) return { dues: false, echeance: null, prochaine: reglages.depuis };
  const echeance = depuis + Math.floor((aujourdhui - depuis) / pas) * pas;
  const essais = passages.filter((p) => p.poste === "pubs_meta" && jourUtc(jourDe(p.le)) >= echeance && jourUtc(jourDe(p.le)) <= aujourdhui);
  const dues = aujourdhui - echeance <= RATTRAPAGE_JOURS * JOUR && !essais.some((p) => !p.erreur) && essais.length < 2;
  return { dues, echeance: enJour(echeance), prochaine: enJour(echeance + pas) };
}

/** Ligne du journal d'un poste lancé. Pur. */
export const lignePassage = (le, poste, { cout = 0, nouveauxGagnants = [], erreur = null, details = null } = {}) => ({
  le, poste, cout: Math.round(cout * 1000) / 1000, nouveauxGagnants, ...(erreur ? { erreur } : {}), ...(details ? { details } : {}),
});

export function lirePassages(fichier = FICHIER_PASSAGES) {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

function journaliser(ligne, fichier = FICHIER_PASSAGES) {
  mkdirSync(join(fichier, ".."), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(ligne)}\n`);
}

/** Les pubs Meta passeront-elles le jour de `date` ? Aujourd'hui selon ce qui est dû, ensuite aux échéances. Pur. */
export function pubsMetaPrevues(date, maintenant, reglages, passages) {
  const m = pubsMetaDues(date, reglages, passages);
  return jourDe(date) === jourDe(maintenant) ? m.dues : m.echeance === jourDe(date);
}

/**
 * Calcule et affiche le budget adaptatif, et le note au premier passage du jour. Rend les parts à appliquer, ou null :
 * réglage fixe de veille.yaml, parce que l'adaptatif est inactif ou que le calcul est impossible (alors une alerte).
 */
async function preparerBudget({ compte, q, maintenant, passages, dryRun, erreurs, log }) {
  const { adaptatif, plafond_usd: fixe } = q.decouverte;
  log("\n— budget");
  let b;
  let lus = [];
  try {
    lus = await credits(compte);
    b = budgetDecouverte({ compte, maintenant, credits: lus, metaDues: (d) => !q.suspendus.includes("pubs_meta") && pubsMetaPrevues(d, maintenant, q.pubs_meta, passages) });
  } catch (e) {
    b = { actif: adaptatif.actif, calcul: null, parts: null, motif: String(e.message).slice(0, 160) };
  }
  for (const l of afficherBudget(b, { plafondJour: adaptatif.plafond_jour_usd, fixe })) log(`  ${l}`);
  if (b.actif && b.motif) erreurs.push(`budget adaptatif impossible (${b.motif}) : réglage fixe de ${fixe} $ appliqué`);
  if (b.parts && !dryRun && !b.note && !q.suspendus.includes("decouverte")) noterBudget({ jour: jourDe(maintenant), le: maintenant.toISOString(), budget: b.calcul.budget, plafond_prioritaire: b.plafondPrioritaire, credit: b.calcul.credit, marge: b.calcul.marge, reserves: b.calcul.reserves, parts: b.parts });
  if (b.calcul) {
    const bilan = bilanSemaine({ compte, maintenant, budget: b, passages, credits: lus });
    log("  Candidats des 7 derniers jours, et file d'attente avant ce passage :");
    for (const l of lignesCandidats(bilan.parCible)) log(`  ${l}`);
    log(`  ${phraseBesoin(bilan.besoin)}`);
  }
  return { parts: b.parts, budget: b.calcul ? b : null };
}

const lireJsonl = (f) => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

/** Candidats par cible sur `jours` jours, rythme mesuré, et clés qu'il faudrait pour juger tout le monde. N'écrit rien. */
function bilanSemaine({ compte, maintenant, budget, passages, credits: lus, jours = 7 }) {
  const depuis = new Date(maintenant.getTime() - (jours - 1) * JOUR);
  const debut = Date.parse(`${jourDe(depuis)}T00:00:00`);
  const mesure = rythme({ passages, depenses: lireJsonl(FICHIER_DEPENSES), evenements: lireCandidats(debut), depuis, maintenant });
  const enAttente = fileDesBases({ compte, maintenant });
  return { mesure, parCible: bilanCandidats({ evenements: lireCandidats(debut), enAttente, cibles: Object.keys(lireCompte(compte).cibles) }), besoin: besoinDe({ compte, maintenant, budget, mesure, enAttente: enAttente.length, credits: lus }) };
}

/** besoinPourTout avec les coûts du budget du jour : base et matière d'un candidat, moyenne des postes fixes à venir. */
const besoinDe = ({ compte, maintenant, budget, mesure, enAttente, credits: lus }) => besoinPourTout({
  mesure, enAttente, credits: lus, maintenant, coutCandidat: budget.coutCandidat, margeParCle: lireVeilleCompte(compte).quotidien.decouverte.adaptatif.marge_par_cle_usd,
  fixesParJour: budget.charges.slice(0, 28).reduce((s, c) => s + Object.values(c).reduce((x, y) => x + y, 0), 0) / Math.min(28, budget.charges.length),
});

/** Budget du jour d'après les journaux et le crédit des clés, avec les pubs Meta à venir. */
const budgetAJour = ({ compte, maintenant, passages, credits: lus, q }) => budgetDecouverte({ compte, maintenant, credits: lus, metaDues: (d) => !q.suspendus.includes("pubs_meta") && pubsMetaPrevues(d, maintenant, q.pubs_meta, passages) });

/**
 * Point sur une période, gratuit (`veille.mjs point --depuis AAAA-MM-JJ`) : moyenne par jour des candidats, des bases et du
 * coût, et clés à ajouter pour tenir 30 jours, au rythme mesuré puis pour juger tout le monde. Rend les lignes.
 */
export async function pointVeille({ compte = "kairn", depuis, maintenant = new Date() }) {
  const q = lireVeilleCompte(compte).quotidien;
  const marge = q.decouverte.adaptatif.marge_par_cle_usd;
  const passages = lirePassages();
  const debut = Date.parse(`${depuis}T00:00:00`);
  const evenements = lireCandidats(debut);
  const mesure = rythme({ passages, depenses: lireJsonl(FICHIER_DEPENSES), evenements, depuis: new Date(debut), maintenant });
  if (!mesure) return [`Aucun passage depuis le ${depuis}.`];
  const parJour = (x, d = 1) => (x / mesure.jours).toFixed(d).replace(".", ",");
  const L = [`Veille ${compte}, du ${depuis} au ${jourDe(maintenant)} : ${mesure.jours} jours, ${mesure.passages} passages.`];
  L.push(`Par jour : ${parJour(mesure.candidats)} candidats, ${parJour(mesure.bases)} bases payées, ${parJour(mesure.cout, 2)} $ (en tout : ${mesure.candidats} candidats, ${mesure.bases} bases, ${mesure.cout.toFixed(2)} $).`);
  const enAttente = fileDesBases({ compte, maintenant });
  L.push(...lignesCandidats(bilanCandidats({ evenements, enAttente, cibles: Object.keys(lireCompte(compte).cibles) })));
  const lus = (await credits(compte)).filter((c) => c.reste != null && c.fin);
  L.push(`Crédit Apify : ${creditTotal(lus)?.toFixed(2)} $ sur ${lus.length} clés lisibles, marge ${(marge * lus.length).toFixed(2)} $.`);
  const tenir = clesAAjouter({ cles: lus, parJour: mesure.coutParJour, margeParCle: marge, maintenant });
  L.push(`À ce rythme, 30 jours : ${tenir.sousMargeLe ? `crédit sous la marge le ${tenir.sousMargeLe}, ${tenir.cles ?? "plus de 60"} clé(s) à 5 $ à ajouter` : "le crédit tient, aucune clé à ajouter"}.`);
  const budget = budgetAJour({ compte, maintenant, passages, credits: lus, q });
  if (budget.calcul) L.push(phraseBesoin(besoinDe({ compte, maintenant, budget, mesure, enAttente: enAttente.length, credits: lus })));
  return L;
}

/** Arguments de la veille complète lancée pour les pubs Meta : une seule source, sous le plafond du passage. Pur. */
export const argumentsPubsMeta = ({ compte, plafond, transcription, minutes, dryRun }) => ["--sources", "meta_ads", "--plafond", String(plafond), "--transcription-max", String(transcription), "--minutes-max", String(minutes), "--compte", compte, ...(dryRun ? ["--dry-run"] : [])];

/** Ce que les exécutions de la veille complète ont inscrit au journal des coûts (donnees/couts.json). */
function lignesCouts(compte) {
  const f = join(dossierVeille(compte, PROJET_DEFAUT), "donnees", "couts.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
}

/** Crédit total restant, somme des clés lisibles ; null si aucune ne l'est. Pur. */
export const creditTotal = (lus) => { const r = lus.filter((c) => c.reste != null); return r.length ? r.reduce((s, c) => s + c.reste, 0) : null; };

/**
 * Essai de la chaîne, gratuit : le dry-run du jour, un appel `claude -p` minimal et l'accès de git au dépôt distant. La
 * tâche planifiée tourne sans session ouverte : c'est là que la CLI et git pourraient perdre leur connexion
 * (scripts/installer-tache.ps1 lance cet essai). L'accès en écriture au dépôt est signalé, sans faire échouer l'essai.
 */
export async function essayerQuotidien(options) {
  const r = await executerQuotidien({ ...options, dryRun: true });
  try {
    await appelerTache("essai", { systeme: "Tu réponds en un mot.", consigne: "Réponds : prêt", delaiMs: 90_000 });
    console.log("claude -p : répond.");
  } catch (e) {
    r.erreurs.push(`claude -p : ${e.message}`);
    console.log(`claude -p : échec (${e.message})`);
  }
  const acces = essayerPush();
  console.log(`git push (à blanc) : ${acces.ok ? "accès au dépôt distant confirmé." : `impossible depuis cette session (${acces.erreur}).`}`);
  return r;
}

/**
 * Passage du jour. Rend { cout, nouveauxGagnants, erreurs }. Une erreur d'un poste n'arrête pas les suivants ;
 * l'appelant en fait le code de retour. `reduit` ({ sondes, photos, bases, suivis }) : passage surveillé, seulement la
 * découverte, les comptes nommés et leurs fiches, dans les mêmes plafonds ; il ignore les postes suspendus.
 */
export async function executerQuotidien({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log, reduit = null } = {}) {
  const veille = lireVeilleCompte(compte);
  const q = veille.quotidien;
  if (!q) throw new Error("section quotidien absente de veille.yaml");
  const le = maintenant.toISOString();
  const debut = Date.now();
  const echeance = debut + q.duree_max_min * MINUTE;
  const journaux = join(RACINE_STUDIO, "donnees", "journaux");
  const verrou = dryRun ? null : prendreVerrou();
  const erreurs = [];
  if (verrou?.interrompu) erreurs.push(`le passage du ${verrou.interrompu} ne s'est pas terminé (machine arrêtée, ou durée maximale de la tâche)`);
  // Dernier recours si un appel reste bloqué : l'alerte est posée et le processus s'arrête, avant que Windows ne le tue.
  const gardien = dryRun ? null : setTimeout(() => {
    poserAlerte([`Passage arrêté après ${q.duree_max_min + MARGE_GARDIEN_MIN} minutes : un poste est resté bloqué.`], { le, journal: journaux });
    verrou.rendre();
    process.exit(1);
  }, (q.duree_max_min + MARGE_GARDIEN_MIN) * MINUTE);
  gardien?.unref();

  try {
    const passages = lirePassages();
    const meta = pubsMetaDues(maintenant, q.pubs_meta, passages);
    const semaineDue = hebdoDu(maintenant, passages);
    log(`Quotidien ${compte} du ${jourDe(maintenant)}${dryRun ? " (dry-run : rien n'est dépensé)" : ""}${reduit ? ", passage réduit" : ""}`);
    let cout = 0;
    let coutMax = 0;
    const nouveauxGagnants = [];

    // Aucun poste ne s'exécute en silence : une erreur partielle (r.erreurs) compte comme une erreur du poste.
    const poste = async (nom, fn) => {
      log(`\n— ${nom}`);
      if (!reduit && q.suspendus.includes(nom)) { log("  suspendu (veille.yaml, quotidien.suspendus)."); return null; }
      if (Date.now() >= echeance) { erreurs.push(`${nom} : reporté, le passage a dépassé ${q.duree_max_min} minutes`); log("  reporté : durée maximale du passage atteinte."); return null; }
      try {
        const r = (await fn()) ?? {};
        cout += r.cout ?? 0;
        coutMax += r.plan?.coutMax ?? r.plan?.cout ?? 0;
        nouveauxGagnants.push(...(r.nouveauxGagnants ?? []));
        const erreur = r.erreurs?.length ? r.erreurs.join(" ; ").slice(0, 400) : null;
        if (erreur) erreurs.push(`${nom} : ${erreur}`);
        if (!dryRun && r.lance !== false) journaliser(lignePassage(le, nom, { ...r, erreur }));
        return r;
      } catch (e) {
        erreurs.push(`${nom} : ${e.message}`);
        log(`  échec : ${e.message}`);
        if (!dryRun) journaliser(lignePassage(le, nom, { erreur: String(e.message).slice(0, 200) }));
        return null;
      }
    };

    const { parts = null } = reduit ? {} : await preparerBudget({ compte, q, maintenant, passages, dryRun, erreurs, log });
    await poste("decouverte", () => executerDecouverte({ compte, dryRun, maintenant, log, parts, ...(reduit ? { limites: reduit, forcer: true } : {}) }));
    await poste("comptes_suivis", () => executerComptesSuivis({ compte, dryRun, maintenant, log, ...(reduit ? { seulement: reduit.suivis } : {}) }));
    const fiches = await poste("fiches", async () => {
      if (dryRun) { log(`  ${Object.keys(lireFile()).length} gagnant(s) en file ; une fiche par nouveau gagnant hors dry-run, 0 $.`); return {}; }
      const r = await ecrireFichesEnAttente({ compte, log, echeance: echeance - RESERVE_MIN * MINUTE });
      if (r.resolus.length) crediterEtat(r.resolus.map(resumeGagnant));
      ecarterDesBases(r.ecartes);
      // Les fiches du jour, et celles oubliées par un passage précédent.
      const c = await releverCommentaires({ compte, log, echeance: echeance - RESERVE_MIN * MINUTE });
      return { cout: 0, resolus: r.resolus, details: { ecrites: r.ecrites.length, en_serie: r.enSerie.length, ecartes: r.ecartes, en_attente: r.enAttente, commentaires: c.ecrites.length }, erreurs: [...r.echecs.map((e) => `fiche ${e.id} : ${e.erreur}`), ...c.echecs.map((e) => `commentaires de ${e.id} : ${e.erreur}`)] };
    });
    await poste("promotion", async () => {
      if (dryRun) { log("  liste des proposés régénérée hors dry-run, 0 $."); return {}; }
      // Un gagnant « incertaine » compte pour son créateur une fois que le second tri lui a donné une cible.
      await promouvoirComptes({ compte, gagnants: [...nouveauxGagnants, ...(fiches?.resolus ?? []).map(resumeGagnant)], maintenant, log });
      return { cout: 0 };
    });
    if (q.relecture?.actif) await poste("relecture", async () => {
      if (dryRun) { log("  nouvelles fiches relues et comptes proposés jugés hors dry-run, 0 $."); return {}; }
      const r = await relireFiches({ compte, depuis: q.relecture.depuis, ecrire: true, log, maintenant, echeance: echeance - RESERVE_MIN * MINUTE });
      const proposes = Object.entries(lireComptes().comptes).filter(([, c]) => c.statut === "propose").map(([nom]) => nom);
      await donnerAvis(proposes, { compte, log, maintenant: maintenant.getTime() });
      return { cout: 0, details: { relues: r.relues, accords: r.accords, corrigees: r.corrigees, a_verifier: r.aVerifier }, erreurs: r.echecs.map((e) => `relecture ${e.id} : ${e.erreur}`) };
    });
    if (!reduit) {
      await poste("pubs_meta", async () => {
        const r = q.pubs_meta;
        if (!meta.dues) { log(`  pas dues : prochain passage le ${meta.prochaine} (un lundi sur deux depuis le ${r.depuis}).`); return { lance: false }; }
        log(`  dues (échéance du ${meta.echeance}) : veille des pubs Meta, plafond ${r.plafond_passage_usd} $ tous services confondus.`);
        const avant = lignesCouts(compte).length;
        const p = spawnSync(process.execPath, [join(RACINE_STUDIO, "moteur", "veille.mjs"), ...argumentsPubsMeta({ compte, plafond: r.plafond_passage_usd, transcription: r.transcription_usd, minutes: Math.max(1, Math.floor((echeance - Date.now()) / MINUTE) - MARGE_META_MIN), dryRun })], { stdio: "inherit", timeout: Math.max(MINUTE, echeance - Date.now()) });
        const depense = lignesCouts(compte).slice(avant).reduce((s, l) => s + (l.apify ?? 0) + (l.claude ?? 0) + (l.groq ?? 0), 0);
        return { cout: depense, erreurs: p.status === 0 ? [] : [`veille.mjs --sources meta_ads a rendu ${p.status ?? p.error?.message}`] };
      });
      await poste("nos_posts", async () => {
        const plafond = lireCompte(compte).plafonds.releve_quotidien_usd;
        const r = await releverPostsDus({ compte, dryRun, maintenant });
        return { cout: r?.cout ?? 0, details: { plafond, releves: r?.releves?.length ?? 0 } };
      });
    }

    const soldes = await credits(compte).catch(() => []);
    const credit = creditTotal(soldes);
    if (!reduit) await poste("hebdo", async () => {
      if (!semaineDue) { log("  déjà fait cette semaine."); return { lance: false }; }
      if (dryRun) { log("  dû : bilan de la veille et propositions de mots-clés, 0 $."); return {}; }
      const lus = soldes.filter((c) => c.reste != null && c.fin);
      const aJour = lirePassages();
      const budget = budgetAJour({ compte, maintenant, passages: aJour, credits: lus, q });
      const besoin = budget.calcul ? bilanSemaine({ compte, maintenant, budget, passages: aJour, credits: lus }).besoin : null;
      return executerHebdo({ compte, maintenant, passages: aJour, credit, besoin, log });
    });
    await poste("commit_fiches", async () => {
      const r = commiterFiches({ jour: jourDe(maintenant), pousser: q.commit_fiches.pousser, dryRun });
      log(`  ${r.message}`);
      return { cout: 0, lance: r.lance, erreurs: r.erreur ? [r.erreur] : [] };
    });

    if (!dryRun && runsLances.length) {
      const f = await factureDesRuns();
      log(`\nFacture Apify de ce passage : ${f.total.toFixed(3)} $ pour ${f.runs} runs${f.illisibles ? ` (${f.illisibles} illisibles)` : ""} ; compté par les postes : ${cout.toFixed(3)} $ (pubs Meta, Whisper et estimations compris).`);
      journaliser(lignePassage(le, "facture", { details: f }));
    }
    const seuil = q.alerte_credit_usd;
    log(`\nCrédit Apify restant, toutes clés : ${credit == null ? "illisible" : `${credit.toFixed(2)} $`} (alerte sous ${seuil} $).`);
    const motifs = motifsAlerte({ credit, seuil, erreurs });
    const depuis = new Date(maintenant.getTime() - 6 * JOUR);
    const mesure = rythme({ passages: lirePassages(), depenses: [], evenements: [], depuis, maintenant });
    const aVenir = mesure && alerteCredit({ cles: soldes.filter((c) => c.reste != null && c.fin), parJour: mesure.coutParJour, margeParCle: q.decouverte.adaptatif.marge_par_cle_usd, maintenant });
    if (mesure) log(`Rythme des 7 derniers jours : ${mesure.coutParJour.toFixed(2)} $ par jour (${mesure.cout.toFixed(2)} $ sur ${mesure.jours} jours).`);
    if (aVenir) motifs.push(aVenir);
    for (const m of motifs) log(`ALERTE : ${m}`);
    if (!dryRun) poserAlerte(motifs, { le, journal: journaux });

    log(`\nQuotidien : ${dryRun ? `rien dépensé (dry-run), coût maximal du plan ${coutMax.toFixed(3)} $ hors pubs Meta et nos posts` : `${cout.toFixed(3)} $ dépensés en ${Math.round((Date.now() - debut) / MINUTE)} min`}, ${nouveauxGagnants.length} nouveaux gagnants, ${erreurs.length} erreur(s).`);
    return { cout, nouveauxGagnants, erreurs };
  } finally {
    clearTimeout(gardien);
    verrou?.rendre();
  }
}
