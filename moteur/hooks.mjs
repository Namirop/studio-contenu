// moteur/hooks.mjs
// Étude « hooks » : pourquoi des vidéos perdent des spectateurs dans les 2 premières secondes (projets « format »).
// Rien ici ne rédige de contenu : mesures, tableaux, lifts. Voir docs/rapport-hooks-images-ia.md.
// Usage : node hooks.mjs <commande> --projet <nom> [--emettre] [--portee tous|selection]
//   etat       dry-run : ce qui manque pour chaque étape et le coût estimé (par défaut)
//   niveau1    niveau 1 (transcription + Luna) des vidéos qui n'en ont pas (nous, monsieurlingot)
//   grille     grille des 3 premières secondes (qwen-vl, 9 images) — toutes les vidéos au format
//   tailles    taille relative du texte (sous-titres, titre) par boîtes englobantes (qwen-vl)
//   audio      hook audio : mots horodatés des 12 premières secondes (Groq)
//   medias     re-télécharge les vidéos manquantes de la sélection pour le niveau 3 (Apify)
//   n3         niveau 3 (qwen-omni, vidéo native) des réussites et flops qui n'ont pas encore le leur
//   musique    musique sous la voix (demucs en local) sur la sélection
//   table      assemble la table des vidéos (traits a à g) → donnees/hooks/table.json
// `--portee selection` limite grille/audio aux réussites et flops (×2/×0,5) ; `tous` (défaut) prend tout le projet.

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { lireConfig, chargerCles } from "./moteur/lib/config.mjs";
import { nomProjet, resoudreProjet } from "./moteur/lib/projet.mjs";
import { lireConfig as lireConfigVeille } from "./lib/config.mjs";
import { journaliserCouts, usd } from "./moteur/lib/budget.mjs";
import { creerBudgetPostes, lireCumulsPostes } from "./moteur/lib/budget-postes.mjs";
import { chargerProjet, niveau2 as niveau2S, niveau3, commentaires as commentairesN4, lireAnalyse } from "./moteur/lib/format-suite.mjs";
import { chargerNiveau1Format } from "./moteur/lib/format.mjs";
import * as F from "./moteur/lib/format.mjs";
import { construireTable } from "./moteur/lib/hooks-table.mjs";
import { selectionnerHooks } from "./moteur/lib/hooks-selection.mjs";
import { grillerHook, ecrireGrilleHook, imagesHook, mesurerTailles, ecrireTailles, lireImage0 } from "./moteur/lib/hooks-grille.mjs";
import { produireHookAudio, cheminHookAudio } from "./moteur/lib/hooks-audio.mjs";
import { telechargerMedias } from "./moteur/lib/media.mjs";

const racine = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const commande = argv.find((a, i) => !a.startsWith("--") && argv[i - 1] !== "--projet" && argv[i - 1] !== "--portee") ?? "etat";
const projet = resoudreProjet(racine, nomProjet(argv));
const dataDir = projet.dataDir;
const config = lireConfig(projet.dir);
const cles = chargerCles(join(racine, "moteur"));
const emettre = argv.includes("--emettre");
const portee = argv.includes("--portee") ? argv[argv.indexOf("--portee") + 1] : "tous";
const aujourdhui = new Date().toISOString().slice(0, 10);

const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const ecrireJson = (f, o) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 1)); };
const sortie = (sous, id) => join(dataDir, "sorties", sous, `${id}.json`);
const budget = creerBudgetPostes({ apify: config.plafonds.apifyUsd, openrouter: config.plafonds.openrouterUsd }, lireCumulsPostes(dataDir));
const journalCouts = (etape) => journaliserCouts(dataDir, { date: aujourdhui, lignes: budget.lignes, extra: { etape, etude: "hooks" } });

async function enPool(items, n, f) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await f(items[i++]); }));
}

/** Contenus au format du projet (tous), avec leur compte. */
function contenus() {
  const P = chargerProjet(dataDir, config);
  return P.comptes.flatMap((x) => x.contenus.map((c) => ({ compte: x.compte, c, bruts: x.bruts.get(c.id) })));
}

