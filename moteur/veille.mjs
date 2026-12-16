#!/usr/bin/env node
// veille.mjs
// Veille concurrentielle d'un compte : collecte les contenus d'acteurs proches (publicités Meta, TikTok organique),
// garde ceux qui réussissent, en extrait hooks et angles. Niche, pertinence, angles, annonceurs, mots-clés et comptes
// suivis viennent de comptes/<compte>/veille.yaml (lib/veille-compte.mjs) ; config.json porte les réglages communs.
//
//   node veille.mjs                  sources dues, tri, analyse, rapport
//   node veille.mjs --dry-run        aucun appel payant : volumes et coûts estimés
//   node veille.mjs --collecte-seule collecte (payante), sélection, estimation, arrêt
//   node veille.mjs --sans-analyse   rapport sur la collecte seule, sans appel à Claude
//   options : --sources meta_ads,tiktok_organique (force ces sources)  --forcer (toutes)
//             --pays FR,US (Meta)  --recollecter  --sans-video
//             --plafond <usd> (abaisse le plafond de l'exécution, ne le relève jamais)
//             --transcription-max <usd> (part de Whisper dans ce plafond ; 0 = aucune vidéo transcrite)
//             --minutes-max <n> (au-delà, les analyses restantes sont reportées et le rapport est écrit)
//             --compte <nom> (compte par défaut de lib/projet.mjs ; tout compte qui a une veille.yaml)
//   node veille.mjs scripts …        générateur de scripts (moteur, compte par défaut uniquement)
//   node veille.mjs quotidien        ce qui est dû ce jour (sources/quotidien.mjs) ; options :
//     --dry-run [--date AAAA-MM-JJ]  plan et coût, au besoin pour un autre jour
//     --essai                        dry-run, un appel claude -p et un push à blanc : éprouve la tâche planifiée
//   node veille.mjs point --depuis AAAA-MM-JJ   moyennes par jour et clés Apify à ajouter, gratuit
//     --reduit [--sondes 2] [--photos 1] [--bases 1] [--suivis nom,nom]  passage surveillé, même ce qui n'est pas dû

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { analyserPub } from "./lib/analyse.mjs";
import { classerAngles } from "./lib/angles.mjs";
import { creerBudget, estimerAnalyse, journaliserCouts, prixTranscription, usd } from "./lib/budget-veille.mjs";
import { collecter } from "./lib/collecte-veille.mjs";
import { chargerEnv, lireConfig } from "./lib/config-veille.mjs";
import { ecrireFiche, produirePlanche } from "./lib/fiche.mjs";
import { absoudre, estDue, ouvrirHistorique } from "./lib/historique.mjs";
import { langueEcartee, languesAdressees } from "./lib/langue-adressee.mjs";
import { marquesDesPages } from "./lib/marques.mjs";
import { lireMesTests } from "./lib/mestests.mjs";
import { estPayante, reglageTache } from "./lib/modeles.mjs";
import { quitter } from "./lib/quitter.mjs";
import { ouvrirMotsCles } from "./lib/motscles.mjs";
import { extraireParoles } from "./lib/paroles.mjs";
import { consigneComplete, trierComplet, trierPertinence } from "./lib/pertinence.mjs";
import { lireVeilleCompte } from "./lib/veille-compte.mjs";
import { PROJET_DEFAUT } from "./lib/projet.mjs";
import { dossierVeille } from "./lib/chemins.mjs";
import { classer, estSuivie, filtrerAnnonceurs, fusionnerParEmpreinte, regrouper } from "./lib/pubs.mjs";
import { ecrireRapport } from "./lib/rapport.mjs";
import { metaAds } from "./lib/sources/meta-ads.mjs";
import { tiktok } from "./lib/sources/tiktok.mjs";
import { mesurerVideo, telechargerImage } from "./lib/video.mjs";
import { ajouterReleves, observationDepuisContenu } from "./lib/releves-contenus.mjs";
import { ecrireVus, enregistrerCollecte, lireVus, marquerAnalyses, nombreACollecter } from "./lib/vus.mjs";
import { lireCriteres } from "./sources/gagnants.mjs";
import { credits, plusCreditee } from "./sources/nos-posts.mjs";

// Sources branchées, au contrat décrit dans lib/sources/meta-ads.mjs.
const SOURCES = [metaAds, tiktok];

const RACINE = dirname(fileURLToPath(import.meta.url));

// Sous-commande « scripts » (phase 4, archive/2026-10/moteur-docs/phase-4-generateur.md) : générateur de lots de scripts.
// Interceptée AVANT parseArgs (qui ne connaît que les options de la veille). Délègue au moteur.
if (process.argv[2] === "scripts") {
  await lancerScripts(RACINE, process.argv.slice(3));
  process.exit(process.exitCode ?? 0); // garde le code d'échec posé par lancerScripts
}

// Sous-commande « quotidien » (PLAN-2026-12 §6.6, tâche 2.8) : découverte, comptes suivis, promotion, pubs Meta,
// nos posts, selon ce qui est dû. Code de retour 1 si un poste a échoué.
if (process.argv[2] === "quotidien") {
  const booleen = { type: "boolean", default: false };
  const { values: v } = parseArgs({ args: process.argv.slice(3), options: { "dry-run": booleen, essai: booleen, reduit: booleen, date: { type: "string" }, sondes: { type: "string", default: "2" }, photos: { type: "string", default: "1" }, bases: { type: "string", default: "1" }, suivis: { type: "string", default: "" }, compte: { type: "string", default: PROJET_DEFAUT } } });
  const { essayerQuotidien, executerQuotidien } = await import("./sources/quotidien.mjs");
  if (v.date && !v["dry-run"]) throw new Error("--date simule un jour : avec --dry-run seulement");
  const maintenant = v.date ? new Date(`${v.date}T08:00:00`) : new Date();
  if (Number.isNaN(maintenant.getTime())) throw new Error(`--date « ${v.date} » : AAAA-MM-JJ attendu`);
  const reduit = v.reduit ? { sondes: Number(v.sondes), photos: Number(v.photos), bases: Number(v.bases), suivis: v.suivis.split(",").map((x) => x.trim()).filter(Boolean) } : null;
  const r = v.essai ? await essayerQuotidien({ compte: v.compte }) : await executerQuotidien({ compte: v.compte, dryRun: v["dry-run"], maintenant, reduit });
  await quitter(r.erreurs.length ? 1 : 0);
}

