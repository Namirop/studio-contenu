#!/usr/bin/env node
// carrousel.mjs — générateur de carrousels TikTok/Instagram Kairn.
//
// Commandes :
//   rediger   --sujet "..." [--cible "..."] [--nb 4]   Sonnet rédige le texte, PUIS S'ARRÊTE
//   images    <dossier>                                 images + rendu à partir d'un texte validé
//   generer   <fichier.json> [--sujet "..."]            texte fourni → images (si besoin) + rendu
//   remplacer <dossier> --slide N (--candidate K | --requete "...")   change une image, re-rend
//
// Options communes : --formats tiktok,instagram   --dry-run   --continuer (rediger → enchaîne images)

import { readFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { join, dirname, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";

import { lireConfig, chargerEnv } from "./lib/config.mjs";
import { creerBudget, usd } from "./lib/budget.mjs";
import { validerCarrousel } from "./lib/gabarit.mjs";
import { redigerCarrousel, consignesImages } from "./lib/redaction.mjs";
import { chercherCandidates, declencherTelechargement, telechargerImage } from "./lib/images.mjs";
import { classerCandidates } from "./lib/classement.mjs";
import { chargerHistorique, enregistrerUtilisees, candidatesPerso } from "./lib/historique.mjs";
import { rendreCarrousel } from "./lib/rendu.mjs";
import { ecrirePlanche } from "./lib/planche.mjs";
import { ecrireSortie, nomDossier } from "./lib/sortie.mjs";

const RACINE = dirname(fileURLToPath(import.meta.url));
const AUJOURDHUI = new Date().toISOString().slice(0, 10);

// --- Arguments ---------------------------------------------------------------------------------
function parserArgs(argv) {
  const opts = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const cle = a.slice(2);
      const suivant = argv[i + 1];
      if (suivant === undefined || suivant.startsWith("--")) opts[cle] = true;
      else { opts[cle] = suivant; i++; }
    } else opts._.push(a);
  }
  return opts;
}

const err = (msg) => { console.error(`Erreur : ${msg}`); process.exit(1); };

// --- Contexte partagé (clés, client, budget) ---------------------------------------------------
function contexte({ dryRun = false } = {}) {
  const config = lireConfig(RACINE);
  const cles = chargerEnv(RACINE);
  const prix = config.couts.claude;
  const budget = creerBudget(config.couts.plafondUsdParCarrousel);
  let client = null;
  if (!dryRun) {
    if (!cles.anthropic) err("ANTHROPIC_API_KEY absente (commun/.env). Nécessaire hors --dry-run.");
    client = new Anthropic({ apiKey: cles.anthropic });
  }
  return { config, cles, prix, budget, client };
}

// --- Recherche + classement + sélection des images d'un carrousel ------------------------------
async function choisirImages(carrousel, ctx) {
  const { config, cles, budget } = ctx;
  if (!cles.unsplash && !cles.pexels) {
    err("aucune clé d'images (UNSPLASH_ACCESS_KEY / PEXELS_API_KEY dans commun/.env).");
  }
  const dejaVues = chargerHistorique(RACINE);
  for (let i = 0; i < carrousel.slides.length; i++) {
    const slide = carrousel.slides[i];
    const requetes = slide.image?.requetes || [];
    if (requetes.length === 0) { console.warn(`  ! slide ${i + 1} sans requêtes, sautée.`); continue; }
    process.stdout.write(`  slide ${i + 1}/${carrousel.slides.length} : recherche… `);
    const perso = candidatesPerso(RACINE, requetes);
    const stock = await chercherCandidates(requetes, { cles, config, dejaVues });
    const pool = [...perso, ...stock].slice(0, config.images.candidatesParSlide);
    if (pool.length < config.images.candidatesMin) {
      console.warn(`\n  ! slide ${i + 1} : ${pool.length} candidate(s) seulement (min ${config.images.candidatesMin}).`);
    }
    const { ordre, notes } = await classerCandidates(slide, pool, slide.image?.consigne, ctx);
    const choix = ordre[0];
    slide.image = {
      ...slide.image,
      candidates: ordre.map((c) => ({ ...c, note: notes.get(c.id)?.note ?? null, raison: notes.get(c.id)?.raison || "" })),
      choisie: choix?.id || null,
    };
    // Réserve les candidates de CE carrousel pour éviter la même photo sur deux slides.
    for (const c of pool) dejaVues.add(c.id);
    console.log(choix ? `✓ ${choix.source} (${choix.auteur})` : "aucune image");
  }
  return carrousel;
}

