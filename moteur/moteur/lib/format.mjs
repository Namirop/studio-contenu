// moteur/lib/format.mjs
// Pipeline des projets « format » (fiche projets/lapiedetective/fiche.md), jusqu'à l'ARRÊT 1 (§5) :
//   1. sonde      : 1 contenu par compte → nombre total de vidéos (règle des 40), bio, avatar ;
//   2. collecte   : les 30 plus récents (ou tout l'historique), vidéos téléchargées DANS le même run ;
//   3. premieres  : métadonnées seules des N premières vidéos des comptes à historique long ;
//   4. niveau1    : transcription + Luna sur quelques images → format / personnage / style + signaux ;
//   5. regles     : période gardée (changement de format), version_da (Luna par compte), trop_peu ;
//   6. grille     : passe 1 Sonnet 5.5 sur ~80 contenus (réussites et flops mélangés) ;
//   7. arret1     : rapport court. STOP.
// Chaque étape est idempotente (fichier par compte / par contenu, cache) : une reprise ne repaie rien.
// Plafonds durs par famille (budget-postes.mjs) ; disjoncteur sur le coût réel des runs Apify.

import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";

import { tiktok, depuisTiktok } from "../../lib/sources/tiktok.mjs";
import { creerGestionnaireCles } from "../../lib/apify-cles.mjs";
import { appelerModele } from "./openrouter.mjs";
import { MODELES } from "./taches.mjs";
import { construireMessages, partImage } from "./entrees.mjs";
import { creerCache } from "./cache.mjs";
import { transcrire } from "./runner.mjs";
import { enrichir } from "./arret-a.mjs";
import { usd } from "./budget.mjs";
import { planCompte, periodeFormat, versionsDa, premierDecollage, demarrageRapide } from "./format-regles.mjs";

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";
const CAP_MIN_CLOCKWORKS = 0.5; // clockworks refuse un plafond de run < 0,50 $ (borne, pas coût réel)
const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const ecrireJson = (f, o) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 1)); };
const jpgs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(d, f)) : []);
const sansSurrogats = (s) => (s ?? "").replace(/[\uD800-\uDFFF]/g, "");

/** Gestionnaire Apify du projet : SEULEMENT ses clés (pas de repli sur APIFY_TOKEN de la veille Kairn). */
export function gestionnaireProjet(config, env = process.env) {
  const cles = config.apify.ordreCles.map((nom) => ({ nom, token: env[nom]?.trim() || null })).filter((c) => c.token);
  if (!cles.length) throw new Error(`aucune clé Apify du projet (${config.apify.ordreCles.join(", ")}) dans ../commun/.env : arrêt avant toute dépense.`);
  return creerGestionnaireCles(cles);
}

const chemins = (dataDir) => ({
  sonde: (c) => join(dataDir, "comptes", `${c}.json`),
  pilote: (c) => join(dataDir, "pilote", `${c}.json`),
  premieres: (c) => join(dataDir, "premieres", `${c}.json`),
  etat: (c) => join(dataDir, "etat", `${c}.json`),
  n1: (id) => join(dataDir, "sorties", "niveau1", `${id}.json`),
  video: (id) => join(dataDir, "videos", `${id}.mp4`),
});

// ---------------------------------------------------------------------------------------------
// Estimation par poste (dry-run)
// ---------------------------------------------------------------------------------------------

// Projection des étapes APRÈS l'Arrêt 1 (indicatif, coûts unitaires mesurés sur Kairn) : le dry-run
// donne le total attendu du projet, l'exécution s'arrête à l'Arrêt 1.
const PROJECTION = {
  passe2ParContenu: 0.003, // gemini-flash, classement 6 axes + traits
  sousTitresParContenu: 0.0008, // niveau 2, 3 images (qwen-vl)
  niveau3ParContraste: 0.01, // qwen-omni, vidéo native
  t4ParContraste: 0.003, // gemini-flash, commentaires + sujets demandés
  ficheIdentiteParCompte: 0.05, // Sonnet 5.5, 6 images + bio + transcription
  monetisationParContenu: 0.0005, // Luna sur légende + transcription
};

/**
 * Estimation par poste. `sondes` = map compte → { total } quand la sonde est faite (sinon hypothèse :
 * `contenusParCompte` contenus, historique long). Rend { postes: [{ etape, famille, usd, detail }],
 * totaux, projection }.
 */
export function estimer({ config, prix, sondes = {}, faits = {} }) {
  const { contenusParCompte, seuilHistoriqueComplet, premieresVideos } = config.collecte;
  const e = config.estimations;
  const p = prix.clockworks;
  let nContenus = 0, nLongs = 0, nComplets = 0, inconnus = 0;
  for (const compte of config.comptes) {
    const total = sondes[compte]?.total;
    if (total == null) inconnus++;
    const plan = planCompte({ total, contenusParCompte, seuil: seuilHistoriqueComplet });
    nContenus += plan.nombre;
    plan.historiqueComplet ? nComplets++ : nLongs++;
  }
  const nComptes = config.comptes.length;
  const reste = (etape, montant) => (faits[etape] ? 0 : montant);
  const postes = [
    { etape: "sonde", famille: "apify", usd: reste("sonde", nComptes * (p.parRun + p.parVideo)), detail: `${nComptes} runs × 1 contenu` },
    { etape: "collecte", famille: "apify", usd: reste("collecte", nComptes * p.parRun + nContenus * (p.parVideo + prix.telechargement)), detail: `~${nContenus} contenus, métadonnées + téléchargement dans le même run` },
    { etape: "premieres", famille: "apify", usd: reste("premieres", premieresVideos ? nLongs * (p.parRun + premieresVideos * p.parVideo) : 0), detail: `${nLongs} comptes longs × ${premieresVideos} premières vidéos (métadonnées seules)` },
    { etape: "transcription", famille: "openrouter", usd: reste("niveau1", nContenus * e.dureeMoyenneS * e.transcriptionParSeconde), detail: `whisper, ~${e.dureeMoyenneS} s/vidéo` },
    { etape: "niveau1", famille: "openrouter", usd: reste("niveau1", nContenus * e.niveau1ParContenu), detail: `Luna, ${config.format.imagesNiveau1} images + transcription` },
    { etape: "version_da", famille: "openrouter", usd: reste("regles", nComptes * e.daParCompte), detail: "planche contact, un appel par compte (format.daModele)" },
    { etape: "grille passe 1", famille: "openrouter", usd: reste("grille", e.grille), detail: `Sonnet 5.5, ~${config.grille.cible} contenus` },
  ];
  const nContrastes = nComptes * 2 * Math.ceil(config.pilote.contrastesPct * contenusParCompte);
  const projection = [
    { etape: "niveau 2 sous-titres", famille: "openrouter", usd: nContenus * PROJECTION.sousTitresParContenu },
    { etape: "passe 2", famille: "openrouter", usd: nContenus * PROJECTION.passe2ParContenu },
    { etape: "niveau 3 (contrastés)", famille: "openrouter", usd: nContrastes * PROJECTION.niveau3ParContraste },
    { etape: "commentaires (contrastés)", famille: "apify", usd: nContrastes * 30 * prix.commentaire },
    { etape: "classement commentaires", famille: "openrouter", usd: nContrastes * PROJECTION.t4ParContraste },
    { etape: "fiches d'identité", famille: "openrouter", usd: nComptes * PROJECTION.ficheIdentiteParCompte },
    { etape: "monétisation", famille: "openrouter", usd: nContenus * PROJECTION.monetisationParContenu },
  ];
  const somme = (l, fam) => l.filter((x) => !fam || x.famille === fam).reduce((s, x) => s + x.usd, 0);
  return {
    nContenus, nLongs, nComplets, inconnus, nContrastes, postes, projection,
    arret1: { apify: somme(postes, "apify"), openrouter: somme(postes, "openrouter"), total: somme(postes) },
    projet: { apify: somme(postes, "apify") + somme(projection, "apify"), openrouter: somme(postes, "openrouter") + somme(projection, "openrouter"), total: somme(postes) + somme(projection) },
  };
}