// Sous-commande « point » : moyennes par jour depuis une date et clés Apify à ajouter, gratuit, rien n'est écrit.
if (process.argv[2] === "point") {
  const { values: v } = parseArgs({ args: process.argv.slice(3), options: { depuis: { type: "string" }, compte: { type: "string", default: PROJET_DEFAUT } } });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.depuis ?? "")) throw new Error("--depuis AAAA-MM-JJ attendu");
  const { pointVeille } = await import("./sources/quotidien.mjs");
  for (const l of await pointVeille({ compte: v.compte, depuis: v.depuis })) console.log(l);
  await quitter(0);
}

async function lancerScripts(racineVeille, args) {
  const { lireConfig, chargerCles } = await import("./lib/config-projet.mjs");
  const { nomProjet, resoudreProjet } = await import("./lib/projet.mjs");
  const { creerBudget, lireCumuls, journaliserCouts, usd } = await import("./lib/budget-projet.mjs");
  const { executerGenerateur, marquerScript, regenererUnScript } = await import("./lib/generateur.mjs");
  const projet = resoudreProjet(nomProjet(args));
  // Le générateur (voix, affirmations autorisées, registre) n'existe que pour le compte par défaut.
  if (projet.nom !== PROJET_DEFAUT) throw new Error(`le générateur de scripts n'existe que pour le compte ${PROJET_DEFAUT} (demandé : « ${projet.nom} »).`);
  const config = lireConfig(projet.dir);
  const cles = chargerCles(racineVeille);
  const dataDir = projet.dataDir;
  const projetDir = projet.dir;
  const opt = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : null; };
  const date = new Date().toISOString().slice(0, 10);
  const plafond = config.pilote?.generateur?.plafondUsdParLot ?? 0.5;
  const budget = creerBudget({ ...config.plafonds, usdParExecution: plafond }, lireCumuls(dataDir, date));

  if (args.includes("--marquer")) {
    const i = args.indexOf("--marquer");
    const r = marquerScript(dataDir, args[i + 1], args[i + 2], args[i + 3]);
    console.log(`Script ${r.id} → ${r.statut}${r.url ? ` (${r.url})` : ""}. Registre mis à jour.`);
    return;
  }
  if (opt("--regenerer")) {
    if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente."); process.exitCode = 1; return; }
    const res = await (await regenererUnScript({ dataDir, racineVeille, projetDir, config, cles, budget }))(opt("--regenerer"));
    journaliserCouts(dataDir, { date, lignes: budget.lignes });
    console.log(`Script ${res.id} régénéré → ${res.statut}. Lot réécrit : ${res.chemin}. Coût ${usd(budget.lignes.modeles)}.`);
    return;
  }

  const dryRun = args.includes("--dry-run");
  const r = await executerGenerateur({ dataDir, racineVeille, projetDir, config, cles, budget, dryRun, sousNiche: opt("--sous-niche"), forcePattern: opt("--pattern") });
  if (dryRun) {
    console.log(`Scripts (dry-run) — lot de ${r.lot.scripts.length} : catégories ${JSON.stringify(r.lot.repartition.parCategorie)}, sous-niches ${JSON.stringify(r.lot.repartition.parSousNiche)}.`);
    for (const s of r.lot.scripts) console.log(`  ${s.sousNiche} · ${s.categorie} · « ${s.base.valeur} » → « ${s.sujet} » (${s.dureeS} s / ~${s.motsCible} mots, ${s.nouveaux} pattern(s) nouveau(x))`);
    for (const n of r.lot.notes) console.log(`  ⚠️ ${n}`);
    if (r.registreVide) console.log("  ⚠️ registre VIDE (aucun lot 1 trouvé sur disque) : ce lot est de fait le PREMIER ; aucun sujet exclu.");
    console.log(`Dry-run : ~${usd(r.estimationUsd)} (${usd(r.estParScript)}/script, plafond dur ${usd(plafond)}). Aucun fichier écrit. Relance sans --dry-run pour générer.`);
    return;
  }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`Lot écrit : ${r.cheminMd} (+ registre donnees/banc/${projet.nom}/scripts/registre.json). À vérifier : ${r.aVerifier}.`);
  console.log(`Coût réel : ${usd(budget.lignes.modeles)}. Journalisé.`);
  console.log("\n**STOP.** Lot rendu — relis-le avant qu'il tourne.");
}

const { values: options } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    "collecte-seule": { type: "boolean", default: false },
    recollecter: { type: "boolean", default: false },
    "sans-video": { type: "boolean", default: false },
    "sans-analyse": { type: "boolean", default: false },
    forcer: { type: "boolean", default: false },
    sources: { type: "string" },
    pays: { type: "string" },
    plafond: { type: "string" },
    "transcription-max": { type: "string" },
    "minutes-max": { type: "string" },
    compte: { type: "string", default: PROJET_DEFAUT },
    projet: { type: "string" },
  },
});
const COMPTE = options.projet ?? options.compte;
const veilleCompte = lireVeilleCompte(COMPTE);
// Données, rapports, fiches et archives de la veille du compte ; config.json et .env restent ceux du moteur.
const DOSSIER = dossierVeille(COMPTE, PROJET_DEFAUT);
const CRITERE_VERSION = veilleCompte.pertinence.version;
const dryRun = options["dry-run"];
const sansAnalyse = options["sans-analyse"];
const sansTri = dryRun || sansAnalyse || options["collecte-seule"];
const sansDepenseSelection = dryRun || options["collecte-seule"];

