#!/usr/bin/env node
// moteur/outils/collecter-bases.mjs
// Collecte PAYANTE de la base des témoins du rejeu (PLAN-2026-12 §6.3) dont la base est faible : pour chacun,
// les `nombre` contenus de son créateur publiés au plus tard `marge` jours après lui (newestPostDate de
// clockworks), pour que la base reste proche du témoin dans le temps. Un run par compte.
// Dry-run par défaut : liste, coût maximal, crédit des clés. `--lancer` dépense, sous `--plafond` (coupé avant
// le run qui le dépasserait). Sortie : donnees/banc/kairn/bases/<compte>.json, lue par le rejeu (poolCreateur),
// et un relevé par contenu dans la série des contenus (lib/releves-contenus.mjs).
//
//   node outils/collecter-bases.mjs [--nombre 35] [--marge 30] [--plafond 0.80] [--lancer]

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { clesApify, creerGestionnaireCles } from "../lib/apify-cles.mjs";
import { coutRun, lancerRun } from "../lib/apify.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { clesValides, credits, estimer, prixClockworks } from "../sources/nos-posts.mjs";
import { lireCriteres, statutsCreateur } from "../sources/gagnants.mjs";
import { casTemoins, poolCreateur } from "./rejouer-criteres.mjs";
import { ajouterReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";

const ACTOR = "clockworks~tiktok-scraper";
const PLAFOND_MIN_RUN = 0.5; // clockworks refuse un plafond de run plus bas ; la facture reste à l'item
const JOUR = 86_400_000;
// newestPostDate borne la date de publication : clockworks facture ce filtre en plus, par résultat.
const PRIX_DATE = { ...prixClockworks(), parVideo: prixClockworks().parVideo + prixClockworks().filtreDate };
const usd = (n) => `${n.toFixed(3)} $`;

function option(args, nom, defaut) {
  const i = args.indexOf(nom);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
}

/**
 * Comptes à collecter : un par créateur de témoin dont la base v3 est faible, avec la date de publication la plus
 * récente de ses témoins (la borne newestPostDate en dépend). Pur.
 */
export function comptesACollecter(temoins, statutDe, marge) {
  const parCompte = new Map();
  for (const t of temoins) {
    if (statutDe(t) !== "base_faible") continue;
    const avant = parCompte.get(t.compte)?.dateMs ?? 0;
    parCompte.set(t.compte, { compte: t.compte, dateMs: Math.max(avant, t.contenu.dateMs) });
  }
  return [...parCompte.values()].map((c) => ({ ...c, avantLe: new Date(c.dateMs + marge * JOUR).toISOString().slice(0, 10) }));
}

export async function principal(args = process.argv.slice(2)) {
  const dataDir = resolve(option(args, "--donnees", cheminsBanc("kairn").dataDir));
  const veilleDir = resolve(option(args, "--veille", join(RACINE_STUDIO, "moteur", "donnees")));
  const nombre = Number(option(args, "--nombre", "35"));
  const marge = Number(option(args, "--marge", "30"));
  const plafond = Number(option(args, "--plafond", "0.80"));
  const lancer = args.includes("--lancer");
  const criteres = lireCriteres("kairn");

  const temoins = casTemoins(dataDir, veilleDir);
  const statutDe = (t) => {
    const cible = { ...t.contenu, id: String(t.contenu.id), vues: t.contenu.metriques?.vues ?? 0, isPinned: false };
    const pool = poolCreateur(dataDir, t.compte).filter((x) => x.id !== cible.id);
    return statutsCreateur([cible, ...pool], { langue: "fr", criteres }).find((x) => x.id === cible.id).statut;
  };
  const comptes = comptesACollecter(temoins, statutDe, marge);
  const coutMax = estimer(nombre * comptes.length, comptes.length, PRIX_DATE);
  console.log(`Bases à collecter (${nombre} contenus au plus, publiés jusqu'à ${marge} jours après le témoin) :`);
  for (const c of comptes) console.log(`  @${c.compte} : jusqu'au ${c.avantLe}`);
  console.log(`Coût maximal : ${usd(coutMax)} (${nombre * comptes.length} contenus × ${PRIX_DATE.parVideo} $ + ${comptes.length} runs), plafond ${usd(plafond)}.`);
  const lus = await credits("kairn");
  console.log(`Crédit Apify : ${lus.map((c) => `${c.nom} ${c.reste == null ? "illisible" : usd(c.reste)}`).join(" ; ")}.`);
  if (coutMax > plafond) throw new Error(`coût maximal ${usd(coutMax)} au-dessus du plafond ${usd(plafond)} : baisser --nombre`);
  if (!lancer) { console.log("[dry-run] aucun run lancé. Ajouter --lancer pour dépenser."); return null; }

  chargerEnv(join(RACINE_STUDIO, "moteur"));
  const { valides } = await clesValides(clesApify(process.env, lireCompte("kairn").apify.ordre_cles));
  if (!valides.length) throw new Error("aucune clé Apify valide");
  const g = creerGestionnaireCles(valides);
  const dossier = join(dataDir, "bases");
  mkdirSync(dossier, { recursive: true });
  let total = 0;
  for (const c of comptes) {
    if (total + estimer(nombre, 1, PRIX_DATE) > plafond) { console.log(`Plafond atteint (${usd(total)} dépensés) : @${c.compte} non collecté.`); break; }
    const run = await lancerRun({
      token: g.courante().token, gestionnaire: g, actor: ACTOR, maxItems: nombre, plafondUsd: Math.max(PLAFOND_MIN_RUN, estimer(nombre, 1, PRIX_DATE) * 1.5),
      garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 15 * 60_000,
      entree: { profiles: [c.compte], resultsPerPage: nombre, profileSorting: "latest", newestPostDate: c.avantLe, excludePinnedPosts: false, shouldDownloadSlideshowImages: false },
    });
    const reel = await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId, { resultats: run.items.length });
    total += reel ?? estimer(run.items.length, 1, PRIX_DATE);
    const maintenant = new Date();
    const contenus = run.items.map((i) => ({
      ...depuisTiktok(i, "FR", maintenant),
      dateMs: Date.parse(i.createTimeISO ?? "") || (i.createTime ?? 0) * 1000,
      isPinned: Boolean(i.isPinned),
    }));
    const f = join(dossier, `${c.compte}.json`);
    writeFileSync(f, JSON.stringify({ compte: c.compte, collecteLe: maintenant.toISOString(), runId: run.runId, avantLe: c.avantLe, coutReel: reel, contenus, bruts: run.items }, null, 1));
    ajouterReleves(contenus.map((x) => observationDepuisContenu(x, { le: maintenant.toISOString(), origine: "base" })));
    console.log(`  @${c.compte} : ${contenus.length} contenus (${run.statut}), coût ${reel == null ? "illisible" : usd(reel)} → ${f}`);
  }
  console.log(`Coût réel total : ${usd(total)}.`);
  return total;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal();