// ---------------------------------------------------------------------------------------------
// 1. Sonde : un contenu par compte (nombre total de vidéos, bio, avatar)
// ---------------------------------------------------------------------------------------------

export async function sonder({ dataDir, config, gestionnaire, budget, prix, aujourdhui }) {
  const C = chemins(dataDir);
  const journal = [];
  for (const compte of config.comptes) {
    if (existsSync(C.sonde(compte))) { journal.push({ compte, statut: "deja" }); continue; }
    const est = prix.clockworks.parRun + prix.clockworks.parVideo;
    if (!budget.peutPoste("apify", CAP_MIN_CLOCKWORKS)) { journal.push({ compte, statut: "budget" }); break; }
    try {
      const res = await tiktok.collecterProfil({ compte, pays: config.niche.pays, nombre: 1, gestionnaire, plafondUsd: CAP_MIN_CLOCKWORKS, aujourdhui, avecEpinglees: false });
      const cout = res.coutReel > 0 ? res.coutReel : est;
      budget.ajouter("apify", cout);
      gestionnaire.ajouterDepense(res.cle, cout);
      const auteur = res.bruts[0]?.authorMeta ?? null;
      ecrireJson(C.sonde(compte), { compte, sondeLe: aujourdhui.toISOString(), total: auteur?.video ?? null, auteur, runId: res.runId, cle: res.cle, cout });
      journal.push({ compte, statut: auteur ? "ok" : "vide", total: auteur?.video ?? null, cout });
    } catch (e) {
      journal.push({ compte, statut: "echec", detail: e.message.slice(0, 160) });
    }
  }
  return journal;
}

export function chargerSondes(dataDir, config) {
  const C = chemins(dataDir);
  return Object.fromEntries(config.comptes.filter((c) => existsSync(C.sonde(c))).map((c) => [c, lireJson(C.sonde(c))]));
}

// ---------------------------------------------------------------------------------------------
// 2. Collecte : contenus + vidéos téléchargées dans le même run
// ---------------------------------------------------------------------------------------------

/** Téléchargement ATOMIQUE (.part puis renommage) : une coupure ne laisse jamais un fichier partiel pris pour bon. */
async function telechargerFichier(url, chemin, token) {
  const r = await fetch(url, { headers: token && String(url).includes("api.apify.com") ? { Authorization: `Bearer ${token}` } : {} });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  mkdirSync(join(chemin, ".."), { recursive: true });
  const part = `${chemin}.part`;
  await pipeline(Readable.fromWeb(r.body), createWriteStream(part));
  renameSync(part, chemin);
}

/** La vidéo se lit-elle jusqu'au bout (durée lisible par ffprobe) ? Local, gratuit. */
function videoLisible(chemin) {
  try {
    const d = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", chemin], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return Number.parseFloat(d) > 0;
  } catch {
    return false;
  }
}

/** Pool de `n` tâches asynchrones en parallèle. */
async function enPool(items, n, f) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await f(items[i++]); }));
}

/** Contenus au format commun + dateMs/isPinned, à partir des bruts d'un run. */
const versContenus = (bruts, pays, aujourdhui) => bruts.map((i) => {
  const c = depuisTiktok(i, pays, aujourdhui);
  c.dateMs = Date.parse(i.createTimeISO ?? "") || (i.createTime ?? 0) * 1000;
  c.isPinned = Boolean(i.isPinned ?? i.pinned);
  return c;
});

export async function collecter({ dataDir, config, gestionnaire, budget, disjoncteur, prix, aujourdhui }) {
  const C = chemins(dataDir);
  const sondes = chargerSondes(dataDir, config);
  const journal = [];
  for (const compte of config.comptes) {
    const s = sondes[compte];
    if (!s) { journal.push({ compte, statut: "sans-sonde" }); continue; }
    if (!s.total) { journal.push({ compte, statut: "compte-vide-ou-prive" }); continue; }
    let dossier = existsSync(C.pilote(compte)) ? lireJson(C.pilote(compte)) : null;
    if (!dossier) {
      const plan = planCompte({ total: s.total, contenusParCompte: config.collecte.contenusParCompte, seuil: config.collecte.seuilHistoriqueComplet });
      const est = prix.clockworks.parRun + plan.nombre * (prix.clockworks.parVideo + prix.telechargement);
      const plafondRun = Math.max(CAP_MIN_CLOCKWORKS, est * 1.5);
      if (!budget.peutPoste("apify", plafondRun)) { journal.push({ compte, statut: "budget", estime: est }); break; }
      let res;
      try {
        // Historique complet : tout, épinglés compris (trajectoire) ; sinon les plus récents hors épinglés.
        res = await tiktok.collecterProfil({ compte, pays: config.niche.pays, nombre: plan.nombre, gestionnaire, plafondUsd: plafondRun, aujourdhui, avecEpinglees: plan.historiqueComplet, telecharger: true });
      } catch (e) {
        journal.push({ compte, statut: "echec", detail: e.message.slice(0, 160) });
        continue;
      }
      const cout = res.coutReel > 0 ? res.coutReel : est;
      budget.ajouter("apify", cout);
      gestionnaire.ajouterDepense(res.cle, cout);
      let contenus = versContenus(res.bruts, config.niche.pays, aujourdhui);
      if (!plan.historiqueComplet) contenus = contenus.filter((c) => !c.isPinned).sort((a, b) => b.dateMs - a.dateMs).slice(0, config.collecte.contenusParCompte);
      dossier = { compte, collecteLe: aujourdhui.toISOString(), runId: res.runId, cle: res.cle, historiqueComplet: plan.historiqueComplet, total: s.total, coutApify: cout, contenus, bruts: res.bruts, medias: null };
      ecrireJson(C.pilote(compte), dossier); // sauvé AVANT les téléchargements : rien de payé n'est perdu
      disjoncteur.verifierCout(`collecte:${compte}`, est, cout);
    }
    if (!dossier.medias) {
      const token = gestionnaire.cles.find((k) => k.nom === dossier.cle)?.token ?? gestionnaire.courante()?.token;
      const parId = new Map(dossier.bruts.map((b) => [String(b.id), b]));
      const medias = { ok: 0, deja: 0, sansUrl: 0, echec: 0 };
      await enPool(dossier.contenus.filter((x) => x.format === "video"), 4, async (c) => {
        // Reprise : un fichier présent mais illisible (coupure en plein téléchargement) est refait.
        if (existsSync(C.video(c.id))) {
          if (videoLisible(C.video(c.id))) { medias.deja++; return; }
          rmSync(C.video(c.id), { force: true });
        }
        const url = parId.get(c.id)?.mediaUrls?.[0];
        if (!url) { medias.sansUrl++; return; }
        try { await telechargerFichier(url, C.video(c.id), token); medias.ok++; } catch { medias.echec++; }
      });
      dossier.medias = medias;
      ecrireJson(C.pilote(compte), dossier);
    }
    journal.push({ compte, statut: "ok", historiqueComplet: dossier.historiqueComplet, contenus: dossier.contenus.length, videos: dossier.contenus.filter((c) => c.format === "video").length, medias: dossier.medias, cout: dossier.coutApify });
  }
  return journal;
}

