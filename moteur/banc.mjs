// moteur/banc.mjs
// Banc coût/qualité (Phase 0). Point d'entrée. Par défaut --dry-run (aucun appel payant) ;
// --emettre pour dépenser. Commandes : « etat » (défaut), « collecte ». Les tâches modèles
// T1–T4 arrivent aux commits suivants. Voir archive/2026-10/moteur-docs/phase-0-benchmark.md.
// --projet <nom> (« kairn » par défaut) : config, données et rapports de comptes/<nom>/banc/ (moteur/lib/projet.mjs).

import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { lireConfig, chargerCles } from "./lib/config-projet.mjs";
import { nomProjet, resoudreProjet, sansOptionProjet } from "./lib/projet.mjs";
import { lireConfig as lireConfigVeille } from "./lib/config-veille.mjs";
import { creerBudget, lireCumuls, journaliserCouts, usd } from "./lib/budget-projet.mjs";
import { creerDisjoncteur, ErreurDisjoncteur } from "./lib/disjoncteur.mjs";
import { planifierCollecte, estimerTotal, executerCollecte } from "./lib/collecte-jeu.mjs";
import { planifierFiltre, estimerFiltreApify, executerFiltre, proposerCreateur2, assemblerDataset, collecterMediasPilote, chargerPiloteCompte, executerNiveau1, chargerNiveau1, tousLesContenus, idsContrastes, executerNiveau2, executerNiveau3, executerNiveau4 } from "./lib/pilote.mjs";
import { enNicheN1 } from "./lib/arret-a.mjs";
import { composerJeu, chargerCollectes } from "./lib/jeu.mjs";
import { telechargerMedias, chargerContenusParId } from "./lib/media.mjs";
import { analyser } from "./lib/extraction.mjs";
import { tiktok } from "./lib/sources/tiktok.mjs";
import { planAsec, contenusParTache } from "./lib/emission.mjs";
import { appelerTache, estPayante, reglageTache } from "./lib/modeles.mjs";
import { construireMessages, decouperVideo } from "./lib/entrees.mjs";
import { schemaT2, promptT2 } from "./lib/taches.mjs";
import { emettreTache, transcrire, framesT3 } from "./lib/runner.mjs";
import { creerCache } from "./lib/cache.mjs";
import { cheminsCompte } from "./lib/chemins.mjs";
import { lireVeilleCompte, sansExclus } from "./lib/veille-compte.mjs";
import { scoreOr, coutParColonne, genererJugement, rendreT1, rendreT3 } from "./lib/arretb.mjs";
import { ecrireRapportArretA, estimerReste } from "./lib/arret-a.mjs";
import { executerGrillePasse1, formaterGrille, digestPourGrille } from "./lib/grille.mjs";
import { executerPasse2, digestPasse2 } from "./lib/passe2.mjs";
import { ecrireRapportC } from "./lib/rapport-c.mjs";
import { executerSynthese } from "./lib/synthese.mjs";
import { executerCollecteCandidats, extraireCandidats, filtrerCandidatsCollectes, selectionnerEquilibre } from "./lib/pilote.mjs";
import { clesApify, creditApify, creerGestionnaireCles } from "./lib/apify-cles.mjs";

const racine = dirname(fileURLToPath(import.meta.url));
const veilleRacine = racine;
// Projet visé : tout ce qui est propre à la niche vit sous comptes/<nom>/banc/ ; les clés restent partagées.
const projet = resoudreProjet(nomProjet(process.argv.slice(2)));
const dataDir = projet.dataDir;
const livrablesDir = projet.livrablesDir; // jeu figé, grille or, commentaires du jeu (suivis par git)
const DONNEES = relative(veilleRacine, dataDir).replace(/\\/g, "/"); // pour les messages

const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** Charge le jeu figé et enrichit chaque entrée du compte de commentaires (depuis la collecte),
 * nécessaire à la sélection T4 (les entrées de jeu-banc.json ne portent pas cette métrique). */
function chargerJeu() {
  const jeuFige = JSON.parse(readFileSync(join(livrablesDir, "jeu-banc.json"), "utf8")).jeu;
  const parId = chargerContenusParId(dataDir);
  for (const e of jeuFige) e.commentaires = parId.get(e.id)?.metriques?.commentaires ?? 0;
  return jeuFige;
}

function analyserArgs(argv) {
  const commande = argv.find((a) => !a.startsWith("--")) ?? "etat";
  const emettre = argv.includes("--emettre");
  return { commande, emettre, dryRun: !emettre };
}

function etat({ config, cles, dryRun }) {
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  const budget = creerBudget(config.plafonds, cumuls);
  console.log(
    [
      `Banc — projet « ${projet.nom} », niche « ${config.niche.nom} » (${config.niche.pays}/${config.niche.langue})`,
      `Mode : ${dryRun ? "dry-run (aucun appel payant)" : "émission (appels payants autorisés)"}`,
      `Plafonds : ${usd(config.plafonds.usdParExecution)}/exécution, ` +
        `${usd(config.plafonds.usdParJour)}/jour, ${usd(config.plafonds.plafondBancUsd)} pour la phase.`,
      `Déjà dépensé : ${usd(cumuls.jour)} aujourd'hui, ${usd(cumuls.banc)} sur la phase ` +
        `(${cumuls.executions} exécution(s)).`,
      `Reste disponible : ${usd(budget.reste())}.`,
      `Clé modèle (OpenRouter) : ${cles.openrouter ? "présente" : "absente — ok en dry-run, requise pour les tâches modèles"}.`,
      `Comptes suivis : ${config.comptes.length}.`,
    ].join("\n"),
  );
  console.log("\nSocle en place. Tâches T1–T4 non branchées (commits suivants).");
}

