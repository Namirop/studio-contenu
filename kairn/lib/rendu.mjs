// lib/rendu.mjs
// Rendu d'un carrousel en PNG : HTML/CSS (polices locales) → capture Playwright.
// Un slide = une photo de fond + traitement (voile + dégradé) + un bloc de texte ancré en bas.

import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import {
  COULEURS, FORMATS, MARGE, LARGEUR_CORPS, VOILE, POLICES, TYPO, ETIQUETTES, degradeCss,
} from "./da.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const DOSSIER_POLICES = join(ICI, "..", "polices");

// --- Polices embarquées en base64 (lues une seule fois) ---------------------------------------
let _policesCss = null;
function policesCss() {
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
  background:#17110b;font-family:'${POLICES.corps}',system-ui,sans-serif;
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
function blocSlide(slide) {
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
      <div class="etiquette gris">${echapper(ETIQUETTES.technique)}</div>
      <h2 class="tf instruction">${brLignes(slide.instruction)}</h2>
      <div class="etiquette acc">${echapper(ETIQUETTES.reflexe)}</div>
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
export function htmlSlide(slide, format, { plateUrl = null, traitement = { voile: true, degrade: true } } = {}) {
  const fond = plateUrl ? `<img class="photo" src="${plateUrl}">` : "";
  const voile = traitement.voile ? `<div class="voile"></div>` : "";
  const degrade = traitement.degrade ? `<div class="degrade"></div>` : "";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<style>${policesCss()}\n${feuilleStyle(format)}</style></head>
<body><div class="slide">${fond}${voile}${degrade}<div class="bloc">${blocSlide(slide)}</div></div></body></html>`;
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
        const html = htmlSlide(slide, format, { plateUrl, traitement: trait });
        await page.setContent(html, { waitUntil: "load" });
        await page.evaluate(() => document.fonts.ready);
        const chemin = join(sousDossier, `${String(i + 1).padStart(2, "0")}.png`);
        await page.locator(".slide").screenshot({ path: chemin, type: "png" });
        fichiers.push({ format: nomFormat, index: i, chemin });
      }
      await page.close();
    }
  } finally {
    await navigateur.close();
  }
  return { fichiers };
}
