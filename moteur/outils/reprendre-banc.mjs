#!/usr/bin/env node
// moteur/outils/reprendre-banc.mjs
// Le banc des mots-clés (outils/banc-motscles.mjs) a collecté des vidéos qui ne sont jamais entrées dans la file des
// créateurs à juger : déjà notées « vues », la découverte ne les reprend pas. Cet outil les y met, pour les cibles
// demandées seulement, sans rien collecter :
//   retrier            retrie avec la consigne et les modèles du moment (claude -p, 0 $) ; reprend là où il s'est arrêté
//   lister             créateurs des cibles voulues, au-dessus et sous le plancher de vues ; n'écrit que la liste
//   mettre-en-file     place ceux qui dépassent le plancher dans l'attente de base de la découverte
//
//   node outils/reprendre-banc.mjs <commande> [--cibles lecteurs,enregistreurs,memoire] [--compte kairn] [--sortie f.md]
//
// Le retri est gardé dans donnees/brut/tiktok/banc-motscles/retri.json, avec l'empreinte de la consigne : si elle change,
// tout est à retrier. Son journal est à part (retris.jsonl), pour ne pas fausser le compte du second avis au bilan.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { BRUT_TIKTOK } from "../lib/chemins.mjs";
import { ciblesPrioritaires, lireCompte } from "../lib/compte.mjs";
import { reglageTache } from "../lib/modeles.mjs";
import { lireVtt } from "../lib/sous-titres.mjs";
import { consigneTri, estPertinent, exclusionsDe, lireTris, trierParCible } from "../lib/tri-cibles.mjs";
import { estExclu, horsCollecte, lireVeilleCompte } from "../lib/veille-compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { ecrireAtomique } from "../savoir/ecrire.mjs";
import { lireBase } from "../sources/gagnants-trouves.mjs";
import { lireCriteres, plancherDe } from "../sources/gagnants.mjs";
import { FICHIER_ETAT, compterFiches, createursEnFile, enAttenteDeBase, lireEtat } from "../sources/decouverte.mjs";
import { noterCandidats } from "../sources/candidats.mjs";

const DOSSIER = join(BRUT_TIKTOK, "banc-motscles");
const FICHIERS = { resultats: join(DOSSIER, "resultats.json"), sousTitres: join(DOSSIER, "sous-titres.json"), retri: join(DOSSIER, "retri.json"), journal: join(DOSSIER, "retris.jsonl") };
const JOUR = 86_400_000;
/** Vidéos triées puis enregistrées d'un coup, second avis compris : un arrêt n'en fait refaire qu'autant. */
const TRANCHE = 60;

const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const nomDe = (c) => String(c.annonceur ?? "").replace(/^@/, "");

/** Empreinte de ce qui décide d'un tri : consigne et modèles. */
export function empreinteTri(compte, veille) {
  const consigne = consigneTri({ cibles: compte.cibles, langues: compte.marque.langues, exclusions: exclusionsDe(veille), consignesCibles: veille.decouverte?.consignes_cibles });
  return createHash("sha256").update([reglageTache("tri").modele, reglageTache("tri-second-avis").modele, consigne].join("\n")).digest("hex").slice(0, 16);
}

/**
 * Créateurs des `cibles` voulues parmi `videos`, d'après `tri` ({ id: { cible, langue } }) : un par créateur, rangé dans la
 * cible où il a le plus de vidéos du banc, à égalité la moins fournie (`fiches`). Sa meilleure vidéo est la plus vue de
 * cette cible. Rend [{ createur, cible, langue, video, vues, dansCible, total, auPlancher }], les plus vus d'abord ;
 * `auPlancher` : une de ses vidéos dans les cibles voulues dépasse le plancher de vues de sa langue. Pur.
 */
export function createursDuBanc(videos, tri, { cibles, plancher, fiches = {} }) {
  const uniques = [...new Map(videos.map((v) => [v.id, v])).values()];
  const out = [];
  for (const [createur, toutes] of Map.groupBy(uniques, nomDe)) {
    const voulues = toutes.filter((v) => estPertinent(tri[v.id]) && cibles.includes(tri[v.id].cible));
    if (!voulues.length) continue;
    const auDessus = (v) => (v.metriques?.vues ?? 0) >= plancher(tri[v.id].langue);
    const [cible, siennes] = [...Map.groupBy(voulues, (v) => tri[v.id].cible)].sort((a, b) => b[1].length - a[1].length || (fiches[a[0]] ?? 0) - (fiches[b[0]] ?? 0))[0];
    const video = siennes.sort((a, b) => auDessus(b) - auDessus(a) || (b.metriques?.vues ?? 0) - (a.metriques?.vues ?? 0))[0];
    out.push({ createur, cible, langue: tri[video.id].langue, video, vues: video.metriques?.vues ?? 0, dansCible: siennes.length, total: toutes.length, auPlancher: voulues.some(auDessus) });
  }
  return out.sort((a, b) => b.vues - a.vues);
}

