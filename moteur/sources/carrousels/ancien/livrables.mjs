// Planches HTML (gagnants + pertinents) et index → kairn/inspirations/carrousels/analyse-2026-10/
import { copyFileSync, readdirSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { lireJson, join, ICI } from "./commun.mjs";

const DEST = join(ICI, "..", "..", "..", "kairn", "inspirations", "carrousels", "analyse-2026-10");
const stats = lireJson(join(ICI, "stats.json"));
const notes = lireJson(join(ICI, "notes-kairn.json"), {});

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const nf = (n) => (n == null ? "—" : Math.round(n).toLocaleString("fr-FR").replace(/ /g, " "));
const pct = (x, d = 2) => (x == null ? "—" : (x * 100).toFixed(d).replace(".", ",") + " %");
const fois = (x) => (x == null ? "—" : (x >= 10 ? String(Math.round(x)) : x.toFixed(1).replace(".", ",")) + "×");
const dateFr = (iso) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const CAT = {
  question_contenu: "Question sur le contenu", demande_source: "Demande de source", desaccord: "Désaccord / correction",
  temoignage_perso: "Témoignage perso", tag_ami: "Tag d'ami", demande_suite: "Demande de suite",
  reponse_legende: "Réponse à la question posée", question_app: "« Quelle app ? » / lien", reponse_mot_cle: "Mot-clé demandé",
  ajout_info: "Ajout d'une ressource / d'un conseil", blague: "Blague", compliment: "Compliment / merci",
  spam_promo: "Spam / promo", autre: "Autre",
};
const ROLE = {
  couverture: "couverture",
  hook: "accroche", promesse_suite: "promesse", liste_item: "item", explication: "explication", exemple: "exemple",
  histoire: "récit", transition: "transition", recap: "récap", question_lecteur: "question", cta_commentaire: "CTA commentaire",
  cta_app: "CTA app", cta_suivre_sauver: "CTA suivre/sauver", conclusion: "conclusion", autre: "autre",
};

const CSS = `
:root{--fond:#f6f5f1;--papier:#fff;--encre:#1d1b17;--doux:#6b675e;--trait:#e2dfd6;--accent:#4c6b1f;--accent-fond:#eef3e2}
@media (prefers-color-scheme:dark){:root{--fond:#161512;--papier:#1f1d19;--encre:#ece9e1;--doux:#a19c90;--trait:#35322b;--accent:#b5d27a;--accent-fond:#2a3220}}
*{box-sizing:border-box}
body{margin:0;background:var(--fond);color:var(--encre);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1280px;margin:0 auto;padding:28px 20px 80px}
a{color:inherit}
h1{font-size:26px;line-height:1.25;margin:0 0 6px}
h2{font-size:17px;margin:40px 0 12px}
.meta{color:var(--doux);margin:0}
.chiffres{font-variant-numeric:tabular-nums}
.stats{margin:16px 0 0;display:flex;flex-wrap:wrap;gap:8px 28px}
.stats b{font-size:19px}
.stats span{color:var(--doux);font-size:13px;display:block}
.raisons{margin-top:12px;color:var(--accent);font-weight:600;font-size:14px}
.slides{display:flex;gap:14px;overflow-x:auto;padding:4px 0 14px;scroll-snap-type:x mandatory}
.slide{flex:0 0 300px;margin:0;scroll-snap-align:start}
.slide img{width:300px;height:auto;border-radius:6px;border:1px solid var(--trait);display:block;background:var(--papier)}
.slide .n{font-size:12px;color:var(--doux);margin:8px 0 2px}
.slide .n b{color:var(--encre)}
.slide p{margin:0;font-size:13.5px;white-space:pre-line}
.slide .v{color:var(--doux);font-size:12px;margin-top:4px}
.kairn{background:var(--accent-fond);border-left:3px solid var(--accent);padding:14px 18px;border-radius:4px;max-width:860px}
.kairn p{margin:0 0 6px}
.kairn p:last-child{margin:0}
.legende{max-width:860px;white-space:pre-line}
.grp{margin:0 0 18px;max-width:900px}
.grp h3{font-size:14px;margin:0 0 6px}
.grp h3 small{color:var(--doux);font-weight:400}
.grp ul{margin:0;padding-left:18px}
.grp li{margin:3px 0}
.grp .l{color:var(--doux);font-size:12px;font-variant-numeric:tabular-nums}
.rep{color:var(--accent);font-size:13px}
.format{max-width:860px}
.format p{margin:0 0 4px}
`;

function slidesDe(p) {
  const dir = join(ICI, "images", p.compte, p.id);
  if (!existsSync(dir)) return [];
  const f = readdirSync(dir).filter((x) => /^\d+\.jpg$/.test(x)).sort();
  return f.length ? f : readdirSync(dir).filter((x) => x === "cover.jpg");
}

function planche(p, n) {
  const c = stats.comptes[p.compte];
  const vis = lireJson(join(ICI, "vision", "lecture", `${p.id}.json`), null);
  const com = lireJson(join(ICI, "commentaires", `${p.id}.json`), null);
  const dossier = join(DEST, "gagnants", `${p.compte}-${p.id}`);
  mkdirSync(dossier, { recursive: true });
  const imgs = slidesDe(p);
  for (const f of imgs) copyFileSync(join(ICI, "images", p.compte, p.id, f), join(dossier, f));
  const raisons = [...p.raisons, ...(n?.pertinent ? ["pertinent pour Kairn"] : [])];

  // Une image dense (grille, tier list) peut avoir été découpée en plusieurs « slides » par la vision :
  // le texte en trop est rattaché à la dernière image.
  const lues = vis?.slides ?? [];
  const texteDe = (i) => {
    const propres = lues.filter((x) => x.n === i + 1);
    const enTrop = i === imgs.length - 1 ? lues.filter((x) => x.n > imgs.length) : [];
    const tout = [...propres, ...enTrop];
    if (!tout.length) return null;
    // Le modèle étiquette souvent les items du milieu « conclusion » : on les ramène à « item ».
    let role = tout[0].role;
    if (i === 0) role = "couverture";
    else if (i < imgs.length - 1 && ["conclusion", "transition"].includes(role)) role = "liste_item";
    return { role, texte: tout.map((x) => x.texte).filter(Boolean).join(" / "), visuel: tout[0].visuel };
  };
  const slidesHtml = imgs.map((f, i) => {
    const s = texteDe(i);
    const legende = s
      ? `<p>${esc(s.texte.split(" / ").length > 14 ? s.texte.replace(/ \/ /g, " · ") : s.texte.replace(/ \/ /g, "\n"))}</p><div class="v">${esc(s.visuel)}</div>`
      : "";
    return `<figure class="slide"><img src="${f}" alt="Slide ${i + 1}" loading="lazy"><figcaption><div class="n"><b>${i + 1}</b>${s ? " · " + esc(ROLE[s.role] ?? s.role) : ""}</div>${legende}</figcaption></figure>`;
  }).join("");

  let comHtml = `<p class="meta">Commentaires non collectés pour ce post (${nf(p.comms)} au total sur TikTok).</p>`;
  if (com) {
    const g = {};
    for (const x of com.commentaires) (g[x.categorie] ??= []).push(x);
    const ordre = Object.entries(g).sort((a, b) => b[1].length - a[1].length);
    const repC = com.commentaires.filter((x) => x.reponseCreateur.length).length;
    const parLui = com.commentaires.some((x) => x.parCreateur);
    comHtml = `<p class="meta">${com.commentaires.length} commentaires lus (les plus likés, sur ${nf(p.comms)}). Le créateur répond à ${repC} d'entre eux (parmi les 2 premières réponses collectées par commentaire)${parLui ? " et commente lui-même son post" : ""}.</p>` +
      ordre.map(([k, l]) => `<div class="grp"><h3>${esc(CAT[k] ?? k)} <small>${l.length}</small></h3><ul>${l.map((x) =>
        `<li>${esc(x.texte)} <span class="l">${nf(x.likes)} j'aime</span>${x.reponseCreateur.length ? `<div class="rep">Réponse du créateur : ${esc(x.reponseCreateur.join(" / "))}</div>` : ""}</li>`).join("")}</ul></div>`).join("");
  }

  const formatHtml = vis
    ? `<div class="format"><p><b>Mécanique :</b> ${esc(vis.format_detail)}</p><p><b>Visuel :</b> ${esc(vis.style_visuel)}</p><p><b>Dernière slide :</b> ${vis.derniere_slide_cta ? esc(vis.cta_detail || "appel à l'action") : "ni question ni appel à l'action"}${vis.app_mentionnee ? ` · app mise en avant : ${esc(vis.app_mentionnee)}` : ""}</p></div>`
    : "";

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>@${esc(p.compte)} · ${esc(n?.titre ?? vis?.sujet ?? p.id)}</title><style>${CSS}</style></head><body><main>
<p class="meta"><a href="../../index.html">← Index</a> · <a href="${esc(p.url)}">voir sur TikTok</a></p>
<h1>${esc(n?.titre ?? vis?.sujet ?? p.legende.slice(0, 80))}</h1>
<p class="meta">@${esc(p.compte)} · ${dateFr(p.date)} · ${nf(c.abonnes)} abonnés · ${p.carrousel ? `carrousel de ${p.nSlides} slides` : "vidéo (couverture seule)"}${vis ? ` · format : ${esc(vis.format.replace(/_/g, " "))}` : ""}</p>
<div class="stats chiffres">
<div><b>${nf(p.vues)}</b><span>vues · ${fois(p.ratioMed)} la médiane du compte (${nf(c.medianeVues)})</span></div>
<div><b>${nf(p.likes)}</b><span>j'aime</span></div>
<div><b>${nf(p.comms)}</b><span>commentaires · ${pct(p.cpv, 3)} des vues</span></div>
<div><b>${nf(p.sauv)}</b><span>sauvegardes · ${pct(p.spv)} des vues</span></div>
<div><b>${nf(p.partages)}</b><span>partages · ${pct(p.ppv)} des vues</span></div>
</div>
${raisons.length ? `<div class="raisons">${esc(raisons.join(" · "))}</div>` : ""}
${p.ageH < 48 ? `<p class="meta">Publié il y a ${p.ageH} h : chiffres pas encore stabilisés.</p>` : ""}
<h2>Ce qu'on peut en tirer pour Kairn</h2>
<div class="kairn">${(n?.tirer ?? "Voir le rapport.").split("\n").map((l) => `<p>${esc(l)}</p>`).join("")}</div>
<h2>Slides</h2>
<div class="slides">${slidesHtml}</div>
${formatHtml}
<h2>Légende</h2>
<p class="legende">${esc(p.legende)}</p>
<h2>Commentaires</h2>
${comHtml}
</main></body></html>`;
  writeFileSync(join(dossier, "planche.html"), html);
  return { p, n, vis, img: imgs[0] ? `gagnants/${p.compte}-${p.id}/${imgs[0]}` : null, lien: `gagnants/${p.compte}-${p.id}/planche.html` };
}

// Sélection : tous les gagnants + les posts marqués pertinents dans notes-kairn.json
const choisis = stats.posts.filter((p) => p.gagnant || notes[p.id]?.pertinent);
if (existsSync(join(DEST, "gagnants"))) rmSync(join(DEST, "gagnants"), { recursive: true });
const fiches = choisis.map((p) => planche(p, notes[p.id]));
fiches.sort((a, b) => (b.n?.interet ?? 0) - (a.n?.interet ?? 0) || b.p.ratioMed - a.p.ratioMed);

const NIV = { 5: "À adapter en priorité", 4: "Très utile", 3: "Utile", 2: "Secondaire", 1: "Peu transposable", 0: "Non annoté" };
let corps = "";
let niv = null;
for (const f of fiches) {
  const k = f.n?.interet ?? 0;
  if (k !== niv) {
    corps += `${niv === null ? "" : "</ol>"}<h2>${NIV[k]}</h2><ol>`;
    niv = k;
  }
  const vignette = f.img ? `<img src="${f.img}" alt="" loading="lazy">` : `<span class="ph"></span>`;
  const titre = f.n?.titre ?? f.vis?.sujet ?? f.p.legende.slice(0, 70);
  corps += `<li><a href="${f.lien}">${vignette}<div><b>${esc(titre)}</b><p>${esc(f.n?.resume ?? "")}</p><p class="m chiffres">@${esc(f.p.compte)} · ${nf(f.p.vues)} vues (${fois(f.p.ratioMed)} la médiane) · ${nf(f.p.comms)} comm. · ${pct(f.p.spv, 1)} sauv./vue${f.n?.pertinent && !f.p.gagnant ? " · pertinent, non gagnant" : ""}</p></div></a></li>`;
}
corps += "</ol>";

writeFileSync(join(DEST, "index.html"), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Carrousels repérés, octobre 2026</title><style>${CSS}
ol{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(520px,1fr));gap:0 28px}
li a{display:flex;gap:14px;padding:12px 0;border-bottom:1px solid var(--trait);text-decoration:none}
li a:hover b{text-decoration:underline}
li img,.ph{width:72px;height:96px;object-fit:cover;border-radius:4px;border:1px solid var(--trait);flex:0 0 72px;background:var(--papier)}
li b{display:block;line-height:1.3}
li p{margin:4px 0 0;font-size:14px}
li .m{color:var(--doux);font-size:12.5px}
@media (max-width:600px){ol{grid-template-columns:1fr}}
</style></head><body><main>
<h1>Carrousels repérés, octobre 2026</h1>
<p class="meta">${fiches.length} planches : posts gagnants de leur compte et posts pertinents pour Kairn, triés par intérêt pour Kairn. Méthode, chiffres et conclusions dans <a href="rapport.md">rapport.md</a>.</p>
${corps}
</main></body></html>`);
console.log(fiches.length, "planches");