async function collecte({ config, cles, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const prixTiktok = veille.couts.apifyTiktok;
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  // Cap de l'étape collecte à config.collecte.plafondApifyUsd (0,50 $), tout en respectant les
  // plafonds jour/phase du banc.
  const budget = creerBudget(
    {
      plafondBancUsd: config.plafonds.plafondBancUsd,
      usdParExecution: config.collecte.plafondApifyUsd,
      usdParJour: config.plafonds.usdParJour,
    },
    cumuls,
  );
  const disjoncteur = creerDisjoncteur(config.disjoncteur);

  const plan = planifierCollecte(config, prixTiktok);
  console.log(`Collecte du jeu — plafond Apify ${usd(config.collecte.plafondApifyUsd)}, reste ${usd(budget.reste())}.`);
  console.log("Plan (ordre de priorité) :");
  for (const a of plan) console.log(`  - ${a.id} : ~${usd(a.estimation)}${a.type === "profil" ? ` (${a.n} contenus)` : ` (${a.n} URL)`}`);
  console.log(`  Total estimé : ~${usd(estimerTotal(plan))}\n`);

  if (dryRun) {
    console.log("Dry-run : rien n'est appelé ni dépensé. Ajoute --emettre pour lancer la collecte.");
    return;
  }
  if (!cles.apify) {
    console.error("APIFY_TOKEN absent de .env (racine du studio) : collecte impossible. Arrêt.");
    process.exitCode = 1;
    return;
  }

  const { journal, coutApify } = await executerCollecte({
    dataDir,
    config,
    prixTiktok,
    cles,
    budget,
    disjoncteur,
    aujourdhui: new Date(),
    dryRun: false,
  });
  console.log("Résultat :");
  for (const e of journal) {
    if (e.saute) console.log(`  - ${e.id} : SAUTÉ (${e.raison})`);
    else console.log(`  - ${e.id} : ${e.contenus} contenus, ${usd(e.cout)}${e.coutEstime ? " (estimé, usageTotalUsd en retard)" : ""} (${e.statut})`);
  }
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nCoût réel Apify : ${usd(coutApify)} (plafond ${usd(config.collecte.plafondApifyUsd)}). Journalisé dans couts.json.`);
  if (coutApify > config.collecte.plafondApifyUsd + 1e-9) {
    console.error("DÉPASSEMENT du plafond de collecte : à signaler à Romain.");
    process.exitCode = 1;
  }
}

/**
 * Filtre de pertinence des comptes (fiche §4.2, Phase 1) : créateur 1 + candidats créateur 2.
 * Collecte des métadonnées, classement Luna, profil, deuxième regard si besoin, sauvegarde des
 * profils, puis proposition du créateur 2. Cap Apify propre au filtre (pilote.plafondApifyFiltreUsd).
 */
async function filtre({ config, cles, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const prixTiktok = veille.couts.apifyTiktok;
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  const budget = creerBudget(
    {
      plafondBancUsd: config.plafonds.plafondBancUsd,
      usdParExecution: config.pilote.plafondApifyFiltreUsd,
      usdParJour: config.plafonds.usdParJour,
    },
    cumuls,
  );
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const plan = planifierFiltre(config, prixTiktok);

  console.log(`Filtre de pertinence (§4.2) — cap Apify ${usd(config.pilote.plafondApifyFiltreUsd)}, reste ${usd(budget.reste())}.`);
  console.log(`Comptes à filtrer (${plan.length}) : créateur 1 = ${config.pilote.createur1}, candidats créateur 2 = ${config.pilote.candidatsCreateur2.join(", ")}`);
  for (const a of plan) console.log(`  - ${a.compte} : ~${usd(a.estimationApify)} (${a.n} métadonnées)${a.estCreateur1 ? " [créateur 1]" : ""}`);
  console.log(`  Total Apify estimé : ~${usd(estimerFiltreApify(plan))} (+ Luna ~${usd(plan.length * 0.002)}, deuxième regard qwen-vl seulement si > 30 % d'indéterminés)\n`);

  if (dryRun) {
    console.log("Dry-run : rien n'est appelé ni dépensé. Ajoute --emettre pour lancer le filtre.");
    return;
  }
  if (!cles.apify) {
    console.error("APIFY_TOKEN absent : filtre impossible. Arrêt.");
    process.exitCode = 1;
    return;
  }
  if (!cles.openrouter) {
    console.error("MOTEUR_OPENROUTER_API_KEY absente : classement impossible. Arrêt.");
    process.exitCode = 1;
    return;
  }

  const { profils, journal } = await executerFiltre({
    dataDir, config, prixTiktok, cles, budget, disjoncteur, aujourdhui: new Date(), dryRun: false,
  });
  console.log("Résultat par compte :");
  for (const e of journal) {
    if (e.saute) { console.log(`  - ${e.compte} : SAUTÉ (${e.raison})`); continue; }
    const dr = e.deuxiemeRegard ? `, 2e regard : ${e.deuxiemeRegard}` : "";
    console.log(`  - ${e.compte} : ${e.nContenus} contenus, dans la niche ${(e.partDansNiche * 100).toFixed(0)} % → ${e.decision.toUpperCase()} (Apify ${usd(e.coutApify)}, modèles ${usd(e.coutModeles)}${dr})`);
  }
  const prop = proposerCreateur2(profils, config.pilote.createur1);
  console.log(`\nCréateur 2 proposé : ${prop.propose ?? "AUCUN"} — ${prop.raison}`);

  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nCoût réel : Apify ${usd(budget.lignes.apify)}, modèles ${usd(budget.lignes.modeles)}. Profils dans ${DONNEES}/comptes/. Journalisé.`);
}

/**
 * Collecte du pilote (Phase 1) : assemble le jeu des créateurs retenus depuis les runs déjà payés
 * par le filtre (relecture gratuite), puis télécharge les médias (vidéos + images) dans l'ordre de
 * priorité, en reportant les derniers si le quota manque (fiche §9).
 */
async function collectePilote({ config, cles, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  if (!cles.apify) {
    console.error("APIFY_TOKEN absent : collecte impossible. Arrêt.");
    process.exitCode = 1;
    return;
  }
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  console.log(`Collecte pilote — créateurs retenus : ${config.pilote.createurs.join(", ")}`);
  const resume = await assemblerDataset({ dataDir, config, cles, aujourdhui: new Date() });
  for (const r of resume) {
    if (r.absent) { console.log(`  - ${r.compte} : ABSENT (ni comptes/ ni candidats-collecte/)`); continue; }
    console.log(`  - ${r.compte} : ${r.contenus} contenus (${r.videos} vidéos, ${r.carrousels} carrousels, ${r.epingles} épinglés)`);
  }
  const nVideos = resume.reduce((s, r) => s + r.videos, 0);
  const tPrix = veille.couts.apifyTiktok;
  const apidojoInactif = config.apify?.apidojoActif === false;
  const prixVideoEst = apidojoInactif ? tPrix.clockworks.parVideo + tPrix.telechargement : tPrix.apidojo.parVideo;
  const estMedias = nVideos * prixVideoEst + resume.length * 0.05;
  const cheminVideo = apidojoInactif ? "clockworks (apidojo inactif)" : "apidojo puis clockworks en secours";

  if (dryRun) {
    console.log(`\nDry-run : dataset assemblé (relecture gratuite des runs du filtre). Médias estimés ~${usd(estMedias)} via ${cheminVideo}. --emettre pour télécharger.`);
    return;
  }
  console.log(`\nTéléchargement des médias (reste ${usd(budget.reste())})…`);
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  // Médias via le gestionnaire multi-clés (ordreCles) : apidojo ne rend l'URL vidéo que sur un compte
  // Apify dont le tier gratuit l'inclut encore (clé 5), pas sur une clé déjà usée (clé 3, incident 30/09).
  const gestionnaire = creerGestionnaireCles(clesApify(process.env, config.apify.ordreCles));
  let journal = [];
  try {
    journal = await collecterMediasPilote({ dataDir, config, veilleConfig: veille, cles, budget, disjoncteur, gestionnaire });
  } catch (e) {
    if (!(e instanceof ErreurDisjoncteur)) throw e;
    journaliserCouts(dataDir, { date, lignes: budget.lignes });
    console.error(`\n⚠️ ${e.message}`);
    console.error(`Médias partiellement collectés (Apify ${usd(budget.lignes.apify)}, journalisé). Le secours a fait déraper : vérifie apidojo (0 résolu → clockworks ~17× plus cher) avant de relancer.`);
    process.exitCode = 1;
    return;
  }
  for (const j of journal) {
    if (j.reporte) console.log(`  - ${j.compte} : REPORTÉ (${j.raison})`);
    else console.log(`  - ${j.compte} : ${j.videosOk} vidéos (${j.apidojo} apidojo, ${j.secours} secours, ${j.videosEchec} échec), ${j.carrouselsOk} carrousels, ${j.images} images`);
  }
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nCoût Apify médias : ${usd(budget.lignes.apify)}. Journalisé.`);
}

/**
 * Niveau 1 (fiche §5) : T1 (Luna) sur tous les contenus des créateurs retenus. Transcrit d'abord
 * chaque vidéo (Groq, en cache), puis juge hook/sujet/structure + dans_niche/sous_niche.
 */
async function niveau1({ config, cles, dryRun }) {
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  let total = 0;
  for (const compte of config.pilote.createurs) {
    try {
      total += chargerPiloteCompte(dataDir, compte).contenus.length;
    } catch {
      console.log(`  (dataset absent pour ${compte} — lance d'abord collecte-pilote)`);
    }
  }
  console.log(`Niveau 1 (Luna) — ${total} contenus sur ${config.pilote.createurs.length} créateurs. Reste ${usd(budget.reste())}.`);
  if (dryRun) {
    console.log(`Dry-run : estimé ~${usd(total * 0.0015)} (Luna) + transcription Groq ~${usd(0.1)}. --emettre pour lancer.`);
    return;
  }
  if (!cles.openrouter) {
    console.error("MOTEUR_OPENROUTER_API_KEY absente : Niveau 1 impossible. Arrêt.");
    process.exitCode = 1;
    return;
  }
  const { journal } = await executerNiveau1({ dataDir, config, cles, budget, racineVideo: veilleRacine });
  const parStatut = {};
  for (const e of journal) parStatut[e.statut ?? (e.absent ? "absent" : "?")] = (parStatut[e.statut ?? "absent"] ?? 0) + 1;
  console.log("Statuts :", JSON.stringify(parStatut));
  const dansNiche = { oui: 0, non: 0, partiel: 0 };
  for (const e of journal) if (e.dans_niche) dansNiche[e.dans_niche]++;
  console.log(`dans_niche : oui ${dansNiche.oui}, partiel ${dansNiche.partiel}, non ${dansNiche.non}.`);
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nCoût réel : modèles ${usd(budget.lignes.modeles)}, Groq ${usd(budget.lignes.groq)}. Sorties dans ${DONNEES}/sorties/niveau1/. Journalisé.`);
}

/**
 * Arrêt A (fiche §10) : écrit comptes/<nom>/banc/rapports/arret-a-pilote.md (profils, collecte, niche/hors niche après
 * Niveau 1, contrastés, écart pré-filtre/Niveau 1) et affiche le dry-run chiffré du reste + le point
 * budget Apify. Gratuit : ne fait que lire les données déjà produites.
 */
const compteStatuts = (journal) => {
  const s = {};
  for (const e of journal) s[e.statut] = (s[e.statut] ?? 0) + 1;
  return JSON.stringify(s);
};

/** Niveau 2 (fiche §5) : qwen-vl (images séparées) sur les contenus dans la niche. */
async function niveau2({ config, cles, dryRun }) {
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const niveau1 = chargerNiveau1(dataDir);
  const inNiche = tousLesContenus(dataDir, config).filter((c) => enNicheN1(niveau1[c.id])).length;
  console.log(`Niveau 2 (qwen-vl) — ${inNiche} contenus dans la niche. Reste ${usd(budget.reste())}.`);
  if (dryRun) { console.log(`Dry-run : ~${usd(inNiche * 0.001)}. --emettre pour lancer.`); return; }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const { journal, secours, nRates } = await executerNiveau2({ dataDir, config, cles, budget, disjoncteur, racineVideo: veilleRacine });
  console.log("Statuts qwen-vl :", compteStatuts(journal));
  if (nRates) console.log(`Secours gemini-flash sur ${nRates} ratés :`, compteStatuts(secours));
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`Coût modèles : ${usd(budget.lignes.modeles)}. Journalisé.`);
}

/** Niveau 3 (fiche §5) : qwen-omni (vidéo native) sur les contrastés + réinjection verbatim Groq. */
async function niveau3({ config, cles, dryRun }) {
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const contrastes = idsContrastes(dataDir, config, chargerNiveau1(dataDir));
  console.log(`Niveau 3 (qwen-omni) — ${contrastes.size} contrastés. Reste ${usd(budget.reste())}.`);
  if (dryRun) { console.log(`Dry-run : ~${usd(contrastes.size * 0.01)}. --emettre pour lancer.`); return; }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const { journal, reinjectes } = await executerNiveau3({ dataDir, config, cles, budget, disjoncteur, racineVideo: veilleRacine });
  console.log("Statuts :", compteStatuts(journal), `| ${reinjectes} chronologies enrichies du verbatim Groq`);
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`Coût modèles : ${usd(budget.lignes.modeles)}. Journalisé.`);
}

/** Niveau 4 (fiche §5) : commentaires (scrapeforge) puis gemini-flash, sur les contrastés. */
async function niveau4({ config, cles, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const contrastes = idsContrastes(dataDir, config, chargerNiveau1(dataDir));
  // Reprenable par post : ne resteront à payer que les contrastés sans fichier de cache ET absents
  // (ou vides) de l'ancien commentaires-pilote.json, qui réamorce le cache au run réel (26 déjà payés).
  const ancienChemin = join(dataDir, "commentaires-pilote.json");
  const ancien = existsSync(ancienChemin) ? JSON.parse(readFileSync(ancienChemin, "utf8")) : {};
  const acquis = (id) => existsSync(join(dataDir, "commentaires", `${id}.json`)) || (ancien[id]?.commentaires?.length ?? 0) > 0;
  const dejaCache = [...contrastes].filter(acquis).length;
  const aCollecter = contrastes.size - dejaCache;
  const nComs = aCollecter * veille.tiktok.commentairesParVideo;
  const taille = config.pilote.commentaires?.tailleTranche ?? 15;
  console.log(`Niveau 4 (gemini-flash) — ${contrastes.size} contrastés, ${dejaCache} déjà en cache, ${aCollecter} à collecter (~${nComs} commentaires, tranches de ${taille}). Reste ${usd(budget.reste())}.`);
  if (dryRun) { console.log(`Dry-run : commentaires ~${usd(nComs * veille.couts.apifyTiktok.commentaire)} + modèles ~${usd(aCollecter * 0.002)}. --emettre.`); return; }
  if (!cles.openrouter || !cles.apify) { console.error("Clé OpenRouter ou Apify absente. Arrêt."); process.exitCode = 1; return; }
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  // Commentaires Apify via le gestionnaire multi-clés (ordreCles, clé 5 en tête) : même logique que
  // les vidéos, pour ne pas dépendre de la seule APIFY_TOKEN de base souvent déjà à sec.
  const gestionnaire = creerGestionnaireCles(clesApify(process.env, config.apify.ordreCles));
  const { journal, totalComs, nAvecComs, nContrastes } = await executerNiveau4({ dataDir, config, veilleConfig: veille, cles, budget, disjoncteur, racineVideo: veilleRacine, gestionnaire });
  console.log(`${totalComs} commentaires sur ${nAvecComs}/${nContrastes} posts. Statuts T4 (classement gemini-flash) :`, compteStatuts(journal));
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`Coût : Apify ${usd(budget.lignes.apify)}, modèles ${usd(budget.lignes.modeles)}. Journalisé.`);
}

/** Grille passe 1 (fiche §6, Arrêt B) : construit la grille (Sonnet 5.5) → comptes/<nom>/banc/rapports/grille-<version>.md. */
async function grille({ config, cles, dryRun }) {
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const { nContenus } = digestPourGrille(dataDir, config);
  console.log(`Grille passe 1 (${config.pilote.grille.modele}) — ${nContenus} contenus dans la niche. Reste ${usd(budget.reste())}.`);
  if (dryRun) { console.log("Dry-run : ~0,50 à 1,50 $ (un appel Sonnet 5.5). --emettre pour lancer."); return; }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  const res = await executerGrillePasse1({ dataDir, config, cle: cles.openrouter, budget });
  const md = formaterGrille(res, config);
  const version = config.pilote.grille?.version ?? "v1";
  mkdirSync(projet.rapportsDir, { recursive: true });
  const chemin = join(projet.rapportsDir, `grille-${version}.md`);
  writeFileSync(chemin, md);
  for (const axe of ["hook", "sujet", "structure", "format"]) console.log(`  ${axe} : ${res.grille[axe]?.length ?? 0} catégories`);
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nGrille écrite : ${chemin}. Coût ${usd(res.coutUsd)}. Journalisé.`);
}

