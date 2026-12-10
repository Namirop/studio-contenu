// moteur/sources/carrousels-rapport.mjs
// Agrégats du rejeu de la source « carrousels », comparés à l'analyse du 12/10 : part de la DA de Kairn (page
// claire, gravure, source sur chaque slide), couvertures les mieux placées (vues ÷ médiane du compte), familles de
// DA présentes chez plusieurs comptes. Lit donnees/brut/carrousels/<mois>/ ; écrit agregats.json à côté.
//   node sources/carrousels-rapport.mjs <AAAA-MM du rejeu> [<AAAA-MM de référence, défaut 2026-10>]
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { mediane } from "../lib/sources/tiktok.mjs";

const BRUT = join(RACINE_STUDIO, "donnees", "brut", "carrousels");

/** Traits de DA lus dans une lecture par vision. */
export function traitsDa(l) {
  const style = `${l.note_da ?? ""} ${l.style_visuel ?? ""} ${(l.slides ?? []).map((s) => s.visuel).join(" ")}`.toLowerCase();
  const milieu = (l.slides ?? []).slice(1, -1);
  const cite = (t) => /\bet al\b|\(\s*(19|20)\d\d\s*\)|\b(19|20)\d\d\b.*\b(study|studies|research|journal)\b|\b(study|studies|research|researchers|journal|university|université|étude)\b/i.test(t);
  return {
    pageClaire: /page claire|fond (clair|blanc|crème|beige|ivoire|papier)|papier|blanc cassé|fond uni clair|éditorial/.test(style),
    gravure: /gravure|planche|anatomi|illustration ancienne|dessin ancien|vintage|engraving|scientifique ancien/.test(style),
    sources: milieu.length > 0 && milieu.filter((s) => cite(s.texte ?? "")).length / milieu.length >= 0.5,
  };
}

const FAMILLES = [
  ["page claire éditoriale", /page claire|éditorial|fond (clair|blanc|crème|beige|ivoire)|papier/],
  ["capture d'app ou de notes", /capture|screenshot|interface|app\b|notes? (iphone|apple)|notion|téléphone/],
  ["tier list ou tableau", /tier|tableau|classement|grille/],
  ["photo plein cadre, texte posé", /photo (plein|en plein|de fond|d'ambiance)|plein cadre|texte (blanc|superposé) sur (une )?photo|photo.*texte blanc/],
  ["texte sur fond uni sombre", /fond (noir|sombre|uni sombre|bleu nuit)/],
  ["collage ou scrapbook", /collage|scrapbook|polaroïd|post-it|journal intime|carnet/],
  ["illustration ou dessin", /illustration|dessin|cartoon|doodle|gravure/],
  ["meme ou humour", /meme|mème|humour|réaction/],
];

/** Famille de DA d'une lecture (la première qui colle à la note de DA, sinon au style visuel), ou « autre ». */
export function familleDa(l) {
  const t = `${l.note_da ?? ""}`.toLowerCase() || `${l.style_visuel ?? ""}`.toLowerCase();
  return FAMILLES.find(([, re]) => re.test(t))?.[0] ?? (/./.test(t) ? "autre" : "non lu");
}

function lireLectures(dossier) {
  const d = join(dossier, existsSync(join(dossier, "vision", "lecture")) ? join("vision", "lecture") : "vision");
  if (!existsSync(d)) return new Map();
  return new Map(readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(d, f), "utf8"))]));
}

/** Posts d'un mois au format { compte, id, vues, rapport, lecture, date } (rejeu ou référence 12/10). */
export function chargerMois(mois) {
  const dossier = join(BRUT, mois);
  const lectures = lireLectures(dossier);
  const posts = existsSync(join(dossier, "posts.json")) ? JSON.parse(readFileSync(join(dossier, "posts.json"), "utf8")) : [];
  if (posts[0]?.annonceur) { // rejeu : format commun de la source ; sinon référence du 12/10 (stats.json)
    return posts.map((p) => ({ compte: p.annonceur.slice(1), id: p.id, date: p.debut, vues: p.metriques.vues, likes: p.metriques.likes, sauv: p.metriques.enregistrements, carrousel: p.format === "carrousel", rapport: p.rapport, lien: p.lien, lecture: p.lecture ?? lectures.get(p.id) ?? null }));
  }
  const stats = JSON.parse(readFileSync(join(dossier, "stats.json"), "utf8"));
  return stats.posts.map((p) => ({ compte: p.compte, id: p.id, date: p.date.slice(0, 10), vues: p.vues, likes: p.likes, sauv: p.sauv, carrousel: p.carrousel, rapport: p.ratioMed, lien: p.url, lecture: lectures.get(p.id) ?? null }));
}

const pct = (n, d) => (d ? Math.round((100 * n) / d) : 0);
const med = (xs) => { const m = mediane(xs.filter((x) => x != null)); return m == null ? null : Math.round(m * 100) / 100; };

export function agreger(posts) {
  const lus = posts.filter((p) => p.carrousel && p.lecture);
  const comptes = [...new Set(posts.map((p) => p.compte))].sort();
  const daKairn = comptes.map((c) => {
    const l = lus.filter((p) => p.compte === c);
    const t = l.map((p) => traitsDa(p.lecture));
    const tous = l.filter((p, i) => t[i].pageClaire && t[i].gravure && t[i].sources);
    return { compte: c, lus: l.length, pageClaire: pct(t.filter((x) => x.pageClaire).length, l.length), gravure: pct(t.filter((x) => x.gravure).length, l.length),
      sources: pct(t.filter((x) => x.sources).length, l.length), lesTrois: tous.length, rapportMedianLesTrois: med(tous.map((p) => p.rapport)) };
  });
  const familles = {};
  for (const p of lus) {
    const f = familleDa(p.lecture);
    (familles[f] ??= { posts: 0, comptes: new Set(), rapports: [] }).posts++;
    familles[f].comptes.add(p.compte);
    familles[f].rapports.push(p.rapport);
  }
  const top = [...lus].filter((p) => p.rapport != null).sort((a, b) => b.rapport - a.rapport).slice(0, 15).map((p) => ({
    compte: p.compte, date: p.date, vues: p.vues, rapport: Math.round(p.rapport * 10) / 10, couverture: p.lecture.slides?.[0]?.texte ?? "", format: p.lecture.format,
    da: p.lecture.note_da ?? p.lecture.style_visuel, slides: p.lecture.slides?.length ?? null, lien: p.lien,
  }));
  return {
    posts: posts.length, carrousels: posts.filter((p) => p.carrousel).length, lus: lus.length, comptes: comptes.length,
    daKairn,
    familles: Object.fromEntries(Object.entries(familles).sort((a, b) => b[1].posts - a[1].posts).map(([k, v]) => [k, { posts: v.posts, comptes: v.comptes.size, liste: [...v.comptes].sort(), rapportMedian: med(v.rapports) }])),
    topCouvertures: top,
  };
}

if (process.argv[1]?.endsWith("carrousels-rapport.mjs")) {
  const [mois, reference = "2026-10"] = process.argv.slice(2);
  if (!mois) { console.error("usage : node sources/carrousels-rapport.mjs <AAAA-MM> [<AAAA-MM de référence>]"); process.exit(1); }
  const sortie = { rejeu: agreger(chargerMois(mois)), reference: agreger(chargerMois(reference)) };
  writeFileSync(join(BRUT, mois, "agregats.json"), JSON.stringify(sortie, null, 1));
  console.log(JSON.stringify(sortie, null, 1));
}
