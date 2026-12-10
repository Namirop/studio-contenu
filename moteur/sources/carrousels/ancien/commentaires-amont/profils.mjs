// node profils.mjs <fichier-sortie> <n> handle1 handle2 ...
import { run, writeFileSync, join, ICI } from "./commun.mjs";
const [sortie, n, ...profils] = process.argv.slice(2);
const N = Number(n);
const est = profils.length * N * 0.0037 + 0.001;
console.error(`estimation ${est.toFixed(3)} $`);
const r = await run({
  nom: `profils:${profils.join(",")}`, actor: "clockworks~tiktok-scraper",
  entree: { profiles: profils, resultsPerPage: N, profileSorting: "latest" },
  maxItems: profils.length * N, plafondUsd: Math.max(0.5, est * 1.1), delaiMaxMs: 20 * 60_000,
});
writeFileSync(join(ICI, sortie), JSON.stringify(r.items, null, 1));
const par = {};
for (const i of r.items) par[i.authorMeta?.name] = (par[i.authorMeta?.name] ?? 0) + 1;
console.log(par);