/** Passe 2 (fiche §6) : classement des contenus dans la grille v2 (Luna + gemini-flash + arbitrage Sonnet). */
async function passe2({ config, cles, dryRun }) {
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const n = digestPasse2(dataDir, config).length;
  const mono = config.pilote.passe2?.monoModele ?? false;
  const limiteMs = (config.pilote.passe2?.limiteMinutes ?? 0) * 60_000;
  const libelle = mono ? "gemini-flash seul" : "Luna + gemini-flash, arbitrage Sonnet 5.5";
  console.log(`Passe 2 (${libelle}) — ${n} contenus dans la niche (14 créateurs). Reste ${usd(budget.reste())}.`);
  if (dryRun) {
    const est = mono ? n * 0.0015 : n * 2 * 0.0015 + n * 0.3 * 0.01;
    console.log(`Dry-run : ~${usd(est)}${limiteMs ? ` (limite ${config.pilote.passe2.limiteMinutes} min, reprise via cache)` : ""}. --emettre.`);
    return;
  }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  const res = await executerPasse2({ dataDir, config, cles, budget, monoModele: mono, limiteMs });
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  if (mono) {
    console.log(`Classé ${res.classes}/${res.nContenus} contenus (gemini-flash).${res.stoppe ? ` ARRÊT PROPRE (limite ou budget) — ${res.restants} restants, repris via le cache.` : " Terminé."}`);
  } else {
    console.log(`Classé ${res.nContenus} contenus ; ${res.desaccords} désaccords (arbitrés Sonnet).`);
    for (const ch of ["hook", "sujet", "structure", "format", "public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"]) {
      const a = res.accord[ch];
      const ref = a.desaccords ? ` | sur désaccords : Luna ${a.lunaVsSonnet}/${a.desaccords}, gemini ${a.geminiVsSonnet}/${a.desaccords}` : "";
      console.log(`  ${ch.padEnd(16)} : ${(a.accordLunaGemini * 100).toFixed(0)} %${ref}`);
    }
  }
  console.log(`\nCoût modèles : ${usd(budget.lignes.modeles)}. Sorties dans sorties/passe2.json. Journalisé.`);
}

/** Arrêt C (fiche §10) : écrit comptes/<nom>/banc/rapports/rapport-grosse-passe.md (classement, lifts, 30 vs 50, coût, projection). */
/**
 * Collecte des métadonnées des comptes candidats (donnees/banc/<nom>/candidats.json) pour le filtre §4.2,
 * en multi-clés (ordre config.apify.ordreCles), avec bascule sur quota épuisé. Crédit de chaque clé
 * affiché au dry-run. Coût journalisé par clé dans couts.json.
 */
/**
 * Recherches ciblées TikTok FR (sous-niches peu couvertes : autoformation, culture générale, +
 * renfort langues) pour découvrir des créateurs candidats. Multi-clés. Les nouveaux candidats
 * francophones (≥ 20 contenus, ≤ 90 j) sont ajoutés à candidats.json (collecte ensuite via collecte-candidats).
 */