const config = lireConfig(RACINE, COMPTE);
const cles = chargerEnv(RACINE);
// Les sources de cette veille ne gèrent qu'une clé Apify : la plus créditée du compte (compte.yaml, apify.ordre_cles).
const cleApify = plusCreditee(await credits(COMPTE).catch(() => []));
if (cleApify) cles.apify = process.env[cleApify.nom].trim();
const aujourdhui = new Date();
const date = new Date(aujourdhui.getTime() - aujourdhui.getTimezoneOffset() * 60_000)
  .toISOString()
  .slice(0, 10);
const listePays = options.pays ? options.pays.split(",").map((p) => p.trim().toUpperCase()) : config.pays;
const videoActive = config.video.active && !options["sans-video"];
const plafondDemande = options.plafond === undefined ? Infinity : Number(options.plafond);
if (!(plafondDemande > 0)) throw new Error(`--plafond « ${options.plafond} » : montant en dollars attendu`);
const transcriptionMax = options["transcription-max"] === undefined ? Infinity : Number(options["transcription-max"]);
if (!(transcriptionMax >= 0)) throw new Error(`--transcription-max « ${options["transcription-max"]} » : montant en dollars attendu`);
const finAnalyses = options["minutes-max"] === undefined ? Infinity : Date.now() + Number(options["minutes-max"]) * 60_000;
if (Number.isNaN(finAnalyses)) throw new Error(`--minutes-max « ${options["minutes-max"]} » : nombre de minutes attendu`);
const budget = creerBudget(Math.min(config.couts.plafondUsdParExecution, plafondDemande));
const couts = { tri: 0, paroles: 0 };
mkdirSync(join(DOSSIER, "donnees"), { recursive: true });
mkdirSync(join(DOSSIER, "rapports"), { recursive: true });

const historique = ouvrirHistorique(DOSSIER);
// Registre des vus (lib/vus.mjs) : première collecte d'un compte à la taille de sa base, analyse jamais refaite.
let vus = lireVus();
const tailleBase = lireCriteres(COMPTE).base.taille;
const motsCles = ouvrirMotsCles(DOSSIER);
const entetesApify = cles.apify ? { Authorization: `Bearer ${cles.apify}` } : undefined;

// Ce qui a été payé doit apparaître dans le cumul du mois, même si l'exécution plante ensuite.
let coutsJournalises = false;
const journaliser = () => {
  if (coutsJournalises || dryRun) return null;
  coutsJournalises = true;
  // Une exécution qui n'a rien payé ne s'inscrit pas au journal, mais lit le cumul.
  return journaliserCouts(DOSSIER, { date, lignes: { ...budget.lignes }, inscrire: budget.total() > 0 });
};
process.on("exit", (code) => {
  if (code !== 0 && budget.total() > 0) journaliser();
});

// ─── 0. Sources de cette exécution ─────────────────────────────────────────────────────────

const forcees = options.sources?.split(",").map((s) => s.trim());
const actives = SOURCES.filter((s) => config.sources[s.id]?.active);
const aCollecter = actives.filter((s) =>
  forcees ? forcees.includes(s.id) : options.forcer || estDue(historique.derniereCollecte(s.id), config.sources[s.id].frequenceJours, date),
);
const reprises = actives.filter((s) => !aCollecter.includes(s));

console.log(`Veille du ${date}${dryRun ? " — DRY RUN, aucun appel payant" : ""}`);
console.log(`Sources collectées : ${aCollecter.map((s) => s.libelle).join(", ") || "aucune"}`);
for (const s of reprises) {
  const d = historique.derniereCollecte(s.id);
  console.log(`Source reprise sans collecte : ${s.libelle} (dernière collecte le ${d}, tous les ${config.sources[s.id].frequenceJours} jours)`);
}
console.log(`Plafond de l'exécution : ${usd(budget.plafond)}\n`);

// ─── 1. Collecte ────────────────────────────────────────────────────────────────────────────

const quoi = (url) =>
  url.startsWith("tiktok:") ? url.split(":").slice(2).join(":") : decodeURIComponent(url.match(/[?&](?:q|view_all_page_id|id)=([^&]+)/)?.[1] ?? url).replace(/\+/g, " ");
const plans = [];
let estimationCollecte = 0;
let collecteConnue = true;

