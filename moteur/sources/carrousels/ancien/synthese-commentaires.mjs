// Agrégats des commentaires classés → synthese-commentaires.json + affichage
import { readdirSync } from "node:fs";
import { lireJson, ecrireJson, join, ICI } from "./commun.mjs";
const stats = lireJson(join(ICI, "stats.json"));
const fichiers = readdirSync(join(ICI, "commentaires")).map((f) => lireJson(join(ICI, "commentaires", f)));
const tot = {}, parCompte = {}, parCat = {};
let n = 0, repondus = 0, postsAvecRep = 0, postsCreateurCommente = 0;
for (const f of fichiers) {
  const p = stats.posts.find((x) => x.id === f.id);
  let rep = 0;
  for (const c of f.commentaires) {
    n++;
    tot[c.categorie] = (tot[c.categorie] ?? 0) + 1;
    (parCompte[f.compte] ??= {})[c.categorie] = (parCompte[f.compte][c.categorie] ?? 0) + 1;
    (parCat[f.categorieSelection] ??= {})[c.categorie] = (parCat[f.categorieSelection][c.categorie] ?? 0) + 1;
    if (c.reponseCreateur.length) { repondus++; rep++; }
  }
  if (rep) postsAvecRep++;
  if (f.commentaires.some((c) => c.parCreateur)) postsCreateurCommente++;
}
const pct = (o) => { const s = Object.values(o).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, `${v} (${Math.round((100 * v) / s)} %)`])); };
const r = { posts: fichiers.length, commentaires: n, repondus, postsAvecRep, postsCreateurCommente, total: pct(tot), parCompte: Object.fromEntries(Object.entries(parCompte).map(([k, v]) => [k, pct(v)])), parCategorieSelection: Object.fromEntries(Object.entries(parCat).map(([k, v]) => [k, pct(v)])) };
// Exemples par catégorie (les plus likés)
const ex = {};
for (const f of fichiers) for (const c of f.commentaires) (ex[c.categorie] ??= []).push({ t: c.texte.replace(/\s+/g, " ").slice(0, 140), l: c.likes, compte: f.compte, id: f.id });
r.exemples = Object.fromEntries(Object.entries(ex).map(([k, a]) => [k, a.sort((x, y) => y.l - x.l).slice(0, 12)]));
// Par post : composition
r.parPost = fichiers.map((f) => { const p = stats.posts.find((x) => x.id === f.id); const c = {}; for (const x of f.commentaires) c[x.categorie] = (c[x.categorie] ?? 0) + 1; return { compte: f.compte, id: f.id, sel: f.categorieSelection, vues: p.vues, comms: p.comms, cpv: p.cpv, lus: f.commentaires.length, rep: f.commentaires.filter((x) => x.reponseCreateur.length).length, cats: c }; });
ecrireJson(join(ICI, "synthese-commentaires.json"), r);
console.log(JSON.stringify({ ...r, exemples: undefined, parPost: undefined }, null, 1));
