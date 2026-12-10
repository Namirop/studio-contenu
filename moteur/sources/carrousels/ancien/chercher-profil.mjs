// node chercher-profil.mjs <requête> : profils TikTok proches (vérif d'orthographe d'un handle)
import { run, ecrireJson, join, ICI } from "./commun.mjs";
const q = process.argv[2];
const r = await run({ nom: `recherche-profil:${q}`, actor: "clockworks~tiktok-scraper",
  entree: { searchQueries: [q], searchSection: "/user", maxProfilesPerQuery: 8, resultsPerPage: 1 },
  maxItems: 8, plafondUsd: 0.5, estimationUsd: 0.04 });
ecrireJson(join(ICI, "brut", `recherche-${q}.json`), r.items);
for (const i of r.items) { const a = i.authorMeta ?? i; console.log(a.name ?? a.uniqueId, "|", a.nickName ?? a.nickname, "|", a.fans, "|", (a.signature ?? "").replace(/\n/g, " ").slice(0, 100)); }