for (const source of aCollecter) {
  const nombreCompte = (c) => nombreACollecter(c, vus, { premiere: tailleBase, suivantes: config.tiktok.videosParCompte });
  for (const plan of source.planifier({ config, motsCles, cles, listePays, nombreCompte })) {
    const nb = (t) => plan.recherches.filter((r) => r.type === t).length;
    const types = [...new Set(plan.recherches.map((r) => r.type))].map((t) => `${nb(t)} ${t}`).join(", ");
    console.log(`Collecte ${plan.libelle} : ${types}`);
    if (plan.sondeCoupee) console.log(`  ⚠ sonde réduite : ${plan.sondeCoupee}`);

    const res = await collecter({
      source, pays: plan.pays, recherches: plan.recherches, config, cles, budget, dryRun,
      recollecter: options.recollecter, racine: DOSSIER, aujourdhui, date,
    });
    const enCache = res.recherches.filter((r) => r.depuisCache).length;
    const lancees = res.recherches.filter((r) => !r.depuisCache && r.contenus).length;
    if (enCache) console.log(`  ${enCache} recherche(s) reprise(s) du cache (gratuit)`);
    if (dryRun && res.estimation) {
      const coutSondes = plan.sondes.reduce((s, r) => s + source.coutMax(r, config, cles), 0);
      console.log(`  ${res.recherches.length - enCache} à lancer : coût maximal ${usd(res.estimation)} (dont sondes ${usd(coutSondes)})`);
      estimationCollecte += res.estimation;
      collecteConnue = false;
    }
    if (lancees) console.log(`  ${lancees} recherche(s) lancée(s) : ${res.payees} résultats payés, ${usd(res.cout)}`);
    const secours = res.journal.filter((j) => j.secours).map((j) => ({ quoi: quoi(j.url), raison: j.raison, pubs: j.pubs }));
    for (const s of secours) console.log(`  secours : ${s.quoi} (${s.raison}) → ${s.pubs} résultats`);
    const echecs = res.journal.filter((j) => j.raison && !j.secours && j.raison !== "plafond atteint");
    for (const e of echecs) console.log(`  échec : ${quoi(e.url)} (${e.raison})`);

    plans.push({ source, ...plan, recherches: res.recherches, res, enCache, lancees, secours });

    // Relevés dans le temps et registre des vus : seules les recherches réellement lancées ajoutent un relevé.
    if (!dryRun && source.id === tiktok.id) {
      const lanceesTiktok = res.recherches.filter((r) => !r.depuisCache && r.contenus);
      const le = aujourdhui.toISOString();
      const ajoutes = ajouterReleves(lanceesTiktok.flatMap((r) => r.contenus.map((c) => observationDepuisContenu(c, { le, origine: tiktok.cleRecherche(r) }))));
      vus = enregistrerCollecte(vus, {
        contenus: lanceesTiktok.flatMap((r) => r.contenus), le,
        comptesCollectes: lanceesTiktok.filter((r) => r.type === "compte").map((r) => r.valeur),
      });
      ecrireVus(vus);
      if (ajoutes) console.log(`  ${ajoutes} relevé(s) ajouté(s) à la série des contenus`);
    }
  }
}

// Un contenu trouvé par plusieurs recherches n'est gardé qu'une fois.
const contenus = [
  ...new Map(
    plans.flatMap((p) => p.recherches.flatMap((r) => r.contenus ?? [])).map((c) => [`${c.source}|${c.pays}|${c.id}`, c]),
  ).values(),
];

// ─── 2. Tri : pertinence et langue ──────────────────────────────────────────────────────────

const retenus = filtrerAnnonceurs(contenus, config.annonceurs);
const groupes = regrouper(retenus);
/** Verdict du premier tri. Un annonceur suivi n'est jamais écarté sur son texte seul : seule la langue compte pour lui. */
const triDe = (g) => {
  const tri = historique.tri(g, CRITERE_VERSION);
  return tri && estSuivie(g.representante, config.annonceurs) ? { ...tri, pertinent: true } : tri;
};
const aTrier = config.selection.filtrePertinence ? groupes.filter((g) => !triDe(g)) : [];
const estimationTri = estPayante("pertinence") ? aTrier.length * config.couts.estimationsUsd.triParMessage : 0;

if (aTrier.length && !sansTri) {
  console.log(`\nTri de ${aTrier.length} messages (${reglageTache("pertinence").modele})…`);
  const { decisions, coutUsd } = await trierPertinence({
    messages: aTrier.map((g) => ({ annonceur: g.annonceur, texte: g.representante.texte || g.representante.titre })),
    consigne: veilleCompte.pertinence.consigne,
  });
  couts.tri = coutUsd;
  budget.ajouter("claude", couts.tri);
  aTrier.forEach((g, i) => historique.noterTri(g, { ...decisions[i], critere: CRITERE_VERSION, date }));
  historique.sauver();
  console.log(`  ${decisions.filter((d) => d.pertinent).length} pertinents, ${decisions.filter((d) => !d.pertinent).length} hors sujet (${usd(couts.tri)})`);
}

// Une légende vide (fréquente sur TikTok) donne une langue indéterminée : le contenu est gardé,
// et sa langue réelle est vérifiée à l'analyse.
const langueOk = (g, tri) => !tri?.langue || tri.langue === "xx" || tri.langue === config.langues[g.pays];
const ecartes = { horsSujet: [], langue: 0, languesVues: new Set() };
for (const g of groupes) {
  g.tri = config.selection.filtrePertinence ? triDe(g) : { pertinent: true, langue: null };
  // Sans verdict (dry-run, --sans-analyse), le groupe est gardé : on compte large.
  g.utile = !g.tri || (g.tri.pertinent && langueOk(g, g.tri));
  if (!g.tri) continue;
  if (!langueOk(g, g.tri)) {
    ecartes.langue++;
    ecartes.languesVues.add(g.tri.langue);
  } else if (!g.tri.pertinent) ecartes.horsSujet.push(g);
}

