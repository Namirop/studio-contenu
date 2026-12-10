// Outils partagés de l'analyse complète des carrousels (hors moteur). Continue le compteur
// ../analyse-commentaires/couts.json et applique le plafond propre à cette analyse.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chargerEnv } from "../../lib/config.mjs";
import { lancerRun, coutRun } from "../../lib/apify.mjs";

export const ICI = dirname(fileURLToPath(import.meta.url));
chargerEnv(join(ICI, "..", ".."));
export const TOKEN = process.env.APIFY_TOKEN?.trim();
export const CLE_OR = process.env.MOTEUR_OPENROUTER_API_KEY?.trim();
const COMPTEUR = join(ICI, "..", "analyse-commentaires", "couts.json");
const PHASE = "analyse-complete";
export const PLAFOND_APIFY = 2.5; // pour cette analyse seule
export const PLAFOND_OR = 2.0;
const COMPTEUR_OR = join(ICI, "couts-openrouter.json");

export function lireCouts() {
  return existsSync(COMPTEUR) ? JSON.parse(readFileSync(COMPTEUR, "utf8")) : { runs: [], total: 0 };
}
export function depenseApify() {
  return lireCouts().runs.filter((r) => r.phase === PHASE).reduce((s, r) => s + (r.coutUsd ?? 0), 0);
}
export async function run({ nom, actor, entree, maxItems, plafondUsd, estimationUsd = plafondUsd, garder = () => true, delaiMaxMs = 20 * 60_000 }) {
  // Le plafond de run (borne Apify, min 0,50 $ chez clockworks) n'est pas la dépense : maxItems borne la facture.
  const deja = depenseApify();
  if (deja + estimationUsd > PLAFOND_APIFY) throw new Error(`refus ${nom}: ${deja.toFixed(3)} + ${estimationUsd} > ${PLAFOND_APIFY}`);
  const r = await lancerRun({ token: TOKEN, actor, entree, maxItems, plafondUsd, garder, delaiMaxMs });
  const reel = await coutRun(TOKEN, r.runId);
  const c = lireCouts();
  c.runs.push({ nom, actor, phase: PHASE, runId: r.runId, statut: r.statut, items: r.items.length, coutUsd: reel ?? plafondUsd, date: new Date().toISOString() });
  c.total = c.runs.reduce((s, x) => s + (x.coutUsd ?? 0), 0);
  writeFileSync(COMPTEUR, JSON.stringify(c, null, 2));
  console.error(`[${nom}] ${r.statut} ${r.items.length} items, coût ${reel} $, analyse ${depenseApify().toFixed(3)} $`);
  return r;
}

export function lireOR() {
  return existsSync(COMPTEUR_OR) ? JSON.parse(readFileSync(COMPTEUR_OR, "utf8")) : { appels: 0, total: 0 };
}
export function ajouterOR(cout) {
  const c = lireOR();
  c.appels += 1;
  c.total += cout ?? 0;
  writeFileSync(COMPTEUR_OR, JSON.stringify(c, null, 2));
  return c.total;
}
export const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
export const ecrireJson = (f, v) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(v, null, 1)); };
export { join, existsSync, mkdirSync, readFileSync, writeFileSync };