async function chercherCandidats({ config, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const prix = veille.couts.apifyTiktok.clockworks;
  const cles = clesApify(process.env, config.apify.ordreCles);
  // Lot 3 — recherches PRÉCISES (mémoire + lecture-apprendre), phrases ancrées à l'étude/l'apprentissage
  // plutôt que mots-clés isolés (lot 2 trop bruité) ; termes neufs, non déjà cherchés au lot 2.
  const HASH = {};
  const MOTS = { "mémoriser ses cours": "memoire", "apprendre ses cours par coeur": "memoire", "lire et retenir": "lecture" };
  const termes = [...Object.keys(HASH).map((v) => ({ type: "hashtag", valeur: v })), ...Object.keys(MOTS).map((v) => ({ type: "motcle", valeur: v }))];
  const sousNicheParTerme = { ...HASH, ...MOTS };
  const nombre = 25;

  console.log(`Recherches ciblées — ${termes.length} recherches × ${nombre} contenus (~${usd(termes.length * (nombre * prix.parVideo + prix.parRun))}).`);
  for (const k of cles) { const cr = await creditApify(k.token); console.log(`  ${k.nom} : reste ${cr?.reste != null ? usd(cr.reste) : "?"}`); }
  if (dryRun) { console.log("\nDry-run : rien collecté. --emettre pour lancer."); return; }
  if (!cles.length) { console.error("Aucune clé Apify. Arrêt."); process.exitCode = 1; return; }

  const gestionnaire = creerGestionnaireCles(cles);
  const { contenus, journal } = await tiktok.rechercher({ termes, pays: config.niche.pays, nombre, gestionnaire, aujourdhui: new Date() });
  console.log("\nRecherches :");
  for (const j of journal) {
    if (j.erreur) { console.log(`  - ${j.terme} : ERREUR ${j.erreur}`); continue; }
    const cout = j.contenus * prix.parVideo + prix.parRun;
    if (j.cle) gestionnaire.ajouterDepense(j.cle, cout);
    console.log(`  - ${j.terme} : ${j.contenus} contenus [${j.cle}]`);
  }

  const chemin = join(dataDir, "candidats.json");
  const actuel = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : { candidats: [] };
  const existants = new Set([...config.pilote.createurs, config.pilote.createur1, ...config.pilote.candidatsCreateur2, ...actuel.candidats.map((c) => c.compte)]);
  const nouveaux = extraireCandidats(contenus, { existants, sousNicheParTerme });
  console.log(`\nNouveaux candidats francophones (≥ 20 contenus, ≤ 90 j) : ${nouveaux.length}`);
  for (const c of nouveaux) console.log(`  ${c.compte.padEnd(24)} | ${c.sousNiche.padEnd(13)} | ${c.videosCompte} contenus, ${c.recence}j, FR ${c.scoreFr ?? "?"}, ${c.apparitions} appar`);
  actuel.candidats.push(...nouveaux);
  writeFileSync(chemin, JSON.stringify(actuel, null, 1));

  const parCle = gestionnaire.depenseParCle();
  const total = Object.values(parCle).reduce((s, v) => s + v, 0);
  journaliserCouts(dataDir, { date: aujourdhui(), lignes: { apify: total, groq: 0, modeles: 0 }, extra: { apifyParCle: parCle }, fichier: "couts-candidats.json" });
  console.log(`\n+${nouveaux.length} candidats → candidats.json (total ${actuel.candidats.length}). Coût Apify ${usd(total)} — par clé ${JSON.stringify(Object.fromEntries(Object.entries(parCle).map(([k, v]) => [k, Number(v.toFixed(3))])))}. Journalisé.`);
  console.log("Lance ensuite : node banc.mjs collecte-candidats --emettre (collecte les nouveaux, idempotent).");
}

/**
 * Filtre §4.2 des candidats déjà collectés (langue ≥ 70 % FR + part dans la niche 60/30), puis
 * sélection équilibrée de ~20 comptes retenus entre sous-niches. N'utilise que des modèles (Luna),
 * pas d'Apify (métadonnées déjà en cache). Écrit donnees/banc/<nom>/roster-grosse-passe.json.
 */
async function filtreCandidats({ config, cles, dryRun }) {
  const dossier = join(dataDir, "candidats-collecte");
  const nb = existsSync(dossier) ? readdirSync(dossier).filter((x) => x.endsWith(".json")).length : 0;
  const date = aujourdhui();
  // Ledger séparé du pilote : la découverte/grosse passe ne compte pas contre le plafond du pilote.
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date, "couts-candidats.json"));
  console.log(`Filtre candidats — ${nb} comptes collectés. Reste ${usd(budget.reste())}.`);
  if (dryRun) { console.log(`Dry-run : ~${usd(nb * 0.002)} (Luna, langue d'abord — gratuit — puis classement). --emettre.`); return; }
  if (!cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }

  const profils = await filtrerCandidatsCollectes({ dataDir, config, cles, budget });
  const stat = {};
  for (const p of profils) stat[p.decision] = (stat[p.decision] ?? 0) + 1;
  console.log("Décisions :", JSON.stringify(stat));
  console.log("\nRetenus (≥ 60 % niche, ≥ 70 % FR) par sous-niche :");
  for (const p of profils.filter((x) => x.decision === "retenu").sort((a, b) => (b.partDansNiche ?? 0) - (a.partDansNiche ?? 0))) {
    console.log(`  ${p.compte.padEnd(22)} | ${(p.sousNicheDominante ?? "?").padEnd(13)} | niche ${((p.partDansNiche ?? 0) * 100).toFixed(0)}% | FR ${p.partFrancais ?? "?"}`);
  }
  const roster = selectionnerEquilibre(profils, 20);
  const parSn = {};
  for (const p of roster) parSn[p.sousNicheDominante ?? "?"] = (parSn[p.sousNicheDominante ?? "?"] ?? 0) + 1;
  writeFileSync(join(dataDir, "roster-grosse-passe.json"), JSON.stringify({ date, cible: 20, pilote: config.pilote.createurs, retenus: roster.map((p) => ({ compte: p.compte, sousNiche: p.sousNicheDominante, partDansNiche: p.partDansNiche, partFrancais: p.partFrancais })) }, null, 1));
  console.log(`\nRoster grosse passe : ${roster.length} candidats retenus (équilibrés : ${JSON.stringify(parSn)}) + 3 pilote (déjà en cache) → roster-grosse-passe.json.`);
  journaliserCouts(dataDir, { date, lignes: budget.lignes, fichier: "couts-candidats.json" });
  console.log(`Coût modèles : ${usd(budget.lignes.modeles)}. Journalisé (ledger candidats).`);
}