// Exploration : ce que chaque mot-clé sondé a rapporté d'utile, et de jamais vu.
const cleVues = (p) => (p.source.id === "meta_ads" ? p.pays : `${p.source.id}:${p.pays}`);
const exploration = [];
const groupeParContenu = new Map(groupes.flatMap((g) => g.membres.map((c) => [`${c.source}|${c.pays}|${c.id}`, g])));
for (const p of plans) {
  const vuesAvant = historique.vues(cleVues(p));
  const idsHorsSonde = new Set(p.recherches.filter((r) => r.type !== "sonde").flatMap((r) => (r.contenus ?? []).map((c) => c.id)));
  const stats = new Map();
  let triComplet = true;
  for (const r of p.recherches.filter((r) => r.type === "sonde" && r.contenus)) {
    const s = { total: r.contenus.length, utiles: 0, nouvellesUtiles: 0 };
    for (const c of r.contenus) {
      const g = groupeParContenu.get(`${c.source}|${c.pays}|${c.id}`);
      if (!g) continue;
      if (!g.tri) triComplet = false;
      if (!g.tri || !g.utile) continue;
      s.utiles++;
      if (!vuesAvant.has(c.id) && !idsHorsSonde.has(c.id)) s.nouvellesUtiles++;
    }
    stats.set(r.motCle, s);
  }
  const vague = p.sondes.filter((r) => p.plan.vague.includes(r.motCle)).map((r) => r.motCle);
  const bilan =
    stats.size && triComplet && !sansTri
      ? motsCles.evaluer(p.cleEtat, stats, vague, config.exploration, date)
      : { changements: [], saturation: null };
  const etat = motsCles.pour(p.cleEtat);
  // Rien d'évalué cette fois (rapport régénéré, --sans-analyse) : on relit les décisions du jour.
  if (!bilan.changements.length) {
    bilan.changements = Object.entries(etat.mots).filter(([, m]) => m.date === date && !m.note).map(([mot, m]) => ({ mot, ...m }));
    const vagueDuJour = etat.vagues.findLast((v) => v.date === date);
    if (vagueDuJour) bilan.saturation = { taux: vagueDuJour.taux, sature: vagueDuJour.taux < config.exploration.seuilSaturation };
  }
  exploration.push({
    pays: p.libelle,
    ...bilan,
    seuil: config.exploration.seuilSaturation,
    sature: etat.sature,
    actifs: Object.entries(etat.mots).filter(([, m]) => m.statut === "actif").map(([mot]) => mot),
    retires: Object.entries(etat.mots).filter(([, m]) => m.statut === "retire" && !m.note).map(([mot, m]) => ({ mot, taux: m.taux })),
    remplaces: Object.entries(etat.mots).filter(([, m]) => m.statut === "retire" && m.note).map(([mot, m]) => ({ mot, taux: m.taux })),
    enAttente: p.plan.enAttente,
    sondeCoupee: p.sondeCoupee,
  });
}

// ─── 3. Sélection, par source ───────────────────────────────────────────────────────────────

const limiteAnalyses = (source) => (source.id === "tiktok_organique" ? config.tiktok.gagnantesMax : config.analyse.maxPubsParExecution);
const e = config.couts.estimationsUsd;
const payante = estPayante("analyse");
const coutParolesVideo = estPayante("paroles") ? e.commentairesParVideo : 0;
/** Durée de vidéo que Whisper peut encore transcrire dans sa part du plafond. */
const transcriptionMaxS = () => ((transcriptionMax - budget.lignes.groq) / config.couts.groqUsdParHeure) * 3600;
const estimerGagnant = (source, g) => {
  const sansModele = estimerAnalyse(g.representante.format, config.couts, videoActive, { payante, transcrire: transcriptionMax > 0 });
  if (source.id !== "tiktok_organique") return sansModele;
  const t = config.couts.apifyTiktok;
  const extras = config.tiktok.commentairesParVideo * t.commentaire + coutParolesVideo + t.apidojo.parVideo;
  return (!payante ? sansModele : g.representante.format === "carrousel" ? e.carrouselTiktok : e.videoTiktok) + extras;
};

const parSource = new Map();
console.log("\nSélection");
for (const source of aCollecter) {
  const utiles = groupes.filter((g) => g.source === source.id && g.utile);
  const { gagnants, notes } = await source.selectionner({
    groupes: utiles, config, cles, budget, dryRun: sansDepenseSelection, racine: DOSSIER, date,
  });
  for (const g of gagnants) {
    const connu = historique.connu(g);
    g.analyse = connu?.analyse ?? null;
    g.mesures = connu?.mesures ?? null;
    // Des extras passés, seuls les produits de l'analyse reviennent ; les chiffres (vues,
    // surperformance) sont ceux de la semaine.
    // fiche/archive sont stockés relatifs à la racine : on les rend absolus pour le rapport.
    const { paroles, fiche, archive, langueAdressee, relecture, anglesVersion } = connu?.extras ?? {};
    Object.assign(g, { paroles, langueAdressee, anglesVersion, relecture: relecture?.critere === veilleCompte.pertinence.contenu.version ? relecture : null, fiche: absoudre(DOSSIER, fiche), archive: absoudre(DOSSIER, archive) });
    g.nouveau = !connu?.premiereFoisGagnante || connu.premiereFoisGagnante === date;
    g.langue = triDe(g)?.langue ?? null;
  }
  const aAnalyser = sansAnalyse ? [] : gagnants.filter((g) => !g.analyse && !vus.contenus[String(g.representante.id)]?.analyse_le).slice(0, limiteAnalyses(source));
  parSource.set(source.id, { source, gagnants, notes, aAnalyser });

  if (!collecteConnue) continue;
  const avantTri = aTrier.length && sansTri ? " (avant tri)" : "";
  console.log(`  ${source.libelle} : ${utiles.length} messages utiles${avantTri}, ${gagnants.length} gagnants, ${aAnalyser.length} à analyser`);
  if (notes) {
    console.log(
      `    par les likes : ${notes.gagnantesParLikes} gagnantes, ${notes.ecarteesParLikes} écartées, ${notes.repechees} repêchées (vues ≥ abonnés), ${notes.ambigues} entre les deux, ` +
        `dont ${notes.candidates} passent le filtre grossier ; ` +
        `médianes : ${notes.medianesEnCache} en cache, ${sansDepenseSelection ? `${notes.estimation ? "à calculer" : "aucune à calculer"}` : `${notes.medianesCalculees} calculées`}` +
        `${notes.medianesReportees ? `, ${notes.medianesReportees} reportées` : ""}`,
    );
  }
  const reportes = gagnants.filter((g) => !g.analyse).length - aAnalyser.length;
  if (reportes > 0 && !sansAnalyse) console.log(`    ${reportes} reporté(s) à l'exécution suivante (limite ${limiteAnalyses(source)})`);
}
if (ecartes.langue || ecartes.horsSujet.length) {
  console.log(`  écartés : ${ecartes.langue} messages dans une autre langue, ${ecartes.horsSujet.length} hors sujet`);
}