// ---------------------------------------------------------------------------------------------
// 3. Premières vidéos (métadonnées seules) des comptes à historique long
// ---------------------------------------------------------------------------------------------

export async function premieres({ dataDir, config, gestionnaire, budget, prix, aujourdhui }) {
  const C = chemins(dataDir);
  const n = config.collecte.premieresVideos;
  const journal = [];
  if (!n) return journal;
  for (const compte of config.comptes) {
    if (!existsSync(C.pilote(compte))) continue;
    const d = lireJson(C.pilote(compte));
    if (d.historiqueComplet) continue;
    if (existsSync(C.premieres(compte))) { journal.push({ compte, statut: "deja" }); continue; }
    if (!budget.peutPoste("apify", CAP_MIN_CLOCKWORKS)) { journal.push({ compte, statut: "budget" }); break; }
    try {
      const res = await tiktok.collecterProfil({ compte, pays: config.niche.pays, nombre: n, gestionnaire, plafondUsd: CAP_MIN_CLOCKWORKS, aujourdhui, avecEpinglees: false, tri: "oldest" });
      const cout = res.coutReel > 0 ? res.coutReel : prix.clockworks.parRun + n * prix.clockworks.parVideo;
      budget.ajouter("apify", cout);
      gestionnaire.ajouterDepense(res.cle, cout);
      const contenus = versContenus(res.bruts, config.niche.pays, aujourdhui).sort((a, b) => a.dateMs - b.dateMs);
      // Garde-fou : le tri « oldest » doit rendre des vidéos PLUS ANCIENNES que la collecte récente.
      const plusAncienRecent = Math.min(...d.contenus.map((c) => c.dateMs));
      const triRespecte = contenus.length > 0 && contenus.every((c) => c.dateMs < plusAncienRecent);
      ecrireJson(C.premieres(compte), { compte, collecteLe: aujourdhui.toISOString(), runId: res.runId, triRespecte, cout, contenus, bruts: res.bruts });
      journal.push({ compte, statut: triRespecte ? "ok" : "tri-non-respecte", contenus: contenus.length, cout });
    } catch (e) {
      journal.push({ compte, statut: "echec", detail: e.message.slice(0, 160) });
    }
  }
  return journal;
}

// ---------------------------------------------------------------------------------------------
// 4. Niveau 1 : conformité au format (§4) + signaux pour la grille
// ---------------------------------------------------------------------------------------------

export const schemaNiveau1Format = z.object({
  format: z.enum(["conforme", "variante", "hors_format"]),
  ecart: z.string(),
  personnage: z.string(),
  style: z.string(),
  premiers_mots: z.string(),
  hook_visuel: z.string(),
  sujet: z.string(),
  angle: z.string(),
  structure: z.array(z.string()),
  fin: z.string(),
  confiance: z.number().min(0).max(1),
});

export function promptNiveau1Format(niche) {
  return (
    `Tu analyses une vidéo TikTok. Le format étudié : ${niche.description}.\n\n` +
    `Tu reçois : la légende, la transcription horodatée, des mesures (durée, changements d'image par seconde, ` +
    `détectés par ffmpeg) et quelques images tirées de la vidéo, la première en tête. Renseigne :\n` +
    `- format : "conforme" (images fixes successives + voix off), "variante" (même logique avec un écart léger : ` +
    `pas de personnage principal, montage plus dynamique, quelques plans animés…), "hors_format" (face caméra, ` +
    `vraie vidéo filmée, montage sans voix…) ;\n` +
    `- ecart : si variante ou hors_format, ce qui s'écarte du format en quelques mots ; sinon "" ;\n` +
    `- personnage : description courte du personnage principal récurrent (ex. « hibou en costume ») ou "aucun" ;\n` +
    `- style : étiquette courte du style d'image (ex. « cartoon trait propre, fond uni », « néon sur fond noir ») ;\n` +
    `- premiers_mots : la première phrase prononcée, verbatim depuis la transcription ("" si aucune) ;\n` +
    `- hook_visuel : ce que montre la première image, en une phrase courte ;\n` +
    `- sujet : de quoi parle la vidéo, en quelques mots ;\n` +
    `- angle : révélation, mise en garde, explication, récit, classement… en un ou deux mots ;\n` +
    `- structure : la structure narrative en étapes courtes (ex. ["problème", "révélation", "astuce"]) ;\n` +
    `- fin : comment la vidéo se termine (chute, conseil, question au spectateur, appel à suivre…), une phrase ;\n` +
    `- confiance : 0 à 1 sur le jugement de format.\n${RENDU}`
  );
}

/** Images d'entrée : la première image du hook, puis des plans répartis sur toute la vidéo. */
export function imagesNiveau1(dataDir, id, n) {
  const premiere = join(dataDir, "extraction", id, "hook", "frame_0001.jpg");
  const plans = jpgs(join(dataDir, "extraction", id, "plans"));
  const choisis = [];
  if (existsSync(premiere)) choisis.push(premiere);
  const k = n - choisis.length;
  for (let i = 0; i < k && plans.length; i++) {
    const p = plans[Math.min(plans.length - 1, Math.round(((i + 1) * plans.length) / (k + 1)))];
    if (!choisis.includes(p)) choisis.push(p);
  }
  return choisis;
}

const transcriptionTexte = (segs) => (segs ?? []).map((s) => `[${Math.round(s.start ?? 0)}s] ${s.text}`).join("\n") || "(aucune parole transcrite)";