// --- Téléchargement des fonds retenus ----------------------------------------------------------
async function telechargerFonds(carrousel, dossier, ctx) {
  const fonds = join(dossier, "fonds");
  mkdirSync(fonds, { recursive: true });
  for (let i = 0; i < carrousel.slides.length; i++) {
    const img = carrousel.slides[i].image;
    if (!img?.choisie) continue;
    const c = (img.candidates || []).find((x) => x.id === img.choisie);
    if (!c) continue;
    const nom = String(i + 1).padStart(2, "0");
    try {
      if (c.source === "perso") {
        const dest = join(fonds, `${nom}${extname(c.rendu) || ".jpg"}`);
        copyFileSync(c.rendu, dest);
        img.chemin = dest;
      } else {
        const dest = join(fonds, `${nom}.jpg`);
        await telechargerImage(c.rendu, dest);
        await declencherTelechargement(c, ctx.cles);
        img.chemin = dest;
      }
    } catch (e) {
      console.warn(`  ! slide ${i + 1} : téléchargement du fond échoué (${e.message}) — fond laissé vide.`);
    }
  }
  return carrousel;
}

// --- Rendu + planche + sorties ------------------------------------------------------------------
async function rendreEtEcrire(carrousel, dossier, ctx, { description, formats }) {
  console.log("Rendu des PNG…");
  await rendreCarrousel(carrousel, { formats, dossier, traitement: "complet" });
  ecrireSortie(dossier, { carrousel, description });
  const planche = ecrirePlanche(dossier, carrousel);
  // Historique : marque les photos retenues comme utilisées.
  const choisies = carrousel.slides
    .map((s) => (s.image?.candidates || []).find((c) => c.id === s.image?.choisie))
    .filter(Boolean);
  enregistrerUtilisees(RACINE, choisies, carrousel.sujet, AUJOURDHUI);
  console.log(`\nOK → ${dossier}`);
  console.log(`Planche de revue : ${planche}`);
  console.log(`Coût Claude : ${usd(ctx.budget.total())} (plafond ${usd(ctx.budget.plafond)}).`);
}

const formatsDe = (opts, config) =>
  opts.formats ? String(opts.formats).split(",").map((s) => s.trim()).filter(Boolean) : config.formats;

// --- Commande : rediger ------------------------------------------------------------------------
async function cmdRediger(opts) {
  if (!opts.sujet) err("--sujet requis.");
  const dryRun = !!opts["dry-run"];
  const ctx = contexte({ dryRun });
  const nb = opts.nb ? Number(opts.nb) : 4;

  if (dryRun) {
    const e = ctx.config.couts.estimationsUsd;
    const nbSlides = nb + 2;
    const total = e.redaction + e.redaction + e.classementParSlide * nbSlides;
    console.log(`[dry-run] rédaction + consignes + classement (${nbSlides} slides) ≈ ${usd(total)} (plafond ${usd(ctx.budget.plafond)}).`);
    console.log("[dry-run] aucun appel effectué.");
    return;
  }

  console.log(`Rédaction « ${opts.sujet} »…`);
  const { carrousel, description } = await redigerCarrousel(
    { sujet: opts.sujet, cible: opts.cible === true ? "" : opts.cible, nbTechniques: nb },
    { racine: RACINE, ...ctx },
  );

  // Aperçu texte pour validation.
  console.log("\n=== TEXTE PROPOSÉ ===");
  for (const s of carrousel.slides) {
    if (s.type === "couverture") console.log(`\n[Couverture] ${s.nombre} ${[].concat(s.titre).join(" / ")}\n  ${s.sous_titre}`);
    else if (s.type === "fin") console.log(`\n[Fin] ${[].concat(s.titre).join(" / ")}\n  ${s.ligne}\n  ${s.paragraphe}\n  ${s.lien}`);
    else console.log(`\n[#${s.numero}] ${[].concat(s.instruction).join(" / ")}\n  → ${[].concat(s.reflexe).join(" / ")}\n  ${s.corps}`);
  }
  console.log(`\n[Description]\n${description}`);
  console.log(`\nCoût rédaction : ${usd(ctx.budget.total())}.`);

  const dossier = join(RACINE, "sorties", nomDossier(AUJOURDHUI, opts.sujet));
  mkdirSync(dossier, { recursive: true });
  ecrireSortie(dossier, { carrousel, description });

  if (opts.continuer) {
    console.log("\n--continuer : enchaînement sur les images.");
    await pipelineImages(carrousel, dossier, ctx, { description, formats: formatsDe(opts, ctx.config) });
  } else {
    console.log(`\nTexte enregistré dans ${join(dossier, "slides.json")}.`);
    console.log(`Valide/édite ce fichier, puis lance :  node carrousel.mjs images "${dossier}"`);
  }
}