/** Sélection ×2/×0,5 plafonnée à 10 (projets avec lift) ; pour un projet sans lift (nous, lingot), tout le projet. */
function idsSelection() {
  const P = chargerProjet(dataDir, config);
  if (P.comptes.every((x) => x.etat.exclusLift) && P.comptes.length) return { ids: contenus().map((x) => x.c.id), cotes: {} };
  const s = selectionnerHooks(dataDir, config);
  const cotes = {};
  for (const id of s.reussites) cotes[id] = "haut";
  for (const id of s.flops) cotes[id] = "bas";
  // Le test de sensibilité ×3 / ×0,33 est un sous-ensemble de ×2 / ×0,5 : rien de plus à traiter.
  return { ids: [...s.reussites, ...s.flops], cotes };
}

const portee_ids = () => (portee === "selection" ? new Set(idsSelection().ids) : null);
const aTraiter = () => { const p = portee_ids(); return contenus().filter((x) => !p || p.has(x.c.id)); };

const cheminMp4 = (id) => join(dataDir, "extraction", id, "n3.mp4");
const cheminVideo = (id) => join(dataDir, "videos", `${id}.mp4`);

function etat() {
  const tous = contenus();
  const sel = idsSelection();
  const manque = (f) => (xs) => xs.filter((x) => !f(x.c.id));
  const dispo = (sous) => (id) => existsSync(sortie(sous, id));
  const N = tous.length;
  const grille = manque(dispo("hook-grille"))(tous).length;
  const audio = tous.filter((x) => !existsSync(cheminHookAudio(dataDir, x.c.id))).length;
  const selContenus = tous.filter((x) => sel.ids.includes(x.c.id));
  const sansN3 = selContenus.filter((x) => !existsSync(sortie("niveau3", x.c.id)));
  const sansMedia = sansN3.filter((x) => !existsSync(cheminMp4(x.c.id)) && !existsSync(cheminVideo(x.c.id)));
  const sansMusique = selContenus.filter((x) => !(existsSync(join(dataDir, "sorties", "hook-musique.jsonl")) && readFileSync(join(dataDir, "sorties", "hook-musique.jsonl"), "utf8").includes(`"${x.c.id}"`)));
  const sansN1 = tous.filter((x) => !existsSync(sortie("niveau1", x.c.id))).length;
  const prix = lireConfigVeille(racine).couts.apifyTiktok;
  const L = [
    `Projet « ${projet.nom} » — ${N} vidéos au format, sélection réussites + flops : ${sel.ids.length}.`,
    `  niveau 1 manquant          : ${sansN1}`,
    `  grille hook manquante      : ${grille}   → ~${usd(grille * 0.0007)} (qwen-vl, 9 images)`,
    `  hook audio manquant        : ${audio}   → ~${usd(audio * 12 * 0.04 / 3600)} (Groq, 12 s par vidéo)`,
    `  niveau 3 manquant (sélection) : ${sansN3.length}   → ~${usd(sansN3.length * 0.014)} (qwen-omni)`,
    `    dont sans fichier vidéo  : ${sansMedia.length}   → re-téléchargement ≤ ${usd(sansMedia.length * (prix.clockworks.parVideo + prix.telechargement))} (apidojo ${usd(sansMedia.length * prix.apidojo.parVideo)} si ça passe)`,
    `  musique (demucs, local)    : ${sansMusique.length} vidéos de la sélection, ~10 s de CPU chacune, 0 $`,
    `Budget du projet : plafonds Apify ${usd(config.plafonds.apifyUsd)} / OpenRouter ${usd(config.plafonds.openrouterUsd)}.`,
  ];
  console.log(L.join("\n"));
}

async function grille() {
  const n1 = chargerNiveau1Format(dataDir);
  const taches = aTraiter().filter((x) => !existsSync(sortie("hook-grille", x.c.id)));
  console.log(`Grille du hook — ${taches.length} vidéos à décrire (portée ${portee}).`);
  if (!emettre) { console.log(`Dry-run : ~${usd(taches.length * 0.0007)}. --emettre pour lancer.`); return; }
  const journal = {};
  await enPool(taches, 5, async ({ compte, c }) => {
    if (!budget.peutPoste("modeles", 0.01)) return;
    const v = n1[c.id] ?? {};
    try {
      const r = await grillerHook({ dataDir, id: c.id, contexte: { personnage: v.personnage, hook_visuel: v.hook_visuel, legende: c.texte }, cles, budget });
      ecrireGrilleHook(dataDir, c.id, { compte, modele: r.modele, coutUsd: r.coutUsd, valeur: r.valeur });
      journal.ok = (journal.ok ?? 0) + 1;
    } catch (e) { journal[e.message.slice(0, 60)] = (journal[e.message.slice(0, 60)] ?? 0) + 1; }
  });
  console.log("Statuts :", JSON.stringify(journal), `— modèles ${usd(budget.lignes.modeles)}`);
  journalCouts("hooks-grille");
}