export async function niveau1({ dataDir, config, cles, budget, racineVideo }) {
  const C = chemins(dataDir);
  const cache = creerCache(dataDir);
  const prompt = promptNiveau1Format(config.niche);
  const e = config.estimations;
  const journal = [];
  const taches = [];
  for (const compte of config.comptes) {
    if (!existsSync(C.pilote(compte))) continue;
    for (const contenu of lireJson(C.pilote(compte)).contenus) taches.push({ compte, contenu });
  }
  let arret = false;
  const traiter = async ({ compte, contenu }) => {
    if (arret || existsSync(C.n1(contenu.id))) return;
    // Carrousel : pas de voix off → hors format par construction, sans appel modèle.
    if (contenu.format === "carrousel") {
      ecrireJson(C.n1(contenu.id), { id: contenu.id, compte, valeur: { format: "hors_format", ecart: "carrousel (pas de voix off)", personnage: "aucun", style: "", premiers_mots: "", hook_visuel: "", sujet: "", angle: "", structure: [], fin: "", confiance: 1 }, coutUsd: 0, sansModele: true });
      journal.push({ compte, id: contenu.id, statut: "carrousel" });
      return;
    }
    const dejaTranscrit = existsSync(join(dataDir, "analyse", `${contenu.id}.json`));
    if (!dejaTranscrit && !existsSync(C.video(contenu.id))) { journal.push({ compte, id: contenu.id, statut: "video-manquante" }); return; }
    const estTrans = (contenu.metriques?.duree ?? e.dureeMoyenneS) * e.transcriptionParSeconde;
    if (!budget.peutPoste("modeles", estTrans + e.niveau1ParContenu * 3)) { arret = true; journal.push({ compte, id: contenu.id, statut: "budget" }); return; }
    let analyse;
    try {
      analyse = await transcrire(dataDir, contenu, racineVideo);
      if (!dejaTranscrit && analyse?.duree_s) budget.ajouter("groq", analyse.duree_s * (analyse.backend === "openrouter" ? e.transcriptionParSeconde : 0.111 / 3600));
    } catch (err) {
      journal.push({ compte, id: contenu.id, statut: "transcription-echec", detail: err.message.slice(0, 120) });
      return;
    }
    const m = analyse.mesures ?? {};
    const texte = sansSurrogats(
      `Légende : ${(contenu.texte || "(aucune)").slice(0, 600)}\n` +
      `Mesures : durée ${analyse.duree_s ?? "?"} s ; changements d'image ${m.coupes ?? "?"} (${m.coupes_par_s ?? "?"} par seconde) ; ` +
      `audio ${m.a_audio === false ? "absent" : "présent"}.\n` +
      `Transcription horodatée :\n${transcriptionTexte(analyse.transcription).slice(0, 3500)}`,
    );
    const medias = imagesNiveau1(dataDir, contenu.id, config.format.imagesNiveau1).map((chemin) => ({ type: "image", chemin }));
    const cleCache = { contenu: contenu.id, modele: "luna", mode: "format-niveau1", versionPrompt: "1" };
    try {
      let valeur = cache.lire(cleCache);
      let cout = 0;
      if (!valeur) {
        const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.LUNA.modele, messages: construireMessages(prompt, texte, medias), schema: schemaNiveau1Format, schemaNom: "niveau1_format", maxSortie: 900, retryFormat: 2 });
        valeur = r.valeur;
        cout = r.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cleCache, valeur, cout);
      }
      ecrireJson(C.n1(contenu.id), { id: contenu.id, compte, valeur, coutUsd: cout, images: medias.length });
      journal.push({ compte, id: contenu.id, statut: "ok", format: valeur.format });
    } catch (err) {
      budget.ajouter("modeles", err.coutUsd ?? 0);
      journal.push({ compte, id: contenu.id, statut: "echec", detail: (err.message ?? "").slice(0, 120) });
    }
  };
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(config.pilote.niveau1Concurrence, taches.length) }, async () => {
    while (i < taches.length && !arret) await traiter(taches[i++]);
  }));
  return journal;
}

export function chargerNiveau1Format(dataDir) {
  const dir = join(dataDir, "sorties", "niveau1");
  const m = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) { const o = lireJson(join(dir, f)); m[o.id] = o.valeur; }
  return m;
}

// ---------------------------------------------------------------------------------------------
// 5. Règles par compte : période gardée, version_da, trop_peu
// ---------------------------------------------------------------------------------------------

const schemaDa = z.object({
  versions: z.array(z.object({ de: z.number().int(), a: z.number().int(), personnage: z.string(), style: z.string() })),
  detail: z.string(),
});

// version_da sur IMAGES (décision Romain, Arrêt 1). Essais : étiquettes texte du niveau 1 regroupées par
// Luna → sur-découpage (le rôle du personnage change à chaque épisode) ; qwen-vl image par image → groupes
// incohérents (une étiquette par image chez cacestle, « aucun changement » avec 5 groupes). Retenu : UNE
// planche contact par compte (une image par vidéo, ordre chronologique) et un modèle qui rend les POINTS
// DE RUPTURE (segments). Référence vérifiée à la main le 04/10 sur 5 comptes (cacestle 1, zentech2d 1,
// monsieur_pourquoi rupture à 8, 1min2droit à 13, poorclean à 8) : gemini-flash instable (monsieur_pourquoi
// trouvé puis manqué) ; Sonnet 5.5 juste sur les 5 une fois précisé que l'apparition durable d'une mascotte
// est un changement. Modèle : `format.daModele`.
const COLONNES_PLANCHE = 10;
function promptDa(n) {
  return (
    `Cette planche contact montre ${n} tuiles : UNE image par vidéo d'un même compte TikTok (images générées par IA), ` +
    `dans l'ordre CHRONOLOGIQUE, de gauche à droite puis de haut en bas, ${COLONNES_PLANCHE} tuiles par ligne ; l'index ` +
    `d'une tuile = ligne × ${COLONNES_PLANCHE} + colonne (de 0 à ${n - 1}). Découpe la suite en VERSIONS de direction ` +
    `artistique : une nouvelle version commence seulement quand le personnage récurrent OU le style graphique (trait, ` +
    `palette, type de fond) change nettement ET durablement (au moins 3 vidéos). L'APPARITION ou la DISPARITION durable ` +
    `d'un personnage récurrent (ex. une mascotte qui arrive et reste) EST un changement. Ne compte PAS comme un changement : le ` +
    `sujet, le décor, le rôle ou l'accessoire du personnage, une vidéo isolée différente. La plupart des comptes n'ont ` +
    `qu'UNE version. Rends versions = segments consécutifs couvrant 0 à ${n - 1} ({de, a, personnage, style}) et ` +
    `detail = une phrase.\n${RENDU}`
  );
}

/** Segments [{de, a}] → une étiquette de version par index (0..n-1). Un index non couvert garde la précédente. Pur. */
export function segmentsVersGroupes(versions, n) {
  const tries = [...versions].sort((x, y) => x.de - y.de);
  const out = [];
  let courant = "A";
  for (let i = 0; i < n; i++) {
    const k = tries.findIndex((v) => i >= v.de && i <= v.a);
    if (k >= 0) courant = String.fromCharCode(65 + Math.min(k, 25));
    out.push(courant);
  }
  return out;
}

