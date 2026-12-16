#!/usr/bin/env node
// Du rush à la vidéo montée, en une commande (mode d'emploi : docs/regles/montage.md).
//   npm run monter -- 2                  dossier kairn/videos/2 ; le crée avec un script.md à remplir s'il n'existe pas
//   npm run monter -- 2 --avant-tournage sans rush : l'exemple et le plan prévus depuis le script seul
//   npm run monter -- 2 --plan           s'arrête après le plan, avant le rendu
//   npm run monter -- 2 --forcer 6:2     impose la prise 2 de la ligne 6 (retenu dans derush/reglages.json)
//   npm run monter -- 2 --replan         repropose le plan ; l'ancien est gardé à côté
//   npm run monter -- 2 --rush <fichier> rush rangé ailleurs que dans rush/
//   npm run monter -- 2 --nettoyer       supprime travail/ (tout se refait), garde rush, plan et sorties
// Chaque étape note ce dont elle est partie (travail/etat.json) : relancer reprend à la première étape pas finie ou
// dont l'entrée a changé. Le rendu avance ligne par ligne : une correction du plan ne refait que les lignes touchées.
// Coût : 0 $. Appels extérieurs : la transcription (Groq, quota gratuit) et, si le script n'a pas d'exemple, sa
// proposition (abonnement Claude). L'exemple s'enregistre à part, par npm run exemple : lui seul coûte.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cheminsCompte, EXEMPLES, horsGit, RACINE_STUDIO } from "../../moteur/lib/chemins.mjs";
import { cleExemple, demandeDExemple, lireExemple, LONGUEUR_MAX } from "./lib/exemple.mjs";
import { calerEdl, capturesDuPlan, decrire, edlPrevu, erreursDuPlan, FPS, lireMarques, proposerPlan, reservesDuPlan, resoudre, sonsDuMontage, suivreLeDerush, veutLExemple } from "./lib/plan.mjs";
import { assemblerVoix, commandeSegment, natureDuRush } from "./lib/prise.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const REMOTION = join(ICI, "remotion");
const { parse: lireYaml } = createRequire(join(RACINE_STUDIO, "moteur", "package.json"))("yaml");

const argv = process.argv.slice(2);
const arg = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const avec = (n) => argv.includes(`--${n}`);
const nomVideo = argv[0];

class Arret extends Error {} // message destiné à Romain, sans pile d'appels

const lire = (f) => JSON.parse(readFileSync(f, "utf8"));
const ecrire = (f, v) => writeFileSync(f, JSON.stringify(v, null, 1) + "\n");
/** Plan écrit pour être corrigé à la main : un élément par ligne. */
const ecrirePlan = (f, plan) => writeFileSync(f, JSON.stringify(plan, null, 2).replace(/\{[^{}]*\}/g, (o) => { const court = o.replace(/\s*\n\s*/g, " "); return court.length <= 110 ? court : o; }) + "\n");
const cle = (...v) => createHash("sha1").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const empreinte = (f) => (existsSync(f) ? cle(readFileSync(f, "utf8")) : null);
const empreinteCode = (...fichiers) => cle(fichiers.map((f) => empreinte(join(ICI, f))));
const secondes = (ms) => (ms >= 60000 ? `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s` : `${(ms / 1000).toFixed(1)} s`);

function lancer(commande, args, options = {}) {
  const r = spawnSync(commande, args, { encoding: "utf8", maxBuffer: 1 << 28, ...options });
  if (r.error) throw new Error(`${commande} : ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${basename(commande)} a échoué (code ${r.status})\n${(r.stderr || r.stdout || "").toString().trim().split("\n").slice(-12).join("\n")}`);
  return r.stdout;
}
const python = (script, ...args) => lancer("python", [join(ICI, script), ...args.map(String)], { env: { ...process.env, PYTHONIOENCODING: "utf8" } });
const sonder = (f) => JSON.parse(lancer("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", f]));

// Par défaut, Remotion prend la moitié de la mémoire libre pour relire la prise, et plante quand elle vient à manquer
const CACHE_VIDEO = `--offthreadvideo-cache-size-in-bytes=${300 * 1024 * 1024}`;