async function collecteCandidats({ config, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const cles = clesApify(process.env, config.apify.ordreCles);
  const chemin = join(dataDir, "candidats.json");
  if (!existsSync(chemin)) { console.error(`${DONNEES}/candidats.json absent.`); process.exitCode = 1; return; }
  const liste = JSON.parse(readFileSync(chemin, "utf8")).candidats;
  const dejaColl = existsSync(join(dataDir, "candidats-collecte")) ? new Set(readdirSync(join(dataDir, "candidats-collecte")).filter((x) => x.endsWith(".json")).map((x) => x.replace(".json", ""))) : new Set();
  const aCollecter = liste.filter((c) => !dejaColl.has(c.compte));
  const n = config.pilote.metadataParCompte;
  const estim = n * veille.couts.apifyTiktok.clockworks.parVideo + veille.couts.apifyTiktok.clockworks.parRun;
  const planifie = aCollecter.length * estim;

  console.log(`Collecte candidats — ${aCollecter.length} à collecter (sur ${liste.length}, ${dejaColl.size} déjà faits) × ${n} méta (~${usd(estim)}/compte, total ~${usd(planifie)}).`);
  console.log(`Crédit des clés (ordre ${cles.map((k) => k.nom.replace("APIFY_TOKEN_", "")).join("→")}) :`);
  let total = 0;
  for (const k of cles) {
    const cr = await creditApify(k.token);
    if (cr?.reste != null) total += cr.reste;
    console.log(`  ${k.nom} (${cr?.compte ?? "?"}) : reste ${cr?.reste != null ? usd(cr.reste) : "?"}`);
  }
  console.log(`  Crédit cumulé disponible : ~${usd(total)} → prévu ${usd(planifie)} ${planifie <= total ? "✅ tient" : "⚠️ DÉPASSE (collecte partielle jusqu'à épuisement)"}`);
  if (dryRun) { console.log("\nDry-run : rien collecté. --emettre pour lancer."); return; }
  if (!cles.length) { console.error("Aucune clé Apify. Arrêt."); process.exitCode = 1; return; }
  if (planifie > total + 1e-9) { console.error(`\n⚠️ Le prévu (${usd(planifie)}) dépasse le crédit (${usd(total)}). Réduis candidats.json ou ajoute du crédit. Arrêt.`); process.exitCode = 1; return; }

  const gestionnaire = creerGestionnaireCles(cles);
  const journal = await executerCollecteCandidats({ dataDir, config, prixTiktok: veille.couts.apifyTiktok, gestionnaire, aujourdhui: new Date() });
  console.log("\nRésultat :");
  let apify = 0;
  for (const e of journal) {
    if (e.saute) console.log(`  - ${e.compte} : sauté (${e.saute})`);
    else if (e.erreur) console.log(`  - ${e.compte} : ERREUR ${e.erreur}`);
    else { apify += e.cout; console.log(`  - ${e.compte} : ${e.contenus} contenus, ${usd(e.cout)} [${e.cle}]`); }
  }
  const parCle = gestionnaire.depenseParCle();
  const date = aujourdhui();
  journaliserCouts(dataDir, { date, lignes: { apify, groq: 0, modeles: 0 }, extra: { apifyParCle: parCle }, fichier: "couts-candidats.json" });
  console.log(`\nCoût Apify : ${usd(apify)} — par clé : ${JSON.stringify(Object.fromEntries(Object.entries(parCle).map(([k, v]) => [k, Number(v.toFixed(3))])))}. Journalisé.`);
  console.log(`Métadonnées dans ${DONNEES}/candidats-collecte/ (le filtre §4.2 se refera dessus sans repayer).`);
}

function arretC({ config }) {
  const cj = existsSync(join(dataDir, "couts.json")) ? JSON.parse(readFileSync(join(dataDir, "couts.json"), "utf8")) : [];
  const couts = cj.reduce((s, e) => ({ apify: s.apify + (e.apify || 0), groq: s.groq + (e.groq || 0), modeles: s.modeles + (e.modeles || 0) }), { apify: 0, groq: 0, modeles: 0 });
  couts.total = couts.apify + couts.groq + couts.modeles;
  const docsDir = projet.rapportsDir;
  const grilleVersion = config.pilote.grille?.version ?? "v3";
  const { chemin, data } = ecrireRapportC({ dataDir, config, docsDir, extra: { couts, grilleVersion } });
  console.log(`Arrêt C — rapport grosse passe : ${chemin}`);
  console.log(`Créateurs retenus : ${Object.keys(data.parCreateur).map((c) => `${c} (${data.parCreateur[c].length})`).join(", ")} | ${data.nContenus} contenus classés.`);
  console.log(`Coût réel : ${usd(couts.total)} (Apify ${usd(couts.apify)}, Groq ${usd(couts.groq)}, modèles ${usd(couts.modeles)}).`);
  console.log("\n**STOP.** Rapport grosse passe rendu — décisions (patterns qui répliquent, sous-niche) à toi.");
}

/** Phase 3 (archive/2026-10/moteur-docs/phase-3-synthese.md) : bibliothèque de patterns. Calcul gratuit + rédaction Sonnet 5.5. */
async function synthese({ config, cles, dryRun }) {
  const date = aujourdhui();
  const plafondSynthese = config.pilote.synthese?.plafondUsd ?? 6; // plafond dur §6
  const budget = creerBudget({ ...config.plafonds, usdParExecution: plafondSynthese }, lireCumuls(dataDir, date));
  const docsDir = projet.rapportsDir;
  if (dryRun) {
    const r = await executerSynthese({ dataDir, config, cles, budget, disjoncteur: null, docsDir, dryRun: true });
    const { canal, modele } = reglageTache("banc-patterns");
    console.log(`Synthèse — ${r.patterns.length} patterns calculés, ${r.reprises} proses reprises, ${r.nEligibles} à rédiger (${modele}, ${canal}). Reste ${usd(budget.reste())}.`);
    console.log(`Dry-run : ~${usd(r.estimationUsd)} (${usd(r.estimationParAppel)}/pattern, plafond dur ${usd(plafondSynthese)}). Aucun fichier écrit. --emettre pour lancer.`);
    return;
  }
  if (estPayante("banc-patterns") && !cles.openrouter) { console.error("MOTEUR_OPENROUTER_API_KEY absente. Arrêt."); process.exitCode = 1; return; }
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const r = await executerSynthese({ dataDir, config, cles, budget, disjoncteur, docsDir, dryRun: false });
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  const parNiveau = {};
  for (const p of r.patterns) parNiveau[p.niveau] = (parNiveau[p.niveau] ?? 0) + 1;
  console.log(`Synthèse écrite : ${r.cheminMd} + ${DONNEES}/bibliotheque/{patterns,gabarits}.json`);
  console.log("Patterns par niveau :", parNiveau, `| rédigés ${r.rédigés}, à vérifier ${r.aVerifier}`);
  console.log("Par où commencer :", r.parDepart.map((p) => `${p.axe}:${p.valeur} (${p.niveau})`).join(" | "));
  console.log(`Coût modèles : ${usd(budget.lignes.modeles)}. Journalisé.`);
  console.log("\n**STOP.** Synthèse rendue.");
}

function arretA({ config }) {
  const docsDir = projet.rapportsDir;
  const cumuls = lireCumuls(dataDir, aujourdhui());
  const { chemin, data } = ecrireRapportArretA({ dataDir, config, docsDir, budget: { cumuls, plafondBanc: config.plafonds.plafondBancUsd } });
  console.log(`Arrêt A — rapport : ${chemin}\n`);
  for (const c of data.createurs) {
    if (c.absent) { console.log(`  - ${c.compte} : collecte absente`); continue; }
    const g = c.gap ? `${(c.gap.tauxDesaccord * 100).toFixed(0)} %` : "—";
    console.log(`  - ${c.compte} : ${c.nContenus} contenus | niche N1 oui ${c.nicheN1.oui}/partiel ${c.nicheN1.partiel}/non ${c.nicheN1.non} | contrastés ${c.contrastes.hauts.length}×${c.contrastes.bas.length} | écart ${c.ecart.ecart ? "×" + c.ecart.ecart.toFixed(1) : "—"} | désaccord pré-filtre/N1 ${g}`);
  }

  const est = estimerReste(data);
  console.log(`\nDry-run du reste (indicatif) : Niveau 2 ~${usd(est.postes.niveau2)}, niveaux 3-4 ~${usd(est.postes.niveaux34)}, commentaires ~${usd(est.postes.commentaires)}, grille ~${usd(est.postes.grille1 + est.postes.passe2)}, recollecte ~${usd(est.postes.recollecte)} → total ~${usd(est.total)}.`);
  const resteCap = config.plafonds.plafondBancUsd - cumuls.banc;
  console.log(`Budget : phase ${usd(cumuls.banc)} / ${usd(config.plafonds.plafondBancUsd)} (reste ${usd(resteCap)}).${est.total > resteCap ? " ⚠️ Le reste (~" + usd(est.total) + ") dépasse le plafond restant — plafond partagé avec la Phase 0 : à relever avant les niveaux 2-4." : ""}`);
  console.log("\n**STOP.** Romain valide avant les niveaux 2-4 et la grille.");
}

function jeu({ config }) {
  const { profils, romain } = chargerCollectes(dataDir, config);
  const { jeu: entrees, notes } = composerJeu({ config, profils, romain });
  const chemin = join(livrablesDir, "jeu-banc.json");
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(chemin, JSON.stringify({ figeLe: aujourdhui(), config: config.jeu, jeu: entrees }, null, 1));
  console.log(`Jeu composé : ${entrees.length} contenus → ${chemin}`);
  for (const e of entrees) {
    console.log(`  [${e.role.padEnd(15)}] ${e.format.padEnd(9)} ${String(e.vues).padStart(8)} vues${e.ratioMediane ? ` ×${e.ratioMediane}` : ""}  @${e.creContenu} ${e.id}`);
  }
  console.log("\nNotes :");
  for (const n of notes) console.log(`  - ${n}`);
}

async function medias({ config, cles, dryRun }) {
  const veille = lireConfigVeille(veilleRacine);
  const jeuFige = chargerJeu();
  const parId = chargerContenusParId(dataDir);
  const contenus = jeuFige.map((e) => parId.get(e.id)).filter(Boolean);
  const videos = contenus.filter((c) => c.format === "video");
  const estimation = videos.length * veille.couts.apifyTiktok.apidojo.parVideo;
  console.log(`Téléchargement des médias du jeu : ${videos.length} vidéos (~${usd(estimation)} apidojo) + carrousels (images déjà collectées, gratuit).`);
  if (dryRun) {
    console.log("Dry-run : rien n'est téléchargé ni dépensé. Ajoute --emettre.");
    return;
  }
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  const budget = creerBudget(config.plafonds, cumuls);
  const journal = await telechargerMedias({ contenus, cles, veilleConfig: veille, budget, dataDir });
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(
    `Vidéos : ${journal.videosOk} ok (${journal.apidojo} apidojo, ${journal.secours} secours), ${journal.videosEchec} échec. ` +
      `Carrousels : ${journal.carrouselsOk} ok, ${journal.images} images. Coût Apify : ${usd(budget.lignes.apify)}.`,
  );
}

async function extraire() {
  // Extraction locale (ffmpeg), gratuite, sans Groq : plans sur 0–3 s et coupes/min par la
  // détection de plans, jamais par un modèle. Met à jour la couverture du jeu.
  const jeuChemin = join(livrablesDir, "jeu-banc.json");
  const doc = JSON.parse(readFileSync(jeuChemin, "utf8"));
  const videosDir = join(dataDir, "videos");
  for (const e of doc.jeu) {
    if (e.format !== "video") continue;
    const video = join(videosDir, `${e.id}.mp4`);
    if (!existsSync(video)) {
      console.log(`  ${e.id} : pas de fichier vidéo`);
      continue;
    }
    try {
      const { mesures, mosaique } = await analyser({ video, sortieDir: join(dataDir, "extraction", e.id), racineVideo: veilleRacine });
      e.couverture.plansHook = mesures.nb_plans_hook;
      e.couverture.coupesParMin = mesures.coupes_par_min;
      e.mesures = {
        duree_s: mesures.duree_s,
        nb_plans: mesures.nb_plans,
        nb_plans_hook: mesures.nb_plans_hook,
        coupes_par_min: mesures.coupes_par_min,
        a_audio: mesures.a_audio,
        musique: mesures.musique,
        musique_raison: mesures.raison,
      };
      e.mosaique = mosaique;
      console.log(
        `  ${e.id} @${e.creContenu} : ${mesures.duree_s}s, plans ${mesures.nb_plans}, plans0-3s ${mesures.nb_plans_hook}, coupes/min ${mesures.coupes_par_min}, audio ${mesures.a_audio}, musique ${mesures.musique}`,
      );
    } catch (err) {
      console.log(`  ${e.id} : échec extraction — ${err.message}`);
    }
  }
  writeFileSync(jeuChemin, JSON.stringify(doc, null, 1));
  console.log("jeu-banc.json enrichi (plans 0-3 s, coupes/min, musique, mosaïque).");
}

async function commentaires({ config, cles, dryRun }) {
  // Commentaires de quelques contenus du jeu, pour la grille or (§7) et plus tard T4. Via la source
  // (appel Apify dans lib/sources). On prend les vidéos du jeu les plus commentées.
  const veille = lireConfigVeille(veilleRacine);
  const n = Number(process.argv.find((a) => a.startsWith("--videos="))?.split("=")[1] ?? 3);
  const jeuFige = chargerJeu();
  const parId = chargerContenusParId(dataDir);
  const videos = jeuFige
    .filter((e) => e.format === "video")
    .map((e) => parId.get(e.id))
    .filter(Boolean)
    .sort((a, b) => (b.metriques.commentaires ?? 0) - (a.metriques.commentaires ?? 0))
    .slice(0, n);
  const cout = videos.length * veille.tiktok.commentairesParVideo * veille.couts.apifyTiktok.commentaire;
  console.log(`Commentaires : ${videos.length} vidéos × ${veille.tiktok.commentairesParVideo} (~${usd(cout)}).`);
  if (dryRun) {
    console.log("Dry-run : rien n'est collecté. Ajoute --emettre.");
    return;
  }
  const date = aujourdhui();
  const cumuls = lireCumuls(dataDir, date);
  const budget = creerBudget(config.plafonds, cumuls);
  const parPost = await tiktok.commentaires({ gagnants: videos.map((c) => ({ representante: c })), config: veille, cles, budget });
  const sortie = {};
  for (const c of videos) {
    sortie[c.id] = { createur: c.annonceur, lien: c.lien, commentaires: (parPost.get(c.id) ?? []).map((x) => ({ texte: x.text, likes: x.diggCount ?? 0 })) };
  }
  writeFileSync(join(livrablesDir, "commentaires.json"), JSON.stringify(sortie, null, 1));
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  const total = Object.values(sortie).reduce((s, v) => s + v.commentaires.length, 0);
  console.log(`${total} commentaires collectés → commentaires.json. Coût Apify : ${usd(budget.lignes.apify)}.`);
}

async function emettre({ config, cles, dryRun }) {
  const jeuFige = chargerJeu();
  const { lignes, total } = planAsec(jeuFige, dataDir);
  const parTache = {};
  for (const l of lignes) (parTache[l.tache] ??= []).push(l);
  console.log("Plan à sec de l'émission (estimations) :\n");
  let appelsTotal = 0;
  for (const [t, ls] of Object.entries(parTache)) {
    const sous = ls.reduce((s, l) => s + l.coutUsd, 0);
    console.log(`# ${t.toUpperCase()} — ${usd(sous)}`);
    for (const l of ls) {
      appelsTotal += l.appels;
      console.log(`   ${l.colonne.padEnd(16)} ${String(l.appels).padStart(3)} appels · ${String(l.tokIn).padStart(7)} tok in · ${usd(l.coutUsd)}${l.flex ? " (Flex)" : ""}`);
    }
  }
  console.log(`\nTotal : ${appelsTotal} appels modèles, ~${usd(total)} (hors Groq ~0,04 $ et commentaires Apify ~0,19 $).`);
  const cumuls = lireCumuls(dataDir, aujourdhui());
  console.log(`Déjà dépensé sur la phase : ${usd(cumuls.banc)}. Plafond phase : ${usd(config.plafonds.plafondBancUsd)}.`);
  if (dryRun) {
    console.log("\nDry-run : aucun appel payant. Ajoute --emettre pour lancer (préparer d'abord).");
    return;
  }
  if (!cles.openrouter) {
    console.error("MOTEUR_OPENROUTER_API_KEY absente : émission impossible.");
    process.exitCode = 1;
    return;
  }
  await lancerEmission({ config, cles });
}

async function preparer({ config, cles }) {
  const veille = lireConfigVeille(veilleRacine);
  const jeuFige = chargerJeu();
  const parId = chargerContenusParId(dataDir);
  const sel = contenusParTache(jeuFige);
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));

  console.log("Transcription (Groq large-v3) des vidéos…");
  let duree = 0;
  for (const e of jeuFige.filter((x) => x.format === "video")) {
    const a = await transcrire(dataDir, e, veilleRacine);
    duree += a?.duree_s ?? 0;
    console.log(`  ${e.id} : ${a.transcription.length} segments, ${a.duree_s}s, débit ${a.debit.motsParSeconde} mots/s`);
  }
  budget.ajouter("groq", (duree / 3600) * veille.couts.groqUsdParHeure);

  console.log("Frames T3 (1 img/2 s, 60 max)…");
  for (const e of sel.t3.filter((x) => x.format === "video")) console.log(`  ${e.id} : ${framesT3(dataDir, e, veilleRacine).length} frames`);

  console.log("Commentaires (T4)…");
  const cheminC = join(livrablesDir, "commentaires.json");
  const existant = existsSync(cheminC) ? JSON.parse(readFileSync(cheminC, "utf8")) : {};
  const manquants = sel.t4.filter((e) => !existant[e.id]).map((e) => parId.get(e.id)).filter(Boolean);
  if (manquants.length && cles.apify) {
    const parPost = await tiktok.commentaires({ gagnants: manquants.map((c) => ({ representante: c })), config: veille, cles, budget });
    for (const c of manquants) existant[c.id] = { createur: c.annonceur, lien: c.lien, commentaires: (parPost.get(c.id) ?? []).map((x) => ({ texte: x.text, likes: x.diggCount ?? 0 })) };
    writeFileSync(cheminC, JSON.stringify(existant, null, 1));
    console.log(`  +${manquants.length} contenus collectés`);
  } else {
    console.log("  (déjà complets)");
  }
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nPréparation faite. Groq ~${usd(budget.lignes.groq)}, Apify ~${usd(budget.lignes.apify)}. Cumul phase : ${usd(lireCumuls(dataDir, date).banc)}.`);
}

async function lancerEmission({ config, cles }) {
  const args = process.argv.slice(2);
  const filtreTache = args.find((a) => a.startsWith("--tache="))?.split("=")[1];
  const limite = Number(args.find((a) => a.startsWith("--limite="))?.split("=")[1] ?? 0);
  const jeuFige = chargerJeu();
  const sel = contenusParTache(jeuFige);
  const analyses = {};
  for (const e of jeuFige.filter((x) => x.format === "video")) {
    const p = join(dataDir, "analyse", `${e.id}.json`);
    if (existsSync(p)) analyses[e.id] = JSON.parse(readFileSync(p, "utf8"));
  }
  const cheminC = join(livrablesDir, "commentaires.json");
  const commentaires = existsSync(cheminC) ? JSON.parse(readFileSync(cheminC, "utf8")) : {};
  const ctx = { dataDir, racineVideo: veilleRacine, python: "python", niche: config.niche, analyses, commentaires };
  const date = aujourdhui();
  const budget = creerBudget(config.plafonds, lireCumuls(dataDir, date));
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const cache = creerCache(dataDir);
  const sortieDir = join(dataDir, "sorties");
  const estimations = Object.fromEntries(planAsec(jeuFige, dataDir).lignes.map((l) => [`${l.tache}:${l.colonne}`, l.coutUsd]));

  for (const tache of ["t1", "t2", "t3", "t4"].filter((t) => !filtreTache || t === filtreTache)) {
    let contenus = sel[tache];
    if (limite) contenus = contenus.slice(0, limite);
    console.log(`\n=== ${tache.toUpperCase()} : ${contenus.length} contenus ===`);
    let j;
    try {
      j = await emettreTache({ tache, contenus, ctx, cle: cles.openrouter, budget, disjoncteur, cache, sortieDir, estimations });
    } catch (err) {
      if (err instanceof ErreurDisjoncteur) {
        journaliserCouts(dataDir, { date, lignes: budget.lignes });
        console.error(`\n⛔ DISJONCTEUR : ${err.message}\nArrêt. Cumul phase : ${usd(lireCumuls(dataDir, date).banc)}. Le cache préserve les appels déjà réussis (reprise sans re-payer).`);
        process.exitCode = 1;
        return;
      }
      throw err;
    }
    const parCol = {};
    for (const e of j) {
      const s = (parCol[e.colonne] ??= { ok: 0, cache: 0, format: 0, indispo: 0, disq: 0, erreur: 0, cout: 0, detail: "" });
      if (e.statut === "ok") { s.ok++; s.cout += e.cout; }
      else if (e.statut === "cache") s.cache++;
      else if (e.statut === "echec-format") { s.format++; s.detail ||= e.detail ?? ""; }
      else if (e.statut === "indispo") { s.indispo++; s.detail ||= e.detail ?? ""; }
      else if (e.statut === "disqualifie") s.disq++;
      else { s.erreur++; s.detail ||= e.detail ?? ""; }
    }
    for (const [col, s] of Object.entries(parCol)) {
      console.log(`  ${col.padEnd(16)} ok:${s.ok} cache:${s.cache} format✗:${s.format} indispo:${s.indispo} disq:${s.disq} err:${s.erreur} · ${usd(s.cout)}${s.detail ? `\n      → ${s.detail}` : ""}`);
    }
  }
  // Journalisation unique en fin de run (le cache protège du re-paiement si crash).
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  console.log(`\nCoût modèles réel : ${usd(budget.lignes.modeles)}. Cumul phase : ${usd(lireCumuls(dataDir, date).banc)} / ${usd(config.plafonds.plafondBancUsd)}.`);
}

async function testApi({ cles }) {
  // Test à quelques appels réels (~0,003 $) : vérifie les 3 chemins d'entrée avant les 318 appels.
  if (!cles.openrouter) {
    console.error("MOTEUR_OPENROUTER_API_KEY absente : impossible de tester.");
    process.exitCode = 1;
    return;
  }
  const id = "7682107678453157153"; // laurevread_, 13 s (petit)
  const mosaique = join(dataDir, "extraction", id, "mosaique.jpg");
  const clip = decouperVideo(join(dataDir, "videos", `${id}.mp4`), join(dataDir, "tmp-clip.mp4"), 0, 3);
  const essais = [
    { nom: "gemini-flash image (mosaïque)", modele: "google/gemini-3.7-flash", flex: true, reasoning: true, medias: [{ type: "image", chemin: mosaique }] },
    { nom: "gemini-flash vidéo base64 (Flex)", modele: "google/gemini-3.7-flash", flex: true, reasoning: true, medias: [{ type: "video", chemin: clip }] },
    { nom: "gemini-flash vidéo base64 (Vertex)", modele: "google/gemini-3.7-flash", flex: true, reasoning: true, vertex: true, medias: [{ type: "video", chemin: clip }] },
    { nom: "qwen-omni vidéo base64", modele: "qwen/qwen3.8-omni-flash", flex: false, medias: [{ type: "video", chemin: clip }] },
  ];
  for (const e of essais) {
    const messages = construireMessages(promptT2, "Transcription 0–3 s : (test)", e.medias);
    try {
      const r = await appelerTache("banc-medias", {
        modele: e.modele, messages, schema: schemaT2, schemaNom: "t2",
        maxSortie: 800, flex: e.flex, reasoning: !!e.reasoning, essaisMax: 2,
        provider: e.vertex ? { order: ["google-vertex"], allow_fallbacks: false } : undefined,
      });
      console.log(`✅ ${e.nom} — ${usd(r.coutUsd ?? 0)} · provider ${r.provider ?? "?"} · visage=${r.valeur.visage_premiere_image}`);
    } catch (err) {
      console.log(`❌ ${e.nom} — ${err.name}: ${err.message.slice(0, 160)}`);
    }
  }
}

function arretB() {
  const scores = scoreOr(dataDir, livrablesDir);
  const couts = coutParColonne(dataDir, ["t1", "t2", "t3", "t4"]);
  // Complétude par colonne : appels réels vs attendus (une colonne incomplète = échec de schéma
  // ou indisponibilité — voir le journal si présent).
  const plan = planAsec(chargerJeu(), dataDir).lignes;
  const attendu = Object.fromEntries(plan.map((l) => [`${l.tache}:${l.colonne}`, l.appels]));

  console.log("=== Scoring or (factuel) ===");
  const pct = (s, tot) => (tot ? `${Math.round((100 * s) / tot)}%` : "—");
  console.log("\nT1 :");
  for (const [col, s] of Object.entries(scores.t1)) {
    const pm = s.premiers_mots;
    const nPm = pm.exact + pm.partiel + pm.faux;
    console.log(`  ${col.padEnd(14)} premiers_mots exact ${pct(pm.exact, nPm)} · dans_niche ${pct(s.dans_niche.ok, s.dans_niche.ok + s.dans_niche.faux)} · sous_niche ${pct(s.sous_niche.ok, s.sous_niche.ok + s.sous_niche.faux)}`);
  }
  console.log("\nT2 :");
  for (const [col, s] of Object.entries(scores.t2)) {
    const nt = s.texte.exact + s.texte.partiel + s.texte.faux;
    console.log(`  ${col.padEnd(14)} visage ${pct(s.visage.ok, s.visage.ok + s.visage.faux)} · texte exact ${pct(s.texte.exact, nt)} (part ${s.texte.partiel}) · inventions ${s.inventions}`);
  }
  console.log("\n=== Coût réel + complétude par colonne ===");
  for (const [k, c] of Object.entries(couts)) {
    const att = attendu[k];
    const complet = att ? (c.appels >= att ? "✓" : `⚠ ${c.appels}/${att}`) : "?";
    console.log(`  ${k.padEnd(24)} ${usd(c.cout)} · ${complet}`);
  }
  const nT1 = genererJugement(dataDir, "t1", rendreT1);
  const nT3 = genererJugement(dataDir, "t3", rendreT3);
  console.log(`\nJugement aveuglé écrit : jugement-t1.md (${nT1} contenus, A–C), jugement-t3.md (${nT3} contenus, A–E). Correspondance dans correspondance.json (ne pas ouvrir avant le verdict).`);
}

// Étapes du pilote dont on mesure la durée réelle (temps machine + attente quota) pour projeter la
// grosse passe sur des mesures, pas des estimations (fiche pilote, remarque durées).
const ETAPES_MESUREES = new Set(["filtre", "collecte-pilote", "niveau1", "niveau2", "niveau3", "niveau4", "grille", "passe2"]);
function journaliserDuree(commande, dureeMs) {
  const chemin = join(dataDir, "durees.json");
  const j = existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : [];
  j.push({ commande, dureeMs, dureeS: Math.round(dureeMs / 1000), fin: new Date().toISOString() });
  writeFileSync(chemin, JSON.stringify(j, null, 1));
}

/**
 * Projet « format » (ex. lapiedetective, moteur/lib/format.mjs) : dry-run avec estimation par poste, puis
 * (--emettre) sonde → collecte → premières vidéos → niveau 1 → règles → grille → rapport Arrêt 1.
 * `--jusqua <etape>` arrête plus tôt (sonde, collecte, premieres, niveau1, regles, grille).
 */
async function lancerFormat({ config, cles, dryRun }) {
  const F = await import("./lib/format.mjs");
  const S = await import("./lib/format-suite.mjs");
  const { creerBudgetPostes, lireCumulsPostes } = await import("./lib/budget-postes.mjs");
  const prix = lireConfigVeille(veilleRacine).couts.apifyTiktok;
  const cumuls = lireCumulsPostes(dataDir);
  const budget = creerBudgetPostes({ apify: config.plafonds.apifyUsd, openrouter: config.plafonds.openrouterUsd }, cumuls);
  const sondes = F.chargerSondes(dataDir, config);
  const tous = (dossier) => config.comptes.every((c) => existsSync(join(dataDir, dossier, `${c}.json`)));
  const faits = { sonde: tous("comptes"), collecte: tous("pilote"), regles: tous("etat"), grille: existsSync(join(dataDir, "sorties", `grille-${config.grille.version}.json`)) };
  const est = F.estimer({ config, prix, sondes, faits });
  const ligne = (p) => `  ${p.etape.padEnd(26)} ${p.famille.padEnd(10)} ${usd(p.usd).padStart(8)}${p.detail ? `   ${p.detail}` : ""}`;
  console.log(`Projet « ${projet.nom} » (format) — ${config.comptes.length} comptes, ~${est.nContenus} contenus (${est.nComplets} historiques complets, ${est.nLongs} longs${est.inconnus ? `, ${est.inconnus} non sondés : hypothèse ${config.collecte.contenusParCompte}` : ""}).`);
  console.log("Jusqu'à l'Arrêt 1 :");
  for (const p of est.postes) console.log(ligne(p));
  console.log(`  ${"→ Arrêt 1".padEnd(37)} ${usd(est.arret1.total).padStart(8)}   (Apify ${usd(est.arret1.apify)}, OpenRouter ${usd(est.arret1.openrouter)})`);
  console.log("Après l'Arrêt 1 (projection indicative) :");
  for (const p of est.projection) console.log(ligne(p));
  console.log(`  ${"→ projet entier".padEnd(37)} ${usd(est.projet.total).padStart(8)}   (Apify ${usd(est.projet.apify)} / plafond ${usd(config.plafonds.apifyUsd)}, OpenRouter ${usd(est.projet.openrouter)} / plafond ${usd(config.plafonds.openrouterUsd)})`);
  console.log(`Déjà dépensé sur le projet : Apify ${usd(cumuls.apify)}, OpenRouter ${usd(cumuls.openrouter)}.`);
  const grilleValideeFaite = existsSync(join(dataDir, "grille-validee.json"));
  if (grilleValideeFaite) {
    const suite = S.estimerSuite({ dataDir, config, prix, veilleConfig: lireConfigVeille(veilleRacine) });
    console.log("Grille validée → Arrêt 2 (reste à faire, sur les volumes réels) :");
    for (const p of suite.postes) console.log(ligne(p));
    console.log(`  ${"→ reste jusqu'à l'Arrêt 2".padEnd(37)} ${usd(suite.total).padStart(8)}   (Apify ${usd(suite.apify)}, OpenRouter ${usd(suite.openrouter)}) ; après : Apify ${usd(cumuls.apify + suite.apify)} / ${usd(config.plafonds.apifyUsd)}, OpenRouter ${usd(cumuls.openrouter + suite.openrouter)} / ${usd(config.plafonds.openrouterUsd)}`);
  }
  let gestionnaire = null;
  try { gestionnaire = F.gestionnaireProjet(config); } catch (e) { console.log(`Clé Apify : ${e.message}`); }
  if (gestionnaire) {
    const credit = await creditApify(gestionnaire.courante().token);
    console.log(`Clé Apify ${gestionnaire.courante().nom} : ${credit?.reste != null ? `${usd(credit.reste)} de crédit (compte ${credit.compte})` : "crédit illisible"}.`);
  }
  console.log(`Clé OpenRouter : ${cles.openrouter ? "présente" : "ABSENTE"}.`);
  if (dryRun) { console.log(`\nDry-run : rien n'est appelé ni dépensé. --emettre pour lancer jusqu'à l'${grilleValideeFaite ? "Arrêt 2" : "Arrêt 1"}.`); return; }
  if (!gestionnaire || !cles.openrouter) { console.error("Clé manquante : arrêt avant toute dépense."); process.exitCode = 1; return; }

  // Grille validée : la chaîne va jusqu'à l'Arrêt 2 (rapport final). Les étapes déjà faites sont relues
  // (idempotentes, rien n'est repayé) ; le rapport d'Arrêt 1 n'est réécrit que si on s'y arrête.
  const jusqua = (() => { const a = process.argv.slice(2); const i = a.indexOf("--jusqua"); return i >= 0 ? a[i + 1] : grilleValideeFaite ? "rapport" : "arret1"; })();
  const ETAPES = ["sonde", "collecte", "premieres", "niveau1", "regles", "grille", "arret1", "niveau2", "passe2", "niveau3", "commentaires", "fiches", "monetisation", "communs", "decollage", "rythme", "rapport"];
  if (!ETAPES.includes(jusqua)) { console.error(`--jusqua ${jusqua} inconnu (${ETAPES.join(", ")}).`); process.exitCode = 1; return; }
  const faire = (e) => ETAPES.indexOf(e) <= ETAPES.indexOf(jusqua) && (e !== "arret1" || jusqua === "arret1");
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const aujourdhui = new Date();
  const date = aujourdhui.toISOString().slice(0, 10);
  const incidents = [];
  const resumer = (nom, journal) => {
    const parStatut = journal.reduce((a, j) => ((a[j.statut] = (a[j.statut] ?? 0) + 1), a), {});
    console.log(`[${nom}] ${JSON.stringify(parStatut)} — Apify ${usd(budget.lignes.apify)}, OpenRouter ${usd(budget.lignes.modeles + budget.lignes.groq)} (cette exécution)`);
    for (const j of journal.filter((x) => !["ok", "deja", "carrousel"].includes(x.statut))) incidents.push(`${nom} ${j.compte ?? ""} ${j.id ?? ""} : ${j.statut}${j.detail ? ` (${j.detail})` : ""}`.replace(/\s+/g, " "));
    return journal;
  };
  const ctx = { dataDir, config, gestionnaire, budget, disjoncteur, prix, aujourdhui, cles, racineVideo: veilleRacine, veilleConfig: lireConfigVeille(veilleRacine) };
  // Journal des coûts APRÈS CHAQUE ÉTAPE (delta depuis la dernière écriture) : un arrêt en cours de
  // route ne fait perdre au plus que la dépense de l'étape en cours.
  const dejaJournalise = { apify: 0, groq: 0, modeles: 0 };
  const journaliserDelta = (etape) => {
    const delta = Object.fromEntries(Object.keys(dejaJournalise).map((k) => [k, budget.lignes[k] - dejaJournalise[k]]));
    if (Object.values(delta).every((v) => v <= 0)) return;
    journaliserCouts(dataDir, { date, lignes: delta, extra: { etape } });
    Object.assign(dejaJournalise, budget.lignes);
  };
  const etape = async (nom, f) => { try { return await f(); } finally { journaliserDelta(nom); } };
  if (faire("sonde")) await etape("sonde", async () => resumer("sonde", await F.sonder(ctx)));
  if (faire("collecte")) await etape("collecte", async () => { for (const j of resumer("collecte", await F.collecter(ctx))) if (j.statut === "ok") console.log(`  ${j.compte} : ${j.contenus} contenus (${j.videos} vidéos${j.historiqueComplet ? ", historique complet" : ""}), médias ${JSON.stringify(j.medias)}, ${usd(j.cout ?? 0)}`); });
  if (faire("premieres")) await etape("premieres", async () => resumer("premieres", await F.premieres(ctx)));
  if (faire("niveau1")) await etape("niveau1", async () => resumer("niveau1", await F.niveau1(ctx)));
  if (faire("regles")) await etape("regles", async () => { for (const j of resumer("regles", await F.regles(ctx))) if (j.statut === "ok") console.log(`  ${j.compte} : ${j.auFormat} au format${j.tropPeu ? ", TROP_PEU" : ""}${j.changementFormat ? ", changement de format" : ""}${j.versionsDa > 1 ? `, ${j.versionsDa} versions de DA` : ""}`); });
  if (faire("grille")) await etape("grille", async () => {
    const g = await F.grille(ctx);
    mkdirSync(projet.rapportsDir, { recursive: true });
    writeFileSync(join(projet.rapportsDir, `grille-${config.grille.version}.md`), F.rendreGrilleMd(g, config));
    console.log(`[grille] ${g.deja ? "déjà faite" : "écrite"} : ${g.nContenus} vidéos, coût ${usd(g.coutUsd ?? 0)}.`);
    // Grille validée (gratuit) : corrections de Romain (comptes/<nom>/banc/corrections-grille-<version>.json)
    // appliquées à la passe 1 → donnees/grille-validee.json, base de la passe 2.
    const fc = join(projet.dir, `corrections-grille-${config.grille.version}.json`);
    if (existsSync(fc)) {
      const { corrections } = JSON.parse(readFileSync(fc, "utf8"));
      const validee = { ...g, deja: undefined, grille: F.corrigerGrille(g.grille, corrections), depuis: `grille-${config.grille.version}`, corrections: fc.split(/[\\/]/).pop(), valideeLe: new Date().toISOString() };
      writeFileSync(join(dataDir, "grille-validee.json"), JSON.stringify(validee, null, 1));
      writeFileSync(join(projet.rapportsDir, "grille-validee.md"), F.rendreGrilleMd(validee, config, { titre: `${config.grille.version} validée`, statut: `**Validée** : ${corrections.length} corrections de Romain appliquées (\`${validee.corrections}\`). Base de la passe 2.` }));
      console.log(`[grille] validée : ${corrections.length} corrections → grille-validee.json + rapports/grille-validee.md.`);
    }
  });
  if (faire("arret1")) {
    const etats = Object.fromEntries(config.comptes.filter((c) => existsSync(join(dataDir, "etat", `${c}.json`))).map((c) => [c, JSON.parse(readFileSync(join(dataDir, "etat", `${c}.json`), "utf8"))]));
    const grilleRes = JSON.parse(readFileSync(join(dataDir, "sorties", `grille-${config.grille.version}.json`), "utf8"));
    const c = lireCumulsPostes(dataDir);
    const cj = JSON.parse(readFileSync(join(dataDir, "couts.json"), "utf8"));
    const couts = { apify: c.apify, openrouter: c.openrouter, modeles: cj.reduce((s, e) => s + (e.modeles ?? 0), 0), groq: cj.reduce((s, e) => s + (e.groq ?? 0), 0) };
    const chemin = join(projet.rapportsDir, "arret-1.md");
    // Premières vidéos (métadonnées) et points à noter rédigés (comptes/<nom>/banc/notes-arret1.json, versionné).
    const dirPrem = join(dataDir, "premieres");
    const premieresParCompte = existsSync(dirPrem) ? Object.fromEntries(readdirSync(dirPrem).filter((f) => f.endsWith(".json")).map((f) => { const o = JSON.parse(readFileSync(join(dirPrem, f), "utf8")); return [o.compte, o]; })) : {};
    const fNotes = join(projet.dir, "notes-arret1.json");
    const notes = existsSync(fNotes) ? JSON.parse(readFileSync(fNotes, "utf8")).notes : [];
    const fVal = join(dataDir, "grille-validee.json");
    const grilleValidee = existsSync(fVal) ? JSON.parse(readFileSync(fVal, "utf8")) : null;
    writeFileSync(chemin, F.rendreArret1Md({ config, etats, grilleRes, couts, journaux: incidents, premieresParCompte, notes, grilleValidee }));
    console.log(`\nArrêt 1 : ${chemin}. Coût cumulé : Apify ${usd(couts.apify)}, OpenRouter ${usd(couts.openrouter)}.`);
    console.log(grilleValidee ? "**STOP.** Grille validée : passe 2 à lancer." : "**STOP.** Validation de la grille avant la passe 2.");
  }
  if (faire("niveau2")) await etape("niveau2", async () => resumer("niveau2", await S.niveau2(ctx)));
  if (faire("passe2")) await etape("passe2", async () => { const r = await S.passe2(ctx); console.log(`[passe2] ${r.classes}/${r.nContenus} vidéos classées (${r.modele}).`); });
  if (faire("niveau3")) await etape("niveau3", async () => resumer("niveau3", await S.niveau3(ctx)));
  if (faire("commentaires")) await etape("commentaires", async () => resumer("commentaires", await S.commentaires(ctx)));
  if (faire("fiches")) await etape("fiches", async () => resumer("fiches", await S.fiches(ctx)));
  if (faire("monetisation")) await etape("monetisation", async () => { const r = await S.monetisation(ctx); resumer("monetisation", r.journal); console.log(`  ${r.nAVerifier}/${r.nVideos} vidéos avec un indice, vérifiées par le modèle.`); });
  if (faire("communs")) await etape("communs", async () => { const r = await S.communs(ctx); console.log(`[communs] ${r.groupes.length} sujets traités par plusieurs comptes${r.deja ? " (déjà fait)" : ""}.`); });
  if (faire("decollage")) await etape("decollage", async () => { const r = await S.etiquettesDecollage(ctx); console.log(`[decollage] étiquettes : ${Object.keys(r).length} comptes.`); });
  if (faire("rythme")) await etape("rythme", async () => { const r = S.rythme(ctx); console.log(`[rythme] pHash : ${r.faits} nouvelles vidéos mesurées (${r.total} au total).`); });
  if (faire("rapport")) {
    const R = await import("./lib/format-rapport.mjs");
    const chemin = join(projet.rapportsDir, "rapport.md");
    const { md, resume } = R.rapportFinal({ dataDir, config, projetDir: projet.dir, aujourdhui, incidents });
    writeFileSync(chemin, md);
    const reussites = R.exporterReussitesMd({ dataDir, config, aujourdhui });
    writeFileSync(join(projet.rapportsDir, "reussites-transcriptions.md"), reussites.md);
    console.log(`\nArrêt 2 : ${chemin} (+ reussites-transcriptions.md, ${reussites.n} vidéos).\n${resume}\n**STOP.**`);
  }
}

