// lib/planche.mjs
// planche.html : les slides rendues côte à côte, et sous chacune ses autres candidates.
// Page de revue interne (sobre) — sert à valider les photos et à repérer un remplacement.

import { writeFileSync } from "node:fs";
import { join } from "node:path";

const ech = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Résultat du test à l'aveugle : le titre choisi par le testeur, sa certitude, sa raison. */
function aveugle(v) {
  const titre = (n) => (n && v.titres?.[n - 1] ? `« ${ech(v.titres[n - 1])} »` : "aucun titre");
  return `<p class="aveugle ${v.ok ? "ok" : "ko"}"><b>Test à l'aveugle</b> : ${v.ok ? "réussi" : "raté"}, ${titre(v.titre)} (${ech(v.certitude)})${v.hesitation ? `, hésite avec ${titre(v.hesitation)}` : ""}. ${ech(v.pourquoi)}</p>`;
}

function colonneSlide(slide, i) {
  const img = slide.image || {};
  const candidates = img.candidates || [];
  const choisie = img.choisie;
  const autres = candidates.filter((c) => c.id !== choisie).slice(0, 4);
  const rendu = `tiktok/${String(i + 1).padStart(2, "0")}.png`;

  const vignette = (c, k) => `
    <figure class="cand">
      <img src="${ech(c.apercu)}" alt="">
      <figcaption>
        <span class="k">candidate ${k + 1}</span>
        <span class="src">${ech(c.source)} · ${ech(c.auteur)}${c.licence ? ` · ${ech(c.licence)}` : ""}</span>
        ${c.note != null ? `<span class="note">note ${ech(c.note)}/10</span>` : ""}
        <code>--slide ${i + 1} --candidate ${k + 1}</code>
      </figcaption>
    </figure>`;

  return `
  <section class="col">
    <h2>${i + 1}. ${ech(slide.type)}${img.note != null ? ` · note ${ech(img.note)}/10` : ""}</h2>
    ${img.aRevoir ? `<p class="revoir">À REVOIR — ${ech(img.aRevoir)}</p>` : ""}
    <img class="slide${img.aRevoir ? " a-revoir" : ""}" src="${ech(rendu)}" alt="slide ${i + 1}">
    ${img.idee ? `<p class="idee"><b>Idée retenue</b> (${ech(img.nature ?? "photo")}) : ${ech(img.idee)}</p>` : img.consigne ? `<p class="consigne">${ech(img.consigne)}</p>` : ""}
    ${img.aveugle ? aveugle(img.aveugle) : img.idee ? '<p class="aveugle ko"><b>Test à l\'aveugle</b> : aucune image ne l\'a passé</p>' : ""}
    ${img.controle && img.controle.verdict !== "ok" ? `<p class="consigne">Contrôle du rendu : ${ech(img.controle.verdict)}, ${ech(img.controle.raison)}</p>` : ""}
    <div class="autres">
      <p class="autres-titre">Autres candidates</p>
      ${autres.length ? autres.map(vignette).join("") : '<p class="vide">aucune</p>'}
    </div>
  </section>`;
}

export function ecrirePlanche(dossier, carrousel) {
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planche — ${ech(carrousel.sujet)}</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #14110d; color: #e9e6df;
    font: 15px/1.5 -apple-system, Segoe UI, Roboto, sans-serif; padding: 28px; }
  h1 { font-size: 20px; font-weight: 700; margin: 0 0 4px; }
  .sujet { color: #c6de85; }
  .aide { color: #9a958b; margin: 0 0 24px; font-size: 13px; }
  .grille { display: grid; grid-template-columns: repeat(${carrousel.slides.length}, 1fr); gap: 18px; }
  @media (max-width: 1200px) { .grille { grid-template-columns: repeat(3, 1fr); } }
  @media (max-width: 640px) { .grille { grid-template-columns: repeat(2, 1fr); } }
  .col h2 { font-size: 13px; font-weight: 600; color: #9a958b; text-transform: uppercase;
    letter-spacing: .08em; margin: 0 0 8px; }
  img.slide { width: 100%; border-radius: 8px; display: block; }
  .revoir { background: #7a1f1f; color: #fff; font-size: 12px; font-weight: 700; padding: 6px 8px; border-radius: 6px; margin: 0 0 8px; }
  img.slide.a-revoir { outline: 4px solid #d23c3c; }
  .consigne, .idee { font-size: 12px; color: #b8b3a8; margin: 8px 0 0; }
  .aveugle { font-size: 12px; margin: 6px 0 0; padding: 4px 6px; border-radius: 4px; }
  .aveugle.ok { background: #23361c; color: #cfe5b8; }
  .aveugle.ko { background: #4a1d1d; color: #f0c4c4; }
  .autres-titre { font-size: 11px; color: #79746b; text-transform: uppercase; letter-spacing: .1em;
    margin: 16px 0 8px; }
  .cand { margin: 0 0 12px; }
  .cand img { width: 100%; border-radius: 6px; display: block; }
  figcaption { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; font-size: 11px; }
  figcaption .k { color: #c6de85; }
  figcaption .src { color: #b8b3a8; }
  figcaption .note { color: #9a958b; }
  figcaption code { color: #79746b; font-size: 10px; }
  .vide { color: #79746b; font-size: 12px; }
</style></head>
<body>
  <h1>Planche — <span class="sujet">${ech(carrousel.sujet)}</span></h1>
  ${carrousel.slides.some((s) => s.image?.aRevoir) ? `<div class="revoir">${carrousel.slides.map((s, i) => (s.image?.aRevoir ? `<p>À REVOIR, slide ${i + 1} : ${ech(s.image.aRevoir)}</p>` : "")).join("")}</div>` : ""}
  <p class="aide">${carrousel.slides.length} slides (format TikTok), ${ech(carrousel.gabarit || "memo")} / ${ech(carrousel.langue || "fr")}. Sous chacune, les autres candidates. Pour remplacer :
    <code>node carrousel.mjs remplacer &lt;dossier&gt; --slide N --candidate K</code>.</p>
  <div class="grille">
    ${carrousel.slides.map(colonneSlide).join("")}
  </div>
</body></html>`;
  const chemin = join(dossier, "planche.html");
  writeFileSync(chemin, html);
  return chemin;
}
