// lib/rendu-science.mjs
// HTML d'une slide du gabarit « science » (page claire, photo en encart). La capture PNG est faite
// par rendu.mjs (même navigateur, mêmes polices) : ce module ne produit que le HTML.

import { POLICES } from "./da.mjs";
import {
  COULEURS_SCIENCE as C, FORMATS_SCIENCE, MARGE_SCIENCE, PHOTO, TYPO_SCIENCE as T, SOULIGNE,
} from "./da-science.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { lienCourt } from "../lib/compte.mjs";
import { estSlideProduit } from "./gabarit.mjs";

// Typographie : apostrophe courbe (fr et en) ; en français, espace insécable avant : ; ? ! » et
// après «, pour qu'aucun signe ne parte seul en début de ligne.
let LANG = "fr";
function typo(s) {
  let t = String(s).replace(/'/g, "’");
  if (LANG === "fr") t = t.replace(/ ([:;?!»])/g, " $1").replace(/« /g, "« ");
  return t;
}
const echapper = (s) =>
  typo(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const enLignes = (v) => (Array.isArray(v) ? v : [v]);
// Titres : les lignes du JSON sont jointes et le navigateur équilibre la coupe (text-wrap: balance),
// plus sûr qu'une coupe imposée qui déborde selon la langue et la longueur des mots.
// Un mot composé (« faut-il », « spot-the-difference ») ne se coupe jamais sur son trait d'union.
const titreEquilibre = (v) =>
  enLignes(v).map(echapper).join(" ").replace(/(\S+-\S+)/g, '<span style="white-space:nowrap">$1</span>');

/** Texte avec *mots soulignés* → HTML échappé, soulignements en <u>. */
export function souligner(texte) {
  return echapper(texte)
    .replace(/([^\s*]+-[^\s*]+)/g, '<span style="white-space:nowrap">$1</span>') // « demande-toi » ne se coupe pas
    .replace(/\*([^*]+)\*/g, "<u>$1</u>");
}

function feuilleStyle(format) {
  const bloc = (o) =>
    `font-size:${o.taille}px;line-height:${o.interligne};font-weight:${o.graisse};` +
    (o.interlettrage != null ? `letter-spacing:${o.interlettrage}em;` : "");
  return `
*{margin:0;padding:0;box-sizing:border-box;}
html,body{margin:0;}
.slide{position:relative;width:${format.largeur}px;height:${format.hauteur}px;overflow:hidden;
  background:${C.papier};color:${C.encre};font-family:'${POLICES.corps}',system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;
  padding:${format.haut}px ${MARGE_SCIENCE}px ${format.bas}px;display:flex;flex-direction:column;}
.tf{font-family:'${POLICES.titre}',sans-serif;text-wrap:balance;}
.mono{font-family:'${POLICES.mono}',monospace;}
u{text-decoration:underline;text-decoration-color:${C.souligne};text-decoration-thickness:${SOULIGNE.epaisseur};
  text-underline-offset:${SOULIGNE.decalage};text-decoration-skip-ink:none;}

/* Couverture */
.cv-titre{${bloc(T.couverture.titre)}}
.cv-image{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;margin:56px 0 28px;}
.cv-image img{max-width:100%;max-height:100%;object-fit:contain;mix-blend-mode:multiply;
  filter:grayscale(1) brightness(1.12) contrast(1.18);} /* niveaux de gris : le papier des planches (blanc, sépia, jaune) se fond dans la page */
/* Couverture « scan » (IRM, radio sur fond noir) : affichée telle quelle, sans fondu, dans les marges de la page. */
/* Couverture « couleur » (gravure colorée) : fondue dans la page mais sans passer en gris. */
.cv-image.couleur img{filter:saturate(1.1) contrast(1.05);}
.cv-image.scan img{width:100%;max-height:100%;mix-blend-mode:normal;filter:none;}
/* Flèche « glisse » après le dernier mot du titre (validée le 14/10/2026) : indique qu'on peut swiper. */
.cv-fleche{display:inline-block;width:1.5em;height:0.55em;vertical-align:0.02em;margin-left:0.16em;color:${C.souligne};overflow:visible;}
.cv-mention{${bloc(T.couverture.mention)}color:${C.gris};text-align:center;}

/* Mécanisme */
.etiquette{display:flex;align-items:center;gap:18px;${bloc(T.mecanisme.etiquette)}text-transform:uppercase;color:${C.gris};}
.pastille{background:${C.pastille};color:${C.encre};font-weight:700;padding:9px 14px 8px;border-radius:999px;letter-spacing:0.06em;}
.mc-titre{${bloc(T.mecanisme.titre)}margin-top:30px;}
.mc-corps{${bloc(T.mecanisme.corps)}margin-top:28px;max-width:880px;}
.encart{flex:1 1 auto;min-height:${PHOTO.hauteurMin}px;display:flex;flex-direction:column;margin-top:44px;}
.encart.droite{align-items:flex-end;}
.encart.gauche{align-items:flex-start;}
.encart img{width:${PHOTO.largeur}px;flex:1 1 auto;min-height:0;max-height:${PHOTO.hauteurMax}px;object-fit:cover;
  display:block;outline:1px solid ${C.filet};outline-offset:-1px;}
.source{${bloc(T.mecanisme.source)}color:${C.gris};margin-top:16px;width:${PHOTO.largeur}px;}
.encart.droite .source{text-align:right;}
.source b{font-weight:600;color:${C.encre};white-space:nowrap;} /* une référence ne se coupe jamais */

/* Kairn : deux écrans de l'appli côte à côte, leurs légendes, la règle raté / réussi, le lien en bio. */
.kn-titre{${bloc(T.mecanisme.titre)}margin-top:30px;}
/* Écrans entiers : la hauteur vient de la place restante, la largeur est posée au rendu par le
   script de la slide (proportion du viewport mobile 390 × 844 des captures). */
.kn-ecrans{flex:1 1 auto;min-height:0;display:flex;justify-content:center;gap:40px;margin-top:36px;}
/* Le numéro à gauche du téléphone, le téléphone, et sa légende dessous. */
.kn-ecran{flex:0 0 auto;display:grid;grid-template-columns:auto auto;grid-template-rows:minmax(0,1fr) auto;column-gap:14px;}
.kn-n{grid-row:1;grid-column:1;align-self:center;font-family:'${POLICES.mono}',monospace;font-size:26px;color:${C.gris};}
.kn-tel{grid-row:1;grid-column:2;min-height:0;width:300px;border:6px solid ${C.encre};border-radius:38px;overflow:hidden;
  background:${C.ecran};}
.kn-vue{height:100%;overflow:hidden;}
.kn-vue img{width:100%;display:block;}
/* La question : remontée pour masquer l'étiquette du sujet et laisser voir le bas de l'écran. */
.kn-tel.question .kn-vue img{margin-top:-6%;}
/* Le dépôt : collé en bas, pour que la barre de navigation touche le bord du téléphone. */
.kn-tel.depot .kn-vue img{height:100%;object-fit:cover;object-position:bottom;}
.kn-legende{grid-row:2;grid-column:2;${bloc(T.mecanisme.corps)}margin-top:16px;text-align:center;}
.kn-regles{margin-top:30px;display:flex;flex-direction:column;gap:12px;}
.kn-regle{display:flex;align-items:center;gap:18px;${bloc(T.mecanisme.corps)}}
.kn-point{flex:0 0 auto;width:22px;height:22px;border-radius:50%;border:3px solid ${C.encre};}
.kn-point.plein{background:${C.maitrise};}
.kn-bio{${bloc(T.fin.lien)}font-size:44px;margin-top:32px;align-self:flex-start;background:${C.cta};color:${C.ctaTexte};padding:12px 22px 14px;border-radius:14px;}

/* Tier list : un rang par ligne, l'étiquette colorée à gauche, les méthodes en galets. */
.tl-titre{${bloc(T.mecanisme.titre)}margin-top:30px;}
.tl-grille{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center;gap:14px;margin-top:40px;}
.tl-rang{display:flex;align-items:stretch;gap:14px;min-height:110px;}
.tl-lettre{flex:0 0 110px;display:flex;align-items:center;justify-content:center;border-radius:18px;
  font-family:'${POLICES.titre}',sans-serif;font-size:58px;font-weight:800;color:${C.encre};}
.tl-items{flex:1 1 auto;display:flex;flex-wrap:wrap;align-content:center;gap:10px;padding:10px 14px;
  background:rgba(13,34,54,0.05);border-radius:18px;}
.tl-item{${bloc(T.mecanisme.corps)}font-size:30px;background:#fff;border-radius:999px;padding:8px 20px;white-space:nowrap;}
.tl-rang.vide .tl-lettre{background:transparent;border:3px dashed ${C.gris};color:${C.gris};}
.tl-rang.vide .tl-items{background:transparent;border:3px dashed ${C.gris};}
.tl-rang.vide .tl-item{background:transparent;color:${C.gris};font-style:italic;}
/* Tier list « revue » : le classement en tableau de revue (filets, serif), comme la figure de couverture. */
.tr-table{width:100%;border-collapse:collapse;margin-top:56px;font-family:'Times New Roman',Times,serif;color:#111;font-size:40px;line-height:1.24;}
.tr-table th{font-weight:400;font-variant:small-caps;letter-spacing:.06em;text-align:left;font-size:31px;padding:12px 0;
  border-top:2.4px solid #111;border-bottom:1.2px solid #111;}
.tr-table td{vertical-align:top;padding:16px 0;}
.tr-table tbody tr+tr td{border-top:1px solid #111;}
.tr-table tbody tr:last-child td{border-bottom:2.4px solid #111;}
.tr-table td.r{width:120px;font-weight:700;font-size:46px;line-height:1.08;}
.tr-table td.n{width:200px;font-style:italic;}
.tr-table .it{padding:2px 0;}
.tr-table tr.vide td{color:${C.gris};font-style:italic;}
.tr-source{${bloc(T.mecanisme.source)}color:${C.gris};margin-top:18px;text-align:right;}
.tr-source b{font-weight:600;color:${C.encre};white-space:nowrap;}

/* Fin */
.fn-titre{${bloc(T.fin.titre)}}
.fn-para{${bloc(T.fin.paragraphe)}margin-top:30px;max-width:880px;}
.fn-lien{${bloc(T.fin.lien)}margin-top:34px;align-self:flex-start;background:${C.cta};color:${C.ctaTexte};padding:12px 22px 14px;border-radius:14px;}
.fn-domaine{${bloc(T.mecanisme.source)}color:${C.gris};margin-top:14px;}
.fn-image{flex:1 1 auto;min-height:0;margin-top:48px;display:flex;justify-content:flex-start;}
.fn-image img{width:${PHOTO.largeur}px;max-height:${PHOTO.hauteurMax}px;height:100%;object-fit:cover;outline:1px solid ${C.filet};outline-offset:-1px;}
`;
}

// Flèche éditoriale (14/10/2026) : trait fin et long, pointe ouverte et nette.
const FLECHE = '<svg class="cv-fleche" viewBox="0 0 44 16" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="butt" stroke-linejoin="miter"><path d="M1 8H42.5M34.5 1.2L42.5 8L34.5 14.8"/></svg>';

/** Titre de couverture suivi de la flèche, collée au dernier mot (jamais seule sur sa ligne). */
function titreAvecFleche(v) {
  const t = titreEquilibre(v);
  if (t.endsWith("</span>")) return t.replace(/<\/span>$/, `${FLECHE}</span>`);
  return t.replace(/(\S+)$/,`<span style="white-space:nowrap">$1${FLECHE}</span>`);
}

function blocCouverture(slide, { plateUrl, langue }) {
  const titre = slide.fleche === false ? titreEquilibre(slide.titre) : titreAvecFleche(slide.titre);
  return `<h1 class="tf cv-titre">${titre}</h1>
    <div class="cv-image${slide.image?.style ? ` ${slide.image.style}` : ""}">${plateUrl ? `<img src="${plateUrl}">` : ""}</div>
    <p class="cv-mention">${echapper(langue.science.mention)}</p>`;
}

function blocMecanisme(slide, { plateUrl, langue, biblio }) {
  const cote = slide.numero % 2 === 1 ? "droite" : "gauche";
  const refs = (slide.refs || []).map((id) => biblio?.get(id)?.court || id);
  const libelle = refs.length > 1 ? langue.science.sources : langue.science.source;
  return `<div class="mono etiquette"><span class="pastille">${String(slide.numero).padStart(2, "0")}</span><span>${echapper(slide.nom)}</span></div>
    <h2 class="tf mc-titre">${titreEquilibre(slide.titre)}</h2>
    <p class="mc-corps">${souligner(slide.corps)}</p>
    <div class="encart ${cote}">
      ${plateUrl ? `<img src="${plateUrl}">` : ""}
      <p class="mono source">${echapper(libelle)} · ${refs.map((r) => `<b>${echapper(r)}</b>`).join(" · ")}</p>
    </div>`;
}

function blocProduit(slide, { produit, captures = {} }) {
  const ecran = (url, n, legende, classe) => `<div class="kn-ecran">
      <span class="kn-n">${n}</span>
      <div class="kn-tel ${classe}"><div class="kn-vue">${url ? `<img src="${url}">` : ""}</div></div>
      <p class="kn-legende">${souligner(legende)}</p>
    </div>`;
  return `<div class="mono etiquette"><span class="pastille">${echapper(produit.etiquette)}</span></div>
    <h2 class="tf kn-titre">${titreEquilibre(slide.titre)}</h2>
    <div class="kn-ecrans">${ecran(captures.depot, "01", slide.depot, "depot")}${ecran(captures.question, "02", slide.question, "question")}</div>
    <div class="kn-regles">
      <p class="kn-regle"><span class="kn-point"></span><span>${souligner(slide.rate)}</span></p>
      <p class="kn-regle"><span class="kn-point plein"></span><span>${souligner(slide.reussi)}</span></p>
    </div>
    <div class="tf kn-bio">${echapper(produit.appel)}</div>
    <script>document.fonts.ready.then(() => {
      for (const t of document.querySelectorAll(".kn-tel")) {
        t.style.width = Math.round(t.getBoundingClientRect().height * 390 / 844) + "px";
      }
    });</script>`;
}

// Teintes des rangs, de la maîtrise (lichen) au bas du classement (papier le plus clair).
const TEINTES = ["#9fc22e", "#86b7f0", "#b3cfda", "#cfe3ec", "#e4eff2", "#eef5f7"];

function blocTierRevue(slide, { langue, biblio }) {
  const cols = langue.science.tableau;
  const ligne = (r) => `<tr><td class="r">${echapper(r.rang)}</td><td class="n">${r.note ? echapper(r.note) : ""}</td>
      <td>${r.items.map((x) => `<div class="it">${echapper(x)}</div>`).join("")}</td></tr>`;
  const refs = (slide.refs || []).slice(0, 1).map((id) => biblio?.get(id)?.court || id);
  return `<h2 class="tf tl-titre">${titreEquilibre(slide.titre)}</h2>
    <table class="tr-table"><thead><tr>${cols.map((c) => `<th>${echapper(c)}</th>`).join("")}</tr></thead>
      <tbody>${slide.rangs.map(ligne).join("")}<tr class="vide"><td class="r">?</td><td class="n"></td><td>${echapper(slide.case)}</td></tr></tbody></table>
    ${refs.length ? `<p class="mono tr-source">${echapper(langue.science.source)} · ${refs.map((r) => `<b>${echapper(r)}</b>`).join(" · ")}</p>` : ""}`;
}

function blocTier(slide) {
  const rang = (r, i) => `<div class="tl-rang">
      <div class="tl-lettre" style="background:${TEINTES[i] || TEINTES.at(-1)}">${echapper(r.rang)}</div>
      <div class="tl-items">${r.items.map((x) => `<span class="tl-item">${echapper(x)}</span>`).join("")}</div>
    </div>`;
  return `<h2 class="tf tl-titre">${titreEquilibre(slide.titre)}</h2>
    <div class="tl-grille">${slide.rangs.map(rang).join("")}
      <div class="tl-rang vide"><div class="tl-lettre">?</div><div class="tl-items"><span class="tl-item">${echapper(slide.case)}</span></div></div>
    </div>`;
}

function blocFin(slide, { plateUrl, produit, lien }) {
  return `<h2 class="tf fn-titre">${titreEquilibre(slide.titre)}</h2>
    <p class="fn-para">${souligner(slide.paragraphe)}</p>
    <div class="tf fn-lien">${echapper(produit.appel)}</div>
    <p class="mono fn-domaine">${echapper(lien)}</p>
    <div class="fn-image">${plateUrl ? `<img src="${plateUrl}">` : ""}</div>`;
}

/**
 * HTML complet d'une slide science.
 * @param polices  CSS @font-face (fourni par rendu.mjs, polices embarquées en base64)
 * @param biblio   Map id → référence (pour la source courte affichée)
 * @param produit  réglages de la slide produit (lib/produit.mjs, slideProduit) ; par défaut ceux de la langue
 * Le lien court de la dernière slide est celui du canal du format (tiktok → /tt, instagram → /ig).
 */
export function htmlSlideScience(slide, nomFormat, { plateUrl = null, langue, biblio, polices = "", captures = {}, produit = slideProduit("kairn", langue.code) } = {}) {
  const format = FORMATS_SCIENCE[nomFormat];
  if (!format) throw new Error(`format inconnu : ${nomFormat}`);
  LANG = langue.code;
  const corps =
    slide.type === "couverture" ? blocCouverture(slide, { plateUrl, langue }) :
    slide.type === "mecanisme" ? blocMecanisme(slide, { plateUrl, langue, biblio }) :
    estSlideProduit(slide) ? blocProduit(slide, { produit, captures }) :
    slide.type === "tier" ? (slide.style === "revue" ? blocTierRevue(slide, { langue, biblio }) : blocTier(slide)) :
    blocFin(slide, { plateUrl, produit, lien: lienCourt("kairn", nomFormat, langue.code) });
  return `<!doctype html><html lang="${langue.code}"><head><meta charset="utf-8">
<style>${polices}\n${feuilleStyle(format)}</style></head>
<body><div class="slide">${corps}</div></body></html>`;
}
