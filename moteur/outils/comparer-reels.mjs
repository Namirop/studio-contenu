#!/usr/bin/env node
// moteur/outils/comparer-reels.mjs
// Essai de trois actors Apify pour les reels Instagram (PLAN-2026-12, tâche 2.10). Rien n'est branché à la veille : la
// commande collecte un petit jeu, l'enregistre et compare ce que chacun rend.
//   1. recherche par mots-clés (deepmine) : trouve-t-on des reels récents, dans la langue, avec une transcription ?
//   2. les mêmes comptes par deepmine et par l'actor officiel : les vues concordent-elles ? (puis quelques reels avec le
//      nombre de partages, en option payante de l'officiel)
//   3. le détail de dix liens (data-slayer) : sur combien a-t-on vraiment les enregistrements et les partages ?
//
//   node outils/comparer-reels.mjs --mots "a,b" [--jours 90] [--comptes x,y] [--liens url,url] [--plafond 0.30] [--lancer]
//
// --jours : reels publiés depuis moins de N jours ; sans lui, la recherche rend surtout des reels anciens. Sans --lancer :
// le coût de chaque étape, aucun appel. Sans --comptes, l'étape 2 prend les deux créateurs les plus vus de
// l'étape 1. Les réponses vont dans donnees/brut/instagram/essai-reels-<date>.json, après chaque run ; une étape déjà
// faite n'est pas repayée. Arrêt dès qu'une étape ne tient plus sous le plafond.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { coutRun, lancerRun } from "../lib/apify.mjs";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { PROJET_DEFAUT } from "../lib/projet.mjs";
import { credits, plusCreditee } from "../sources/nos-posts.mjs";

/** Prix du plan gratuit, lus sur l'API publique d'Apify le 15/12/2026. */
const PRIX = { officiel: { run: 0.001, reel: 0.0026, partages: 0.007 }, deepmine: { run: 0, reel: 0.00065 }, details: { run: 0.002, post: 0.0025 } };
const PAR_MOT = 10, PAR_COMPTE = 12, AVEC_PARTAGES = 5, LIENS = 10;

/** Forme commune d'un reel, quel que soit l'actor. Pur. */
export const commun = {
  deepmine: (i) => ({ code: i.shortCode, createur: i.authorUsername, le: i.postedAt, vues: i.plays ?? null, likes: i.likes ?? null, partages: i.shareCount ?? null, enregistrements: null, langue: i.transcriptLanguage ?? null, transcription: i.transcript ?? null, texte: i.caption ?? "", mot: i.keyword ?? null }),
  officiel: (i) => ({ code: i.shortCode, createur: i.ownerUsername, le: i.timestamp, vues: i.videoPlayCount ?? null, likes: i.likesCount ?? null, partages: i.sharesCount ?? null, enregistrements: null, texte: i.caption ?? "" }),
  details: (i) => { const m = { ...i, ...(i.metrics ?? {}) }; return { code: i.code ?? i.postCode, createur: i.user?.username ?? i.username ?? null, type: i.product_type ?? i.media_type ?? null, vues: m.ig_play_count ?? m.play_count ?? null, vuesTotales: m.play_count ?? null, likes: m.like_count ?? null, partages: m.share_count ?? null, enregistrements: m.save_count ?? null, echec: i.success === false ? i.error : null }; },
};

/** Écart relatif des vues entre deux relevés des mêmes reels, par code : [{ code, a, b, ecart }]. Pur. */
export function ecartsDeVues(a, b) {
  const parCode = new Map(b.map((x) => [x.code, x]));
  return a.filter((x) => x.vues && parCode.get(x.code)?.vues).map((x) => { const autre = parCode.get(x.code).vues; return { code: x.code, a: x.vues, b: autre, ecart: Math.abs(x.vues - autre) / Math.max(x.vues, autre) }; });
}

/** Coût de chaque étape au plus, dans l'ordre. Pur. */
export const estimerEtapes = ({ mots, comptes = 2, liens = LIENS }) => ({
  recherche: PRIX.deepmine.run + mots * PAR_MOT * PRIX.deepmine.reel,
  comptesDeepmine: PRIX.deepmine.run + comptes * PAR_COMPTE * PRIX.deepmine.reel,
  comptesOfficiel: PRIX.officiel.run + comptes * PAR_COMPTE * PRIX.officiel.reel,
  partagesOfficiel: PRIX.officiel.run + AVEC_PARTAGES * (PRIX.officiel.reel + PRIX.officiel.partages),
  details: PRIX.details.run + liens * PRIX.details.post,
});