// Analyse gratuite d'une pub : il ne reste que Whisper, qui ne dépasse pas sa part.
const borner = (source, cout) => (payante || source.id === "tiktok_organique" ? cout : Math.min(cout, transcriptionMax));
let estimationSuite = estimationTri;
for (const { source, aAnalyser, notes } of parSource.values()) {
  estimationSuite += borner(source, aAnalyser.reduce((s, g) => s + estimerGagnant(source, g), 0));
  if (sansDepenseSelection && notes?.estimation) estimationSuite += notes.estimation;
}
if (!collecteConnue) {
  // Sans collecte, on ne connaît pas les volumes : on chiffre le pire cas.
  for (const source of aCollecter) {
    const t = config.tiktok.surperformance;
    const pire = { representante: { format: "video" } };
    estimationSuite += borner(source, limiteAnalyses(source) * estimerGagnant(source, pire));
    if (source.id === "tiktok_organique") {
      const p = config.couts.apifyTiktok.clockworks;
      estimationSuite += p.parRun + t.medianesMaxParExecution * t.videosMediane * p.parVideo;
    }
  }
  console.log("  volumes inconnus avant la collecte : estimation au pire cas");
}

console.log("\nCoûts");
console.log(`  collecte : ${usd(dryRun ? estimationCollecte : budget.lignes.apify)}${dryRun ? " (maximum)" : ""}`);
console.log(`  médianes, médias, commentaires, tri, analyses estimés : ${usd(estimationSuite)}`);
for (const t of ["pertinence", "analyse"]) console.log(`  modèle « ${t} » : ${reglageTache(t).modele} par ${reglageTache(t).canal}${estPayante(t) ? ", payant" : ", 0 $"}`);
console.log(`  transcription (Whisper, OpenRouter) : ${!videoActive || transcriptionMax === 0 ? "désactivée" : Number.isFinite(transcriptionMax) ? `${usd(transcriptionMax)} au plus` : "dans le plafond de l'exécution"}`);
const totalEstime = (dryRun ? estimationCollecte : budget.total()) + estimationSuite;
console.log(`  total estimé : ${usd(totalEstime)} / plafond ${usd(budget.plafond)}`);
if (totalEstime > budget.plafond) console.log("  → au-delà du plafond : l'exécution s'arrêtera proprement en l'atteignant");

if (dryRun || options["collecte-seule"]) {
  console.log(dryRun ? "\nDry run : rien n'a été payé." : "\nCollecte seule : relance sans option pour analyser (la collecte est reprise pendant 3 jours).");
  await quitter(0);
}

// ─── 4. Analyse ────────────────────────────────────────────────────────────────────────────

if (!sansAnalyse && reglageTache("analyse").canal === "api-anthropic" && !cles.anthropic) throw new Error("ANTHROPIC_API_KEY absent du .env (ou lance avec --sans-analyse)");

const archiveTiktok = join(DOSSIER, "archives", "tiktok", date);
const surApify = (url) => /api\.apify\.com/.test(url ?? "");

/** Médias d'une gagnante organique : vidéo mesurée et conservée, ou images du carrousel. */
async function preparerTiktok(g) {
  const pub = g.representante;
  if (pub.format === "carrousel") {
    const images = [];
    for (const [n, url] of pub.images.slice(0, 20).entries()) {
      const chemin = join(archiveTiktok, `${pub.id}_${String(n + 1).padStart(2, "0")}.jpg`);
      const image = await telechargerImage(url, { entetes: surApify(url) ? entetesApify : undefined, conserverVers: chemin }).catch(() => null);
      if (image) images.push({ ...image, chemin });
    }
    return { mesures: null, images, archive: images[0]?.chemin ?? null };
  }
  if (!pub.videoUrl || !videoActive) return { mesures: null, images: null, archive: null };
  const archive = join(archiveTiktok, `${pub.id}.mp4`);
  const mesures = await mesurerVideo({
    url: pub.videoUrl, racine: DOSSIER, id: pub.id, reglages: config.video,
    entetes: pub.mediaApify ? entetesApify : undefined,
    conserverVers: archive, chronologieImagesMax: config.tiktok.chronologieImagesMax, transcriptionMaxS: transcriptionMaxS(),
  });
  return { mesures, images: null, archive };
}

/** Un contenu dans une autre langue sort du rapport, et le tri s'en souvient pour la prochaine collecte. */
function ecarterLangue(g, langue) {
  historique.noterTri(g, { pertinent: g.tri?.pertinent ?? true, langue, critere: CRITERE_VERSION, date });
  g.horsLangue = langue;
}