const GABARIT_SCRIPT = `# Vidéo

## Exemple

## Script final (une ligne = un plan)

Une phrase courte par ligne, numérotée. La première est l'accroche : elle devient le titre.
Un mot **en gras** est surligné dans les sous-titres ; sans gras, la commande choisit.
Sous « Exemple », la phrase que la vidéo suit du début à la fin ; vide, la commande en propose une.

`;

async function main() {
  if (!nomVideo || nomVideo.startsWith("--")) throw new Arret("Usage : npm run monter -- <nom de la vidéo> [--avant-tournage] [--plan] [--replan] [--forcer 6:2] [--rush <fichier>] [--nettoyer]");
  const V = join(RACINE_STUDIO, "kairn", "videos", nomVideo);
  const T = join(V, "travail");
  const D = join(V, "derush");
  const SITE = join(T, "site");
  const PUBLIC = join(SITE, "public");
  const IMAGES = join(T, "images");

  if (avec("nettoyer")) {
    rmSync(T, { recursive: true, force: true });
    return console.log(`${T} supprimé. La prochaine commande refera tout depuis le rush.`);
  }
  const scriptMd = join(V, "script.md");
  if (!existsSync(scriptMd)) {
    mkdirSync(join(V, "rush"), { recursive: true });
    writeFileSync(scriptMd, GABARIT_SCRIPT);
    throw new Arret(`Dossier créé : ${V}\n  1. écris le script dans script.md\n  2. dépose le rush dans rush/\n  3. relance la même commande`);
  }
  const md = readFileSync(scriptMd, "utf8");
  const script = [...(md.split(/^## /m).find((s) => s.startsWith("Script final")) ?? "").matchAll(/^\d+\.\s+(.+)$/gm)].map((m) => lireMarques(m[1].trim()));
  const fichierPrevu = join(V, "plan-prevu.json");
  /** L'exemple : celui du script, sinon celui du plan prévu, sinon une proposition du modèle. */
  const choisirExemple = async (langue) => {
    const ecrit = lireExemple(md) ?? (existsSync(fichierPrevu) ? lire(fichierPrevu).exemple : null);
    if (ecrit) return ecrit;
    process.stdout.write("  > exemple proposé…");
    try {
      const { appelerTache } = await import("../../moteur/lib/modeles.mjs");
      const { resultat } = await appelerTache("montage-exemple", demandeDExemple(script.map((l) => l.texte), langue));
      const phrase = resultat.phrase.trim();
      if (!phrase || phrase.length > LONGUEUR_MAX) throw new Error(`phrase de ${phrase.length} caractères`);
      console.log(` ${phrase}`);
      return phrase;
    } catch (e) {
      console.log(` échec (${e.message.split("\n")[0].slice(0, 120)}). Écris une phrase sous « ## Exemple » dans script.md : sans elle, l'app n'est pas montrée.`);
      return null;
    }
  };
  const reglagesDe = (compte) => {
    const config = lireYaml(readFileSync(cheminsCompte(compte).montage, "utf8"));
    return { config, da: lire(join(cheminsCompte(compte).daMontage, `${config.da}.json`)) };
  };
  const montrer = (plan) => { for (const l of plan.lignes) console.log(`  ${String(l.ligne).padStart(2)}. ${l.texte}\n      → ${decrire(l.visuel)}`); };

  if (avec("avant-tournage")) {
    if (!script.length) throw new Arret("script.md : aucune ligne numérotée sous « ## Script final »");
    const compte = arg("compte") ?? "kairn";
    const langue = arg("langue") ?? "fr";
    const prevu = edlPrevu(script.map((l) => l.texte));
    const plan = proposerPlan(prevu, calerEdl(prevu), { compte, ...reglagesDe(compte), langue, script, exemple: await choisirExemple(langue) });
    ecrirePlan(fichierPrevu, { ...plan, lire: "Plan prévu avant le tournage, durées estimées. Au montage, plan.json est reproposé depuis la vraie prise ; seul « exemple » est repris d'ici." });
    console.log(`\nExemple : ${plan.exemple ?? "aucun"}\n`);
    montrer(plan);
    return console.log(`\nPlan prévu : ${fichierPrevu}${veutLExemple(plan) ? `\nL'exemple te convient ? npm run exemple -- ${nomVideo}` : ""}`);
  }

  const libre = statfsSync(V);
  const go = (libre.bavail * libre.bsize) / 1e9;
  if (go < 2) throw new Arret(`Plus que ${go.toFixed(1)} Go libres sur le disque : il en faut 2. « npm run monter -- <ancienne vidéo> --nettoyer » en rend.`);
  for (const d of [D, T, PUBLIC, IMAGES, join(V, "sortie")]) mkdirSync(d, { recursive: true });

  // --- Reprise : une étape dont l'entrée n'a pas changé et dont la sortie existe n'est pas refaite
  const fichierEtat = join(T, "etat.json");
  const etat = existsSync(fichierEtat) ? lire(fichierEtat) : {};
  const noter = (nom, valeur) => { etat[nom] = valeur; ecrire(fichierEtat, etat); };
  const debutTotal = Date.now();
  const temps = [];
  async function etape(nom, entree, sorties, faire) {
    if (etat[nom] === entree && sorties.every((s) => existsSync(s))) return console.log(`  = ${nom}`);
    const t0 = Date.now();
    process.stdout.write(`  > ${nom}…`);
    await faire();
    noter(nom, entree);
    temps.push([nom, Date.now() - t0]);
    console.log(` ${secondes(Date.now() - t0)}`);
  }

  console.log(`Vidéo ${nomVideo}`);

  // --- 1. Rush : un fichier, ou plusieurs mis bout à bout dans l'ordre de leurs noms
  if (arg("rush")) noter("rushAilleurs", resolve(arg("rush")));
  const dossierRush = join(V, "rush");
  const fichiers = etat.rushAilleurs ? [etat.rushAilleurs] : (existsSync(dossierRush) ? readdirSync(dossierRush) : []).filter((f) => /\.(mp4|mov|m4v)$/i.test(f)).sort(new Intl.Collator("fr", { numeric: true }).compare).map((f) => join(dossierRush, f));
  if (!fichiers.length) throw new Arret(`Aucun rush. Dépose la vidéo du téléphone (.mp4 ou .mov) dans ${dossierRush}`);
  for (const f of fichiers) if (!existsSync(f)) throw new Arret(`Rush introuvable : ${f}`);
  const idRush = cle(fichiers.map((f) => [basename(f), statSync(f).size, Math.round(statSync(f).mtimeMs)]));
  let rush = fichiers[0];
  if (fichiers.length > 1) {
    rush = join(T, "rush-assemble.mp4");
    await etape(`rush (${fichiers.length} fichiers mis bout à bout)`, cle(idRush, empreinteCode("lib/prise.mjs")), [rush], () => {
      const morceaux = fichiers.map((f, k) => {
        const m = join(T, `rush-${k}.mkv`);
        const n = natureDuRush(sonder(f));
        if (!n.son) throw new Arret(`${basename(f)} n'a pas de son`);
        lancer("ffmpeg", ["-v", "error", "-y", "-i", f, "-vf", n.filtre, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-af", "aresample=async=1:first_pts=0", "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "1", "-shortest", m]);
        return m;
      });
      const liste = join(T, "rush.txt");
      writeFileSync(liste, morceaux.map((m) => `file '${m.replace(/\\/g, "/")}'`).join("\n"));
      lancer("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", liste, "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", rush]);
      for (const m of morceaux) rmSync(m);
    });
  }
  const nature = natureDuRush(sonder(rush));
  if (!nature.son) throw new Arret(`Le rush n'a pas de son : ${rush}`);
  for (const r of new Set(fichiers.flatMap((f) => natureDuRush(sonder(f)).reserves))) console.log(`  ! ${r}`);

  // --- 2. Transcription (Groq, quota gratuit) et dérush
  const audio = join(D, "audio.mp3");
  const transcription = join(D, "transcription.json");
  // first_pts=0 : le son d'un téléphone commence souvent quelques images après la vidéo ; sans ce calage, la coupe tombe trop tôt
  await etape("audio", cle(idRush, "cale"), [audio], () => lancer("ffmpeg", ["-v", "error", "-y", "-i", rush, "-vn", "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio]));
  const langue = existsSync(join(V, "plan.json")) ? lirePlan(join(V, "plan.json")).langue ?? "fr" : arg("langue") ?? "fr";
  await etape("transcription", cle(idRush, langue, "cale"), [transcription], () => lancer("node", [join(ICI, "transcrire.mjs"), audio, transcription, "--langue", langue]));
  const reglages = join(D, "reglages.json");
  if (arg("forcer")) {
    const r = existsSync(reglages) ? lire(reglages) : {};
    for (const x of arg("forcer").split(",")) { const [l, p] = x.split(":").map(Number); r.forcer = { ...r.forcer, [l]: p }; }
    ecrire(reglages, r);
  }
  const fichierEdl = join(D, "edl.json");
  await etape("derush", cle(empreinte(scriptMd), empreinte(transcription), empreinte(reglages), empreinte(join(D, "corrections.json")), empreinteCode("derush.mjs", "lib/derush.mjs", "corrections.json")), [fichierEdl], () =>
    lancer("node", [join(ICI, "derush.mjs"), "--video", `videos/${nomVideo}`, "--rush", rush]));
  const edl = lire(fichierEdl);
  for (const m of edl.manquantes ?? []) console.log(`  ! ligne ${m.ligne} absente du rush, laissée de côté : « ${m.texte} »`);
  for (const r of edl.reserves ?? []) console.log(`  ! ${r}`);
  const cale = calerEdl(edl);

  // --- 3. Prise montée (1080 × 1920, 30 i/s) et voix, coupées sur les mêmes images
  const prise = join(PUBLIC, "prise.mp4");
  const voixBrute = join(T, "voix-brute.wav");
  const voix = join(T, "voix.wav");
  const clePrise = cle(idRush, cale, empreinteCode("lib/prise.mjs"));
  await etape("prise", clePrise, [prise, voixBrute], () => {
    const morceaux = [];
    const pcm = [];
    cale.sequence.forEach((s, k) => {
      const video = join(T, `segment-${String(k).padStart(3, "0")}.mp4`);
      const { image, son } = commandeSegment(rush, s, nature, video);
      lancer("ffmpeg", image);
      pcm.push(lancer("ffmpeg", son, { encoding: "buffer" }));
      morceaux.push(video);
    });
    const liste = join(T, "segments.txt");
    writeFileSync(liste, morceaux.map((m) => `file '${m.replace(/\\/g, "/")}'`).join("\n"));
    lancer("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", liste, "-c", "copy", "-movflags", "+faststart", prise]);
    writeFileSync(voixBrute, assemblerVoix(pcm, cale.sequence.map((s) => s.images)));
    for (const m of morceaux) rmSync(m);
    const n = Number(sonder(prise).streams[0].nb_frames);
    if (n !== cale.images) throw new Error(`prise : ${n} images au lieu de ${cale.images}`);
  });
  await etape("voix", cle(clePrise, empreinteCode("traiter-audio.py")), [voix], () => python("traiter-audio.py", voixBrute, voix, "--reglage", "A"));
  const modeles = horsGit("kairn", "montage", "modeles");
  const fichierVisage = join(T, "visage.json");
  await etape("visage", cle(clePrise, empreinteCode("visage.py")), [fichierVisage], () => python("visage.py", prise, fichierVisage, "--modeles", modeles));
  const visage = lire(fichierVisage);

  // --- 4. Plan : proposé une fois, ensuite c'est celui de Romain
  const fichierPlan = join(V, "plan.json");
  const compte = arg("compte") ?? "kairn";
  if (avec("replan") && existsSync(fichierPlan)) {
    let k = 1;
    while (existsSync(join(V, `plan-ancien-${k}.json`))) k += 1;
    renameSync(fichierPlan, join(V, `plan-ancien-${k}.json`));
    console.log(`  ancien plan gardé : plan-ancien-${k}.json`);
  }
  const propose = !existsSync(fichierPlan);
  if (propose) {
    const { config, da } = reglagesDe(compte);
    ecrirePlan(fichierPlan, proposerPlan(edl, cale, { compte, config, da, langue, script, exemple: await choisirExemple(langue) }));
    console.log("  > plan proposé : plan.json");
  }
  const plan = lirePlan(fichierPlan);
  const suivies = propose ? [] : suivreLeDerush(plan, edl, etat.textes);
  if (suivies.length) {
    ecrirePlan(fichierPlan, plan);
    console.log(`  plan.json : texte mis à jour d'après le nouveau dérush, ligne${suivies.length > 1 ? "s" : ""} ${suivies.join(", ")}`);
  }
  noter("textes", Object.fromEntries(edl.lignes.map((l) => [l.numero, l.texte])));
  const chemins = cheminsCompte(plan.compte);
  const config = lireYaml(readFileSync(chemins.montage, "utf8"));
  const fichierDa = join(chemins.daMontage, `${plan.da}.json`);
  if (!existsSync(fichierDa)) throw new Arret(`plan.json : DA « ${plan.da} » inconnue (${readdirSync(chemins.daMontage).map((f) => f.replace(".json", "")).join(", ")})`);
  const da = lire(fichierDa);
  const erreurs = erreursDuPlan(plan, edl, cale, { config, da });
  if (erreurs.length) throw new Arret(`plan.json à corriger :\n${erreurs.map((e) => `  - ${e}`).join("\n")}`);
  for (const r of reservesDuPlan(plan)) console.log(`  ! ${r}`);
  if (avec("plan")) montrer(plan);
  if (avec("plan")) return console.log(`\nPlan prêt : ${fichierPlan}\nCorrige-le si besoin, puis relance sans --plan.`);

  // --- 5. Exemple, captures, masques, effets
  let fiche = null;
  if (plan.exemple) {
    const dossier = join(EXEMPLES, plan.compte, cleExemple(plan.exemple, plan.langue));
    if (existsSync(join(dossier, "exemple.json"))) fiche = lire(join(dossier, "exemple.json"));
    if (fiche?.resultat) {
      mkdirSync(join(PUBLIC, "exemple"), { recursive: true });
      for (const f of ["depot.mp4", fiche.resultat.fichier, fiche.quiz?.pose.fichier, fiche.quiz?.repondu.fichier].filter(Boolean)) copyFileSync(join(dossier, f), join(PUBLIC, "exemple", f));
    } else if (veutLExemple(plan)) throw new Arret(`L'exemple n'est pas encore enregistré dans l'app : « ${plan.exemple} »\nPour voir le coût : npm run exemple -- ${nomVideo}`);
  }
  const tailles = {};
  mkdirSync(join(PUBLIC, "captures"), { recursive: true });
  for (const { fichier, banque } of capturesDuPlan(plan, config)) {
    const source = banque ? horsGit("donnees", "assets", plan.compte, fichier) : resolve(V, fichier);
    if (!existsSync(source)) throw new Arret(`Capture introuvable : ${source}`);
    const s = sonder(source).streams.find((x) => x.width);
    tailles[fichier] = { largeur: s.width, hauteur: s.height };
    copyFileSync(source, join(PUBLIC, "captures", basename(fichier)));
  }
  const montage = resoudre(plan, edl, cale, { config, da, visage, tailles, fiche, source: "prise.mp4" });
  const fichierMontage = join(T, "montage.json");
  ecrire(fichierMontage, montage);
  for (const l of montage.lignes) {
    if (!l.masque) continue;
    const dossier = join(PUBLIC, "masques", `l${l.ligne}`);
    const { debut: masqueDebut, images: masqueImages } = l.masque;
    await etape(`masque de la ligne ${l.ligne}`, cle(clePrise, l.image, masqueDebut, masqueImages), [join(dossier, `${String(masqueImages - 1).padStart(4, "0")}.png`)], () => {
      rmSync(dossier, { recursive: true, force: true });
      // Un peu avant l'image voulue : un temps arrondi au-dessus ferait partir le masque une image trop tard
      const args = [prise, Math.max(0, (l.image + masqueDebut) / FPS - 0.01), masqueImages / FPS, dossier, "--modeles", modeles, "--echelle", 0.5];
      try { python("detourer.py", ...args); }
      catch { // mémoire saturée : le modèle léger en demande bien moins
        process.stdout.write(" modèle léger…");
        python("detourer.py", ...args, "--modele", "mobilenetv3");
      }
    });
  }
  const reperes = plan.effets === false ? { reperes: [] } : sonsDuMontage(montage);
  ecrire(join(T, "sons.json"), reperes);
  const effets = join(T, "effets.wav");
  const cleSons = cle(reperes, montage.images, empreinteCode("sfx.py"));
  await etape("effets", cleSons, [effets], () => python("sfx.py", join(T, "sons.json"), effets, "--duree", montage.images / FPS));

  // --- 6. Rendu : la composition en images, ligne par ligne ; le ffmpeg du système assemble
  if (!existsSync(join(REMOTION, "node_modules", "@remotion", "cli"))) throw new Arret("Remotion n'est pas installé : npm ci --prefix kairn/montage/remotion");
  const codeRendu = cle(empreinteArbre(join(REMOTION, "src")), empreinte(join(REMOTION, "package-lock.json")));
  const remotion = (...args) => [join(REMOTION, "node_modules", "@remotion", "cli", "remotion-cli.js"), ...args];
  await etape("composition", codeRendu, [join(SITE, "index.html")], () => {
    const neuf = join(T, "site-neuf");
    const vide = join(T, "public-vide");
    mkdirSync(vide, { recursive: true });
    lancer("node", remotion("bundle", "src/generique.ts", "--out-dir", neuf, "--public-dir", vide), { cwd: REMOTION });
    rmSync(join(neuf, "public"), { recursive: true, force: true });
    cpSync(neuf, SITE, { recursive: true, force: true });
    rmSync(neuf, { recursive: true, force: true });
  });
  poserPolices(join(PUBLIC, "polices"));

  const simultanees = Number(arg("simultane") ?? 3);
  const journal = join(T, "rendu.log");
  const clesLignes = [];
  for (const l of montage.lignes) {
    const dossier = join(IMAGES, `l${l.ligne}`);
    const captures = (l.visuel?.captures ?? []).map((c) => statSync(join(PUBLIC, c.src)).size).concat(["depot", "questions"].includes(l.visuel?.type) ? [fiche.genereLe, fiche.filmeLe] : []);
    const k = cle(clePrise, codeRendu, l, captures, da, montage.contourFlou);
    clesLignes.push(k);
    const nom = `rendu de la ligne ${l.ligne}`;
    if (etat[nom] === k && compter(dossier) !== l.images) delete etat[nom];
    await etape(nom, k, [dossier], async () => {
      // Le compositeur vidéo de Remotion plante parfois en cours de route : on recommence la ligne, une image à la fois
      for (let essai = 1; ; essai += 1) {
        rmSync(dossier, { recursive: true, force: true });
        const r = spawnSync("node", remotion("render", SITE, "Video", dossier, "--sequence", "--image-format=jpeg", "--jpeg-quality=94", `--props=${fichierMontage}`, `--frames=${l.image}-${l.image + l.images - 1}`, `--concurrency=${essai === 1 ? simultanees : 1}`, "--muted", "--log=error", CACHE_VIDEO), { cwd: REMOTION, encoding: "utf8", maxBuffer: 1 << 27 });
        if (r.status === 0 && compter(dossier) === l.images) return;
        appendFileSync(journal, `${new Date().toISOString()} ligne ${l.ligne}, essai ${essai}, ${compter(dossier)} images sur ${l.images}\n${r.stdout}${r.stderr}\n`);
        const raison = (r.stderr || r.stdout || "").trim().split("\n").filter(Boolean).slice(0, 4).join("\n");
        if (essai === 3) throw new Error(`rendu de la ligne ${l.ligne} : trois échecs de suite (${compter(dossier)} images sur ${l.images}). Les lignes finies sont gardées : relance la commande.\n${raison}`);
        process.stdout.write(` échec, essai ${essai + 1}…`);
      }
    });
  }

  // --- 7. Assemblage, mixage, contrôle
  const cleFinale = cle(clesLignes, clePrise, cleSons, empreinteCode("mixer.py", "traiter-audio.py"));
  if (etat.sortie?.cle === cleFinale && existsSync(etat.sortie.fichier)) return console.log(`\nRien n'a changé depuis ${etat.sortie.fichier}`);
  const muette = join(T, "muette.mp4");
  await etape("assemblage", cle(clesLignes), [muette], () => assembler(montage.lignes.map((l) => join(IMAGES, `l${l.ligne}`)), muette));
  const base = /^\d+$/.test(nomVideo) ? `video${nomVideo}` : nomVideo;
  let v = 1;
  while (existsSync(join(V, "sortie", `${base}-v${v}.mp4`))) v += 1;
  const sortie = join(V, "sortie", `${base}-v${v}.mp4`);
  const provisoire = join(T, "mixee.mp4");
  python("mixer.py", voix, effets, muette, provisoire);
  const fini = sonder(provisoire);
  const images = Number(fini.streams.find((s) => s.codec_type === "video").nb_frames);
  if (images !== montage.images) throw new Error(`vidéo finale : ${images} images au lieu de ${montage.images}`);
  renameSync(provisoire, sortie);
  noter("sortie", { cle: cleFinale, fichier: sortie });
  const police = join(PUBLIC, "polices", "GeistMono.ttf");
  const planche = sortie.replace(".mp4", "-controle.jpg");
  python("planche-controle.py", sortie, fichierMontage, join(ICI, "plateformes.json"), planche, "--police", police);

  console.log(`\nVidéo : ${sortie} (${(montage.images / FPS).toFixed(1)} s)`);
  console.log(`Contrôle des trois plateformes : ${planche}`);
  console.log(`Temps : ${secondes(Date.now() - debutTotal)}, dont ${temps.sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n, t]) => `${n} ${secondes(t)}`).join(", ")}`);
  if (propose) console.log(`Plan proposé par la commande : relis ${fichierPlan}, corrige, relance.`);
}

function lirePlan(f) {
  try { return lire(f); }
  catch (e) { throw new Arret(`plan.json illisible (virgule ou guillemet en trop ?) : ${e.message}`); }
}

const compter = (dossier) => (existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith(".jpeg")).length : 0);

function empreinteArbre(dossier) {
  return cle(readdirSync(dossier, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f)).sort().map((f) => [f, empreinte(join(dossier, f))]));
}

/** Polices servies à la composition : Unbounded est suivie par git, les autres viennent de kairn/polices (téléchargées). */
function poserPolices(dossier) {
  mkdirSync(dossier, { recursive: true });
  copyFileSync(join(ICI, "polices", "Unbounded[wght].ttf"), join(dossier, "Unbounded.ttf"));
  for (const f of ["Satoshi-500.woff2", "Satoshi-700.woff2", "Satoshi-900.woff2", "BricolageGrotesque.ttf", "GeistMono.ttf"]) {
    const source = horsGit("kairn", "polices", f);
    if (!existsSync(source)) throw new Arret(`Police absente : ${f}. Lance : node moteur/carrousels/scripts/telecharger-polices.mjs`);
    copyFileSync(source, join(dossier, f));
  }
}

/** Images JPEG de toutes les lignes, envoyées au ffmpeg du système : celui de Remotion plante à cette étape. */
async function assembler(dossiers, sortie) {
  const f = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-vf", "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart", sortie], { stdio: ["pipe", "ignore", "pipe"] });
  let erreur = "";
  f.stderr.on("data", (d) => { erreur += d; });
  f.stdin.on("error", () => {}); // ffmpeg arrêté en route : son code de sortie le dit
  const fin = new Promise((ok, ko) => f.on("close", (c) => (c === 0 ? ok() : ko(new Error(`ffmpeg (assemblage) : ${erreur.trim()}`)))));
  for (const d of dossiers) {
    const numero = (n) => Number(n.match(/(\d+)\.jpeg$/)[1]);
    for (const n of readdirSync(d).filter((x) => x.endsWith(".jpeg")).sort((a, b) => numero(a) - numero(b))) {
      if (!f.stdin.write(readFileSync(join(d, n)))) await Promise.race([new Promise((ok) => f.stdin.once("drain", ok)), fin]);
    }
  }
  f.stdin.end();
  await fin;
}

main().catch((e) => {
  console.error(`\n${e instanceof Arret ? e.message : `Échec : ${e.message}\nCe qui est fini est gardé : relance la même commande pour reprendre ici.`}`);
  process.exitCode = 1;
});
