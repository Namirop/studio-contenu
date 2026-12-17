// carrousels/rendu-science-b.mjs
// HTML d'une slide du gabarit « science » en DA b (validée le 17/12/2026) : papier gris très clair, encre noire,
// titres en serif, images en noir et blanc. Pas de pastille, pas d'étiquette mono, pas de souligné, pas de flèche,
// pas de faux bouton : « lien en bio » est écrit en texte. La slide produit a la même mise en page que les autres, et
// sa capture de l'app est la seule image en couleur.
// Deux couvertures, choisies par `carrousel.couverture` : « titre » (titre + image) et « affiche » (très gros titre
// condensé, un mot en couleur). Valeurs : comptes/kairn/da/jetons.json, section « b » (lue par da.mjs).

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { POLICES as DOSSIER_POLICES } from "../lib/chemins.mjs";
import { JETONS } from "./da.mjs";
import { FORMATS_SCIENCE } from "./da-science.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { estSlideProduit } from "./gabarit.mjs";
import { htmlConstruite, cssConstruite } from "./construites.mjs";

const B = JETONS.b;

/** Polices de la DA b en @font-face base64 : le premier fichier trouvé de chaque liste (jetons.json, `polices`). */
let _polices = null;
export function policesB() {
  if (_polices) return _polices;
  const face = (famille, fichiers, poids) => {
    // Un nom seul est cherché dans kairn/polices/ ; %LOCALAPPDATA% : polices installées pour l'utilisateur (Windows).
    const chemin = (x) => (x.startsWith("%LOCALAPPDATA%") ? x.replace("%LOCALAPPDATA%", process.env.LOCALAPPDATA || "") : isAbsolute(x) ? x : join(DOSSIER_POLICES, x));
    const f = fichiers.map(chemin).find((x) => existsSync(x));
    if (!f) throw new Error(`DA b : police « ${famille} » introuvable (${fichiers.join(", ")})`);
    const type = f.endsWith(".woff2") ? "woff2" : "truetype";
    return `@font-face{font-family:'${famille}';src:url(data:font/${type === "woff2" ? "woff2" : "ttf"};base64,${readFileSync(f).toString("base64")}) format('${type}');font-weight:${poids};}`;
  };
  _polices = [
    face(B.polices.serif.famille, B.polices.serif.fichiers, "100 900"),
    face(B.polices.affiche.famille, B.polices.affiche.fichiers, "700"),
    face(B.polices.ecran.famille, B.polices.ecran.fichiers, "500"),
  ].join("\n");
  return _polices;
}

// Typographie : apostrophe courbe ; en français, espace insécable avant : ; ? ! » et après «.
function typo(s, lang) {
  let t = String(s).replace(/'/g, "’");
  if (lang === "en") t = t.replace(/"([^"]*)"/g, "“$1”");
  if (lang === "fr") t = t.replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  return t;
}
const ech = (s, lang) => typo(s, lang).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const lignes = (v) => (Array.isArray(v) ? v : [v]).join(" ");
/** Texte affiché : les *marques* de soulignement des anciennes rédactions sont retirées (la DA b ne souligne pas). */
const texte = (v, lang) => ech(lignes(v).replace(/\*([^*]+)\*/g, "$1"), lang)
  .replace(/(^|\s)(\d+) (?=\p{L})/gu, "$1$2 ") // un nombre ne finit pas une ligne
  .replace(/(\S+-\S+)/g, '<span style="white-space:nowrap">$1</span>'); // ni un mot composé coupé

