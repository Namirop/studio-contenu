// node apidojo.mjs <nom> url1 url2 ... : données détaillées (dont fichier vidéo/images) via apidojo
import { run, ecrireJson, join, ICI } from "./commun.mjs";
const [nom, ...urls] = process.argv.slice(2);
const r = await run({ nom: `apidojo:${nom}`, actor: "apidojo~tiktok-scraper",
  entree: { startUrls: urls, maxItems: urls.length }, maxItems: urls.length,
  plafondUsd: Math.max(0.05, urls.length * 0.0005), estimationUsd: urls.length * 0.0003 });
ecrireJson(join(ICI, "brut", `apidojo-${nom}.json`), r.items);
console.log(r.items.length, "items");