/** Taille relative du texte (sous-titres, titre) : boîtes englobantes qwen-vl sur une image par vidéo. */
async function tailles() {
  const taches = aTraiter().filter((x) => !existsSync(sortie("hook-tailles", x.c.id)) && existsSync(sortie("hook-grille", x.c.id)));
  console.log(`Taille du texte — ${taches.length} vidéos (1 appel qwen-vl chacune, ~${usd(taches.length * 0.0001)}).`);
  if (!emettre) { console.log("Dry-run. --emettre pour lancer."); return; }
  const journal = {};
  await enPool(taches, 6, async ({ c }) => {
    try {
      const grille = lireJson(sortie("hook-grille", c.id)).valeur;
      const r = await mesurerTailles({ dataDir, id: c.id, grille, cles, budget });
      ecrireTailles(dataDir, c.id, r);
      journal.ok = (journal.ok ?? 0) + 1;
    } catch (e) { journal[e.message.slice(0, 60)] = (journal[e.message.slice(0, 60)] ?? 0) + 1; }
  });
  console.log("Statuts :", JSON.stringify(journal), `— modèles ${usd(budget.lignes.modeles)}`);
  journalCouts("hooks-tailles");
}

/** Vérifie sur la 1re image (0 s) la présence réelle du titre fixe. */
async function image0() {
  const taches = aTraiter().filter((x) => !existsSync(sortie("hook-image0", x.c.id)) && existsSync(sortie("hook-grille", x.c.id)));
  console.log(`Image 0 — ${taches.length} vidéos (~${usd(taches.length * 0.0001)}).`);
  if (!emettre) { console.log("Dry-run. --emettre pour lancer."); return; }
  const journal = {};
  await enPool(taches, 6, async ({ c }) => {
    try {
      const r = await lireImage0({ dataDir, id: c.id, grille: lireJson(sortie("hook-grille", c.id)).valeur, cles, budget });
      ecrireJson(sortie("hook-image0", c.id), { id: c.id, ...r });
      journal.ok = (journal.ok ?? 0) + 1;
    } catch (e) { journal[e.message.slice(0, 60)] = (journal[e.message.slice(0, 60)] ?? 0) + 1; }
  });
  console.log("Statuts :", JSON.stringify(journal), `— modèles ${usd(budget.lignes.modeles)}`);
  journalCouts("hooks-image0");
}

async function audio() {
  const taches = aTraiter().filter((x) => !existsSync(cheminHookAudio(dataDir, x.c.id)));
  console.log(`Hook audio — ${taches.length} vidéos (portée ${portee}).`);
  if (!emettre) { console.log(`Dry-run : ~${usd(taches.length * 12 * 0.04 / 3600)}. --emettre pour lancer.`); return; }
  const journal = {};
  await enPool(taches, 2, async ({ c }) => {
    try {
      const r = await produireHookAudio({ dataDir, id: c.id, cleGroq: cles.groq ?? process.env.GROQ_API_KEY, analyse: lireAnalyse(dataDir, c.id) });
      budget.ajouter("groq", r.cout);
      journal[r.statut] = (journal[r.statut] ?? 0) + 1;
    } catch (e) { journal[e.message.slice(0, 60)] = (journal[e.message.slice(0, 60)] ?? 0) + 1; }
  });
  console.log("Statuts :", JSON.stringify(journal), `— Groq ${usd(budget.lignes.groq)}`);
  journalCouts("hooks-audio");
}

