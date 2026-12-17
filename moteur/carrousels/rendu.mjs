// lib/rendu.mjs
// Rendu d'un carrousel en PNG : HTML/CSS (polices locales) → capture Playwright.
// Gabarit memo : un slide = une photo de fond + traitement (voile + dégradé) + un bloc de texte
// ancré en bas. Gabarit science : HTML produit par rendu-science.mjs (page claire, photo en encart).

import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import {
  COULEURS, FORMATS, MARGE, LARGEUR_CORPS, VOILE, POLICES, TYPO, ETIQUETTES, degradeCss,
} from "./da.mjs";
import { htmlSlideScience } from "./rendu-science.mjs";
import { htmlSlideB } from "./rendu-science-b.mjs";
import { lireLangue } from "./langue.mjs";
import { ASSETS_KAIRN, POLICES as DOSSIER_POLICES } from "../lib/chemins.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { estSlideProduit } from "./gabarit.mjs";
import { TYPO_SCIENCE } from "./da-science.mjs";
import { captureCachee, margeCapture } from "./telephone.mjs";
import { contenuProduit } from "./slide-produit.mjs";
import { ajusterConstruites } from "./construites.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, "..");

// --- Polices embarquées en base64 (lues une seule fois) ---------------------------------------
let _policesCss = null;
export function policesCss() {
  if (_policesCss) return _policesCss;
  const b64 = (f) => readFileSync(join(DOSSIER_POLICES, f)).toString("base64");
  const face = (fam, f, type, poids, extra = "") =>
    `@font-face{font-family:'${fam}';src:url(data:font/${type};base64,${b64(f)}) format('${
      type === "woff2" ? "woff2" : "truetype"
    }');font-weight:${poids};font-style:normal;${extra}}`;
  _policesCss = [
    // Polices variables : une graisse de 100 à 900 dans un seul fichier.
    face(POLICES.titre, "BricolageGrotesque.ttf", "ttf", "100 900", "font-stretch:75% 100%;"),
    face(POLICES.mono, "GeistMono.ttf", "ttf", "100 900"),
    // Satoshi : une woff2 par graisse.
    face(POLICES.corps, "Satoshi-400.woff2", "woff2", "400"),
    face(POLICES.corps, "Satoshi-500.woff2", "woff2", "500"),
    face(POLICES.corps, "Satoshi-700.woff2", "woff2", "700"),
    face(POLICES.corps, "Satoshi-900.woff2", "woff2", "900"),
  ].join("\n");
  return _policesCss;
}

// --- Utilitaires ------------------------------------------------------------------------------
const echapper = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const enLignes = (v) => (Array.isArray(v) ? v : [v]);
const brLignes = (v) => enLignes(v).map(echapper).join("<br>");

// Banque de captures de l'appli (générée depuis le dépôt de l'app, hors de ce dépôt).
const ASSETS = ASSETS_KAIRN;

/**
 * Capture de la slide produit (la question cadrée) en data URL, réglées par produit.yaml pour la langue et la cible.
 * Capture absente → repli sur la capture française par défaut, signalé (à ne pas publier tel quel).
 */
export function capturesProduit(produit, codeLangue) {
  const fr = slideProduit("kairn", "fr").captures;
  const out = {};
  for (const cle of ["question"]) {
    let rel = produit.captures[cle];
    if (!rel || !existsSync(join(ASSETS, rel))) {
      console.warn(`  ! slide produit : capture « ${cle} » absente en ${codeLangue}${rel ? ` (${rel})` : ""} — repli sur la capture française, à remplacer avant publication.`);
      rel = fr[cle];
    }
    const chemin = rel && join(ASSETS, rel);
    out[cle] = chemin && existsSync(chemin) ? imageDataUrl(chemin) : null;
  }
  return out;
}

/**
 * Capture de la slide produit en DA b : la question cadrée choisie pour ce post (`capture` de la slide, posée par
 * slide-produit.mjs), sinon celle que la rotation donne à la cible. Absente : écran vide, signalé.
 */
export function capturesB(carrousel, slide) {
  const nom = slide?.capture ?? contenuProduit(carrousel).capture;
  if (!nom || !existsSync(join(ASSETS, nom))) {
    console.warn(`  ! slide produit : question cadrée absente pour ${carrousel.cible} en ${carrousel.langue}${nom ? ` (${nom})` : ""}.`);
    return {};
  }
  return { question: imageDataUrl(join(ASSETS, nom)) };
}

/**
 * Écrit un PNG en réessayant : sous Windows, un aperçu ouvert (visionneuse, volet de fichiers)
 * verrouille brièvement le fichier et l'écriture échoue en « UNKNOWN ».
 */
