// Commentaires (30 max, triés par likes) des posts choisis, par lots de 15 → brut/commentaires-lotN.json
// node commentaires.mjs <debut> <fin> [maxReplies]
import { run, ecrireJson, lireJson, join, ICI, depenseApify, PLAFOND_APIFY } from "./commun.mjs";
const [debut, fin, rep = "2"] = process.argv.slice(2).map(Number);
const choix = lireJson(join(ICI, "selection-commentaires.json")).slice(debut, fin);
for (let i = 0; i < choix.length; i += 15) {
  const lot = choix.slice(i, i + 15);
  const est = lot.reduce((s, p) => s + Math.min(30, p.comms), 0) * 0.0005 + 0.0005;
  if (depenseApify() + est > PLAFOND_APIFY) { console.error("budget Apify : arrêt"); break; }
  const r = await run({
    nom: `commentaires:${debut + i}-${debut + i + lot.length}`, actor: "scrapeforge~tiktok-comments-extractor",
    entree: { postURLs: lot.map((p) => p.url), commentsPerPost: 30, maxRepliesPerComment: rep },
    maxItems: lot.length * 30, plafondUsd: Math.max(0.05, +(est * 1.6).toFixed(3)), estimationUsd: est,
  });
  ecrireJson(join(ICI, "brut", `commentaires-${debut + i}.json`), r.items);
  const par = {};
  for (const it of r.items) { const v = String(it.videoId ?? (it.videoUrl ?? "").match(/video\/(\d+)/)?.[1]); par[v] = (par[v] ?? 0) + 1; }
  console.log(lot.map((p) => `${p.compte}/${p.id.slice(-6)} attendu ${Math.min(30, p.comms)} reçu ${par[p.id] ?? 0}`).join("\n"));
}
