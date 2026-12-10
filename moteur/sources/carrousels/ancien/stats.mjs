// Stats d'engagement par compte et par tranche de vues, gagnants → stats.json
import { lireJson, ecrireJson, join, ICI } from "./commun.mjs";
const posts = lireJson(join(ICI, "posts.json"), []);
const med = (a) => { const v = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const tranche = (v) => (v < 1000 ? "<1k" : v <= 10000 ? "1k-10k" : ">10k");
const AGE_MIN_H = 48; // posts de moins de 48 h : stats pas stabilisées
const maintenant = Date.parse("2026-10-12T18:00:00Z");
const parCompte = {};
for (const p of posts) (parCompte[p.authorMeta.name] ??= []).push(p);
const sortie = { comptes: {}, posts: [] };
for (const [c, arr] of Object.entries(parCompte)) {
  const mures = arr.filter((p) => (maintenant - p.createTime * 1000) / 3.6e6 >= AGE_MIN_H);
  const medVues = med(mures.map((p) => p.playCount));
  const lignes = arr.map((p) => {
    const v = p.playCount || 0;
    return {
      compte: c, id: p.id, url: p.webVideoUrl, date: p.createTimeISO, carrousel: !!p.isSlideshow, nSlides: p.slideshowImageLinks?.length ?? 0,
      epingle: !!p.isPinned, ageH: Math.round((maintenant - p.createTime * 1000) / 3.6e6),
      vues: v, likes: p.diggCount, comms: p.commentCount, partages: p.shareCount, sauv: p.collectCount,
      ratioMed: medVues ? v / medVues : null, tranche: tranche(v),
      cpv: v ? p.commentCount / v : null, cpl: p.diggCount ? p.commentCount / p.diggCount : null,
      spv: v ? p.collectCount / v : null, ppv: v ? p.shareCount / v : null, lpv: v ? p.diggCount / v : null,
      legende: p.text, musique: p.musicMeta?.musicName, hashtags: (p.hashtags ?? []).map((h) => h.name),
    };
  });
  // Gagnants : ≥ 3× la médiane, ou top 15 % du compte en comm/vue ou sauv/vue (posts mûrs ≥ 500 vues pour les taux)
  const eligTaux = lignes.filter((l) => l.ageH >= AGE_MIN_H && l.vues >= 500);
  const seuil = (k) => { const v = eligTaux.map((l) => l[k]).sort((a, b) => b - a); return v[Math.max(0, Math.ceil(v.length * 0.15) - 1)]; };
  const sC = seuil("cpv"), sS = seuil("spv");
  for (const l of lignes) {
    const raisons = [];
    if (l.ratioMed >= 3) raisons.push("vues ≥ 3× médiane");
    if (eligTaux.includes(l) && l.cpv >= sC) raisons.push("top 15 % commentaires/vue");
    if (eligTaux.includes(l) && l.spv >= sS) raisons.push("top 15 % sauvegardes/vue");
    l.gagnant = raisons.length > 0; l.raisons = raisons;
  }
  const parTranche = {};
  for (const t of ["<1k", "1k-10k", ">10k"]) {
    const g = lignes.filter((l) => l.tranche === t && l.ageH >= AGE_MIN_H);
    parTranche[t] = { n: g.length, cpv: med(g.map((l) => l.cpv)), cpl: med(g.map((l) => l.cpl)), spv: med(g.map((l) => l.spv)), ppv: med(g.map((l) => l.ppv)), lpv: med(g.map((l) => l.lpv)), zeroComm: g.length ? g.filter((l) => l.comms === 0).length / g.length : null };
  }
  const tous = lignes.filter((l) => l.ageH >= AGE_MIN_H);
  sortie.comptes[c] = {
    abonnes: arr[0].authorMeta.fans, videosTotal: arr[0].authorMeta.video, posts: arr.length, carrousels: arr.filter((p) => p.isSlideshow).length,
    postsMurs: mures.length, medianeVues: medVues, moyenneVues: Math.round(tous.reduce((s, l) => s + l.vues, 0) / tous.length),
    maxVues: Math.max(...arr.map((p) => p.playCount)), periode: [arr.map((p) => p.createTimeISO).sort()[0], arr.map((p) => p.createTimeISO).sort().at(-1)],
    seuilTopCpv: sC, seuilTopSpv: sS, gagnants: lignes.filter((l) => l.gagnant).length,
    global: { cpv: med(tous.map((l) => l.cpv)), cpl: med(tous.map((l) => l.cpl)), spv: med(tous.map((l) => l.spv)), ppv: med(tous.map((l) => l.ppv)), lpv: med(tous.map((l) => l.lpv)), zeroComm: tous.filter((l) => l.comms === 0).length / tous.length },
    parTranche,
  };
  sortie.posts.push(...lignes);
}
ecrireJson(join(ICI, "stats.json"), sortie);
const pct = (x, d = 2) => (x == null ? "—" : (x * 100).toFixed(d) + "%");
for (const [c, s] of Object.entries(sortie.comptes)) {
  console.log(`\n${c} abonnés ${s.abonnes} posts ${s.posts} (mûrs ${s.postsMurs}) médiane ${s.medianeVues} max ${s.maxVues} gagnants ${s.gagnants} | global c/v ${pct(s.global.cpv, 3)} c/l ${pct(s.global.cpl)} s/v ${pct(s.global.spv)} p/v ${pct(s.global.ppv)} l/v ${pct(s.global.lpv)} 0comm ${pct(s.global.zeroComm, 0)}`);
  for (const [t, x] of Object.entries(s.parTranche)) console.log(`   ${t.padEnd(7)} n=${x.n} c/v ${pct(x.cpv, 3)} c/l ${pct(x.cpl)} s/v ${pct(x.spv)} p/v ${pct(x.ppv)} 0comm ${pct(x.zeroComm, 0)}`);
}