// --- Sous-flux : consignes → images → fonds → rendu --------------------------------------------
async function pipelineImages(carrousel, dossier, ctx, { description, formats }) {
  const besoinConsignes = carrousel.slides.some((s) => !(s.image?.requetes?.length));
  if (besoinConsignes) {
    console.log("Consignes visuelles + requêtes…");
    await consignesImages(carrousel, ctx);
  }
  console.log("Recherche et classement des images…");
  await choisirImages(carrousel, ctx);
  await telechargerFonds(carrousel, dossier, ctx);
  await rendreEtEcrire(carrousel, dossier, ctx, { description, formats });
}

// --- Commande : images <dossier> ---------------------------------------------------------------
async function cmdImages(opts) {
  const dossier = opts._[0];
  if (!dossier) err("chemin du dossier requis : node carrousel.mjs images <dossier>");
  const fichier = join(dossier, "slides.json");
  if (!existsSync(fichier)) err(`slides.json introuvable dans ${dossier}`);
  const dryRun = !!opts["dry-run"];
  const ctx = contexte({ dryRun });
  const carrousel = validerCarrousel(JSON.parse(readFileSync(fichier, "utf8")));

  if (dryRun) {
    const e = ctx.config.couts.estimationsUsd;
    const nbSlides = carrousel.slides.length;
    const consignes = carrousel.slides.some((s) => !(s.image?.requetes?.length)) ? e.redaction : 0;
    const total = consignes + e.classementParSlide * nbSlides;
    console.log(`[dry-run] ${consignes ? "consignes + " : ""}classement (${nbSlides} slides) ≈ ${usd(total)} (plafond ${usd(ctx.budget.plafond)}).`);
    console.log("[dry-run] aucune recherche, aucun rendu.");
    return;
  }
  const description = existsSync(join(dossier, "description.txt")) ? readFileSync(join(dossier, "description.txt"), "utf8") : null;
  await pipelineImages(carrousel, dossier, ctx, { description, formats: formatsDe(opts, ctx.config) });
}

// --- Commande : generer <fichier.json> ---------------------------------------------------------
async function cmdGenerer(opts) {
  const fichier = opts._[0];
  if (!fichier || !existsSync(fichier)) err("fichier JSON de texte requis : node carrousel.mjs generer <fichier.json>");
  const ctx = contexte({ dryRun: !!opts["dry-run"] });
  const brut = JSON.parse(readFileSync(fichier, "utf8"));
  if (opts.sujet) brut.sujet = opts.sujet;
  const carrousel = validerCarrousel(brut);
  const sujet = carrousel.sujet;
  const dossier = join(RACINE, "sorties", nomDossier(AUJOURDHUI, sujet));
  mkdirSync(dossier, { recursive: true });

  const formats = formatsDe(opts, ctx.config);
  const toutesImages = carrousel.slides.every((s) => s.image?.chemin && existsSync(s.image.chemin));
  if (toutesImages) {
    // Rendu direct : toutes les photos sont déjà fournies (chemins locaux).
    if (opts["dry-run"]) { console.log("[dry-run] rendu direct, aucun appel payant."); return; }
    console.log("Toutes les photos sont fournies → rendu direct.");
    await rendreEtEcrire(carrousel, dossier, ctx, { description: brut.description || null, formats });
    return;
  }
  if (opts["dry-run"]) {
    const e = ctx.config.couts.estimationsUsd;
    const consignes = carrousel.slides.some((s) => !(s.image?.requetes?.length)) ? e.redaction : 0;
    console.log(`[dry-run] ${consignes ? "consignes + " : ""}classement (${carrousel.slides.length} slides) ≈ ${usd(consignes + e.classementParSlide * carrousel.slides.length)}.`);
    return;
  }
  await pipelineImages(carrousel, dossier, ctx, { description: brut.description || null, formats });
}

