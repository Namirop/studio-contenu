// moteur/sources/carrousels.mjs
// Source « carrousels » : carrousels TikTok des comptes suivis (comptes/<compte>/veille.yaml, section carrousels),
// reprise des scripts de l'analyse du 12/10 (sources/carrousels/ancien/) au contrat des sources de la veille
// (lib/sources/meta-ads.mjs) :
//   id, libelle, critere   identifiant, nom lisible, règle « gagnant »
//   planifier(ctx)         une recherche par compte suivi, bornée à la fenêtre et au maximum par compte
//   cleRecherche(r)        identifiant stable d'une recherche
//   coutMax(r)             coût maximal d'une recherche (collecte clockworks avec filtre de date)
//   chercher(ctx)          collecte, rend les posts au format commun (+ texte de couverture, nombre de slides)
//   selectionner(ctx)      gagnants : vues ≥ seuil × médiane du compte sur la fenêtre
//   completer(ctx)         slides téléchargées, lecture par vision (texte, rôles, note de DA), commentaires
// `estimerRejeu` chiffre poste par poste avant tout appel ; `rejouer` enchaîne le tout sous le plafond de
// compte.yaml (plafonds.rejeu_carrousels_usd).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { RACINE_STUDIO, cheminsCompte } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { clesApify, creditApify, creerGestionnaireCles } from "../lib/apify-cles.mjs";
import { coutRun, lancerRun } from "../lib/apify.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { appelerModele } from "../lib/openrouter.mjs";
import { depuisTiktok, mediane } from "../lib/sources/tiktok.mjs";
import { clesValides } from "./nos-posts.mjs";

/** Prix mesurés à l'analyse du 12/10 (couts.json et couts-openrouter.json de donnees/brut/carrousels/2026-10). */
export const PRIX = {
  postAvecDate: 0.005, // clockworks, filtre de date (0,0037 sans filtre)
  run: 0.001,
  commentaire: 0.0005, // scrapeforge
  visionParCarrousel: 0.0027, // qwen3-vl via OpenRouter : 1,10 $ pour 421 appels
};

const Veille = z.object({
  carrousels: z.object({
    comptes: z.array(z.string().regex(/^[\w.]+$/)).min(1),
    fenetre_jours: z.number().int().min(1).max(365),
    max_par_compte: z.number().int().min(1).max(200),
    seuil_gagnant: z.number().positive(),
    commentaires: z.object({ posts: z.number().int().min(0), par_post: z.number().int().min(1).max(100) }),
    modele_vision: z.string().min(1),
  }),
}).passthrough();

