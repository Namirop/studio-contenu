// Outils partagés pour l'analyse d'engagement (hors moteur).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chargerEnv } from "../../lib/config.mjs";
import { lancerRun, coutRun } from "../../lib/apify.mjs";
import { creditApify } from "../../lib/apify-cles.mjs";

export const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..", "..");
chargerEnv(RACINE);
export const TOKEN = process.env.APIFY_TOKEN?.trim();
const COMPTEUR = join(ICI, "couts.json");
export const PLAFOND = 3.0;

export function lireCouts() {
  return existsSync(COMPTEUR) ? JSON.parse(readFileSync(COMPTEUR, "utf8")) : { runs: [], total: 0 };
}
export function depense() { return lireCouts().total; }

export async function run({ nom, actor, entree, maxItems, plafondUsd, garder = () => true, delaiMaxMs }) {
  const c = lireCouts();
  if (c.total + plafondUsd > PLAFOND) throw new Error(`refus ${nom}: ${c.total.toFixed(3)} + ${plafondUsd} > ${PLAFOND}`);
  const r = await lancerRun({ token: TOKEN, actor, entree, maxItems, plafondUsd, garder, delaiMaxMs });
  const reel = await coutRun(TOKEN, r.runId);
  c.runs.push({ nom, actor, runId: r.runId, statut: r.statut, items: r.items.length, coutUsd: reel, date: new Date().toISOString() });
  c.total = c.runs.reduce((s, x) => s + (x.coutUsd ?? 0), 0);
  writeFileSync(COMPTEUR, JSON.stringify(c, null, 2));
  console.error(`[${nom}] ${r.statut} ${r.items.length} items, coût ${reel} $, cumul ${c.total.toFixed(3)} $`);
  return r;
}
export { creditApify, readFileSync, writeFileSync, existsSync, join };
