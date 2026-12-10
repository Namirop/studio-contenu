// Agrégats formats / placement d'app / CTA, à partir de stats.json + vision → agregats.json
import { lireJson, ecrireJson, join, ICI } from "./commun.mjs";
const stats = lireJson(join(ICI, "stats.json"));
const med = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const lignes = stats.posts.filter((p) => p.carrousel && p.ageH >= 48).map((p) => ({ p, v: lireJson(join(ICI, "vision", "lecture", `${p.id}.json`), null) })).filter((x) => x.v);
const grp = (cle) => {
  const g = {};
  for (const x of lignes) { const k = cle(x); if (k == null) continue; (g[k] ??= []).push(x); }
  return Object.fromEntries(Object.entries(g).map(([k, a]) => [k, { n: a.length, comptes: [...new Set(a.map((x) => x.p.compte))].join(","), ratioMed: med(a.map((x) => x.p.ratioMed)), cpv: med(a.map((x) => x.p.cpv)), spv: med(a.map((x) => x.p.spv)), ppv: med(a.map((x) => x.p.ppv)), gagnants: a.filter((x) => x.p.gagnant).length }]).sort((a, b) => b[1].n - a[1].n));
};
const questionLegende = (p) => /\?/.test(p.legende.replace(/#\S+/g, ""));
const r = {
  parFormat: grp((x) => x.v.format),
  parFormatCompte: grp((x) => `${x.p.compte} | ${x.v.format}`),
  ctaFin: grp((x) => (x.v.derniere_slide_cta ? "CTA en dernière slide" : "pas de CTA final")),
  questionLegende: grp((x) => (questionLegende(x.p) ? "question dans la légende" : "pas de question")),
  appMentionnee: grp((x) => (x.v.app_mentionnee ? "app mise en avant" : "pas d'app")),
  nSlides: grp((x) => (x.p.nSlides <= 2 ? "1-2" : x.p.nSlides <= 5 ? "3-5" : x.p.nSlides <= 7 ? "6-7" : "8+")),
};
// Position de l'app dans le carrousel (slide où le nom de l'app apparaît)
const pos = [];
for (const x of lignes) {
  const app = x.v.app_mentionnee?.split(/[,:]/)[0]?.trim();
  if (!app || app.length < 3) continue;
  const cle = app.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  const s = x.v.slides.find((s) => s.texte.toLowerCase().replace(/[^a-z0-9]/g, "").includes(cle));
  pos.push({ compte: x.p.compte, id: x.p.id, app, slide: s?.n ?? null, sur: x.v.slides.length, nImg: x.p.nSlides, ratioMed: x.p.ratioMed });
}
r.positionApp = pos;
const parPos = {};
for (const x of pos) { const k = x.slide == null ? "?" : x.slide === x.sur ? "dernière" : x.slide === 1 ? "couverture" : `slide ${x.slide}`; (parPos[`${x.compte} | ${k}`] ??= []).push(x.ratioMed); }
r.parPositionApp = Object.fromEntries(Object.entries(parPos).map(([k, a]) => [k, { n: a.length, ratioMed: med(a) }]));
ecrireJson(join(ICI, "agregats.json"), r);
const f = (x, d = 3) => (x == null ? "—" : (x * 100).toFixed(d) + "%");
for (const [nom, t] of Object.entries(r)) {
  if (nom === "positionApp") continue;
  console.log(`\n== ${nom}`);
  for (const [k, s] of Object.entries(t)) console.log(`${k.padEnd(48)} n=${String(s.n).padStart(3)} ${s.ratioMed != null ? "xMed " + s.ratioMed.toFixed(2) : ""} ${s.cpv != null ? "c/v " + f(s.cpv) + " s/v " + f(s.spv, 2) + " p/v " + f(s.ppv, 2) + " G " + s.gagnants : ""} ${s.comptes ?? ""}`);
}
