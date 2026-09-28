// moteur/banc.mjs
// Banc coût/qualité (Phase 0). Point d'entrée. Par défaut --dry-run (aucun appel payant) ;
// --emettre pour dépenser. Commandes : « etat » (défaut), « collecte ». Les tâches modèles
// T1–T4 arrivent aux commits suivants. Voir docs/phase-0-benchmark.md.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lireConfig, chargerCles } from "./lib/config.mjs";
import { lireConfig as lireConfigVeille } from "../lib/config.mjs";
import { creerBudget, lireCumuls, journaliserCouts, usd } from "./lib/budget.mjs";
import { creerDisjoncteur } from "./lib/disjoncteur.mjs";
import { planifierCollecte, estimerTotal, executerCollecte } from "./lib/collecte.mjs";
import { composerJeu, chargerCollectes } from "./lib/jeu.mjs";
import { telechargerMedias, chargerContenusParId } from "./lib/media.mjs";
import { analyser } from "./lib/extraction.mjs";
import { tiktok } from "../lib/sources/tiktok.mjs";
import { planAsec } from "./lib/emission.mjs";
import { appelerModele } from "./lib/openrouter.mjs";
import { construireMessages, decouperVideo } from "./lib/entrees.mjs";
import { schemaT2, promptT2 } from "./lib/taches.mjs";

const racine = dirname(fileURLToPath(import.meta.url));
const veilleRacine = join(racine, "..");
const dataDir = join(racine, "..", "donnees", "moteur");

const aujourdhui = () => new Date().toISOString().slice(0, 10);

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
      `Banc — niche « ${config.niche.nom} » (${config.niche.pays}/${config.niche.langue})`,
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
    console.error("APIFY_TOKEN absent de ../commun/.env : collecte impossible. Arrêt.");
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

function jeu({ config }) {
  const { profils, romain } = chargerCollectes(dataDir, config);
  const { jeu: entrees, notes } = composerJeu({ config, profils, romain });
  const chemin = join(dataDir, "jeu-banc.json");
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
  const jeuFige = JSON.parse(readFileSync(join(dataDir, "jeu-banc.json"), "utf8")).jeu;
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
  const jeuChemin = join(dataDir, "jeu-banc.json");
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
  const jeuFige = JSON.parse(readFileSync(join(dataDir, "jeu-banc.json"), "utf8")).jeu;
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
  writeFileSync(join(dataDir, "commentaires.json"), JSON.stringify(sortie, null, 1));
  journaliserCouts(dataDir, { date, lignes: budget.lignes });
  const total = Object.values(sortie).reduce((s, v) => s + v.commentaires.length, 0);
  console.log(`${total} commentaires collectés → commentaires.json. Coût Apify : ${usd(budget.lignes.apify)}.`);
}

async function emettre({ config, cles, dryRun }) {
  const jeuFige = JSON.parse(readFileSync(join(dataDir, "jeu-banc.json"), "utf8")).jeu;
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
    console.log("\nDry-run : aucun appel payant. Le runner d'émission (--emettre) est en construction.");
    return;
  }
  console.log("\n[runner d'émission en construction — pas encore d'appels réels]");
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
      const r = await appelerModele({
        cle: cles.openrouter, modele: e.modele, messages, schema: schemaT2, schemaNom: "t2",
        maxSortie: 800, flex: e.flex, reasoning: !!e.reasoning, essaisMax: 2,
        provider: e.vertex ? { order: ["google-vertex"], allow_fallbacks: false } : undefined,
      });
      console.log(`✅ ${e.nom} — ${usd(r.coutUsd ?? 0)} · provider ${r.provider ?? "?"} · visage=${r.valeur.visage_premiere_image}`);
    } catch (err) {
      console.log(`❌ ${e.nom} — ${err.name}: ${err.message.slice(0, 160)}`);
    }
  }
}

async function main() {
  const { commande, dryRun } = analyserArgs(process.argv.slice(2));
  const config = lireConfig(racine);
  const cles = chargerCles(racine);
  if (commande === "collecte") await collecte({ config, cles, dryRun });
  else if (commande === "jeu") jeu({ config });
  else if (commande === "medias") await medias({ config, cles, dryRun });
  else if (commande === "extraire") await extraire();
  else if (commande === "commentaires") await commentaires({ config, cles, dryRun });
  else if (commande === "emettre") await emettre({ config, cles, dryRun });
  else if (commande === "test-api") await testApi({ cles });
  else etat({ config, cles, dryRun });
}

await main();