/**
 * Image représentative d'une vidéo pour la DA : parmi les plans du CŒUR de la vidéo (20 %–80 % : hors
 * carton-titre d'ouverture et carton de fin, souvent une promo), celui au JPEG le plus lourd (le plus de
 * détail : écarte les cartons de texte et les fonds vides). Sinon la première image du hook.
 */
export function imageDa(dataDir, id) {
  const tous = jpgs(join(dataDir, "extraction", id, "plans"));
  const coeur = tous.slice(Math.floor(tous.length * 0.2), Math.max(Math.floor(tous.length * 0.2) + 1, Math.ceil(tous.length * 0.8)));
  if (coeur.length) return coeur.reduce((a, b) => (statSync(b).size > statSync(a).size ? b : a));
  const hook = join(dataDir, "extraction", id, "hook", "frame_0001.jpg");
  return existsSync(hook) ? hook : null;
}

/**
 * Trajectoire (§7.4) : historique complet → toutes ses vidéos ; sinon les premières vidéos collectées
 * (métadonnées seules, si le tri « oldest » a été respecté). Première vidéo qui décolle (×3 sur ses voisines) et
 * démarrage rapide (une des 10 premières vidéos a fait au moins la médiane actuelle du compte).
 */
function trajectoireCompte(C, compte, d, config) {
  const p = existsSync(C.premieres(compte)) ? lireJson(C.premieres(compte)) : null;
  const source = d.historiqueComplet ? "historique_complet" : p?.triRespecte ? "premieres_videos" : null;
  if (!source) return { source: null };
  const suite = [...(d.historiqueComplet ? d.contenus : p.contenus)].sort((a, b) => a.dateMs - b.dateMs);
  const f = config.format;
  const dec = premierDecollage(suite.map((c) => c.metriques?.vues ?? 0), { ratio: f.decollageRatio, voisins: f.decollageVoisins, rangRapide: f.demarrageRapideRang });
  const c = dec ? suite[dec.index] : null;
  // Démarrage rapide (règle durcie, 04/10) : une des 10 premières vidéos ≥ médiane actuelle (30 dernières).
  const recentes = [...d.contenus].sort((a, b) => b.dateMs - a.dateMs).slice(0, config.collecte.contenusParCompte).map((x) => x.metriques?.vues ?? 0);
  const dr = demarrageRapide(suite.map((x) => ({ id: x.id, vues: x.metriques?.vues ?? 0 })), recentes, { n: f.demarrageRapidePremieres ?? 10 });
  const cr = dr.signale ? suite.find((x) => x.id === dr.id) : null;
  return {
    source, n: suite.length,
    vues: suite.map((x) => ({ id: x.id, date: x.debut, vues: x.metriques?.vues ?? 0 })),
    decollage: dec ? { rang: dec.index + 1, id: c.id, date: c.debut, vues: c.metriques?.vues ?? 0, rapport: Number(dec.rapport.toFixed(1)), lien: c.lien } : null,
    demarrageRapide: dr.signale,
    demarrage: { ...dr, date: cr?.debut ?? null, lien: cr?.lien ?? null },
  };
}

export async function regles({ dataDir, config, cles, budget, racineVideo }) {
  const C = chemins(dataDir);
  const n1 = chargerNiveau1Format(dataDir);
  const cache = creerCache(dataDir);
  const journal = [];
  for (const compte of config.comptes) {
    if (!existsSync(C.pilote(compte))) { journal.push({ compte, statut: "non-collecte" }); continue; }
    const d = lireJson(C.pilote(compte));
    const chrono = [...d.contenus].sort((a, b) => a.dateMs - b.dateMs);
    const juges = chrono.filter((c) => n1[c.id]);
    const sequence = juges.map((c) => ({ id: c.id, format: n1[c.id].format }));
    const periode = periodeFormat(sequence, { blocMin: config.format.blocMin, seuilTropPeu: config.format.seuilTropPeu });
    const garde = new Set(periode.garde);
    const auFormat = juges.filter((c) => garde.has(c.id) && ["conforme", "variante"].includes(n1[c.id].format));
    // version_da : planche contact (une image par vidéo) → segments par `format.daModele` (un appel par compte,
    // en cache), puis règle de persistance. Une vidéo sans image garde la version de la précédente.
    let da = { versions: {}, changements: [], detail: "", source: "planche" };
    const avecImage = auFormat.map((c) => ({ c, image: imageDa(dataDir, c.id) })).filter((x) => x.image);
    if (avecImage.length >= 2) {
      // L'empreinte du cache ne lit que contenu/modele/mode/versionPrompt : l'identifiant unique va dans `contenu`.
      const cleCache = { contenu: `da-planche:${compte}:${avecImage.map((x) => x.c.id).join(",")}`, modele: config.format.daModele, mode: "version-da-planche", versionPrompt: "2" };
      let v = cache.lire(cleCache);
      if (!v) {
        if (!budget.peutPoste("modeles", config.estimations.daParCompte * 3)) { journal.push({ compte, statut: "budget" }); break; }
        const planche = join(dataDir, "etat", `da-${compte}.jpg`);
        mkdirSync(join(dataDir, "etat"), { recursive: true });
        execFileSync("python", [join(racineVideo, "video", "planche.py"), "images", planche, ...avecImage.map((x) => x.image), "--colonnes", String(COLONNES_PLANCHE), "--largeur", "120", "--hauteur", "213"], { stdio: ["ignore", "ignore", "pipe"] });
        const r = await appelerModele({
          // Sonnet 5.5 (comme gemini) exige le reasoning sur OpenRouter.
          cle: cles.openrouter, modele: config.format.daModele, flex: /gemini/.test(config.format.daModele), reasoning: true,
          messages: [{ role: "system", content: promptDa(avecImage.length) }, { role: "user", content: [{ type: "text", text: `Compte ${compte}, ${avecImage.length} vidéos.` }, partImage(planche)] }],
          schema: schemaDa, schemaNom: "versions_da", maxSortie: 6000, retryFormat: 1,
        });
        v = r.valeur;
        budget.ajouter("modeles", r.coutUsd ?? 0);
        cache.ecrire(cleCache, v, r.coutUsd ?? 0);
      }
      const parImage = segmentsVersGroupes(v.versions, avecImage.length);
      const indexImage = new Map(avecImage.map((x, i) => [x.c.id, i]));
      let dernier = "A";
      const groupes = auFormat.map((c) => { const i = indexImage.get(c.id); const g = i == null ? dernier : parImage[i]; dernier = g; return g; });
      const res = versionsDa(groupes, { persistanceMin: config.format.daPersistanceMin });
      const segmentDe = (i) => v.versions.find((x) => i >= x.de && i <= x.a) ?? {};
      const desc = (c) => { const sg = segmentDe(indexImage.get(c.id) ?? -1); return sg.personnage ? `${sg.personnage} / ${sg.style}` : `${n1[c.id].personnage} / ${n1[c.id].style}`; };
      da = {
        versions: Object.fromEntries(auFormat.map((c, i) => [c.id, res.versions[i]])),
        changements: res.changements.map((ch) => ({ ...ch, id: auFormat[ch.index].id, date: auFormat[ch.index].debut, avant: desc(auFormat[ch.index - 1]), apres: desc(auFormat[ch.index]) })),
        segments: v.versions, detail: v.detail, source: "planche",
      };
    }
    const compter = (f) => juges.filter((c) => n1[c.id].format === f).length;
    const nC = auFormat.filter((c) => n1[c.id].format === "conforme").length;
    const nV = auFormat.length - nC;
    const etat = {
      compte, historiqueComplet: d.historiqueComplet, total: d.total, nCollectes: d.contenus.length,
      nVideos: d.contenus.filter((c) => c.format === "video").length, nJuges: juges.length,
      formats: { conforme: compter("conforme"), variante: compter("variante"), hors_format: compter("hors_format") },
      periode, tropPeu: periode.tropPeu, auFormat: auFormat.length, da,
      variantesComparables: nC >= config.format.variantesMin && nV >= config.format.variantesMin,
      // trop_peu → exclu du calcul de lift (passe au rapport sans lift), mais GARDÉ pour les trajectoires.
      exclusLift: periode.tropPeu,
      trajectoire: trajectoireCompte(C, compte, d, config),
    };
    ecrireJson(C.etat(compte), etat);
    journal.push({ compte, statut: "ok", auFormat: auFormat.length, tropPeu: etat.tropPeu, changementFormat: periode.changement, versionsDa: Object.values(da.versions).filter((x, i, a) => a.indexOf(x) === i).length });
  }
  return journal;
}

