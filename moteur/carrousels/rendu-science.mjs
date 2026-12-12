// lib/rendu-science.mjs
// HTML d'une slide du gabarit « science » (page claire, photo en encart). La capture PNG est faite
// par rendu.mjs (même navigateur, mêmes polices) : ce module ne produit que le HTML.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cheminsCompte } from "../lib/chemins.mjs";
import { POLICES } from "./da.mjs";
import {
  COULEURS_SCIENCE as C, FORMATS_SCIENCE, LUMIERE_ROCHE, MARGE_SCIENCE, PHOTO, TYPO_SCIENCE as T, SOULIGNE,
} from "./da-science.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { lienCourt } from "../lib/compte.mjs";
import { estSlideProduit } from "./gabarit.mjs";
import { cssTelephone, telephone } from "./telephone.mjs";

// Typographie : apostrophe courbe (fr et en) ; en français, espace insécable avant : ; ? ! » et
// après «, pour qu'aucun signe ne parte seul en début de ligne.
let LANG = "fr";
function typo(s) {
  let t = String(s).replace(/'/g, "’");
  if (LANG === "en") t = t.replace(/"([^"]*)"/g, "“$1”"); // couverture du plan écrite avec des guillemets droits
  if (LANG === "fr") t = t.replace(/ ([:;?!»])/g, " $1").replace(/« /g, "« ");
  return t;
}
const echapper = (s) =>
  typo(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const enLignes = (v) => (Array.isArray(v) ? v : [v]);
// Titres : les lignes du JSON sont jointes et le navigateur équilibre la coupe (text-wrap: balance),
// plus sûr qu'une coupe imposée qui déborde selon la langue et la longueur des mots.
// Un mot composé (« faut-il », « spot-the-difference ») ne se coupe jamais sur son trait d'union, et un nombre ne
// reste pas seul en fin de ligne (« 4 / autres erreurs »).
const titreEquilibre = (v) =>
  enLignes(v).map(echapper).join(" ").replace(/(^|\s)(\d+) (?=\p{L})/gu, "$1$2\u00a0").replace(/(\S+-\S+)/g, '<span style="white-space:nowrap">$1</span>');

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
/* « Pt. 2 » : suite d'un carrousel déjà publié, dans la pastille des numéros de mécanisme. */
.cv-suite{${bloc(T.mecanisme.etiquette)}align-self:flex-start;margin-top:26px;background:${C.pastille};color:${C.encre};font-weight:700;padding:10px 18px 9px;border-radius:999px;}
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

/* Kairn : la slide sombre du carrousel, dans la matière « roche » des panneaux de l'app (même fond, mêmes
   lueurs). Un seul grand téléphone, cadré sur la question ; il sort de derrière le socle, qui porte la règle et le lien. */
.slide.roche{background:${LUMIERE_ROCHE},${C.roche};color:${C.roche_texte};}
.kn-titre{${bloc(T.mecanisme.titre)}display:flex;align-items:center;gap:20px;white-space:nowrap;}
.kn-titre svg{flex:0 0 auto;height:52px;width:auto;}
/* L'étiquette chevauche le haut du téléphone : ce qu'on y colle, avant la question. */
.kn-etiquette{${bloc(T.produit.etiquette)}position:relative;z-index:1;align-self:flex-start;margin:18px 0 -34px;background:${C.pastille};
  color:${C.encre};padding:13px 26px 15px;border-radius:999px;white-space:nowrap;}
.kn-socle{position:relative;z-index:1;flex:0 0 auto;margin:0 -${MARGE_SCIENCE}px -${format.bas}px;padding:24px ${MARGE_SCIENCE}px ${format.bas}px;
  background:${C.roche_creux};}
.kn-regles{display:flex;gap:56px;}
.kn-regle{${bloc(T.produit.regle)}color:${C.roche_second};}
.kn-regle strong{display:flex;align-items:center;gap:14px;font-weight:700;color:${C.roche_texte};}
/* Le point plein ne dit que la maîtrise, comme le sommet du cairn. */
.kn-regle strong::before{content:"";flex:0 0 auto;width:24px;height:24px;border-radius:50%;border:3px solid ${C.roche_second};}
.kn-regle.reussi strong::before{background:${C.maitrise};border-color:${C.maitrise};}
.kn-bio{${bloc(T.produit.lien)}width:max-content;margin-top:20px;background:${C.roche_texte};color:${C.encre};padding:17px 34px 20px;border-radius:999px;}
${cssTelephone({ corps: T.mecanisme.corps.taille, ecran: C.ecran, encre: C.encre, police: POLICES.corps })}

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

/* Fin : une phrase, le lien, rien d'autre. */
.fn{flex:1 1 auto;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;}
.fn-titre{${bloc(T.fin.titre)}}
.fn-lien{${bloc(T.fin.lien)}margin-top:64px;background:${C.cta};color:${C.ctaTexte};padding:18px 40px 22px;border-radius:999px;}
.fn-domaine{${bloc(T.fin.domaine)}color:${C.gris};margin-top:26px;}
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
  return `<h1 class="tf cv-titre">${titre}</h1>${slide.suite ? `\n    <p class="mono cv-suite">${echapper(slide.suite)}</p>` : ""}
    <div class="cv-image${slide.image?.style ? ` ${slide.image.style}` : ""}">${plateUrl ? `<img src="${plateUrl}">` : ""}</div>
    <p class="cv-mention">${echapper(langue.science.mention)}</p>`;
}