async function principal() {
  const { values: o } = parseArgs({ options: { mots: { type: "string" }, jours: { type: "string" }, comptes: { type: "string" }, liens: { type: "string" }, plafond: { type: "string", default: "0.30" }, env: { type: "string" }, lancer: { type: "boolean", default: false }, compte: { type: "string", default: PROJET_DEFAUT } } });
  const liste = (x) => (x ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const mots = liste(o.mots);
  if (!mots.length) throw new Error("--mots attendu");
  const plafond = Number(o.plafond);
  const estimation = estimerEtapes({ mots: mots.length });
  const total = Object.values(estimation).reduce((s, x) => s + x, 0);
  for (const [k, v] of Object.entries(estimation)) console.log(`  ${k.padEnd(18)} ${v.toFixed(4)} $`);
  console.log(`  total prévu        ${total.toFixed(4)} $ (plafond ${plafond.toFixed(2)} $)`);
  if (!o.lancer) { console.log("Dry-run : aucun appel. --lancer pour payer."); return; }
  if (!(total <= plafond)) throw new Error("au-delà du plafond, rien n'est lancé");

  if (o.env) process.loadEnvFile(o.env);
  chargerEnv(join(dirname(fileURLToPath(import.meta.url)), ".."));
  const cle = plusCreditee(await credits(o.compte));
  if (!cle) throw new Error("aucune clé Apify créditée");
  const token = process.env[cle.nom].trim();
  const fichier = join(RACINE_STUDIO, "donnees", "brut", "instagram", `essai-reels-${new Date().toISOString().slice(0, 10)}.json`);
  mkdirSync(dirname(fichier), { recursive: true });
  const etat = existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : { depense: 0, etapes: {} };
  const etape = async (nom, actor, entree, maxItems) => {
    if (etat.etapes[nom]) return etat.etapes[nom].items;
    if (etat.depense + estimation[nom] > plafond + 1e-9) throw new Error(`${nom} : ${etat.depense.toFixed(4)} $ déjà partis, l'étape passerait le plafond de ${plafond} $`);
    const debut = Date.now();
    const run = await lancerRun({ token, actor, entree, maxItems, plafondUsd: Math.min(estimation[nom] * 1.05, plafond - etat.depense), delaiMaxMs: 10 * 60_000, garder: () => true });
    const cout = (await coutRun(token, run.runId, { resultats: run.items.length })) ?? estimation[nom];
    etat.depense += cout;
    etat.etapes[nom] = { actor, statut: run.statut, cout, duree_s: Math.round((Date.now() - debut) / 1000), items: run.items };
    writeFileSync(fichier, JSON.stringify(etat, null, 1));
    console.log(`${nom} : ${run.items.length} résultat(s), ${run.statut}, ${cout.toFixed(4)} $, ${etat.etapes[nom].duree_s} s (cumul ${etat.depense.toFixed(4)} $)`);
    return run.items;
  };

  const trouves = (await etape("recherche", "deepmine~instagram-reels-search", { keywords: mots, maxResultsPerKeyword: PAR_MOT, maxResults: mots.length * PAR_MOT, includeTranscript: true, includeComments: false, ...(o.jours ? { maxAgeDays: Number(o.jours) } : {}) }, mots.length * PAR_MOT)).map(commun.deepmine);
  const comptes = o.comptes ? liste(o.comptes) : [...new Set([...trouves].sort((a, b) => (b.vues ?? 0) - (a.vues ?? 0)).map((x) => x.createur).filter(Boolean))].slice(0, 2);
  console.log(`comptes comparés : ${comptes.join(", ")}`);
  const dm = (await etape("comptesDeepmine", "deepmine~instagram-reels-search", { profiles: comptes, maxReelsPerProfile: PAR_COMPTE, maxResults: comptes.length * PAR_COMPTE, includeComments: false }, comptes.length * PAR_COMPTE)).map(commun.deepmine);
  const of = (await etape("comptesOfficiel", "apify~instagram-reel-scraper", { username: comptes, resultsLimit: PAR_COMPTE }, comptes.length * PAR_COMPTE)).map(commun.officiel);
  await etape("partagesOfficiel", "apify~instagram-reel-scraper", { username: of.slice(0, AVEC_PARTAGES).map((x) => `https://www.instagram.com/reel/${x.code}/`), resultsLimit: 1, includeSharesCount: true }, AVEC_PARTAGES);
  const choisis = [...liste(o.liens), ...dm.slice(0, 4), ...trouves].map((x) => (typeof x === "string" ? x : `https://www.instagram.com/reel/${x.code}/`));
  await etape("details", "data-slayer~instagram-post-details", { postUrls: [...new Set(choisis)].slice(0, LIENS) }, LIENS);
  console.log(`Total : ${etat.depense.toFixed(4)} $. Réponses : ${fichier}`);
}

if (process.argv[1] && process.argv[1].endsWith("comparer-reels.mjs")) await principal();