// ---------------------------------------------------------------------------------------------
// 6. Grille passe 1 (§5)
// ---------------------------------------------------------------------------------------------

export const AXES_FORMAT = {
  sujet: "Sujet (familles)",
  angle: "Angle",
  hook_verbal: "Hook verbal (première phrase de la voix)",
  hook_visuel: "Hook visuel (première image)",
  structure: "Structure narrative",
  fin: "Fin",
};
export const TRAITS_FORMAT = [
  "question dans le hook", "chiffre ou prix dans le hook", "adresse en « tu »",
  "objet du quotidien nommé dans les 3 premières secondes", "argent en jeu", "personnage présent dès la première image",
];

const categorie = z.object({ nom: z.string(), definition: z.string(), exemples: z.array(z.object({ id: z.string() })), nb: z.number().int() });
export const schemaGrilleFormat = (axes = Object.keys(AXES_FORMAT)) => z.object(Object.fromEntries(axes.map((a) => [a, z.array(categorie)])));
// Six axes en un appel dépassent la sortie de Sonnet (raisonnement + JSON coupés, « length » au 1er
// essai) : la passe 1 se fait en DEUX appels de trois axes, chacun en cache.
export const PARTIES_GRILLE = [["sujet", "angle", "hook_verbal"], ["hook_visuel", "structure", "fin"]];
const DEFS_AXES = {
  sujet: "familles de sujets (ex. prix caché ou arnaque du quotidien, « pourquoi » sur un phénomène banal, scénario psychologique, histoire vraie, droit du quotidien, astuce argent…)",
  angle: "révélation, mise en garde, explication, récit, classement…",
  hook_verbal: "la FORME de la première phrase de la voix, indépendante du sujet",
  hook_visuel: "ce que montre la première image (personnage seul, objet du quotidien, scène choc, texte…)",
  structure: "la structure narrative (problème → révélation → astuce, question → explication, récit chronologique…)",
  fin: "chute, conseil, question au spectateur, appel à suivre…",
};

export function promptGrilleFormat(niche, n, axes = Object.keys(AXES_FORMAT)) {
  return (
    `Tu construis une GRILLE DE CLASSEMENT fermée pour des vidéos TikTok d'un même FORMAT : ${niche.description}. ` +
    `Tu reçois les descriptions courtes d'environ ${n} vidéos de 12 comptes, réussites et flops mélangés.\n\n` +
    `Propose des catégories sur ces ${axes.length} axes SÉPARÉS (et seulement ceux-là) :\n` +
    axes.map((a) => `- ${a} : ${DEFS_AXES[a]} ;\n`).join("") + "\n" +
    `Ne mélange jamais deux axes (le sujet n'est pas le hook). Vise moins de 10 % de vidéos en « autre » par axe. ` +
    `Pour CHAQUE axe : entre 5 et 15 catégories PLUS une catégorie « autre ». Pour chaque catégorie : un nom court, ` +
    `une définition en UNE phrase, exactement 2 exemples (ids tirés de la liste) et nb = nombre de vidéos concernées.\n${RENDU}`
  );
}

/**
 * Échantillon de la passe 1 : ~`cible` vidéos AU FORMAT (conforme/variante, période gardée), réparties
 * entre les comptes ; par compte, moitié meilleurs lifts (réussites) et moitié plus bas (flops), le
 * reste complété par les autres. Rend [{ contenu, compte, perf }].
 */
export function echantillonGrille(dataDir, config) {
  const C = chemins(dataDir);
  const n1 = chargerNiveau1Format(dataDir);
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const parCompte = [];
  for (const compte of config.comptes) {
    if (!existsSync(C.etat(compte)) || !existsSync(C.pilote(compte))) continue;
    const etat = lireJson(C.etat(compte));
    const garde = new Set(etat.periode.garde);
    const contenus = lireJson(C.pilote(compte)).contenus.filter((c) => garde.has(c.id));
    const enrichis = enrichir(contenus, {}, params);
    const parId = new Map(contenus.map((c) => [c.id, c]));
    const eligibles = enrichis.filter((x) => ["conforme", "variante"].includes(n1[x.id]?.format));
    if (eligibles.length) parCompte.push({ compte, eligibles, parId });
  }
  const quota = Math.ceil(config.grille.cible / Math.max(1, parCompte.length));
  const choisis = [];
  for (const { compte, eligibles, parId } of parCompte) {
    const tranches = eligibles.filter((x) => x.lift != null && (x.statut === "reussite" || x.statut === "flop")).sort((a, b) => b.lift - a.lift);
    const haut = tranches.slice(0, Math.ceil(quota / 2));
    const nBas = Math.floor(quota / 2);
    const bas = nBas ? tranches.slice(-nBas).filter((x) => !haut.includes(x)) : [];
    const pris = [...haut, ...bas];
    for (const x of eligibles) if (pris.length < quota && !pris.includes(x)) pris.push(x);
    for (const x of pris.slice(0, quota)) choisis.push({ contenu: parId.get(x.id), compte, perf: x });
  }
  return choisis;
}