let plafondAtteint = false;
let dureeAtteinte = false;
for (const { source, aAnalyser } of parSource.values()) {
  if (!aAnalyser.length) continue;
  await source.completer?.({ gagnants: aAnalyser, config, cles, budget, aujourdhui });
  console.log(`\nAnalyse de ${aAnalyser.length} gagnants (${source.libelle})`);
  const organique = source.id === "tiktok_organique";

  for (const [n, g] of aAnalyser.entries()) {
    const pub = g.representante;
    const prefixe = `  [${n + 1}/${aAnalyser.length}] ${pub.annonceur} (${g.pays}), ${pub.format}`;
    if (Date.now() > finAnalyses) {
      dureeAtteinte = true;
      g.erreur = "durée maximale atteinte, reporté";
      continue;
    }
    if (plafondAtteint || !budget.peut(estimerGagnant(source, g))) {
      plafondAtteint = true;
      g.erreur = "plafond de coût atteint, reporté";
      continue;
    }
    try {
      let mesures = null;
      let image = null;
      let images = null;
      if (organique) {
        ({ mesures, images, archive: g.archive } = await preparerTiktok(g));
      } else if (pub.format === "video" && pub.videoUrl && videoActive) {
        mesures = await mesurerVideo({ url: pub.videoUrl, racine: DOSSIER, id: pub.id, reglages: config.video, transcriptionMaxS: transcriptionMaxS() }).catch((erreur) => {
          console.log(`${prefixe} — vidéo : ${erreur.message} ; repli sur l'aperçu`);
          return null;
        });
      }
      budget.ajouter("groq", prixTranscription(mesures, config.couts));
      if (!mesures && !images?.length && pub.imageUrl) image = await telechargerImage(pub.imageUrl).catch(() => null);

      const { analyse, coutUsd: cout } = await analyserPub({
        pub, groupe: g, mesures, image, images,
        reglages: config.analyse, libelleSource: source.libelle, niche: veilleCompte.niche, angles: veilleCompte.angles,
      });
      budget.ajouter("claude", cout);
      g.analyse = analyse;
      if (mesures) {
        const { hook_images, plan_images, chrono_images, ...reste } = mesures;
        g.mesures = reste;
      }
      // La légende disait « français » (ou rien) mais le contenu parle une autre langue.
      if (organique && analyse.langue_contenu && analyse.langue_contenu !== config.langues[g.pays]) ecarterLangue(g, analyse.langue_contenu);
      historique.noterGagnant(g, { analyse, mesures: g.mesures, date });
      historique.sauver();
      vus = marquerAnalyses(vus, [g.representante.id], date);
      ecrireVus(vus);
      console.log(`${prefixe} → ${analyse.angle}${g.horsLangue ? ` (écartée : contenu en ${g.horsLangue})` : ""} (${usd(cout)})`);
    } catch (erreur) {
      // Une ligne suffit dans le rapport : le détail d'une erreur de validation tient sur vingt.
      g.erreur = erreur.message.split("\n")[0].slice(0, 200);
      console.log(`${prefixe} → échec : ${g.erreur}`);
    }
  }

  if (!organique) continue;
  // Organique : commentaires des gagnantes analysées, puis fiche de décomposition.
  const analysees = aAnalyser.filter((g) => g.analyse && !g.horsLangue);
  const coutParoles = analysees.length * coutParolesVideo;
  if (analysees.length && budget.peut(coutParoles + analysees.length * config.tiktok.commentairesParVideo * config.couts.apifyTiktok.commentaire)) {
    const parPost = await tiktok.commentaires({ gagnants: analysees, config, cles, budget }).catch((erreur) => {
      console.log(`  commentaires : échec (${erreur.message})`);
      return new Map();
    });
    for (const g of analysees) {
      const commentaires = parPost.get(g.representante.id) ?? [];
      try {
        const { paroles, rejetees, coutUsd: cout } = await extraireParoles({ commentaires, niche: veilleCompte.niche });
        couts.paroles += cout;
        budget.ajouter("claude", cout);
        g.paroles = paroles;
        const n = paroles.douleurs.length + paroles.abandons.length + paroles.questions.length;
        console.log(`  paroles ${g.annonceur} : ${commentaires.length} commentaires → ${n} citations${rejetees ? ` (${rejetees} rejetées, pas mot pour mot)` : ""}`);
      } catch (erreur) {
        console.log(`  paroles ${g.annonceur} : échec (${erreur.message.split("\n")[0]})`);
      }
    }
  }
  for (const g of analysees) {
    const dossierFiches = join(DOSSIER, "fiches", "tiktok");
    const planche = join(dossierFiches, `${g.representante.id}.jpg`);
    const imagesCarrousel = g.archive && g.representante.format === "carrousel"
      ? g.representante.images.slice(0, 20).map((_, n) => join(archiveTiktok, `${g.representante.id}_${String(n + 1).padStart(2, "0")}.jpg`))
      : null;
    const faite = await produirePlanche({
      racine: DOSSIER, reglages: config.video, sortie: planche, nombreImages: config.tiktok.plancheImages,
      video: g.archive && !imagesCarrousel ? g.archive : null, images: imagesCarrousel,
    }).then(() => planche).catch(() => null);
    g.fiche = ecrireFiche({ racine: DOSSIER, l: g, planche: faite, archive: g.archive });
    historique.noterGagnant(g, { date, extras: { paroles: g.paroles ?? null, fiche: g.fiche, archive: g.archive ?? null, surperformance: g.surperformance, metriques: g.metriques } });
  }
  historique.sauver();
}

// Pubs : langue dans laquelle elles s'adressent au spectateur, une fois par pub, analyses d'un passage précédent comprises.
const languesAttendues = Object.values(config.langues);
const langueALire = sansAnalyse ? [] : (parSource.get(metaAds.id)?.gagnants ?? []).filter((g) => g.analyse && !g.langueAdressee);
if (langueALire.length) {
  console.log(`\nLangue adressée de ${langueALire.length} pubs (${reglageTache("langue-adressee").modele})…`);
  const { langues, coutUsd } = await languesAdressees(langueALire, { attendues: languesAttendues });
  budget.ajouter("claude", coutUsd);
  langueALire.forEach((g, i) => {
    if (!langues[i]) return;
    g.langueAdressee = langues[i];
    historique.noterGagnant(g, { date, extras: { langueAdressee: langues[i] } });
  });
  historique.sauver();
}
for (const g of parSource.get(metaAds.id)?.gagnants ?? []) {
  const langue = langueEcartee(g.langueAdressee, languesAttendues);
  if (!langue) continue;
  ecarterLangue(g, langue);
  console.log(`  ${g.annonceur} (${g.pays}) écartée : s'adresse au spectateur en ${langue}`);
}

