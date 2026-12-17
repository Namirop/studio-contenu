#!/usr/bin/env node
// carrousel.mjs — générateur de carrousels TikTok/Instagram Kairn.
//
// Commandes :
//   rediger   --sujet "..." --cible <id> [--nb 4] [--lang fr|en] [--type memo|science] [--produit 3|4]
//             Sonnet rédige le texte, PUIS S'ARRÊTE (validation humaine). --cible : une cible de compte.yaml
//             (voix et hashtags) ; --produit : position de la slide produit (science), sinon celle de produit.yaml
//   rediger   --plan <id> [--lang fr|en] [--cycle 1] [--date AAAA-MM-JJ --canal <canal>]
//             part du sujet validé du plan : couverture mot pour mot, points et références imposés, contrôlés
//   images    <dossier>                                 images + rendu à partir d'un texte validé
//   generer   <fichier.json> [--sujet "..."] [--lang …] [--type …]   texte fourni → images (si besoin) + rendu
//   remplacer <dossier> --slide N (--candidate K | --requete "...")   change une image, re-rend
//   refaire   <dossier> [--suffixe c]                   DA b : images choisies de zéro dans un dossier voisin
//
// Options communes : --formats tiktok,instagram   --dry-run   --continuer (rediger → enchaîne images)
// La langue et le type sont portés par slides.json : `images` et `remplacer` les relisent.

import { readFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { join, dirname, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";

import { lireConfig, chargerEnv } from "./carrousels/config.mjs";
import { creerBudget, usd } from "./carrousels/budget.mjs";
import { sansImage, validerCarrousel } from "./carrousels/gabarit.mjs";
import { cliDisponible } from "./lib/claude-cli.mjs";
import { estPayante } from "./lib/modeles.mjs";
import { cibleDuCompte, imagesAEviter } from "./lib/compte.mjs";
import { lireLangue, verifierType } from "./carrousels/langue.mjs";
import { redigerCarrousel, consignesImages, relancerRequetes, insererAvantHashtags, nombreSlides, separateur, POSITIONS_PRODUIT } from "./carrousels/redaction.mjs";
import { chercherCandidates, exclue, noterTelechargement, rechercherSource, telechargerImage } from "./carrousels/images.mjs";
import { declarerTelechargements } from "./carrousels/recherches.mjs";
import { chercherCommons, telechargerCommons } from "./carrousels/commons.mjs";
import { classerCandidates } from "./carrousels/classement.mjs";
import { choisirImageSlide, orientationPour } from "./carrousels/selection.mjs";
import { chargerHistorique, enregistrerUtilisees, candidatesPerso, chargerSujets, enregistrerSujet } from "./carrousels/historique.mjs";
import { controlerScience } from "./carrousels/references.mjs";
import { rendreCarrousel } from "./carrousels/rendu.mjs";
import { ecrirePlanche } from "./carrousels/planche.mjs";
import { ecrireSortie, dossierSortie } from "./carrousels/sortie.mjs";
import { slideEnTexte } from "./carrousels/util.mjs";
import { rendreCouvertureAnimee } from "./carrousels/animation.mjs";
import { readdirSync } from "node:fs";
import { lireCycle, lireSujet, postDuCycle, reglagesDuPlan } from "./carrousels/plan.mjs";
import { relative } from "node:path";
import { cheminsCompte } from "./lib/chemins.mjs";
import { execFileSync } from "node:child_process";
import { choisirImagesB, depsReelles, reglagesB } from "./carrousels/choix-b.mjs";
import { appliquerProduit } from "./carrousels/slide-produit.mjs";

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

// --- Contexte partagé (clés, budget) ---------------------------------------------------
function contexte({ dryRun = false } = {}) {
  const config = lireConfig(join(RACINE, "carrousels")); // config.json des carrousels (modèles, images, coûts)
  const cles = chargerEnv(RACINE);
  const budget = creerBudget(config.couts.plafondUsdParCarrousel);
  // Canal de chaque tâche : moteur/modeles.json. claude -p ne coûte rien ; un canal payant est chiffré et plafonné.
  const e = config.couts.estimationsUsd;
  const estimations = { redaction: estPayante("carrousel-redaction") ? e.redaction : 0, classementParSlide: estPayante("carrousel-classement") ? e.classementParSlide : 0 };
  if (!dryRun && !cliDisponible() && ["carrousel-redaction", "carrousel-classement", "carrousel-choix"].some((t) => !estPayante(t))) err("claude -p introuvable (CLAUDE_EXE ou PATH) : modeles.json le demande pour les carrousels.");
  return { racine: RACINE, config, cles, budget, estimations };
}

// Image déjà fournie (chemin local existant, ex. figure de couverture faite à la main) : ni consigne ni recherche.
const imageFournie = (s) => Boolean(s.image?.chemin && existsSync(s.image.chemin));
// Photo déjà choisie à la main parmi des candidates (slides.json) : rien à chercher, il reste à la télécharger.
const candidateChoisie = (s) => (s.image?.candidates || []).find((c) => c.id === s.image?.choisie);

// --- Recherche + classement + sélection des images d'un carrousel ------------------------------
/** Ce qu'une image retenue montre, en une ligne, pour la consigne des slides suivantes et des prochaines couvertures. */
const decrire = (c) => [c.alt, c.raison].filter(Boolean).join(" — ").slice(0, 200);

/**
 * Pool d'une recherche pour une slide : photos perso, planches (Wellcome puis Commons) et banques photo, sans les
 * images déjà vues ni celles exclues (IA, marques).
 */
async function poolSlide(slide, { requetes = [], commons = [] }, { plafond, orientation, source = null, premiereSource = true }, { cles, config, dejaVues }) {
  const couverture = slide.type === "couverture";
  // Cascade : une banque à la fois ; photos perso et planches avec la première seulement.
  if (!premiereSource) commons = [];
  const perso = requetes.length && premiereSource ? candidatesPerso(RACINE, requetes) : [];
  const cfg = source ? { ...config, images: { ...config.images, sources: [source] } } : config;
  const stock = requetes.length ? await chercherCandidates(requetes, { cles, config: cfg, dejaVues, plafond, orientation }) : [];
  // Planches : la Wellcome Collection d'abord (elle ne refuse pas les vignettes), Wikimedia Commons en complément.
  const planches = [];
  for (const q of commons) planches.push(...(await rechercherSource("wellcome", q, { cles }).catch((e) => (console.warn(`  ! wellcome « ${q} » : ${e.message}`), []))).filter((c) => !dejaVues.has(c.id)).slice(0, 3));
  const nbIllus = couverture ? 8 : 3;
  const illus = [...planches, ...(commons.length ? await chercherCommons(commons, { dejaVues, plafond: nbIllus }) : [])].filter((c, k, t) => t.findIndex((x) => x.id === c.id) === k).slice(0, nbIllus);
  return [...perso, ...illus, ...stock.filter((c) => !exclue(c))].slice(0, plafond);
}

async function choisirImages(carrousel, ctx) {
  const { config, cles } = ctx;
  const science = carrousel.gabarit === "science";
  // Une banque photo est utilisable si elle a sa clé (Openverse n'en demande pas) ; le type science a aussi ses planches.
  const banques = config.images.sources.filter((src) => cles[src] || src === "openverse");
  if (!banques.length && !science) {
    err(`aucune banque d'images utilisable parmi ${config.images.sources.join(", ")} : clé manquante dans .env (racine du studio).`);
  }
  const dejaVues = chargerHistorique(RACINE, carrousel.langue);
  const eviter = imagesAEviter("kairn", carrousel.cible);
  // Deux dernières couvertures du compte dans cette langue : la nouvelle ne doit pas leur ressembler.
  const couverturesPrecedentes = chargerSujets(RACINE, carrousel.langue).filter((e) => e.couverture).slice(-2).map((e) => e.couverture);
  const retenues = []; // images déjà choisies dans ce carrousel, pour la cohérence
  for (let i = 0; i < carrousel.slides.length; i++) {
    const slide = carrousel.slides[i];
    if (sansImage(slide)) continue; // captures de l'app / grille : pas d'image
    if (imageFournie(slide) || candidateChoisie(slide)) {
      const c = candidateChoisie(slide);
      if (c) retenues.push(`slide ${i + 1} : ${decrire(c)}`);
      continue;
    }
    const recherche = { requetes: slide.image?.requetes || [], commons: science ? slide.image?.commons || [] : [] };
    if (recherche.requetes.length === 0 && recherche.commons.length === 0) { console.warn(`  ! slide ${i + 1} sans requêtes, sautée.`); continue; }
    process.stdout.write(`  slide ${i + 1}/${carrousel.slides.length} : recherche… `);
    const contexte = [
      ...(retenues.length ? [`IMAGES DÉJÀ RETENUES POUR CE CARROUSEL : ${retenues.join(" ; ")}`] : []),
      ...(slide.type === "couverture" && couverturesPrecedentes.length ? [`COUVERTURES PRÉCÉDENTES DU COMPTE (à ne pas répéter) : ${couverturesPrecedentes.join(" ; ")}`] : []),
    ];
    const r = await choisirImageSlide({ slide, index: i, gabarit: carrousel.gabarit, config, recherche }, {
      sources: config.images.cascade ? config.images.sources.filter((src) => cles[src] || src === "openverse") : null,
      chercher: (q, o) => poolSlide(slide, q, o, { cles, config, dejaVues }),
      classer: (cands, { etape }) => classerCandidates(slide, cands, slide.image?.consigne, { ...ctx, gabarit: carrousel.gabarit, eviter, contexte, etape }),
      relancer: (essais) => (console.log(`\n    sous le seuil : nouvelles requêtes…`), relancerRequetes(slide, essais, ctx)),
    });
    slide.image = { ...slide.image, candidates: r.candidates, choisie: r.choisie, note: r.note, tours: r.tours };
    if (r.aRevoir) slide.image.aRevoir = r.aRevoir;
    else delete slide.image.aRevoir;
    // Réserve les candidates de CE carrousel pour éviter la même photo sur deux slides.
    for (const c of r.candidates) dejaVues.add(c.id);
    const choix = r.candidates.find((c) => c.id === r.choisie);
    if (choix) retenues.push(`slide ${i + 1} : ${decrire(choix)}`);
    console.log(choix ? `${r.aRevoir ? "! À REVOIR" : "✓"} ${choix.source} (${choix.auteur}), note ${r.note}/10${r.tours > 1 ? `, ${r.tours} tours` : ""}` : "aucune image : À REVOIR");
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
    const c = candidateChoisie(carrousel.slides[i]);
    if (!c || (img.telechargee === c.id && imageFournie(carrousel.slides[i]))) continue; // fond déjà là : ni requête ni quota
    const nom = String(i + 1).padStart(2, "0");
    try {
      if (c.source === "perso") {
        const dest = join(fonds, `${nom}${extname(c.rendu) || ".jpg"}`);
        copyFileSync(c.rendu, dest);
        img.chemin = dest;
      } else if (c.source === "commons") {
        const ext = (c.rendu.match(/\.(png|jpe?g)(?:$|\?)/i)?.[1] || "jpg").toLowerCase();
        const dest = join(fonds, `${nom}.${ext === "jpeg" ? "jpg" : ext}`);
        await telechargerCommons(c.rendu, dest);
        img.chemin = dest;
      } else {
        const dest = join(fonds, `${nom}.jpg`);
        await telechargerImage(c.rendu, dest);
        noterTelechargement(c);
        img.chemin = dest;
      }
      img.telechargee = c.id;
    } catch (e) {
      console.warn(`  ! slide ${i + 1} : téléchargement du fond échoué (${e.message}) — fond laissé vide.`);
    }
  }
  if (ctx.cles.unsplash) {
    const { reste } = await declarerTelechargements(ctx.cles.unsplash);
    if (reste) console.log(`  ${reste} téléchargement(s) Unsplash à déclarer quand le quota reviendra : node carrousel.mjs declarer`);
  }
  return carrousel;
}

// --- Rendu + planche + sorties ------------------------------------------------------------------
/** Licence CC BY (Commons) : le crédit doit accompagner la publication → ligne dans la légende. */
function crediterIllustrations(carrousel, description) {
  if (description == null) return description;
  const parAuteur = new Map();
  for (const s of carrousel.slides) {
    // Une image construite remplace la photo : la candidate notée n'est pas affichée, rien à créditer.
    const c = s.image?.construite ? null : (s.image?.candidates || []).find((x) => x.id === s.image?.choisie);
    if (c?.licence && /^cc[ -]by|^attribution$/i.test(c.licence)) parAuteur.set(`${c.auteur} (${c.licence})${c.source === "commons" ? ", via Wikimedia Commons" : ""}`, true);
  }
  if (!parAuteur.size) return description.split("\n").filter((l) => !l.startsWith(lireLangue(RACINE, carrousel.langue).description.illustrations)).join("\n").replace(/\n{3,}/g, "\n\n");
  const langue = lireLangue(RACINE, carrousel.langue);
  const libelle = langue.description.illustrations;
  const ligne = `${libelle} ${[...parAuteur.keys()].join(separateur(langue))}.`;
  // Un changement de couverture remplace la ligne de crédit au lieu d'en ajouter une.
  return insererAvantHashtags(description.split("\n").filter((l) => !l.startsWith(libelle)).join("\n").replace(/\n{3,}/g, "\n\n"), ligne);
}

async function rendreEtEcrire(carrousel, dossier, ctx, { description, formats }) {
  console.log("Rendu des PNG…");
  await rendreCarrousel(carrousel, { formats, dossier, traitement: "complet" });
  description = crediterIllustrations(carrousel, description);
  ecrireSortie(dossier, { carrousel, description, racine: RACINE });
  const planche = ecrirePlanche(dossier, carrousel);
  // Historique de la langue : photos retenues marquées comme utilisées, sujet enregistré.
  const choisies = carrousel.slides
    .map((s) => (s.image?.candidates || []).find((c) => c.id === s.image?.choisie))
    .filter(Boolean);
  enregistrerUtilisees(RACINE, choisies, carrousel.sujet, AUJOURDHUI, carrousel.langue);
  enregistrerSujet(RACINE, carrousel.langue, {
    sujet: carrousel.sujet,
    type: carrousel.gabarit,
    date: AUJOURDHUI,
    dossier: `sorties/${relative(cheminsCompte("kairn").sorties, dossier).split("\\").join("/")}`,
    ...(carrousel.gabarit === "science" ? { refs: [...new Set(carrousel.slides.flatMap((s) => s.refs || []))] } : {}),
    ...(choisies.length && carrousel.slides[0]?.image?.choisie === choisies[0].id ? { couverture: decrire(choisies[0]) } : {}),
  });
  console.log(`\nOK → ${dossier}`);
  console.log(`Planche de revue : ${planche}`);
  if (carrousel.gabarit === "science") console.log(`Sources à relire avant publication : ${join(dossier, "sources.md")}`);
  console.log(`Coût Claude : ${usd(ctx.budget.total())} (plafond ${usd(ctx.budget.plafond)}).`);
}

const formatsDe = (opts, config) =>
  opts.formats ? String(opts.formats).split(",").map((s) => s.trim()).filter(Boolean) : config.formats;

const langueDe = (opts, defaut = "fr") => lireLangue(RACINE, opts.lang && opts.lang !== true ? opts.lang : defaut);
const typeDe = (opts, defaut = "memo") => verifierType(opts.type && opts.type !== true ? opts.type : defaut);

/** Type science : les erreurs du contrôle de rigueur bloquent la suite (images + rendu). */
function exigerRigueur(carrousel, opts) {
  if (carrousel.gabarit !== "science") return;
  const { erreurs, alertes } = controlerScience(carrousel, RACINE);
  for (const a of alertes) console.warn(`  alerte : ${a}`);
  if (erreurs.length && !opts.forcer) {
    err(`contrôle de rigueur :\n${erreurs.map((e) => `  - ${e}`).join("\n")}\nCorrige slides.json (ou --forcer si c'est voulu).`);
  }
}

// --- Commande : rediger ------------------------------------------------------------------------
/**
 * --plan <id> [--cycle 1] [--date AAAA-MM-JJ --canal <canal>] : le sujet validé du plan (couverture mot pour mot,
 * points et références). Avec date et canal, langue, cible et position produit viennent du calendrier du cycle.
 * Rend null sans --plan ; sinon { sujet, reglages }.
 */
function planDe(opts) {
  if (!opts.plan) return null;
  const val = (k) => (opts[k] === undefined || opts[k] === true ? undefined : String(opts[k]));
  if (opts.plan === true) err("--plan <id> (ex. --plan L1).");
  if (Boolean(val("date")) !== Boolean(val("canal"))) err("--date et --canal vont ensemble (le post du calendrier).");
  try {
    const cycle = val("cycle") ?? "1";
    const sujet = lireSujet(val("plan"), { cycle });
    const post = val("date") ? postDuCycle(lireCycle(cycle), { id: sujet.id, date: val("date"), canal: val("canal") }) : null;
    const reglages = reglagesDuPlan(sujet, { lang: val("lang"), cible: val("cible"), produit: val("produit"), type: val("type") }, post);
    return { sujet, reglages, post };
  } catch (e) {
    err(`--plan : ${e.message}`);
  }
}

async function cmdRediger(opts) {
  const plan = planDe(opts);
  if (plan) {
    const r = plan.reglages;
    Object.assign(opts, { lang: r.langue, cible: r.cible, type: "science", produit: r.positionProduit ?? undefined, nb: String(plan.sujet.points.length) });
    if (!opts.sujet || opts.sujet === true) opts.sujet = r.couverture;
    const d = plan.post ? ` (calendrier : ${opts.date}, ${opts.canal}, bloc ${plan.post.bloc})` : "";
    console.log(`Plan ${plan.sujet.id}${d} : cible ${r.cible}, ${r.langue}, couverture ${r.couvertureType}, produit en ${r.positionProduit ?? "position par défaut"}.`);
    console.log(`  Couverture imposée : « ${r.couverture} »`);
    for (const [i, p] of plan.sujet.points.entries()) console.log(`  Point ${i + 1} : ${p[r.langue]} [${p.refs.join(", ")}]`);
  }
  if (!opts.sujet) err("--sujet requis (ou --plan <id>).");
  const dryRun = !!opts["dry-run"];
  const ctx = contexte({ dryRun });
  const langue = langueDe(opts);
  const type = typeDe(opts);
  const nb = opts.nb ? Number(opts.nb) : 4;
  if (type === "science" && (nb < 3 || nb > 4)) err("type science : --nb 3 ou 4 (avec la slide Kairn : 6 ou 7 slides en tout).");
  const positionProduit = opts.produit === undefined ? null : Number(opts.produit);
  try { cibleDuCompte("kairn", opts.cible === true ? "" : opts.cible); } catch (e) { err(`--cible : ${e.message}`); }
  if (positionProduit != null && type !== "science") err("--produit ne vaut que pour --type science (le memo n'a pas de slide produit).");
  if (positionProduit != null && !POSITIONS_PRODUIT.includes(positionProduit)) err(`--produit ${POSITIONS_PRODUIT.join(" ou ")}.`);

  if (dryRun) {
    const e = ctx.estimations; // 0 $ pour ce qui passe par claude -p (abonnement)
    const nbSlides = nombreSlides(type, nb);
    const total = e.redaction + e.redaction + e.classementParSlide * nbSlides;
    console.log(`[dry-run] ${type}/${langue.code} : rédaction + consignes + classement (${nbSlides} slides${positionProduit ? `, produit en ${positionProduit}` : ""}) ≈ ${usd(total)} (plafond ${usd(ctx.budget.plafond)}).`);
    console.log("[dry-run] aucun appel effectué.");
    return;
  }

  const sujetsDeja = chargerSujets(RACINE, langue.code).map((s) => `${s.sujet}${s.type ? ` (${s.type})` : ""}`);
  console.log(`Rédaction « ${opts.sujet} » — type ${type}, langue ${langue.code}…`);
  const { carrousel, description, controle } = await redigerCarrousel(
    { sujet: opts.sujet, cible: opts.cible === true ? "" : opts.cible, nbTechniques: nb, langue, type, sujetsDeja, positionProduit, plan: plan?.sujet ?? null },
    ctx,
  );

  // DA b : la variante de couverture vient du calendrier (`couverture` du post), « titre » sans calendrier.
  if (carrousel.da === "b") carrousel.couverture = plan?.post?.couverture ?? carrousel.couverture ?? "titre";

  // Aperçu texte pour validation.
  console.log("\n=== TEXTE PROPOSÉ ===");
  for (const s of carrousel.slides) console.log(`\n${slideEnTexte(s)}${s.refs ? `\n  refs : ${s.refs.join(", ")}` : ""}`);
  console.log(`\n[Description]\n${description}`);
  for (const e of controle.erreurs) console.warn(`  ERREUR de rigueur : ${e}`);
  for (const a of controle.alertes) console.warn(`  alerte : ${a}`);
  console.log(`\nCoût rédaction : ${usd(ctx.budget.total())}.`);

  const dossier = dossierSortie(RACINE, langue.code, AUJOURDHUI, opts.sujet);
  mkdirSync(dossier, { recursive: true });
  ecrireSortie(dossier, { carrousel, description, racine: RACINE });

  if (opts.continuer) {
    console.log("\n--continuer : enchaînement sur les images.");
    exigerRigueur(carrousel, opts);
    await pipelineImages(carrousel, dossier, ctx, { description, formats: formatsDe(opts, ctx.config) });
  } else {
    console.log(`\nTexte enregistré dans ${join(dossier, "slides.json")}${type === "science" ? " (+ sources.md)" : ""}.`);
    console.log(`Valide/édite ce fichier, puis lance :  node carrousel.mjs images "${dossier}"`);
  }
}

// --- Sous-flux : consignes → images → fonds → rendu --------------------------------------------
async function pipelineImages(carrousel, dossier, ctx, { description, formats }) {
  if (carrousel.gabarit === "science" && carrousel.da === "b") return pipelineImagesB(carrousel, dossier, ctx, { description, formats });
  const aDesRequetes = (s) => s.image?.requetes?.length || s.image?.commons?.length;
  if (carrousel.slides.some((s) => !sansImage(s) && !imageFournie(s) && !candidateChoisie(s) && !aDesRequetes(s))) {
    console.log("Consignes visuelles + requêtes…");
    await consignesImages(carrousel, ctx);
  }
  console.log("Recherche et classement des images…");
  await choisirImages(carrousel, ctx);
  await telechargerFonds(carrousel, dossier, ctx);
  await rendreEtEcrire(carrousel, dossier, ctx, { description, formats });
}

/**
 * DA b : idées, recherche, test à l'aveugle et contrôle du rendu, sans relecture (choix-b.mjs). Toutes les slides à
 * image repartent de zéro, sauf une image déjà fournie à la main (`chemin` sans candidates ni idées).
 */
async function pipelineImagesB(carrousel, dossier, ctx, { description, formats }) {
  const langue = lireLangue(RACINE, carrousel.langue);
  const dejaVues = chargerHistorique(RACINE, carrousel.langue, { saufSujet: carrousel.sujet });
  const couverturesPrecedentes = chargerSujets(RACINE, carrousel.langue).filter((e) => e.couverture && e.sujet !== carrousel.sujet).slice(-2).map((e) => e.couverture);
  const deps = await depsReelles(carrousel, { dossier, ctx, langue, eviter: imagesAEviter("kairn", carrousel.cible), dejaVues, couverturesPrecedentes });
  console.log("Idées d'images (Opus), recherche, test à l'aveugle (Sonnet), contrôle du rendu (Opus)…");
  try {
    await choisirImagesB(carrousel, {
      reglages: reglagesB(ctx.config),
      deps,
      journal: (i, r) => {
        const c = r.choix;
        const quoi = !c ? "À REVOIR" : c.construite ? `image construite (${c.construite.type})` : `${c.candidate.source} (${c.candidate.auteur}), note ${c.candidate.note}/10`;
        console.log(`  slide ${i + 1} : ${quoi}${c ? ` · idée « ${c.idee.description} » · aveugle : ${c.aveugle.certitude}` : ` · ${r.aRevoir}`}`);
        ecrireSortie(dossier, { carrousel, description, racine: RACINE });
      },
    });
  } finally {
    await deps.fermer();
  }
  await rendreEtEcrire(carrousel, dossier, ctx, { description, formats });
}

// --- Commande : refaire <dossier> [--suffixe c] -----------------------------------------------
/**
 * Refait les images d'un carrousel en DA b dans un dossier voisin (`<date du jour>-<sujet>-<suffixe>`) : même texte,
 * slide produit reposée (slide-produit.mjs), images choisies de zéro. Le dossier d'origine ne bouge pas.
 */
async function cmdRefaire(opts) {
  const source = opts._[0];
  if (!source || !existsSync(join(source, "slides.json"))) err("dossier d'un carrousel requis : node carrousel.mjs refaire <dossier> [--suffixe c]");
  const ctx = contexte({ dryRun: !!opts["dry-run"] });
  const carrousel = validerCarrousel(JSON.parse(readFileSync(join(source, "slides.json"), "utf8")));
  if (carrousel.gabarit !== "science" || carrousel.da !== "b") err("refaire ne vaut que pour un carrousel science en DA b.");
  exigerRigueur(carrousel, opts);
  const nom = basename(source).replace(/^\d{4}-\d{2}-\d{2}-/, "").replace(/-[a-z]$/, "");
  const suffixe = opts.suffixe && opts.suffixe !== true ? String(opts.suffixe) : "c";
  const dossier = join(dirname(source), `${AUJOURDHUI}-${nom}-${suffixe}`);
  if (opts["dry-run"]) { console.log(`[dry-run] ${source} → ${dossier} : idées, recherche, test à l'aveugle et contrôle par claude -p (0 $).`); return; }
  mkdirSync(dossier, { recursive: true });
  for (const s of carrousel.slides) if (!sansImage(s)) s.image = {};
  appliquerProduit(carrousel);
  const description = existsSync(join(source, "description.txt")) ? readFileSync(join(source, "description.txt"), "utf8") : null;
  console.log(`${source} → ${dossier}`);
  await pipelineImages(carrousel, dossier, ctx, { description, formats: formatsDe(opts, ctx.config) });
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
  exigerRigueur(carrousel, opts);

  if (dryRun) {
    const e = ctx.estimations; // 0 $ pour ce qui passe par claude -p (abonnement)
    const nbSlides = carrousel.slides.length;
    const consignes = carrousel.slides.some((s) => !sansImage(s) && !(s.image?.requetes?.length || s.image?.commons?.length)) ? e.redaction : 0;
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
  brut.langue = langueDe(opts, brut.langue || "fr").code;
  brut.gabarit = typeDe(opts, brut.gabarit || "memo");
  const carrousel = validerCarrousel(brut);
  const fin = carrousel.slides.at(-1);
  if (fin?.type === "fin") fin.lien = lireLangue(RACINE, carrousel.langue).lien;
  exigerRigueur(carrousel, opts);
  const dossier = dossierSortie(RACINE, carrousel.langue, AUJOURDHUI, carrousel.sujet);
  mkdirSync(dossier, { recursive: true });

  const formats = formatsDe(opts, ctx.config);
  const toutesImages = carrousel.slides.every((s) => sansImage(s) || (s.image?.chemin && existsSync(s.image.chemin)));
  if (toutesImages) {
    // Rendu direct : toutes les photos sont déjà fournies (chemins locaux).
    if (opts["dry-run"]) { console.log("[dry-run] rendu direct, aucun appel payant."); return; }
    console.log("Toutes les photos sont fournies → rendu direct.");
    await rendreEtEcrire(carrousel, dossier, ctx, { description: brut.description || null, formats });
    return;
  }
  if (opts["dry-run"]) {
    const e = ctx.estimations; // 0 $ pour ce qui passe par claude -p (abonnement)
    const consignes = carrousel.slides.some((s) => !sansImage(s) && !(s.image?.requetes?.length || s.image?.commons?.length)) ? e.redaction : 0;
    console.log(`[dry-run] ${consignes ? "consignes + " : ""}classement (${carrousel.slides.length} slides) ≈ ${usd(consignes + e.classementParSlide * carrousel.slides.length)}.`);
    return;
  }
  await pipelineImages(carrousel, dossier, ctx, { description: brut.description || null, formats });
}

// --- Commande : remplacer <dossier> --slide N (--candidate K | --requete "..." | --commons "...") --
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

  const nouvelle = (opts.requete && opts.requete !== true) || (opts.commons && opts.commons !== true);
  if (opts.candidate) {
    const k = Number(opts.candidate);
    const cand = (slide.image?.candidates || [])[k - 1];
    if (!cand) err(`candidate ${k} inexistante pour la slide ${n}.`);
    slide.image.choisie = cand.id;
    delete slide.image.aRevoir; // choix fait à la main, après revue de la planche
    console.log(`Slide ${n} → candidate ${k} : ${cand.source} (${cand.auteur}).`);
  } else if (nouvelle) {
    const dejaVues = chargerHistorique(RACINE, carrousel.langue);
    let pool;
    if (opts.commons && opts.commons !== true) {
      console.log(`Slide ${n} : nouvelle recherche Wikimedia Commons « ${opts.commons} »…`);
      pool = await chercherCommons([opts.commons], { dejaVues, plafond: ctx.config.images.candidatesParSlide });
    } else {
      console.log(`Slide ${n} : nouvelle recherche « ${opts.requete} »…`);
      const perso = candidatesPerso(RACINE, [opts.requete]);
      const stock = await chercherCandidates([opts.requete], { cles: ctx.cles, config: ctx.config, dejaVues, orientation: orientationPour(ctx.config, carrousel.gabarit, slide) });
      pool = [...perso, ...stock.filter((c) => !exclue(c))].slice(0, ctx.config.images.candidatesParSlide);
    }
    if (pool.length === 0) err("aucune image trouvée pour cette requête.");
    const { ordre, notes } = await classerCandidates(slide, pool, slide.image?.consigne, { ...ctx, gabarit: carrousel.gabarit, eviter: imagesAEviter("kairn", carrousel.cible) });
    slide.image = slide.image || {};
    slide.image.candidates = ordre.map((c) => ({ ...c, note: notes.get(c.id)?.note ?? null, raison: notes.get(c.id)?.raison || "" }));
    slide.image.choisie = ordre[0]?.id || null;
    // Requête donnée à la main : la meilleure est prise, mais une note sous le seuil reste signalée sur la planche.
    const note = notes.get(ordre[0]?.id)?.note ?? null;
    if (note != null && note < ctx.config.images.noteMin) slide.image.aRevoir = `note ${note}/10 sous le seuil de ${ctx.config.images.noteMin} : ${notes.get(ordre[0].id).raison}`;
    else delete slide.image.aRevoir;
    console.log(`Slide ${n} → ${ordre[0]?.source} (${ordre[0]?.auteur})${note != null ? `, note ${note}/10` : ""}.`);
  } else {
    err("préciser --candidate K, --requete \"...\" ou --commons \"...\".");
  }

  // Re-télécharge le fond de cette slide, puis re-rend tout le carrousel (sans coût API supplémentaire).
  await telechargerFonds(carrousel, dossier, ctx);
  const formats = formatsDe(opts, ctx.config);
  const description = existsSync(join(dossier, "description.txt")) ? readFileSync(join(dossier, "description.txt"), "utf8") : null;
  await rendreEtEcrire(carrousel, dossier, ctx, { description, formats });
}

// --- Commande : animer <dossier> [--irm [--nb 4] | --effacement | --images a.png,b.png] -----------
// Couverture animée (TikTok, via Live Photo) : la couverture fixe, puis d'autres images en fondus.
// --irm : enchaîne d'autres réseaux de la banque donnees/couvertures/irm (scripts/couvertures-irm.mjs).
// --effacement : la même image s'efface puis revient (IRM : les zones actives virent au gris ;
// gravure : l'encre pâlit vers le papier) — l'oubli, pour un sujet sur ce qui empêche de retenir.
async function cmdAnimer(opts) {
  const dossier = opts._[0];
  if (!dossier) err("dossier requis : node carrousel.mjs animer <dossier> --irm");
  const carrousel = validerCarrousel(JSON.parse(readFileSync(join(dossier, "slides.json"), "utf8")));
  const base = carrousel.slides[0].image?.chemin;
  if (!base || !existsSync(base)) err("la couverture n'a pas d'image fixe (slides.json → slides[0].image.chemin).");
  let autres;
  if (opts.images && opts.images !== true) {
    autres = String(opts.images).split(",").map((s) => s.trim()).filter(Boolean);
  } else if (opts.effacement) {
    const sortie = join(dossier, "fonds", "effacement");
    mkdirSync(sortie, { recursive: true });
    // Couverture « scan » (IRM couleur) : le rouge vire au gris. Gravure : l'encre pâlit vers le papier.
    const scan = carrousel.slides[0].image?.style === "scan";
    autres = [1, 2, 3].map((k) => {
      const chemin = join(sortie, `${k}.png`);
      const f = [0.45, 0.75, 0.92][k - 1];
      const filtre = scan ? `hue=s=${[0.55, 0.2, 0][k - 1]}` : `lutrgb=r='val+(255-val)*${f}':g='val+(255-val)*${f}':b='val+(255-val)*${f}'`;
      execFileSync("ffmpeg", ["-v", "error", "-y", "-i", base, "-vf", filtre, chemin]);
      return chemin;
    });
  } else if (opts.irm) {
    const banque = join(cheminsCompte("kairn").couvertures, "irm");
    if (!existsSync(banque)) err("banque IRM absente : lancer node scripts/couvertures-irm.mjs");
    const reseau = carrousel.slides[0].image?.choisie?.split("#")[1];
    const fichiers = readdirSync(banque).filter((f) => /^\d\d-.+\.png$/.test(f) && !(reseau && f.includes(reseau)));
    // Choix stable par carrousel (pas de hasard d'un rendu à l'autre) : décalage tiré du sujet.
    const decalage = [...carrousel.sujet].reduce((s, c) => s + c.charCodeAt(0), 0) % fichiers.length;
    const nb = opts.nb ? Number(opts.nb) : 4;
    autres = Array.from({ length: Math.min(nb, fichiers.length) }, (_, k) => join(banque, fichiers[(decalage + k * 2) % fichiers.length]));
  } else {
    err("préciser --irm, --effacement ou --images a.png,b.png.");
  }
  console.log(`Couverture animée : ${autres.length + 1} images…`);
  // L'effacement se lit lentement : tenues et fondus plus longs que le défilement de réseaux.
  const rythme = opts.effacement || opts.lent ? { tenue: 0.6, fondu: 0.65 } : {};
  const { mp4, duree } = await rendreCouvertureAnimee(carrousel, { dossier, images: [base, ...autres], ...rythme });
  console.log(`OK → ${mp4} (${duree} s). À convertir en Live Photo sur l'iPhone, puis à poser en 1re image du carrousel TikTok.`);
}

// --- Commande : declarer ------------------------------------------------------------------------
async function cmdDeclarer() {
  const { cles } = contexte({ dryRun: true });
  if (!cles.unsplash) err("UNSPLASH_ACCESS_KEY absente.");
  const { faits, reste } = await declarerTelechargements(cles.unsplash, { attendre: true });
  console.log(`Unsplash : ${faits} téléchargement(s) déclaré(s), ${reste} en file.`);
}

// --- Dispatch ----------------------------------------------------------------------------------
const AIDE = `carrousel.mjs — générateur de carrousels Kairn

  node carrousel.mjs rediger   --sujet "..." [--cible "..."] [--nb 4] [--lang fr|en] [--type memo|science] [--continuer]
  node carrousel.mjs rediger   --plan L1 [--lang fr|en] [--cycle 1] [--date 2026-12-14 --canal tiktok-fr] [--continuer]
  node carrousel.mjs images    <dossier>
  node carrousel.mjs generer   <fichier.json> [--sujet "..."] [--lang fr|en] [--type memo|science]
  node carrousel.mjs remplacer <dossier> --slide N (--candidate K | --requete "..." | --commons "...")
  node carrousel.mjs refaire   <dossier> [--suffixe c]   DA b : mêmes textes, slide produit et images refaites à côté
  node carrousel.mjs animer    <dossier> (--irm [--nb 4] | --effacement | --images a.png,b.png) [--lent]   couverture animée (TikTok)
  node carrousel.mjs declarer                          déclare à Unsplash les photos retenues (attend le quota)

  Options : --formats tiktok,instagram   --dry-run   --forcer (passe outre le contrôle de rigueur science)
  Défauts : --lang fr, --type memo. Sorties dans sorties/<langue>/.
`;

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const opts = parserArgs(rest);
  try {
    if (cmd === "rediger") await cmdRediger(opts);
    else if (cmd === "images") await cmdImages(opts);
    else if (cmd === "generer") await cmdGenerer(opts);
    else if (cmd === "remplacer") await cmdRemplacer(opts);
    else if (cmd === "refaire") await cmdRefaire(opts);
    else if (cmd === "animer") await cmdAnimer(opts);
    else if (cmd === "declarer") await cmdDeclarer();
    else { console.log(AIDE); if (cmd && cmd !== "aide" && cmd !== "--help") process.exit(1); }
  } catch (e) {
    err(e.message);
  }
}

main();
