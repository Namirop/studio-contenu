// Relit le coût réel facturé de chaque run de cette analyse (usageTotalUsd peut arriver en retard).
import { coutRun } from "../../lib/apify.mjs";
import { TOKEN, lireCouts, depenseApify, writeFileSync, join, ICI } from "./commun.mjs";
const c = lireCouts();
for (const r of c.runs) if (r.phase === "analyse-complete") { const v = await coutRun(TOKEN, r.runId); if (v != null) r.coutUsd = v; }
c.total = c.runs.reduce((s, x) => s + (x.coutUsd ?? 0), 0);
writeFileSync(join(ICI, "..", "analyse-commentaires", "couts.json"), JSON.stringify(c, null, 2));
for (const r of c.runs) console.log(r.phase ?? "avant", r.nom, r.items, r.coutUsd?.toFixed(4));
console.log("analyse-complete :", depenseApify().toFixed(4), "$ ; total compteur :", c.total.toFixed(4));
