import { run, writeFileSync, join, ICI } from "./commun.mjs";
const entree = {
  hashtags: ["studyhacks", "revisions"],
  searchQueries: ["study tips neuroscience", "how to remember what you study", "méthode de révision mémoire"],
  searchSection: "/video",
  resultsPerPage: 16,
};
const n = 5 * 16;
console.error(`estimation ${(n * 0.0037 + 0.001).toFixed(3)} $`);
const r = await run({ nom: "decouverte", actor: "clockworks~tiktok-scraper", entree, maxItems: n, plafondUsd: 0.5, delaiMaxMs: 20 * 60_000 });
writeFileSync(join(ICI, "decouverte.json"), JSON.stringify(r.items, null, 1));