export function lireVeille(compte = "kairn") {
  const r = Veille.safeParse(parse(readFileSync(join(cheminsCompte(compte).veille), "utf8")));
  if (!r.success) throw new Error(`veille.yaml invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data.carrousels;
}

/** Nombre de slides d'un carrousel collecté. */
const nSlides = (i) => (i.slideshowImageLinks ?? []).length;

export const carrousels = {
  id: "carrousels",
  libelle: "Carrousels TikTok",
  critere: "vues ≥ seuil × médiane du compte sur la fenêtre",

  cleRecherche: (r) => `carrousels:${r.valeur}:${r.fenetreJours}j:${r.limite}`,

  planifier({ veille }) {
    return veille.comptes.map((valeur) => ({ type: "compte", valeur, fenetreJours: veille.fenetre_jours, limite: veille.max_par_compte }));
  },

  coutMax: (r) => r.limite * PRIX.postAvecDate + PRIX.run,

  /** Collecte d'un compte. Rend les posts au format commun, enrichis de `slides` et `texteCouverture` (vision). */
  async chercher({ recherche: r, gestionnaire, aujourdhui = new Date() }) {
    const run = await lancerRun({
      token: gestionnaire.courante().token, gestionnaire, actor: "clockworks~tiktok-scraper",
      maxItems: r.limite, plafondUsd: Math.max(0.5, carrousels.coutMax(r) * 1.2), garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 15 * 60_000,
      entree: { profiles: [r.valeur], resultsPerPage: r.limite, profileSorting: "latest", excludePinnedPosts: true, oldestPostDateUnified: `${r.fenetreJours} days`, shouldDownloadSlideshowImages: true },
    });
    const servi = gestionnaire.cles.find((k) => k.nom === run.cle)?.token;
    return {
      bruts: run.items,
      posts: run.items.map((i) => ({ ...depuisTiktok(i, "US", aujourdhui), slides: nSlides(i), texteCouverture: null })),
      cout: (await coutRun(servi, run.runId)) ?? carrousels.coutMax(r),
    };
  },

  /** Gagnants : rapport vues ÷ médiane du compte, au moins `seuil`. Rend tous les posts avec leur rapport. */
  selectionner({ posts, seuil }) {
    const parCompte = new Map();
    for (const p of posts) (parCompte.get(p.annonceur) ?? parCompte.set(p.annonceur, []).get(p.annonceur)).push(p);
    return posts.map((p) => {
      const m = mediane(parCompte.get(p.annonceur).map((x) => x.metriques.vues));
      const rapport = m ? p.metriques.vues / m : null;
      return { ...p, rapport, gagnant: rapport != null && rapport >= seuil };
    });
  },
};

/** Coût par poste du rejeu, à partir du plan (avant tout appel). */
export function estimerRejeu(veille) {
  const recherches = carrousels.planifier({ veille });
  const posts = recherches.reduce((s, r) => s + r.limite, 0);
  const postes = [
    { poste: "collecte des posts (clockworks, filtre 60 j)", detail: `${recherches.length} comptes × ${veille.max_par_compte} posts au plus`, usd: recherches.reduce((s, r) => s + carrousels.coutMax(r), 0) },
    { poste: "téléchargement des slides", detail: "liens rendus par la collecte", usd: 0 },
    { poste: `lecture par vision (${veille.modele_vision}, OpenRouter)`, detail: `${posts} carrousels au plus`, usd: posts * PRIX.visionParCarrousel },
    { poste: "commentaires (scrapeforge)", detail: `${veille.commentaires.posts} posts × ${veille.commentaires.par_post} commentaires`, usd: veille.commentaires.posts * veille.commentaires.par_post * PRIX.commentaire + PRIX.run },
    { poste: "rapport (claude -p, abonnement)", detail: "synthèse et comparaison au 12/10", usd: 0 },
  ];
  return { recherches, postes, total: postes.reduce((s, p) => s + p.usd, 0) };
}

const ROLES = ["hook", "promesse_suite", "liste_item", "explication", "exemple", "histoire", "transition", "recap", "question_lecteur", "cta_commentaire", "cta_app", "cta_suivre_sauver", "conclusion", "autre"];
const FORMATS = ["liste_conseils", "habitudes", "tier_list", "mythes_vs_realite", "pov", "avant_apres", "choses_que_personne_ne_dit", "recit_personnel", "explication_science", "comparaison", "quiz_test", "citation_reflexion", "guide_etapes", "classement_top", "signes_que", "promo_app", "meme_humour", "autre"];
/** Schéma de lecture du 12/10, plus la note de DA (champ ajouté au rejeu). */
export const SchemaLecture = z.object({
  langue: z.string(), sujet: z.string(), format: z.enum(FORMATS), format_detail: z.string(), style_visuel: z.string(),
  note_da: z.string(),
  slides: z.array(z.object({ n: z.number().int(), texte: z.string(), role: z.enum(ROLES), visuel: z.string() })),
  derniere_slide_cta: z.boolean(), cta_detail: z.string(), app_mentionnee: z.string(),
});
export const CONSIGNE_VISION = `Tu lis un carrousel TikTok (photo mode), slides fournies dans l'ordre. Réponds en JSON.
- slides : une entrée par image, dans l'ordre (n = 1, 2, …). "texte" = le texte écrit sur la slide, recopié mot pour mot dans sa langue d'origine (retours à la ligne remplacés par " / "), sans rien inventer ; "" si aucun texte. "role" = rôle de la slide. "visuel" = 3 à 10 mots en français.
- sujet : le sujet du carrousel en une phrase courte en français.
- format : la mécanique du carrousel ; format_detail : 1 phrase en français qui précise.
- style_visuel : 1 phrase en français sur la direction artistique d'ensemble.
- note_da : la direction artistique décrite avec tes propres mots, d'après ce que tu vois sur ce carrousel et sans formule toute faite : le fond (couleur, matière), la typographie, le type d'image et sa place dans la slide, puis ce qui distingue ce carrousel.
- derniere_slide_cta : true si la dernière slide contient une question au lecteur ou un appel à l'action. cta_detail : ce CTA recopié ou résumé, "" sinon.
- app_mentionnee : nom de toute app/produit mis en avant dans les slides, "" sinon.
N'invente rien qui n'est pas visible.`;

/** Au-delà de 10 % des lectures, un exemple de la consigne est recopié plutôt que constaté. */
export const SEUIL_EXEMPLE_RECOPIE = 0.1;

/** Exemples cités entre guillemets « » dans une consigne. */
export function exemplesDeConsigne(consigne) {
  return [...consigne.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]);
}

/** Part des lectures (0 à 1) qui recopient chaque exemple de la consigne ; seuls ceux au-dessus de `seuil` sont rendus. */
export function exemplesRecopies(consigne, notes, seuil = SEUIL_EXEMPLE_RECOPIE) {
  const n = notes.filter(Boolean).map((x) => x.toLowerCase());
  if (!n.length) return [];
  return exemplesDeConsigne(consigne)
    .map((e) => ({ exemple: e, part: n.filter((x) => x.includes(e.toLowerCase())).length / n.length }))
    .filter((r) => r.part > seuil);
}

async function telechargerSlides(bruts, dossier) {
  const taches = bruts.flatMap((p) => (p.slideshowImageLinks ?? []).map((l, i) => ({ u: l.downloadLink ?? l.tiktokLink, f: join(dossier, p.authorMeta.name, String(p.id), `${String(i + 1).padStart(2, "0")}.jpg`) })));
  const file = taches.filter((t) => !(existsSync(t.f) && statSync(t.f).size > 1000));
  let ko = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (file.length) {
      const t = file.shift();
      try {
        const r = await fetch(t.u, { headers: { "User-Agent": "Mozilla/5.0", Referer: "https://www.tiktok.com/" } });
        if (!r.ok) throw new Error(String(r.status));
        mkdirSync(join(t.f, ".."), { recursive: true });
        writeFileSync(t.f, Buffer.from(await r.arrayBuffer()));
      } catch { ko++; }
    }
  }));
  return { total: taches.length, echecs: ko };
}

const jpegReduit = (f) => execFileSync("ffmpeg", ["-v", "error", "-i", f, "-vf", "scale='min(720,iw)':-2", "-q:v", "5", "-f", "image2pipe", "-vcodec", "mjpeg", "-"], { maxBuffer: 20e6 });

async function lireParVision(post, dossierImages, { cle, modele }) {
  const dir = join(dossierImages, post.annonceur.slice(1), post.id);
  const imgs = existsSync(dir) ? readdirSync(dir).filter((f) => /^\d+\.jpg$/.test(f)).sort().slice(0, 20) : [];
  if (!imgs.length) return null;
  const contenu = [{ type: "text", text: `${CONSIGNE_VISION}\nLégende du post : ${post.texte.slice(0, 400)}` }];
  for (const f of imgs) contenu.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpegReduit(join(dir, f)).toString("base64")}` } });
  return appelerModele({ cle, modele, messages: [{ role: "user", content: contenu }], schema: SchemaLecture, maxSortie: 4000, retryFormat: 1 });
}

