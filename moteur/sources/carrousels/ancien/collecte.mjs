// node collecte.mjs <nom> <n> [newestPostDate] handle1 handle2 ...
import { run, ecrireJson, join, ICI } from "./commun.mjs";
const [nom, n, date, ...profils] = process.argv.slice(2);
const N = Number(n);
const avecDate = date !== "-";
const prixItem = avecDate ? 0.005 : 0.0037;
const est = profils.length * N * prixItem + 0.002;
console.error(`estimation ${est.toFixed(3)} $`);
const entree = { profiles: profils, resultsPerPage: N, profileSorting: "latest" };
if (avecDate) entree.newestPostDate = date;
const r = await run({
  nom: `profils:${nom}`, actor: "clockworks~tiktok-scraper", entree,
  maxItems: profils.length * N, plafondUsd: Math.max(0.5, +(est * 1.1).toFixed(3)), estimationUsd: est,
});
ecrireJson(join(ICI, "brut", `posts-${nom}.json`), r.items);
const par = {};
for (const i of r.items) par[i.authorMeta?.name ?? JSON.stringify(i).slice(0, 120)] = (par[i.authorMeta?.name] ?? 0) + 1;
console.log(par);