function feuille(format) {
  const C = B.couleurs;
  const T = B.typo;
  const bloc = (o) => `font-size:${o.taille}px;line-height:${o.interligne};`;
  return `
*{margin:0;padding:0;box-sizing:border-box;}
html,body{margin:0;}
.slide{position:relative;width:${format.largeur}px;height:${format.hauteur}px;overflow:hidden;background:${C.papier};color:${C.encre};
  font-family:'${B.polices.serif.famille}',Georgia,serif;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;
  padding:${format.haut + B.marges.haut}px ${B.marges.cote}px ${format.bas}px;display:flex;flex-direction:column;}
h1,h2{font-weight:500;text-wrap:balance;font-variation-settings:"opsz" 40;letter-spacing:-0.01em;}
p{text-wrap:pretty;}
.n{font-style:italic;font-weight:400;}
.img{display:block;object-fit:cover;filter:grayscale(1) contrast(1.18) brightness(1.02);}
.cadre{border:2px solid ${C.encre};}
.mention{${bloc(T.mention)}font-style:italic;color:${C.gris};}
.bio{${bloc(T.bio)}font-style:italic;margin-top:30px;}

/* Couverture « titre » */
.cv{align-items:center;text-align:center;}
.cv h1{${bloc(T.couverture)}}
.cv .suite{${bloc(T.mention)}font-style:italic;margin-top:14px;}
.cv .visuel{flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;margin:56px 0 26px;}
.cv .visuel .img,.cv .visuel .construite{width:${B.couverture.largeur}px;height:100%;max-height:${B.couverture.hauteurMax}px;}
.cv .visuel .img.planche{object-fit:contain;mix-blend-mode:multiply;filter:grayscale(1) brightness(1.1) contrast(1.2);}

/* Couverture « affiche » */
.af{align-items:center;text-align:center;padding-top:${format.haut + B.marges.haut - 30}px;}
.af .visuel{flex:1 1 auto;min-height:0;display:flex;align-items:flex-end;justify-content:center;}
.af .visuel .img,.af .visuel .construite{height:100%;max-height:${B.affiche.image}px;width:auto;aspect-ratio:1;}
.af h1{font-family:'${B.polices.affiche.famille}',sans-serif;font-weight:700;text-transform:uppercase;${bloc(T.affiche)}
  font-size:var(--taille-affiche,${T.affiche.taille}px);
  letter-spacing:0.002em;margin-top:26px;font-variation-settings:normal;}
.af h1 em{font-style:normal;color:${C.accent};}
.af .mention{margin-top:20px;}

/* Mécanisme et produit : même mise en page */
.m h2{${bloc(T.titre)}}
.m .corps{${bloc(T.corps)}margin-top:30px;max-width:920px;font-variation-settings:"opsz" 12;}
.m .visuel{flex:1 1 auto;min-height:${B.encart.hauteurMin}px;display:flex;margin-top:48px;}
.m .visuel.droite{justify-content:flex-end;}
.m .visuel .img,.m .visuel .construite{width:${B.encart.largeur}px;height:100%;max-height:${B.encart.hauteurMax}px;}
/* Slide produit : un seul écran de Kairn, en couleur (la seule image en couleur du carrousel), dans un téléphone
   posé sur la page, centré, qui sort par le bas. La capture n'est pas passée en noir et blanc. */
.p .tel{flex:0 0 auto;align-self:center;width:${format.telephone}px;
  margin-top:auto;margin-bottom:-${format.bas + 60}px;padding:16px 16px 0;background:${C.encre};border-radius:70px 70px 0 0;}
.p .tel-ecran{background:${B.produit.fondApp};border-radius:56px 56px 0 0;overflow:hidden;padding-bottom:${format.bas + 60}px;}
.p .tel-etat{height:64px;display:flex;align-items:center;justify-content:center;}
.p .tel-etat b{display:block;width:30%;height:34px;border-radius:999px;background:${C.encre};}
.p .tel-ecran img{display:block;width:100%;height:auto;}
.p .bio{margin-top:26px;}

/* Fin */
.fin{justify-content:center;align-items:center;text-align:center;}
.fin h2{${bloc(T.fin)}}
${cssConstruite(B)}
`;
}