async function main() {
  const { commande, dryRun } = analyserArgs(sansOptionProjet(process.argv.slice(2)));
  const lue = lireConfig(projet.dir);
  // Un créateur exclu de la veille du compte ne compte plus dans les calculs du banc.
  const config = existsSync(cheminsCompte(projet.nom).veille) ? sansExclus(lue, lireVeilleCompte(projet.nom)) : lue;
  const cles = chargerCles(racine);
  const t0 = Date.now();
  if (config.type === "format") {
    // Projet « format » : seules ses commandes s'appliquent (pas de banc Phase 0 ni de pilote Kairn).
    if (commande === "format" || commande === "etat") await lancerFormat({ config, cles, dryRun: commande === "etat" || dryRun });
    else { console.error(`Commande « ${commande} » non applicable au projet « ${projet.nom} » (type format) : utilise « format » (dry-run) ou « format --emettre ».`); process.exitCode = 1; }
    return;
  }
  if (commande === "collecte") await collecte({ config, cles, dryRun });
  else if (commande === "filtre") await filtre({ config, cles, dryRun });
  else if (commande === "collecte-pilote") await collectePilote({ config, cles, dryRun });
  else if (commande === "niveau1") await niveau1({ config, cles, dryRun });
  else if (commande === "niveau2") await niveau2({ config, cles, dryRun });
  else if (commande === "niveau3") await niveau3({ config, cles, dryRun });
  else if (commande === "niveau4") await niveau4({ config, cles, dryRun });
  else if (commande === "grille") await grille({ config, cles, dryRun });
  else if (commande === "passe2") await passe2({ config, cles, dryRun });
  else if (commande === "arret-a") arretA({ config });
  else if (commande === "arret-c") arretC({ config });
  else if (commande === "synthese") await synthese({ config, cles, dryRun });
  else if (commande === "chercher-candidats") await chercherCandidats({ config, cles, dryRun });
  else if (commande === "collecte-candidats") await collecteCandidats({ config, cles, dryRun });
  else if (commande === "filtre-candidats") await filtreCandidats({ config, cles, dryRun });
  else if (commande === "jeu") jeu({ config });
  else if (commande === "medias") await medias({ config, cles, dryRun });
  else if (commande === "extraire") await extraire();
  else if (commande === "commentaires") await commentaires({ config, cles, dryRun });
  else if (commande === "preparer") await preparer({ config, cles });
  else if (commande === "emettre") await emettre({ config, cles, dryRun });
  else if (commande === "test-api") await testApi({ cles });
  else if (commande === "arret-b") arretB();
  else etat({ config, cles, dryRun });
  if (!dryRun && ETAPES_MESUREES.has(commande)) journaliserDuree(commande, Date.now() - t0);
}

await main();