// Pubs : second tri sur le contenu entier (le premier ne lit que le texte d'accompagnement), puis angle des analyses faites
// sous une liste d'angles qui a changé.
const pubsGardees = sansAnalyse ? [] : (parSource.get(metaAds.id)?.gagnants ?? []).filter((g) => g.analyse && !g.horsLangue);
const aRelire = pubsGardees.filter((g) => !g.relecture);
if (aRelire.length) {
  console.log(`\nSecond tri de ${aRelire.length} pubs sur leur contenu (${reglageTache("pertinence-complete").modele})…`);
  const { avis, coutUsd } = await trierComplet({ gagnants: aRelire, consigne: consigneComplete(veilleCompte.pertinence) });
  budget.ajouter("claude", coutUsd);
  aRelire.forEach((g, i) => {
    if (!avis[i]) return;
    g.relecture = { ...avis[i], critere: veilleCompte.pertinence.contenu.version };
    historique.noterGagnant(g, { date, extras: { relecture: g.relecture } });
  });
}
for (const g of pubsGardees.filter((g) => g.relecture && !g.relecture.pertinent)) {
  g.horsSujet = g.relecture.motif ?? "hors sujet";
  ecartes.horsSujet.push(g);
  console.log(`  ${g.annonceur} (${g.pays}) écartée : ${g.relecture.motif}`);
}
// Un seul classeur pour toutes les pubs gardées, analysées aujourd'hui ou non : une autre version de la liste les relit toutes.
const versionAngles = veilleCompte.angles_version;
const aReclasser = pubsGardees.filter((g) => !g.horsSujet && (g.anglesVersion !== versionAngles || !(g.analyse.angle in veilleCompte.angles)));
if (aReclasser.length) {
  console.log(`\nAngle de ${aReclasser.length} pubs, liste version ${versionAngles} (${reglageTache("angles").modele})…`);
  const { angles, coutUsd } = await classerAngles(aReclasser, veilleCompte.angles);
  budget.ajouter("claude", coutUsd);
  aReclasser.forEach((g, i) => {
    if (!angles[i]) return;
    g.analyse = { ...g.analyse, ...angles[i] };
    historique.noterGagnant(g, { analyse: g.analyse, date, extras: { anglesVersion: versionAngles } });
  });
}
historique.sauver();
if (dureeAtteinte) console.log("  durée maximale atteinte : les analyses restantes passeront à la prochaine exécution");
if (plafondAtteint) {
  console.log(`  plafond de ${usd(budget.plafond)} atteint : arrêt propre, les restants passeront à la prochaine exécution`);
}

// ─── 5. Rapport ────────────────────────────────────────────────────────────────────────────

const sections = [];
for (const source of actives) {
  const ps = parSource.get(source.id);
  if (!ps) {
    const instantane = historique.lireGagnants(source.id);
    sections.push({ source, lignes: instantane?.lignes ?? [], reprise: true, reprisDu: instantane?.date ?? null, notes: null });
    continue;
  }
  let lignes = ps.gagnants.filter((g) => !g.horsLangue && !g.horsSujet);
  for (const g of ps.gagnants.filter((g) => g.horsLangue)) { ecartes.langue++; ecartes.languesVues.add(g.horsLangue); }
  if (source.id === "meta_ads") {
    lignes = classer(fusionnerParEmpreinte(lignes), config.selection);
    const marques = marquesDesPages(retenus.filter((c) => c.source === source.id));
    for (const g of lignes) g.marque = marques.get(g.pageId) ?? g.annonceur;
  }
  for (const g of lignes) {
    if (!g.analyse && !g.erreur) {
      g.erreur = sansAnalyse ? "pas analysé à cette exécution (--sans-analyse)" : `reporté (limite de ${limiteAnalyses(source)} analyses par exécution)`;
    }
    historique.noterGagnant(g, { analyse: g.analyse, mesures: g.mesures, date });
  }
  historique.sauverGagnants(source.id, date, lignes);
  historique.noterCollecte(source.id, date);
  sections.push({ source, lignes, reprisDu: null, notes: ps.notes });
}
for (const p of plans) historique.noterVues(cleVues(p), p.recherches.flatMap((r) => (r.contenus ?? []).map((c) => c.id)));
const dernierRapport = historique.rapportPrecedent(date);
historique.noterRapport(date);
historique.sauver();
motsCles.sauver();

const mois = journaliser();
const { cheminMd, cheminCsv } = ecrireRapport({
  racine: DOSSIER,
  date,
  sections,
  contexte: {
    reglages: config.rapport,
    angles: veilleCompte.angles,
    contenus: retenus.length,
    groupes: groupes.length,
    selection: config.selection,
    tiktok: config.tiktok,
    couts: { execution: { ...budget.lignes }, tri: couts.tri, paroles: couts.paroles, mois },
    collectes: plans.map((p) => ({
      pays: p.libelle,
      lancees: p.lancees,
      enCache: p.enCache,
      payees: p.res.payees,
      cout: p.res.cout,
      uniques: new Set(p.recherches.flatMap((r) => (r.contenus ?? []).map((c) => c.id))).size,
      gardees: retenus.filter((c) => c.source === p.source.id && c.pays === p.pays).length,
      secours: p.secours,
    })),
    dernierRapport,
    ecartes: { ...ecartes, languesVues: [...ecartes.languesVues].join(", ") },
    exploration,
    tests: lireMesTests(DOSSIER, veilleCompte.angles),
  },
});

console.log(`\nCoût réel : Apify ${usd(budget.lignes.apify)}, Claude ${usd(budget.lignes.claude)} (dont tri ${usd(couts.tri)}, commentaires ${usd(couts.paroles)}), Groq ${usd(budget.lignes.groq)} — total ${usd(budget.total())}`);
console.log(`Cumul du mois : ${usd(mois.total)} sur ${mois.executions} exécution(s)`);
console.log(`Rapport : ${cheminMd}`);
console.log(`CSV : ${cheminCsv}`);