function ligneDigest({ contenu, compte, perf }, n1, analyse) {
  const v = n1[contenu.id] ?? {};
  const perfTxt = perf.lift == null ? "perf ?" : `${perf.statut === "reussite" ? "réussite" : perf.statut === "flop" ? "flop" : "en attente"} ×${perf.lift.toFixed(1)}`;
  return sansSurrogats([
    contenu.id, compte, perfTxt, v.format,
    `hook_verbal: ${v.premiers_mots ?? ""}`,
    `hook_visuel: ${v.hook_visuel ?? ""}`,
    `sujet: ${v.sujet ?? ""}`,
    `angle: ${v.angle ?? ""}`,
    `structure: ${(v.structure ?? []).join(" > ")}`,
    `fin: ${v.fin ?? ""}`,
    `début: ${(analyse?.texte_complet ?? "").slice(0, 160)}`,
  ].join(" | ")).slice(0, 640);
}

export async function grille({ dataDir, config, cles, budget }) {
  const n1 = chargerNiveau1Format(dataDir);
  const echantillon = echantillonGrille(dataDir, config);
  const analyses = Object.fromEntries(echantillon.map(({ contenu }) => {
    const f = join(dataDir, "analyse", `${contenu.id}.json`);
    return [contenu.id, existsSync(f) ? lireJson(f) : null];
  }));
  const texte = echantillon.map((e) => ligneDigest(e, n1, analyses[e.contenu.id])).join("\n");
  const sortie = join(dataDir, "sorties", `grille-${config.grille.version}.json`);
  if (existsSync(sortie)) return { ...lireJson(sortie), deja: true };
  const cache = creerCache(dataDir);
  const grilleTotale = {};
  let coutTotal = 0;
  let modele = null;
  for (const axes of PARTIES_GRILLE) {
    const cleCache = { contenu: `grille:${config.grille.version}:${axes.join(",")}:${echantillon.map((e) => e.contenu.id).join(",")}`, modele: config.grille.modele, mode: "grille-format", versionPrompt: "2" };
    let valeur = cache.lire(cleCache);
    if (!valeur) {
      if (!budget.peutPoste("modeles", config.estimations.grille * 2)) throw new Error(`budget OpenRouter insuffisant pour la grille (reste ${usd(budget.resteFamille("openrouter"))}).`);
      try {
        const r = await appelerModele({
          cle: cles.openrouter, modele: config.grille.modele,
          messages: [{ role: "system", content: promptGrilleFormat(config.niche, echantillon.length, axes) }, { role: "user", content: `Vidéos (une par ligne : id | compte | performance | format | signaux) :\n${texte}` }],
          schema: schemaGrilleFormat(axes), schemaNom: "grille_format",
          // Sonnet 5.5 sur OpenRouter exige le reasoning (comme pour la grille Kairn) ; une réponse coupée
          // (« length ») ne se règle pas en réessayant à l'identique : un seul retry de format.
          reasoning: true, maxSortie: 24000, essaisMax: 2, retryFormat: 1,
        });
        valeur = r.valeur;
        modele = r.modele;
        coutTotal += r.coutUsd ?? 0;
        budget.ajouter("modeles", r.coutUsd ?? 0);
        cache.ecrire(cleCache, valeur, r.coutUsd ?? 0);
      } catch (e) {
        budget.ajouter("modeles", e.coutUsd ?? 0); // un échec payé compte dans le budget
        throw e;
      }
    }
    Object.assign(grilleTotale, valeur);
  }
  const r = { valeur: grilleTotale, coutUsd: coutTotal, modele: modele ?? config.grille.modele };
  const parCompte = echantillon.reduce((a, e) => ((a[e.compte] = (a[e.compte] ?? 0) + 1), a), {});
  const res = {
    grille: r.valeur, nContenus: echantillon.length, parCompte,
    reussitesFlops: echantillon.reduce((a, e) => ((a[e.perf.statut] = (a[e.perf.statut] ?? 0) + 1), a), {}),
    lienParId: Object.fromEntries(echantillon.map((e) => [e.contenu.id, e.contenu.lien])),
    traits: TRAITS_FORMAT, coutUsd: r.coutUsd ?? 0, modele: r.modele,
  };
  ecrireJson(sortie, res);
  return res;
}

// ---------------------------------------------------------------------------------------------
// 7. Rapport de l'Arrêt 1
// ---------------------------------------------------------------------------------------------

/** La catégorie « autre » d'un axe : nom EXACTEMENT « autre » (« …d'autres astuces » n'en est pas une). */
export const estAutre = (c) => /^autre$/i.test((c.nom ?? "").trim());

/**
 * Applique des corrections validées (fusion / renommer) à une grille. Pur ; lève si une catégorie
 * citée n'existe pas (une correction ne s'applique jamais en silence à côté). Une fusion additionne
 * les `nb`, garde 2 exemples et prend la place de la première catégorie fusionnée.
 */
export function corrigerGrille(grille, corrections) {
  const g = structuredClone(grille);
  const trouver = (axe, nom) => {
    const c = (g[axe] ?? []).find((x) => x.nom === nom);
    if (!c) throw new Error(`correction impossible : catégorie « ${nom} » absente de l'axe ${axe}`);
    return c;
  };
  for (const op of corrections) {
    if (op.type === "renommer") {
      const c = trouver(op.axe, op.de);
      if (op.vers !== c.nom) c.ancienNom = c.nom;
      c.nom = op.vers;
      if (op.definition) c.definition = op.definition;
    } else if (op.type === "fusion") {
      const src = op.de.map((n) => trouver(op.axe, n));
      const fusion = { nom: op.vers, definition: op.definition, exemples: src.flatMap((c) => c.exemples ?? []).slice(0, 2), nb: src.reduce((s, c) => s + (c.nb ?? 0), 0), fusionDe: op.de };
      const pos = g[op.axe].indexOf(src[0]) - g[op.axe].slice(0, g[op.axe].indexOf(src[0])).filter((c) => src.includes(c)).length;
      g[op.axe] = g[op.axe].filter((c) => !src.includes(c));
      g[op.axe].splice(pos, 0, fusion);
    } else throw new Error(`type de correction inconnu : ${op.type}`);
  }
  return g;
}