async function medias() {
  const sel = idsSelection();
  const tous = contenus().filter((x) => sel.ids.includes(x.c.id));
  const manquants = tous.filter((x) => !existsSync(sortie("niveau3", x.c.id)) && !existsSync(cheminMp4(x.c.id)) && !existsSync(cheminVideo(x.c.id)));
  console.log(`Médias manquants pour le niveau 3 : ${manquants.length}.`);
  if (!emettre || !manquants.length) { if (!emettre) console.log("Dry-run. --emettre pour re-télécharger."); return; }
  const veilleConfig = lireConfigVeille(racine);
  const gestionnaire = F.gestionnaireProjet(config);
  const bud = { ajouter: (k, v) => budget.ajouter(k, v), peut: () => true, peutPoste: () => true };
  const j = await telechargerMedias({ contenus: manquants.map((x) => x.c), cles: { apify: gestionnaire.courante().token }, veilleConfig, budget: bud, dataDir, gestionnaire });
  console.log("Téléchargements :", JSON.stringify(j), `— Apify ${usd(budget.lignes.apify)}`);
  journalCouts("hooks-medias");
}

async function n3() {
  const sel = idsSelection();
  const aFaire = sel.ids.filter((id) => !existsSync(sortie("niveau3", id)));
  console.log(`Niveau 3 — ${aFaire.length} vidéos de la sélection sans niveau 3.`);
  if (!emettre) { console.log(`Dry-run : ~${usd(aFaire.length * 0.014)}. --emettre pour lancer.`); return; }
  const journal = await niveau3({ dataDir, config, cles, budget, ids: aFaire, cotes: sel.cotes });
  const par = {}; for (const j of journal) par[j.statut] = (par[j.statut] ?? 0) + 1;
  console.log("Statuts :", JSON.stringify(par), `— modèles ${usd(budget.lignes.modeles)}`);
  for (const j of journal.filter((x) => x.statut !== "ok")) console.log(`  ${j.id} : ${j.statut} ${j.detail ?? ""}`);
  journalCouts("hooks-n3");
  // Les vidéos d'origine ne servent plus (la copie réduite n3.mp4 est gardée) : libère le disque.
  for (const id of aFaire) if (existsSync(cheminMp4(id)) && existsSync(cheminVideo(id)) && !projet.nom.match(/^(nous)$/)) rmSync(cheminVideo(id), { force: true });
}

function musique() {
  const sel = idsSelection();
  const fichier = join(dataDir, "sorties", "hook-musique.jsonl");
  const deja = existsSync(fichier) ? new Set(readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).id)) : new Set();
  const aFaire = sel.ids.filter((id) => !deja.has(id) && existsSync(join(dataDir, "extraction", id, "audio.mp3")));
  console.log(`Musique — ${aFaire.length} vidéos à mesurer (demucs htdemucs, CPU, 30 premières secondes).`);
  if (!emettre) { console.log("Dry-run : local, 0 $. --emettre pour lancer."); return; }
  mkdirSync(join(fichier, ".."), { recursive: true });
  const py = join(racine, ".venv-demucs", "Scripts", "python.exe");
  for (let i = 0; i < aFaire.length; i += 20) {
    const lot = aFaire.slice(i, i + 20).map((id) => `${id}=${join(dataDir, "extraction", id, "audio.mp3")}`);
    const r = spawnSync(py, [join(racine, "scripts", "separer-musique.py"), fichier, "30", ...lot], { stdio: "inherit" });
    if (r.status !== 0) { console.error("demucs a échoué sur un lot."); process.exitCode = 1; return; }
    console.log(`  ${Math.min(i + 20, aFaire.length)}/${aFaire.length}`);
  }
}

async function niveau2() {
  const n = contenus().filter((x) => !existsSync(sortie("niveau2", x.c.id))).length;
  console.log(`Niveau 2 (sous-titres, 3 images, qwen-vl) — ${n} vidéos, ~${usd(n * 0.001)}.`);
  if (!emettre) { console.log("Dry-run. --emettre pour lancer."); return; }
  const journal = await niveau2S({ dataDir, config, cles, budget });
  const par = {}; for (const j of journal) par[j.statut] = (par[j.statut] ?? 0) + 1;
  console.log("Statuts :", JSON.stringify(par), `— modèles ${usd(budget.lignes.modeles)}`);
  journalCouts("hooks-niveau2");
}

async function niveau1() {
  if (!emettre) { console.log("Dry-run : niveau 1 (Groq + Luna) ~0,01 $ par vidéo. --emettre pour lancer."); return; }
  const journal = await F.niveau1({ dataDir, config, cles, budget, racineVideo: racine });
  const par = {}; for (const j of journal) par[j.statut] = (par[j.statut] ?? 0) + 1;
  console.log("Statuts :", JSON.stringify(par), `— modèles ${usd(budget.lignes.modeles)}, Groq/transcription ${usd(budget.lignes.groq)}`);
  journalCouts("hooks-niveau1");
}

