// Fusionne les posts connus (hors acealevellaw) et les collectes de cette analyse → posts.json
import { readdirSync } from "node:fs";
import { lireJson, ecrireJson, join, ICI } from "./commun.mjs";
const EXCLUS = new Set(["acealevellaw", "polytray"]); // polytray = entreprise de rénovation (handle mal orthographié, compte visé : polytay)
const MAX = { mentalapp: 50 };
const sources = [join(ICI, "..", "analyse-commentaires", "posts-connus.json"),
  ...readdirSync(join(ICI, "brut")).filter((f) => f.startsWith("posts-")).map((f) => join(ICI, "brut", f))];
const parId = new Map();
for (const f of sources) for (const p of lireJson(f, [])) {
  if (!p.id || !p.authorMeta?.name || EXCLUS.has(p.authorMeta.name)) continue;
  parId.set(p.id, p); // le plus récent écrase (stats plus fraîches)
}
const parCompte = {};
for (const p of parId.values()) (parCompte[p.authorMeta.name] ??= []).push(p);
const tous = [];
for (const [c, a] of Object.entries(parCompte)) {
  a.sort((x, y) => y.createTime - x.createTime);
  tous.push(...a.slice(0, MAX[c] ?? 50));
}
ecrireJson(join(ICI, "posts.json"), tous);
const r = {};
for (const p of tous) { const c = (r[p.authorMeta.name] ??= { posts: 0, carrousels: 0, fans: p.authorMeta.fans }); c.posts++; if (p.isSlideshow) c.carrousels++; }
console.log(r);