/**
 * Rejeu complet sur les comptes suivis. dryRun : coût par poste et crédit des clés, rien d'autre.
 * Sorties hors git dans donnees/brut/carrousels/<AAAA-MM>/ (posts.json, images/, vision/, commentaires.json).
 */
export async function rejouer({ compte = "kairn", dryRun = true, aujourdhui = new Date(), plafondUsd = null } = {}) {
  const veille = lireVeille(compte);
  const plafond = Math.min(plafondUsd ?? Infinity, lireCompte(compte).plafonds.rejeu_carrousels_usd);
  const { recherches, postes, total } = estimerRejeu(veille);
  console.log(`Rejeu des carrousels : ${recherches.map((r) => `@${r.valeur}`).join(", ")} ; ${veille.fenetre_jours} derniers jours.`);
  for (const p of postes) console.log(`  ${p.poste.padEnd(58)} ${p.usd.toFixed(3).padStart(6)} $  (${p.detail})`);
  console.log(`  ${"total maximal".padEnd(58)} ${total.toFixed(3).padStart(6)} $  (plafond ${plafond.toFixed(2)} $)`);
  if (Math.round(total * 1000) > Math.round(plafond * 1000)) throw new Error(`coût maximal ${total.toFixed(3)} $ au-dessus du plafond ${plafond} $ : baisser max_par_compte ou commentaires`);
  chargerEnv(join(RACINE_STUDIO, "moteur"));
  const cles = clesApify(process.env, lireCompte(compte).apify.ordre_cles);
  const credits = await Promise.all(cles.map(async (c) => ({ nom: c.nom, ...(await creditApify(c.token)) })));
  console.log(`Crédit Apify : ${credits.map((c) => `${c.nom} ${c.reste == null ? "illisible" : `${c.reste.toFixed(3)} $`}`).join(" ; ")}. Clé OpenRouter : ${process.env.MOTEUR_OPENROUTER_API_KEY ? "présente" : "absente"}.`);
  if (dryRun) { console.log("[dry-run] aucun appel payant."); return null; }

  const { valides, ecartees } = await clesValides(cles);
  if (ecartees.length) console.log(`Clés Apify écartées (compte introuvable) : ${ecartees.join(", ")}.`);
  if (!valides.length) throw new Error("aucune clé Apify valide");
  const g = creerGestionnaireCles(valides);
  const dossier = join(RACINE_STUDIO, "donnees", "brut", "carrousels", aujourdhui.toISOString().slice(0, 7));
  let depense = 0;
  const bruts = [];
  let posts = [];
  for (const r of recherches) {
    const res = await carrousels.chercher({ recherche: r, gestionnaire: g, aujourdhui });
    depense += res.cout;
    bruts.push(...res.bruts);
    posts.push(...res.posts);
    console.log(`  @${r.valeur} : ${res.posts.length} posts, ${res.cout.toFixed(3)} $ (cumul ${depense.toFixed(3)} $)`);
  }
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, "bruts.json"), JSON.stringify(bruts, null, 1));
  posts = carrousels.selectionner({ posts, seuil: veille.seuil_gagnant });
  const images = await telechargerSlides(bruts.filter((b) => b.isSlideshow), join(dossier, "images"));
  console.log(`  slides : ${images.total} images, ${images.echecs} échecs`);
  const cle = process.env.MOTEUR_OPENROUTER_API_KEY?.trim();
  const file = posts.filter((x) => x.format === "carrousel");
  let lus = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (file.length) {
      const p = file.shift();
      const f = join(dossier, "vision", `${p.id}.json`);
      if (existsSync(f)) { p.lecture = JSON.parse(readFileSync(f, "utf8")); }
      else {
        if (depense + PRIX.visionParCarrousel > plafond) { console.log("  plafond atteint : lecture arrêtée"); file.length = 0; return; }
        try {
          const r = await lireParVision(p, join(dossier, "images"), { cle, modele: veille.modele_vision });
          if (r) {
            depense += r.coutUsd ?? PRIX.visionParCarrousel;
            p.lecture = { modele: r.modele, coutUsd: r.coutUsd, ...r.valeur };
            mkdirSync(join(dossier, "vision"), { recursive: true });
            writeFileSync(f, JSON.stringify(p.lecture, null, 1));
            if (++lus % 25 === 0) console.log(`  vision : ${lus} lus (cumul ${depense.toFixed(3)} $)`);
          }
        } catch (e) { console.log(`  vision en échec ${p.id} : ${e.message.slice(0, 120)}`); }
      }
      p.texteCouverture = p.lecture?.slides?.[0]?.texte ?? null;
    }
  }));
  for (const r of exemplesRecopies(CONSIGNE_VISION, posts.map((p) => p.lecture?.note_da)))
    console.log(`  attention : « ${r.exemple} » recopié dans ${Math.round(100 * r.part)} % des lectures (consigne à revoir)`);
  const top = [...posts].filter((p) => p.rapport != null && p.metriques.commentaires > 0).sort((a, b) => b.rapport - a.rapport).slice(0, veille.commentaires.posts);
  const estC = top.length * veille.commentaires.par_post * PRIX.commentaire + PRIX.run;
  if (top.length && depense + estC <= plafond) {
    const run = await lancerRun({ token: g.courante().token, gestionnaire: g, actor: "scrapeforge~tiktok-comments-extractor", garder: () => true, maxItems: top.length * veille.commentaires.par_post,
      plafondUsd: Math.max(0.05, estC * 1.6), entree: { postURLs: top.map((p) => p.lien), commentsPerPost: veille.commentaires.par_post, maxRepliesPerComment: 0 } });
    depense += (await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId)) ?? estC;
    writeFileSync(join(dossier, "commentaires.json"), JSON.stringify(run.items, null, 1));
  }
  writeFileSync(join(dossier, "posts.json"), JSON.stringify(posts, null, 1));
  console.log(`Rejeu fini : ${posts.length} posts, ${posts.filter((p) => p.gagnant).length} gagnants, ${depense.toFixed(3)} $ → ${dossier}`);
  return { posts, depense, dossier };
}

if (process.argv[1]?.endsWith("carrousels.mjs")) {
  const args = process.argv.slice(2);
  if (args[0] !== "rejeu") { console.error("usage : node sources/carrousels.mjs rejeu [--dry-run] [--plafond <usd>] [--compte kairn]"); process.exit(1); }
  const i = args.indexOf("--compte");
  const k = args.indexOf("--plafond");
  rejouer({ compte: i < 0 ? "kairn" : args[i + 1], dryRun: args.includes("--dry-run"), plafondUsd: k < 0 ? null : Number(args[k + 1]) }).catch((e) => { console.error(e.message); process.exit(1); });
}