async function commentaires() {
  const ids = contenus().map((x) => x.c.id);
  const veilleConfig = lireConfigVeille(racine);
  const n = ids.length * veilleConfig.tiktok.commentairesParVideo;
  console.log(`Commentaires (niveau 4) — ${ids.length} vidéos, ~${n} commentaires, ~${usd(n * veilleConfig.couts.apifyTiktok.commentaire)} + classement ~${usd(ids.length * 0.003)}.`);
  if (!emettre) { console.log("Dry-run. --emettre pour lancer."); return; }
  const gestionnaire = F.gestionnaireProjet(config);
  const journal = await commentairesN4({ dataDir, config, veilleConfig, cles, budget, gestionnaire, ids });
  const par = {}; for (const j of journal) par[j.statut] = (par[j.statut] ?? 0) + 1;
  console.log("Statuts :", JSON.stringify(par), `— Apify ${usd(budget.lignes.apify)}, modèles ${usd(budget.lignes.modeles)}`);
  journalCouts("hooks-commentaires");
}

/** Table des vidéos (traits a à g) + sélection ×2 et ×3 → donnees/hooks/{table,selection}.json. */
function table() {
  const P = chargerProjet(dataDir, config);
  const sansLift = P.comptes.every((x) => x.etat.exclusLift);
  let args = {};
  let sel2 = null, sel3 = null;
  if (!sansLift) {
    sel2 = selectionnerHooks(dataDir, config, { hi: 2, lo: 0.5 });
    sel3 = selectionnerHooks(dataDir, config, { hi: 3, lo: 1 / 3 });
    const cotes = {}, cotes3 = {}, liftParId = {};
    for (const id of sel2.reussites) cotes[id] = "haut";
    for (const id of sel2.flops) cotes[id] = "bas";
    for (const id of sel3.reussites) cotes3[id] = "haut";
    for (const id of sel3.flops) cotes3[id] = "bas";
    for (const x of Object.values(sel2.parCompte)) Object.assign(liftParId, x.lifts);
    args = { liftParId, cotes, cotes3 };
  }
  const lignes = construireTable(dataDir, config, args);
  ecrireJson(join(dataDir, "hooks", "table.json"), lignes);
  if (sel2) ecrireJson(join(dataDir, "hooks", "selection.json"), { x2: sel2, x3: sel3 });
  console.log(`Table : ${lignes.length} vidéos${sel2 ? `, ${sel2.reussites.length} réussites / ${sel2.flops.length} flops (×2 / ×0,5), ${sel3.reussites.length} / ${sel3.flops.length} (×3 / ×0,33)` : ""} → ${join(dataDir, "hooks", "table.json")}`);
}

/** Rapport docs/rapport-hooks-images-ia.md + planche HTML (nécessite `table` sur les trois projets). */
async function rapport() {
  const { assembler } = await import("./moteur/lib/hooks-document.mjs");
  const docsDir = join(racine, "docs");
  const r = assembler(racine, { docsDir });
  mkdirSync(docsDir, { recursive: true });
  writeFileSync(join(docsDir, "rapport-hooks-images-ia.md"), r.md);
  ecrireJson(join(racine, "projets", "lapiedetective", "donnees", "hooks", "analyse.json"), { x2: r.res.x2.map(({ cle, groupe, libelle, contraste, confiance, intra }) => ({ cle, groupe, libelle, ...contraste, parCompte: undefined, confiance, intra })), x3: r.res.x3.map(({ cle, groupe, libelle, contraste, confiance, intra }) => ({ cle, groupe, libelle, ...contraste, parCompte: undefined, confiance, intra })), couts: r.co });
  console.log(`Rapport : ${join(docsDir, "rapport-hooks-images-ia.md")} (${r.md.length} caractères) + planche. Coût réel de l'étude : ${usd(r.co.total)}.`);
}

const COMMANDES = { image0, niveau2, rapport, tailles, table, commentaires, etat, niveau1, grille, audio, medias, n3, musique };
if (!COMMANDES[commande]) { console.error(`Commande inconnue : ${commande}. ${Object.keys(COMMANDES).join(", ")}`); process.exit(1); }
await COMMANDES[commande]();