// --- Commande : remplacer <dossier> --slide N (--candidate K | --requete "...") -----------------
async function cmdRemplacer(opts) {
  const dossier = opts._[0];
  if (!dossier) err("dossier requis : node carrousel.mjs remplacer <dossier> --slide N ...");
  const fichier = join(dossier, "slides.json");
  if (!existsSync(fichier)) err(`slides.json introuvable dans ${dossier}`);
  const n = Number(opts.slide);
  if (!n || n < 1) err("--slide N requis (numéro de slide, à partir de 1).");
  const ctx = contexte({ dryRun: !!opts["dry-run"] });
  const carrousel = validerCarrousel(JSON.parse(readFileSync(fichier, "utf8")));
  const slide = carrousel.slides[n - 1];
  if (!slide) err(`slide ${n} inexistante (carrousel de ${carrousel.slides.length} slides).`);

  if (opts.candidate) {
    const k = Number(opts.candidate);
    const cand = (slide.image?.candidates || [])[k - 1];
    if (!cand) err(`candidate ${k} inexistante pour la slide ${n}.`);
    slide.image.choisie = cand.id;
    console.log(`Slide ${n} → candidate ${k} : ${cand.source} (${cand.auteur}).`);
  } else if (opts.requete && opts.requete !== true) {
    console.log(`Slide ${n} : nouvelle recherche « ${opts.requete} »…`);
    const dejaVues = chargerHistorique(RACINE);
    const perso = candidatesPerso(RACINE, [opts.requete]);
    const stock = await chercherCandidates([opts.requete], { cles: ctx.cles, config: ctx.config, dejaVues });
    const pool = [...perso, ...stock].slice(0, ctx.config.images.candidatesParSlide);
    if (pool.length === 0) err("aucune image trouvée pour cette requête.");
    const { ordre, notes } = await classerCandidates(slide, pool, slide.image?.consigne, ctx);
    slide.image.candidates = ordre.map((c) => ({ ...c, note: notes.get(c.id)?.note ?? null, raison: notes.get(c.id)?.raison || "" }));
    slide.image.choisie = ordre[0]?.id || null;
    console.log(`Slide ${n} → ${ordre[0]?.source} (${ordre[0]?.auteur}).`);
  } else {
    err("préciser --candidate K ou --requete \"...\".");
  }

  // Re-télécharge le fond de cette slide, puis re-rend tout le carrousel (sans coût API supplémentaire).
  await telechargerFonds(carrousel, dossier, ctx);
  const formats = formatsDe(opts, ctx.config);
  const description = existsSync(join(dossier, "description.txt")) ? readFileSync(join(dossier, "description.txt"), "utf8") : null;
  await rendreEtEcrire(carrousel, dossier, ctx, { description, formats });
}

// --- Dispatch ----------------------------------------------------------------------------------
const AIDE = `carrousel.mjs — générateur de carrousels Kairn

  node carrousel.mjs rediger   --sujet "..." [--cible "..."] [--nb 4] [--continuer]
  node carrousel.mjs images    <dossier>
  node carrousel.mjs generer   <fichier.json> [--sujet "..."]
  node carrousel.mjs remplacer <dossier> --slide N (--candidate K | --requete "...")

  Options : --formats tiktok,instagram   --dry-run
`;

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = parserArgs(rest);
  try {
    if (cmd === "rediger") await cmdRediger(opts);
    else if (cmd === "images") await cmdImages(opts);
    else if (cmd === "generer") await cmdGenerer(opts);
    else if (cmd === "remplacer") await cmdRemplacer(opts);
    else { console.log(AIDE); if (cmd && cmd !== "aide" && cmd !== "--help") process.exit(1); }
  } catch (e) {
    err(e.message);
  }
}

main();