// Les références restent dans slides.json (slide.refs) et dans la légende du post ; elles ne s'affichent plus sur
// les slides : l'étiquette « études à l'appui » de la couverture suffit (rapport du rejeu du 10/12).
function blocMecanisme(slide, { plateUrl }) {
  const cote = slide.numero % 2 === 1 ? "droite" : "gauche";
  return `<div class="mono etiquette"><span class="pastille">${String(slide.numero).padStart(2, "0")}</span><span>${echapper(slide.nom)}</span></div>
    <h2 class="tf mc-titre">${titreEquilibre(slide.titre)}</h2>
    <p class="mc-corps">${souligner(slide.corps)}</p>
    <div class="encart ${cote}">
      ${plateUrl ? `<img src="${plateUrl}"${slide.image?.cadrage ? ` style="object-position:${slide.image.cadrage}"` : ""}>` : ""}
    </div>`;
}

let _symbole = null;
/** Le symbole de Kairn, version claire : le dessin de l'app (comptes/kairn/da/symbole-clair.svg). */
const symbole = () => (_symbole ??= readFileSync(join(cheminsCompte("kairn").da, "symbole-clair.svg"), "utf8"));

/** « Tu te trompes : le mot revient plus tôt. » → le cas en gras, ce qui se passe dessous. Sans deux-points, tel quel. */
function blocRegle(texte, classe) {
  const [, cas, suite] = /^([^:]+?)\s*:\s*(.+)$/s.exec(texte) ?? [];
  return `<p class="kn-regle ${classe}">${cas ? `<strong>${souligner(cas)}</strong>${souligner(suite)}` : souligner(texte)}</p>`;
}

function blocProduit(slide, { produit, captures = {} }) {
  return `<h2 class="tf kn-titre">${symbole()}<span>${titreEquilibre(slide.titre)}</span></h2>
    <p class="kn-etiquette">${echapper(produit.etiquette)}</p>
    ${telephone(captures.question)}
    <div class="kn-socle">
      <div class="kn-regles">${blocRegle(slide.rate, "rate")}${blocRegle(slide.reussi, "reussi")}</div>
      <div class="tf kn-bio">${echapper(produit.appel)}</div>
    </div>`;
}

// Teintes des rangs, de la maîtrise (lichen) au bas du classement (papier le plus clair).
const TEINTES = ["#9fc22e", "#86b7f0", "#b3cfda", "#cfe3ec", "#e4eff2", "#eef5f7"];

function blocTierRevue(slide, { langue }) {
  const cols = langue.science.tableau;
  const ligne = (r) => `<tr><td class="r">${echapper(r.rang)}</td><td class="n">${r.note ? echapper(r.note) : ""}</td>
      <td>${r.items.map((x) => `<div class="it">${echapper(x)}</div>`).join("")}</td></tr>`;
  return `<h2 class="tf tl-titre">${titreEquilibre(slide.titre)}</h2>
    <table class="tr-table"><thead><tr>${cols.map((c) => `<th>${echapper(c)}</th>`).join("")}</tr></thead>
      <tbody>${slide.rangs.map(ligne).join("")}<tr class="vide"><td class="r">?</td><td class="n"></td><td>${echapper(slide.case)}</td></tr></tbody></table>`;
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

function blocFin(slide, { produit, lien }) {
  return `<div class="fn">
      <h2 class="tf fn-titre">${titreEquilibre(slide.titre)}</h2>
      <div class="tf fn-lien">${echapper(produit.appel)}</div>
      <p class="fn-domaine">${echapper(lien)}</p>
    </div>`;
}

/**
 * HTML complet d'une slide science.
 * @param polices  CSS @font-face (fourni par rendu.mjs, polices embarquées en base64)
 * @param produit  réglages de la slide produit (lib/produit.mjs, slideProduit) ; par défaut ceux de la langue
 * Le lien court de la dernière slide est celui du canal du format (tiktok → /tt, instagram → /ig).
 */
export function htmlSlideScience(slide, nomFormat, { plateUrl = null, langue, polices = "", captures = {}, produit = slideProduit("kairn", langue.code) } = {}) {
  const format = FORMATS_SCIENCE[nomFormat];
  if (!format) throw new Error(`format inconnu : ${nomFormat}`);
  LANG = langue.code;
  const corps =
    slide.type === "couverture" ? blocCouverture(slide, { plateUrl, langue }) :
    slide.type === "mecanisme" ? blocMecanisme(slide, { plateUrl }) :
    estSlideProduit(slide) ? blocProduit(slide, { produit, captures }) :
    slide.type === "tier" ? (slide.style === "revue" ? blocTierRevue(slide, { langue }) : blocTier(slide)) :
    blocFin(slide, { produit, lien: lienCourt("kairn", nomFormat, langue.code) });
  return `<!doctype html><html lang="${langue.code}"><head><meta charset="utf-8">
<style>${polices}\n${feuilleStyle(format)}</style></head>
<body><div class="slide${estSlideProduit(slide) ? " roche" : ""}">${corps}</div></body></html>`;
}
