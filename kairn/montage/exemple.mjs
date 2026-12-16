#!/usr/bin/env node
// Enregistre l'exemple d'une vidéo dans l'app, une fois par phrase (mode d'emploi : docs/regles/montage.md).
//   npm run exemple -- 2             dit la phrase, ce qui est en cache, et le coût estimé ; ne dépense rien
//   npm run exemple -- 2 --lancer    dépose la phrase pour de vrai, relit les questions, filme les écrans
//   npm run exemple -- 2 --filmer    refait les images depuis les questions déjà payées, gratuit
// L'app est lancée en local, sur sa base de développement et son compte de démonstration. Le nombre d'appels au modèle
// est plafonné par l'app elle-même (comptes/<compte>/montage.yaml, exemple.appels_max).

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cheminsCompte, EXEMPLES, RACINE_PRINCIPALE, RACINE_STUDIO } from "../../moteur/lib/chemins.mjs";
import { cleExemple, lireExemple, LONGUEUR_MAX } from "./lib/exemple.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const { parse } = createRequire(join(RACINE_STUDIO, "moteur", "package.json"))("yaml");
const argv = process.argv.slice(2);
const avec = (n) => argv.includes(`--${n}`);
const PORT = 3000;

function finir(message, code = 1) { console[code ? "error" : "log"](message); process.exit(code); }

const V = join(RACINE_STUDIO, "kairn", "videos", argv[0] ?? "");
if (!argv[0] || argv[0].startsWith("--") || !existsSync(V)) finir("Usage : npm run exemple -- <nom de la vidéo> [--lancer] [--filmer]");
// plan.json après le tournage, plan-prevu.json avant
const fichierPlan = ["plan.json", "plan-prevu.json"].map((f) => join(V, f)).find(existsSync);
const plan = fichierPlan ? JSON.parse(readFileSync(fichierPlan, "utf8")) : {};
const compte = plan.compte ?? "kairn";
const langue = plan.langue ?? "fr";
const config = parse(readFileSync(cheminsCompte(compte).montage, "utf8"));
const phrase = plan.exemple ?? lireExemple(existsSync(join(V, "script.md")) ? readFileSync(join(V, "script.md"), "utf8") : "");
if (!phrase) finir("Pas d'exemple : écris une phrase courte sous « ## Exemple » dans script.md, ou « exemple » dans plan.json.");
if (phrase.length > LONGUEUR_MAX) finir(`Exemple trop long (${phrase.length} caractères, ${LONGUEUR_MAX} au plus) : « ${phrase} »`);

const sortie = join(EXEMPLES, compte, cleExemple(phrase, langue));
const fiche = join(sortie, "exemple.json");
const lireFiche = () => JSON.parse(readFileSync(fiche, "utf8"));
const genere = existsSync(fiche);
const filme = genere && lireFiche().resultat && existsSync(join(sortie, "depot.mp4"));
console.log(`Exemple : ${phrase}\nCache   : ${sortie}`);
if (genere) { const f = lireFiche(); console.log(`Déjà généré le ${f.genereLe.slice(0, 10)} : ${f.questions.length} questions, ${f.coutUsd} $`); }
if (filme && !avec("filmer")) finir("Tout est là, rien à faire. --filmer refait les images, gratuitement.", 0);
const { depot_app, cout_estime_usd, appels_max } = config.exemple;
if (!genere && !avec("lancer")) finir(`À générer : environ ${cout_estime_usd} $ (${appels_max} appels au modèle au plus). Pour dépenser : npm run exemple -- ${argv[0]} --lancer`, 0);

const app = resolve(RACINE_PRINCIPALE, depot_app);
const tsx = join(app, "node_modules", "tsx", "dist", "cli.mjs");
if (!existsSync(tsx)) finir(`Dépôt de l'app introuvable ou sans ses dépendances : ${app}`);
mkdirSync(sortie, { recursive: true });
const etape = (nom, options = {}) => execFileSync("node", [tsx, join(ICI, "depot", "exemple.ts"), "--etape", nom, "--phrase", phrase, "--langue", langue, "--sortie", sortie], { cwd: app, encoding: "utf8", stdio: ["ignore", options.lire ? "pipe" : "inherit", "inherit"] });
const occupe = () => new Promise((ok) => { const s = createConnection(PORT, "127.0.0.1"); s.on("connect", () => { s.destroy(); ok(true); }); s.on("error", () => ok(false)); });

// Un serveur déjà lancé a ses propres réglages : rien ne dit qu'il plafonne les appels
if (await occupe()) finir(`Le port ${PORT} est pris : ferme le serveur de l'app, la commande lance le sien.`);
const { appelsDuJour, dejaDepose } = JSON.parse(etape("verifier", { lire: true }).trim().split("\n").at(-1));
const payant = !genere && !dejaDepose;
const serveur = spawn("node", [join(app, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", String(PORT)], {
  cwd: app,
  env: {
    ...process.env, ASSETS_PREVIEW: "1", SWC_NATIVE_BINDING_CACHE: join(app, "node_modules", ".cache", "swc-native"),
    MOCK_AI: payant ? "false" : "true", AI_ENABLED: payant ? "true" : "false",
    AI_DAILY_CALL_CAP_PAR_COMPTE: String(appelsDuJour + appels_max),
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let journal = "";
for (const flux of [serveur.stdout, serveur.stderr]) flux.on("data", (d) => { journal += d; });
const arreter = () => (process.platform === "win32" ? spawnSync("taskkill", ["/T", "/F", "/PID", String(serveur.pid)], { stdio: "ignore" }) : serveur.kill());
process.on("SIGINT", () => { arreter(); process.exit(1); });

try {
  process.stdout.write("App en local…");
  const limite = Date.now() + 120_000;
  for (;;) {
    if (serveur.exitCode !== null) throw new Error("le serveur de l'app s'est arrêté");
    if (Date.now() > limite) throw new Error("le serveur de l'app ne répond pas");
    if (await fetch(`http://localhost:${PORT}/`, { signal: AbortSignal.timeout(60_000) }).then((r) => r.ok, () => false)) break;
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  console.log(" prête");
  if (!genere) {
    console.log(payant ? "Dépôt réel et génération…" : "Phrase déjà déposée sur le compte de démonstration : questions relues, sans payer.");
    etape("generer");
    const f = lireFiche();
    console.log(`${f.questions.length} questions, ${f.appels} appels, ${f.coutUsd} $`);
  }
  console.log("Images…");
  etape("filmer");
  console.log(`Exemple prêt : ${sortie}`);
} catch (e) {
  writeFileSync(join(sortie, "serveur.log"), journal);
  console.error(`Échec : ${e.message.split("\n")[0]}\nJournal de l'app : ${join(sortie, "serveur.log")}\nCe qui est payé est gardé : relance la même commande.`);
  process.exitCode = 1;
} finally { arreter(); }