/** Vidéos du banc prêtes pour l'attente de base : cible et langue du retri, mot-clé d'origine, paroles déjà collectées. Pur. */
export const videosPourFile = (videos, tri, { cibles, plancher, paroles }) => [...new Map(videos.map((v) => [v.id, v])).values()]
  .filter((v) => estPertinent(tri[v.id]) && cibles.includes(tri[v.id].cible) && (v.metriques?.vues ?? 0) >= plancher(tri[v.id].langue))
  .map((v) => ({ ...v, mot: `${v.langue}|${v.motcle}`, cible: tri[v.id].cible, langue: tri[v.id].langue, public: tri[v.id].langue, vu: tri[v.id].vu, transcription: paroles(v.id) }));

const nb = (x) => String(x).replace(/\B(?=(\d{3})+$)/g, " ");
const court = (t) => Array.from(String(t ?? "").replace(/\s+/g, " ").replace(/\|/g, "/").trim()).slice(0, 70).join("") || "(sans légende)";

/** Liste en Markdown : au-dessus du plancher, puis sous le plancher, par cible. `note(c)` : remarque sur un créateur. Pur. */
export function listeMarkdown(createurs, { cibles, planchers, note = () => "" }) {
  const L = ["# Créateurs du banc des mots-clés", "", `Plancher de vues : ${Object.entries(planchers).map(([l, n]) => `${nb(n)} en ${l}`).join(", ")}. « Part » : vidéos du créateur dans la cible, sur celles que le banc a vues.`, ""];
  for (const [titre, liste] of [["Au-dessus du plancher", createurs.filter((c) => c.auPlancher)], ["Sous le plancher", createurs.filter((c) => !c.auPlancher)]]) {
    L.push(`## ${titre} (${liste.length})`, "");
    for (const cible of cibles) {
      const siens = liste.filter((c) => c.cible === cible);
      if (!siens.length) continue;
      L.push(`### ${cible} (${siens.length})`, "", "| Créateur | Langue | Vues | Part | Meilleure vidéo | Remarque |", "|---|---|--:|--:|---|---|");
      for (const c of siens) L.push(`| @${c.createur} | ${c.langue} | ${nb(c.vues)} | ${c.dansCible} sur ${c.total} | [${court(c.video.texte)}](${c.video.lien}) | ${note(c)} |`);
      L.push("");
    }
  }
  return L.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Commandes
// ---------------------------------------------------------------------------------------------

function contexte(compte) {
  const cpt = lireCompte(compte);
  const veille = lireVeilleCompte(compte);
  const criteres = lireCriteres(compte);
  const videos = lireJson(FICHIERS.resultats, []);
  if (!videos.length) throw new Error(`aucune vidéo du banc (${FICHIERS.resultats})`);
  const empreinte = empreinteTri(cpt, veille);
  const garde = lireJson(FICHIERS.retri, null);
  const tri = garde?.empreinte === empreinte ? garde.tri : {};
  const sousTitres = lireJson(FICHIERS.sousTitres, {});
  const paroles = (id) => (sousTitres[id]?.vtt ? lireVtt(sousTitres[id].vtt) : null);
  return { cpt, veille, criteres, videos, empreinte, tri, paroles, plancher: (l) => plancherDe(l, criteres) };
}

async function retrier(compte) {
  const { cpt, veille, videos, empreinte, tri, paroles, plancher } = contexte(compte);
  const garder = () => ecrireAtomique(FICHIERS.retri, JSON.stringify({ empreinte, tri }, null, 1));
  // Déjà triées par un passage depuis la consigne du 14/12/2026 au soir.
  for (const t of lireTris(Date.parse("2026-12-14T21:00:00Z"))) tri[t.id] ??= { cible: t.cible, langue: t.langue, vu: t.vu, ...(t.relu ? { relu: true } : {}) };
  const reste = [...new Map(videos.map((v) => [v.id, v])).values()].filter((v) => !tri[v.id]);
  console.log(`${reste.length} vidéos à retrier.`);
  for (let i = 0; i < reste.length; i += TRANCHE) {
    const contenus = reste.slice(i, i + TRANCHE).map((v) => ({ ...v, transcription: paroles(v.id) }));
    Object.assign(tri, await trierParCible({ contenus, compte: cpt, veille, parallele: 3, secondAvis: plancher, origine: "banc", fichier: FICHIERS.journal }));
    garder();
    console.log(`  ${Math.min(i + TRANCHE, reste.length)}/${reste.length}`);
  }
  garder();
}

/** Créateurs voulus, avec leur situation : exclu, déjà suivi, base encore valide, déjà en file. */
function situer(compte, cibles) {
  const c = contexte(compte);
  const manquent = new Set(c.videos.map((v) => v.id).filter((id) => !c.tri[id])).size;
  if (manquent) throw new Error(`${manquent} vidéos pas encore retriées : lancer d'abord « retrier »`);
  const exclus = horsCollecte(c.veille);
  const suivis = new Set(c.veille.tiktok.comptes);
  const validite = c.veille.quotidien.decouverte.base_validite_jours * JOUR;
  const enFile = new Set(Object.values(lireEtat().attente_base ?? {}).map((a) => nomDe(a.contenu)));
  const situation = (nom) => {
    const b = lireBase(nom);
    if (estExclu(exclus, nom)) return "exclu";
    if (suivis.has(nom)) return "déjà suivi";
    return b && Date.now() - Date.parse(b.le) < validite ? "base déjà là" : enFile.has(nom) ? "déjà en file" : "";
  };
  return { ...c, exclus, situation, createurs: createursDuBanc(c.videos, c.tri, { cibles, plancher: c.plancher, fiches: compterFiches().cibles }).filter((x) => situation(x.createur) !== "exclu") };
}

function lister(compte, cibles, sortie) {
  const { createurs, situation, criteres } = situer(compte, cibles);
  const md = listeMarkdown(createurs, { cibles, planchers: criteres.planchers, note: (c) => situation(c.createur) });
  if (sortie) writeFileSync(sortie, `${md}\n`);
  else console.log(md);
  for (const cible of cibles) console.log(`${cible} : ${createurs.filter((c) => c.cible === cible && c.auPlancher).length} au-dessus du plancher, ${createurs.filter((c) => c.cible === cible && !c.auPlancher).length} dessous`);
}

function mettreEnFile(compte, cibles) {
  const verrou = prendreVerrou();
  try {
    const { cpt, criteres, videos, tri, paroles, plancher, situation } = situer(compte, cibles);
    const le = new Date().toISOString();
    const libres = videosPourFile(videos, tri, { cibles, plancher, paroles }).filter((v) => ["", "déjà en file"].includes(situation(nomDe(v))));
    const etat = lireEtat();
    etat.attente_base ??= {};
    const avant = new Set(Object.values(etat.attente_base).map((a) => nomDe(a.contenu)));
    let ajoutees = 0;
    for (const v of libres) if (!etat.attente_base[v.id]) { etat.attente_base[v.id] = enAttenteDeBase(v, le); ajoutees++; }
    ecrireAtomique(FICHIER_ETAT, JSON.stringify(etat, null, 1));
    const arrives = createursEnFile({ pertinents: libres, bases: {}, maintenant: Date.now(), criteres, validiteJours: 1, prioritaires: ciblesPrioritaires(cpt), fiches: compterFiches().cibles }).filter((c) => !avant.has(c.createur));
    // `banc` : hors du rythme d'arrivée quotidien (sources/candidats.mjs, rythme).
    noterCandidats(arrives.map((c) => ({ le, evenement: "arrive", ...c, banc: true })));
    console.log(`${ajoutees} vidéos et ${arrives.length} créateurs ajoutés à la file : ${[...Map.groupBy(arrives, (c) => c.cible)].map(([c, l]) => `${c} ${l.length}`).join(", ") || "aucun"}.`);
  } finally { verrou.rendre(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [commande, ...args] = process.argv.slice(2);
  const option = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : defaut; };
  const compte = option("--compte", "kairn");
  const cibles = option("--cibles", "lecteurs,enregistreurs,memoire").split(",");
  const inconnues = cibles.filter((c) => !lireCompte(compte).cibles[c]);
  if (inconnues.length) throw new Error(`cible inconnue : ${inconnues.join(", ")}`);
  if (commande === "retrier") await retrier(compte);
  else if (commande === "lister") lister(compte, cibles, option("--sortie", null));
  else if (commande === "mettre-en-file") mettreEnFile(compte, cibles);
  else console.log("commandes : retrier, lister, mettre-en-file (options --cibles, --compte, --sortie)");
}