export function rendreGrilleMd(res, config, { titre: titreGrille = config.grille.version, statut = "**Arrêt 1 : à valider, renommer, fusionner ou scinder.**" } = {}) {
  const L = [`# Grille « ${config.niche.nom} » — ${titreGrille}`, ""];
  L.push(`Passe 1 par ${config.grille.modele} sur ${res.nContenus} vidéos au format (${Object.entries(res.reussitesFlops).map(([k, v]) => `${k} ${v}`).join(", ")}), réparties sur ${Object.keys(res.parCompte).length} comptes. ${statut}`, "");
  for (const [axe, titre] of Object.entries(AXES_FORMAT)) {
    const cats = res.grille[axe] ?? [];
    const total = cats.reduce((s, c) => s + (c.nb ?? 0), 0) || 1;
    const autre = cats.find(estAutre);
    const pa = autre ? (autre.nb ?? 0) / total : 0;
    L.push(`## ${titre} — ${cats.length} catégories${pa > 0.1 ? ` ⚠️ « autre » ${(pa * 100).toFixed(0)} %` : ""}`, "", "| Catégorie | Définition | n | Exemples |", "|---|---|---|---|");
    for (const c of cats) {
      const ex = (c.exemples ?? []).slice(0, 2).map((e) => (res.lienParId[e.id] ? `[${e.id}](${res.lienParId[e.id]})` : e.id)).join(", ");
      const origine = c.fusionDe ? ` *(fusion : ${c.fusionDe.join(" + ")})*` : c.ancienNom ? ` *(ex « ${c.ancienNom} »)*` : "";
      L.push(`| ${c.nom}${origine} | ${(c.definition ?? "").replace(/\|/g, "\\|")} | ${c.nb ?? 0} | ${ex} |`);
    }
    L.push(`*« autre » : ${autre?.nb ?? 0} / ${total} (${(pa * 100).toFixed(0)} %).*`, "");
  }
  L.push("## Traits (oui / non, fixés par la fiche)", "", ...res.traits.map((t) => `- ${t}`), "");
  return L.join("\n");
}

export function rendreArret1Md({ config, etats, grilleRes, couts, journaux, premieresParCompte = {}, notes = [], grilleValidee = null }) {
  const L = [`# Projet « ${config.niche.nom} » — Arrêt 1 (après la passe 1 de la grille)`, ""];
  L.push("## Contenus par compte", "", "| Compte | Collectés | Vidéos | Conformes | Variantes | Hors format | Période gardée (au format) | Historique complet | DA | Statut |", "|---|---|---|---|---|---|---|---|---|---|");
  for (const compte of config.comptes) {
    const e = etats[compte];
    if (!e) { L.push(`| ${compte} | — | — | — | — | — | — | — | — | non collecté |`); continue; }
    const nDa = new Set(Object.values(e.da.versions)).size;
    const statut = [e.tropPeu ? "**trop_peu**" : "", e.periode.changement ? `changement de format (${e.periode.sens})` : "", e.variantesComparables ? "variantes comparables" : ""].filter(Boolean).join(", ") || "ok";
    L.push(`| ${compte} | ${e.nCollectes} | ${e.nVideos} | ${e.formats.conforme} | ${e.formats.variante} | ${e.formats.hors_format} | ${e.auFormat} | ${e.historiqueComplet ? `oui (${e.total})` : "non"} | ${nDa > 1 ? `${nDa} versions` : "v1"} | ${statut} |`);
  }
  L.push("");
  const changementsDa = config.comptes.flatMap((c) => (etats[c]?.da.changements ?? []).map((ch) => ({ compte: c, ...ch })));
  if (changementsDa.length) {
    L.push("## Changements de DA (même format)", "");
    for (const ch of changementsDa) L.push(`- **${ch.compte}** : ${ch.de} → ${ch.vers} le ${ch.date} — avant « ${ch.avant} », après « ${ch.apres} ».`);
    L.push("");
  }
  const coupes = config.comptes.filter((c) => etats[c]?.periode.changement);
  if (coupes.length) {
    L.push("## Changements de format (période coupée)", "");
    for (const c of coupes) { const p = etats[c].periode; L.push(`- **${c}** : ${p.sens} ; période gardée ${p.garde.length} vidéos (${p.nAnalysables} au format).`); }
    L.push("");
  }
  if (premieresParCompte && Object.keys(premieresParCompte).length) {
    L.push("## Premières vidéos (métadonnées seules, comptes à historique long)", "", "| Compte | Vidéos | Première publiée | Vues de la 1re | Vues max des 10 premières | Tri « oldest » respecté |", "|---|---|---|---|---|---|");
    for (const [c, p] of Object.entries(premieresParCompte)) {
      const vues = p.contenus.map((x) => x.metriques?.vues ?? 0);
      L.push(`| ${c} | ${p.contenus.length} | ${p.contenus[0]?.debut ?? "—"} | ${vues[0] ?? "—"} | ${vues.length ? Math.max(...vues) : "—"} | ${p.triRespecte ? "oui" : "**non**"} |`);
    }
    L.push("");
  }
  const traj = config.comptes.filter((c) => etats[c]?.trajectoire?.source);
  if (traj.length) {
    L.push("## Trajectoires (§7.4) : première vidéo qui décolle", "", `Décollage = vues ≥ ×${config.format.decollageRatio} la médiane de ses ${config.format.decollageVoisins} voisines de chaque côté ; démarrage rapide = parmi les ${config.format.demarrageRapideRang} premières vidéos.`, "", "| Compte | Source | Vidéos | Décollage (rang, date, vues, rapport) | Démarrage rapide | Lift |", "|---|---|---|---|---|---|");
    for (const c of traj) {
      const t = etats[c].trajectoire;
      const dec = t.decollage ? `n° ${t.decollage.rang}, ${t.decollage.date}, ${t.decollage.vues} vues, ×${t.decollage.rapport}` : "aucun";
      L.push(`| ${c} | ${t.source === "historique_complet" ? "historique complet" : "10 premières vidéos"} | ${t.n} | ${dec} | ${t.demarrageRapide ? "**oui**" : "non"} | ${etats[c].exclusLift ? "exclu (trop_peu)" : "oui"} |`);
    }
    L.push("");
  }
  if (notes?.length) L.push("## Points à noter", "", ...notes.map((n) => `- ${n}`), "");
  if (journaux?.length) L.push("## Incidents", "", ...journaux.map((j) => `- ${j}`), "");
  L.push("## Grille", "", `Voir \`rapports/grille-${config.grille.version}.md\` : ${Object.entries(AXES_FORMAT).map(([a]) => `${a} ${grilleRes.grille[a]?.length ?? 0}`).join(", ")} catégories ; ${grilleRes.nContenus} vidéos (${Object.entries(grilleRes.parCompte).map(([k, v]) => `${k} ${v}`).join(", ")}).`, "");
  L.push("## Coût à ce stade", "", `Apify ${usd(couts.apify)} / ${usd(config.plafonds.apifyUsd)} ; OpenRouter ${usd(couts.openrouter)} / ${usd(config.plafonds.openrouterUsd)} (modèles ${usd(couts.modeles)}, transcription ${usd(couts.groq)}). Total ${usd(couts.apify + couts.openrouter)}.`, "");
  if (grilleValidee) L.push(`**Grille validée** (\`${grilleValidee.corrections}\`, voir \`rapports/grille-validee.md\`) : ${Object.entries(AXES_FORMAT).map(([a]) => `${a} ${grilleValidee.grille[a]?.length ?? 0}`).join(", ")} catégories. **STOP.** Passe 2 à lancer.`);
  else L.push("**STOP.** Validation de la grille avant la passe 2.");
  return L.join("\n");
}