async function ecrireAvecReessais(chemin, donnees, essais = 8) {
  for (let i = 1; ; i++) {
    try { writeFileSync(chemin, donnees); return; } catch (e) {
      if (i >= essais) throw new Error(`écriture impossible (${chemin}) : fichier verrouillé ? ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 250 * i));
    }
  }
}

function imageDataUrl(chemin) {
  const buf = readFileSync(chemin);
  const ext = chemin.toLowerCase().endsWith(".png") ? "png" : chemin.toLowerCase().match(/\.jpe?g$/) ? "jpeg" : "png";
  return `data:image/${ext};base64,${buf.toString("base64")}`;
}

// --- Feuille de style -------------------------------------------------------------------------
function feuilleStyle(format) {
  const t = TYPO;
  const bloc = (o) => `font-size:${o.taille}px;line-height:${o.interligne};font-weight:${o.graisse};`;
  return `
*{margin:0;padding:0;box-sizing:border-box;}
html,body{margin:0;}
.slide{position:relative;width:${format.largeur}px;height:${format.hauteur}px;overflow:hidden;
  background:#0b1c2c;font-family:'${POLICES.corps}',system-ui,sans-serif;
  -webkit-font-smoothing:antialiased;text-rendering:geometricPrecision;}
.photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
.voile{position:absolute;inset:0;background:rgba(0,0,0,${VOILE});}
.degrade{position:absolute;inset:0;background:${degradeCss(format)};}
.bloc{position:absolute;left:0;right:0;bottom:${format.bas}px;padding:0 ${MARGE}px;
  display:flex;flex-direction:column;align-items:flex-start;}
.tf{font-family:'${POLICES.titre}',sans-serif;letter-spacing:-0.011em;}

/* Couverture */
.cover-titre{${bloc(t.cover.titre)}color:${COULEURS.blanc};}
.cover-titre .num{color:${COULEURS.accent};}
.cover-sous{${bloc(t.cover.sousTitre)}color:${COULEURS.blanc};margin-top:18px;}

/* Technique */
.num-tech{${bloc(t.technique.numero)}color:${COULEURS.accent};}
.instruction{${bloc(t.technique.instruction)}color:${COULEURS.blanc};}
.reflexe{${bloc(t.technique.reflexe)}color:${COULEURS.accent};}
.corps{font-family:'${POLICES.corps}',sans-serif;${bloc(t.technique.corps)}color:${COULEURS.blanc};max-width:${LARGEUR_CORPS}px;margin-top:22px;}

/* Étiquettes mono */
.etiquette{font-family:'${POLICES.mono}',monospace;${bloc(t.etiquette)}
  letter-spacing:${t.etiquette.interlettrage}em;text-transform:uppercase;}
.etiquette.gris{color:${COULEURS.gris};margin:22px 0 12px;}
.etiquette.acc{color:${COULEURS.accent};margin:24px 0 12px;}

/* Fin */
.fin-titre{${bloc(t.fin.titre)}color:${COULEURS.accent};}
.fin-ligne{font-family:'${POLICES.corps}',sans-serif;${bloc(t.fin.ligne)}color:${COULEURS.blanc};margin-top:22px;max-width:${LARGEUR_CORPS + 120}px;}
.fin-para{font-family:'${POLICES.corps}',sans-serif;${bloc(t.fin.paragraphe)}color:${COULEURS.blanc};max-width:${LARGEUR_CORPS}px;margin-top:16px;}
.lien{${bloc(t.fin.lien)}color:${COULEURS.accent};margin-top:22px;}
`;
}

// --- Corps du bloc de texte selon le type de slide --------------------------------------------
function blocSlide(slide, etiquettes = ETIQUETTES) {
  if (slide.type === "couverture") {
    const lignes = enLignes(slide.titre);
    const premiere = `<span class="num">${echapper(slide.nombre)}</span> ${echapper(lignes[0])}`;
    const reste = lignes.slice(1).map(echapper).join("<br>");
    const titre = reste ? `${premiere}<br>${reste}` : premiere;
    return `<h1 class="tf cover-titre">${titre}</h1>
      <p class="cover-sous">${echapper(slide.sous_titre)}</p>`;
  }
  if (slide.type === "technique") {
    return `<div class="tf num-tech">#${echapper(slide.numero)}</div>
      <div class="etiquette gris">${echapper(etiquettes.technique)}</div>
      <h2 class="tf instruction">${brLignes(slide.instruction)}</h2>
      <div class="etiquette acc">${echapper(etiquettes.reflexe)}</div>
      <p class="tf reflexe">${brLignes(slide.reflexe)}</p>
      <p class="corps">${echapper(slide.corps)}</p>`;
  }
  // fin
  return `<h2 class="tf fin-titre">${brLignes(slide.titre)}</h2>
    <p class="fin-ligne">${echapper(slide.ligne)}</p>
    <p class="fin-para">${echapper(slide.paragraphe)}</p>
    <div class="tf lien">${echapper(slide.lien || "kairn.me")}</div>`;
}

/** HTML complet d'un slide. `plateUrl` = data URL de la photo (ou null). */
export function htmlSlide(slide, format, { plateUrl = null, traitement = { voile: true, degrade: true }, etiquettes = ETIQUETTES, lang = "fr" } = {}) {
  const fond = plateUrl ? `<img class="photo" src="${plateUrl}">` : "";
  const voile = traitement.voile ? `<div class="voile"></div>` : "";
  const degrade = traitement.degrade ? `<div class="degrade"></div>` : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<style>${policesCss()}\n${feuilleStyle(format)}</style></head>
<body><div class="slide">${fond}${voile}${degrade}<div class="bloc">${blocSlide(slide, etiquettes)}</div></div></body></html>`;
}

const traitementDe = (t) =>
  t === "aucun" ? { voile: false, degrade: false } :
  t === "degrade" ? { voile: false, degrade: true } :
  { voile: true, degrade: true }; // complet

/**
 * Rend les slides d'un carrousel dans un ou plusieurs formats.
 * @param plaques  { tiktok:[chemins par slide], instagram:[...] } ; à défaut slide.image.chemin.
 * @returns { fichiers: [{format, index, chemin}] }
 */
export async function rendreCarrousel(carrousel, { formats = ["tiktok", "instagram"], plaques = {}, dossier, traitement = "complet" } = {}) {
  const trait = traitementDe(traitement);
  const langue = lireLangue(RACINE, carrousel.langue || "fr");
  const science = carrousel.gabarit === "science";
  const reglages = slideProduit("kairn", langue.code, carrousel.cible);
  const capture = carrousel.slides.find(estSlideProduit)?.capture; // choisie pour ce carrousel (ex. une question de code)
  const produit = capture ? { ...reglages, captures: { ...reglages.captures, question: capture } } : reglages;
  const daB = science && carrousel.da === "b";
  const captures = !science || !carrousel.slides.some(estSlideProduit) ? {} : daB ? capturesB(carrousel, carrousel.slides.find(estSlideProduit)) : capturesProduit(produit, langue.code);
  const fichiers = [];
  const navigateur = await chromium.launch();
  try {
    for (const nomFormat of formats) {
      const format = FORMATS[nomFormat];
      if (!format) throw new Error(`format inconnu : ${nomFormat}`);
      const sousDossier = join(dossier, nomFormat);
      mkdirSync(sousDossier, { recursive: true });
      const page = await navigateur.newPage({ viewport: { width: format.largeur, height: format.hauteur }, deviceScaleFactor: 1 });
      for (let i = 0; i < carrousel.slides.length; i++) {
        const slide = carrousel.slides[i];
        const platePath = plaques[nomFormat]?.[i] ?? plaques.tous?.[i] ?? slide.image?.chemin ?? null;
        const plateUrl = platePath && existsSync(platePath) ? imageDataUrl(platePath) : null;
        const html = daB
          ? htmlSlideB(slide, nomFormat, { plateUrl, langue, variante: carrousel.couverture || "titre", captures, produit })
          : science
          ? htmlSlideScience(slide, nomFormat, { plateUrl, langue, polices: policesCss(), captures, produit })
          : htmlSlide(slide, format, { plateUrl, traitement: trait, etiquettes: langue.etiquettes, lang: langue.code });
        await page.setContent(html, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        if (daB && slide.image?.construite) {
          const trop = await page.evaluate(ajusterConstruites);
          if (trop) console.warn(`  ! slide ${i + 1} (${nomFormat}) : l'image construite déborde encore de son cadre.`);
        }
        if (daB && estSlideProduit(slide)) {
          const coupe = await page.evaluate(() => {
            const img = document.querySelector(".tel-ecran img");
            return img ? Math.round(img.getBoundingClientRect().bottom - document.querySelector(".slide").getBoundingClientRect().bottom) : 0;
          });
          if (coupe > -8) console.warn(`  ! slide ${i + 1} (${nomFormat}) : la question cadrée sort de la slide de ${coupe + 8} px, réponses coupées.`);
        }
        if (science && !daB && estSlideProduit(slide)) {
          const cache = await page.evaluate(captureCachee);
          if (cache > margeCapture(TYPO_SCIENCE.mecanisme.corps.taille)) console.warn(`  ! slide ${i + 1} (${nomFormat}) : ${cache} px de la capture passent sous le socle — question trop longue, à changer dans la banque.`);
        }
        const chemin = join(sousDossier, `${String(i + 1).padStart(2, "0")}.png`);
        await ecrireAvecReessais(chemin, await page.locator(".slide").screenshot({ type: "png" }));
        fichiers.push({ format: nomFormat, index: i, chemin });
      }
      await page.close();
    }
  } finally {
    await navigateur.close();
  }
  return { fichiers };
}