function visuel(slide, plateUrl, lang, classe = "") {
  const c = slide.image?.construite;
  if (c) return `<div class="visuel ${classe}">${htmlConstruite(c, lang)}</div>`;
  if (!plateUrl) return `<div class="visuel ${classe}"></div>`;
  const choisie = (slide.image?.candidates || []).find((c) => c.id === slide.image?.choisie);
  // Gravure ou planche : fondue dans le papier. Une photo de Commons (nature « photo » du choix DA b) reste une photo.
  const planche = slide.image?.nature ? ["archive", "cerveau"].includes(slide.image.nature) : ["wellcome", "commons"].includes(choisie?.source) || slide.image?.style === "planche";
  const pos = slide.image?.cadrage ? ` style="object-position:${slide.image.cadrage}"` : "";
  return `<div class="visuel ${classe}"><img class="img${planche ? " planche" : ""}" src="${plateUrl}"${pos}></div>`;
}

/** Titre d'affiche : le mot désigné par `accent` (ou le premier qui le contient) passe en couleur. */
function titreAffiche(slide, lang) {
  const t = texte(slide.titre, lang);
  if (!slide.accent) return t;
  const mot = ech(slide.accent, lang);
  const i = t.indexOf(mot);
  return i === -1 ? t : `${t.slice(0, i)}<em>${mot}</em>${t.slice(i + mot.length)}`;
}

/**
 * HTML complet d'une slide science en DA b.
 * @param variante  « titre » ou « affiche » (couverture seulement)
 * @param captures  { question } : data URL de la question cadrée de la slide produit
 */
export function htmlSlideB(slide, nomFormat, { plateUrl = null, langue, variante = "titre", captures = {}, produit = slideProduit("kairn", langue.code) } = {}) {
  const format = FORMATS_SCIENCE[nomFormat] && { ...FORMATS_SCIENCE[nomFormat], telephone: B.produit.telephone[nomFormat] ?? B.produit.telephone.tiktok };
  if (!format) throw new Error(`format inconnu : ${nomFormat}`);
  const l = langue.code;
  let classe, corps;
  if (slide.type === "couverture" && variante === "affiche") {
    classe = "af";
    // Plus le titre est long, plus il est petit : il tient en quatre lignes au plus et l'image garde sa place.
    const n = lignes(slide.titre).length;
    const taille = Math.round(B.typo.affiche.taille * (n <= 32 ? 1 : n <= 44 ? 0.84 : 0.72));
    corps = `${visuel(slide, plateUrl, l)}<h1 style="--taille-affiche:${taille}px">${titreAffiche(slide, l)}</h1>${slide.suite ? `<p class="mention">${ech(slide.suite, l)}</p>` : ""}<p class="mention">${ech(langue.science.mention, l)}</p>`;
  } else if (slide.type === "couverture") {
    classe = "cv";
    corps = `<h1>${texte(slide.titre, l)}</h1>${slide.suite ? `<p class="suite">${ech(slide.suite, l)}</p>` : ""}${visuel(slide, plateUrl, l)}<p class="mention">${ech(langue.science.mention, l)}</p>`;
  } else if (slide.type === "mecanisme") {
    classe = "m";
    corps = `<h2><span class="n">${slide.numero}.</span> ${texte(slide.titre, l)}</h2><p class="corps">${texte(slide.corps, l)}</p>${visuel(slide, plateUrl, l, slide.numero % 2 === 1 ? "droite" : "gauche")}`;
  } else if (estSlideProduit(slide)) {
    classe = "m p";
    // La question cadrée (l'énoncé et ses deux réponses) de la cible : slide-produit.mjs la choisit, rendu.mjs la lit.
    const ecran = captures.question ? `<img src="${captures.question}">` : "";
    corps = `<h2>${texte(slide.titre, l)}</h2><p class="corps">${texte(slide.corps ?? "", l)}</p>
      <p class="bio">${ech(produit.appel.toLowerCase(), l)}</p>
      <div class="tel"><div class="tel-ecran"><div class="tel-etat"><b></b></div>${ecran}</div></div>`;
  } else {
    classe = "fin";
    corps = `<h2>${texte(slide.titre, l)}</h2><p class="bio">Kairn, ${ech(produit.appel.toLowerCase(), l)}</p>`;
  }
  return `<!doctype html><html lang="${l}"><head><meta charset="utf-8">
<style>${policesB()}\n${feuille(format)}</style></head>
<body><div class="slide ${classe}">${corps}</div></body></html>`;
}
