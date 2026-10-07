// moteur/lib/pilote.mjs
// Orchestration du pilote (Phase 1). Ici : le filtre de pertinence des comptes (fiche §4.2).
// Collecte des métadonnées seules (50 derniers contenus via lib/sources), classement des légendes
// par Luna en un appel par compte, profil de compte (lib/filtre.mjs), deuxième regard qwen-vl sur
// les couvertures si trop d'indéterminés, puis sauvegarde de projets/<nom>/donnees/comptes/<compte>.json.
// Tout appel payant est borné par le budget et le disjoncteur ; en dry-run, rien n'est appelé.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { tiktok, depuisTiktok } from "../../lib/sources/tiktok.mjs";
import { appelerModele } from "./openrouter.mjs";
import { MODELES } from "./taches.mjs";
import { schemaClassement, promptClassement, promptDeuxiemeRegard, texteContenus, schemaNiveau1, promptNiveau1 } from "./classement.mjs";
import { profilCompte } from "./filtre.mjs";
import { telechargerMedias } from "./media.mjs";
import { transcrire, emettreTache } from "./runner.mjs";
import { construireMessages } from "./entrees.mjs";
import { creerCache } from "./cache.mjs";
import { usd } from "./budget.mjs";
import { enrichir, contrastesInNiche, enNicheN1 } from "./arret-a.mjs";
import { reinjecterVerbatim } from "./reinjection.mjs";
import { partFrancais } from "./langue.mjs";

const CAP_MIN_CLOCKWORKS = 0.5; // clockworks refuse un cap de run < 0,50 $ (borne, pas coût réel)
const estContenu = (i) => Boolean(i.id && i.authorMeta);

/** Lit le dataset d'un run terminé par son id (GRATUIT : simple récupération, aucun re-run). */
export async function lireDatasetParRun(token, runId) {
  const H = { Authorization: `Bearer ${token}` };
  const run = await (await fetch(`https://api.apify.com/v2/actor-runs/${runId}`, { headers: H })).json();
  const ds = run?.data?.defaultDatasetId;
  if (!ds) return [];
  return await (await fetch(`https://api.apify.com/v2/datasets/${ds}/items?clean=true`, { headers: H })).json();
}

/**
 * Assemble le jeu du pilote à partir des runs DÉJÀ payés par le filtre (relecture gratuite des
 * datasets). Chaque contenu est mis au format commun (depuisTiktok), enrichi de `dateMs` (timestamp
 * complet, l'ISO `debut` ne garde que la date) et `isPinned`. Sauve projets/<nom>/donnees/pilote/<compte>.json.
 */
export async function assemblerDataset({ dataDir, config, cles, aujourdhui }) {
  const dossier = join(dataDir, "pilote");
  mkdirSync(dossier, { recursive: true });
  const resume = [];
  for (const compte of config.pilote.createurs) {
    // Deux sources de bruts DÉJÀ payés : le filtre pilote (comptes/<compte>.json → relecture du run)
    // ou la découverte de la grosse passe (candidats-collecte/<compte>.json, bruts déjà stockés :
    // aucune relecture Apify, aucun risque d'expiration du dataset).
    const cheminCompte = join(dataDir, "comptes", `${compte}.json`);
    const cheminCand = join(dataDir, "candidats-collecte", `${compte}.json`);
    let runId;
    let bruts;
    if (existsSync(cheminCompte)) {
      const prof = JSON.parse(readFileSync(cheminCompte, "utf8"));
      runId = prof.runId;
      bruts = (await lireDatasetParRun(cles.apify, runId)).filter(estContenu);
    } else if (existsSync(cheminCand)) {
      const cand = JSON.parse(readFileSync(cheminCand, "utf8"));
      runId = cand.runId;
      bruts = (cand.bruts ?? []).filter(estContenu);
    } else {
      resume.push({ compte, absent: true });
      continue;
    }
    const contenus = bruts.map((i) => {
      const c = depuisTiktok(i, config.niche.pays, aujourdhui);
      c.dateMs = Date.parse(i.createTimeISO ?? "") || (i.createTime ?? 0) * 1000;
      c.isPinned = Boolean(i.isPinned ?? i.pinned);
      return c;
    });
    writeFileSync(
      join(dossier, `${compte}.json`),
      JSON.stringify({ compte, collecteLe: aujourdhui.toISOString(), runId, contenus, bruts }, null, 1),
    );
    resume.push({
      compte,
      contenus: contenus.length,
      videos: contenus.filter((c) => c.format === "video").length,
      carrousels: contenus.filter((c) => c.format === "carrousel").length,
      epingles: contenus.filter((c) => c.isPinned).length,
    });
  }
  return resume;
}

/** Charge les contenus assemblés d'un créateur (avec dateMs, isPinned). */
export function chargerPiloteCompte(dataDir, compte) {
  return JSON.parse(readFileSync(join(dataDir, "pilote", `${compte}.json`), "utf8"));
}

/**
 * Télécharge les médias (vidéos + images de carrousels) des créateurs du pilote, dans l'ordre de
 * priorité de `config.pilote.createurs`. Un créateur est reporté si le budget ne couvre pas une
 * estimation prudente de ses médias (report de tresor.english avant le renouvellement, fiche §9).
 */
export async function collecterMediasPilote({ dataDir, config, veilleConfig, cles, budget, disjoncteur, gestionnaire, telecharger = telechargerMedias, charger = chargerPiloteCompte }) {
  const t = veilleConfig.couts.apifyTiktok;
  // Prix par vidéo du chemin réellement pris : apidojo (0,0003 $) tant qu'il est actif, sinon
  // clockworks (0,0037 $ + téléchargement 0,0013 $, ~17×). L'estimation doit suivre le vrai chemin,
  // sinon le disjoncteur (réel vs estimé) couperait à tort quand on force le secours (apidojoActif=false).
  const apidojoInactif = config.apify?.apidojoActif === false;
  const prixVideo = apidojoInactif ? t.clockworks.parVideo + t.telechargement : t.apidojo.parVideo;
  const journal = [];
  const apifyDebut = budget.lignes.apify; // isole le coût réel de CETTE étape (primaire + secours)
  let estimeCumul = 0;
  for (const compte of config.pilote.createurs) {
    const { contenus } = charger(dataDir, compte);
    const nVideos = contenus.filter((c) => c.format === "video").length;
    // Estimation prudente : vidéos via le chemin actif + petite marge images (et run clockworks).
    const estimation = nVideos * prixVideo + 0.05;
    if (!budget.peut(estimation)) {
      journal.push({ compte, reporte: true, raison: `budget insuffisant (reste ${budget.reste().toFixed(3)} $, estimé ${estimation.toFixed(3)} $)` });
      continue;
    }
    const media = await telecharger({ contenus, cles, veilleConfig, budget, dataDir, gestionnaire, forcerSecours: config.apify?.apidojoActif === false });
    journal.push({ compte, ...media });
    // Disjoncteur : coût réel TOTAL de l'étape médias (apidojo + secours clockworks) comparé à
    // l'estimation cumulée du dry-run. Coupe si le secours fait déraper — sinon un apidojo à 0
    // résultat bascule en silence sur clockworks (~17× plus cher) sans alerte (incident du 30/09).
    estimeCumul += estimation;
    if (disjoncteur) disjoncteur.verifierCout("médias", estimeCumul, budget.lignes.apify - apifyDebut);
  }
  return journal;
}

/** Plan du filtre : créateur 1 + candidats créateur 2, chacun avec son estimation Apify. Pur. */
export function planifierFiltre(config, prixTiktok) {
  const p = prixTiktok.clockworks;
  const n = config.pilote.metadataParCompte;
  const comptes = [config.pilote.createur1, ...config.pilote.candidatsCreateur2];
  // Dédoublonne en gardant l'ordre (createur1 peut aussi figurer dans les candidats).
  const uniques = [...new Set(comptes)];
  return uniques.map((compte) => ({
    id: `filtre:${compte}`,
    compte,
    n,
    estimationApify: p.parRun + n * p.parVideo,
    estCreateur1: compte === config.pilote.createur1,
  }));
}

export const estimerFiltreApify = (plan) => plan.reduce((s, a) => s + a.estimationApify, 0);

/** Classifications (ordre des contenus) → [{ categorie, confiance }], manquants = indéterminés. */
function mapperClassements(contenus, classements) {
  const parIndex = new Map(classements.map((c) => [c.index, c]));
  return contenus.map((_, i) => {
    const c = parIndex.get(i);
    return c ? { categorie: c.categorie, confiance: c.confiance } : { categorie: "indetermine", confiance: 0 };
  });
}

/** Un appel Luna : classe toutes les légendes d'un compte. Rend { classifications, coutUsd }. */
async function classerLegendes({ cle, niche, contenus }) {
  const res = await appelerModele({
    cle,
    modele: MODELES.LUNA.modele,
    messages: [
      { role: "system", content: promptClassement(niche) },
      { role: "user", content: texteContenus(contenus) },
    ],
    schema: schemaClassement(niche.categories),
    schemaNom: "classement",
    maxSortie: 300 + contenus.length * 25,
    retryFormat: 1,
  });
  return { classifications: mapperClassements(contenus, res.valeur.classements), coutUsd: res.coutUsd ?? 0 };
}

/**
 * Deuxième regard : qwen-vl lit le texte des couvertures des contenus indéterminés et les reclasse.
 * Rend { classifications (mises à jour), coutUsd }. En cas d'échec (couverture absente/URL expirée),
 * on garde les indéterminés tels quels — le filtre les traitera par la règle des 30 %.
 */
async function deuxiemeRegard({ cle, niche, contenus, classifications }) {
  const indices = classifications.flatMap((c, i) => (c.categorie === "indetermine" && contenus[i].imageUrl ? [i] : []));
  if (!indices.length) return { classifications, coutUsd: 0, relus: 0 };
  const contenu = [
    { type: "text", text: indices.map((i, k) => `Image ${k} (index ${i})`).join("\n") },
    ...indices.map((i) => ({ type: "image_url", image_url: { url: contenus[i].imageUrl } })),
  ];
  try {
    const res = await appelerModele({
      cle,
      modele: MODELES.QWEN_VL.modele,
      messages: [
        { role: "system", content: promptDeuxiemeRegard(niche) },
        { role: "user", content: contenu },
      ],
      schema: schemaClassement(niche.categories),
      schemaNom: "classement",
      maxSortie: 200 + indices.length * 25,
      retryFormat: 1,
    });
    const parPos = new Map(res.valeur.classements.map((c) => [c.index, c]));
    const maj = classifications.map((c) => ({ ...c }));
    let relus = 0;
    indices.forEach((idxContenu, k) => {
      // qwen-vl répond par la position dans la liste d'images (0..n-1) ; on remappe vers le contenu.
      const r = parPos.get(k) ?? parPos.get(idxContenu);
      if (r) {
        maj[idxContenu] = { categorie: r.categorie, confiance: r.confiance };
        relus++;
      }
    });
    return { classifications: maj, coutUsd: res.coutUsd ?? 0, relus };
  } catch (e) {
    return { classifications, coutUsd: e.coutUsd ?? 0, relus: 0, erreur: e.message };
  }
}

// --- Niveau 1 (fiche §5) : T1 (Luna) sur TOUS les contenus des créateurs retenus ----------------

const jpgs = (dossier) =>
  existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(dossier, f)) : [];
const transcriptionTexte = (segs) => (segs ?? []).map((s) => `[${s.start ?? 0}s] ${s.text}`).join("\n") || "(aucune)";

/** Entrée T1 d'un contenu : légende + transcription + couverture (frame du hook, ou slides du carrousel). */
function inputNiveau1(dataDir, contenu, analyse) {
  const carr = contenu.format === "carrousel";
  const legende = contenu.texte || "(aucune)";
  const texte = `Légende : ${legende}\nTranscription horodatée :\n${carr ? "(carrousel : pas de parole)" : transcriptionTexte(analyse?.transcription)}`;
  const medias = carr
    ? jpgs(join(dataDir, "images", contenu.id)).map((c) => ({ type: "image", chemin: c }))
    : [{ type: "image", chemin: join(dataDir, "extraction", contenu.id, "hook", "frame_0001.jpg") }];
  return { texte, medias: medias.filter((m) => existsSync(m.chemin)) };
}

/**
 * Niveau 1 (fiche §5) : transcrit chaque vidéo (Groq, en cache) puis appelle Luna (T1) sur TOUS les
 * contenus des créateurs retenus, pour hook/sujet/structure + dans_niche/sous_niche (taxonomie §4.1).
 * Cache idempotent : une reprise ne repaie rien. Sauve sorties/niveau1/<id>.json. Rend { resultats, journal }.
 */
export async function executerNiveau1({ dataDir, config, cles, budget, racineVideo }) {
  const cache = creerCache(dataDir);
  const schema = schemaNiveau1(config.niche.categories);
  const prompt = promptNiveau1(config.niche);
  const sortieDir = join(dataDir, "sorties", "niveau1");
  mkdirSync(sortieDir, { recursive: true });
  const resultats = {};
  const journal = [];

  // Liste de travail à plat (compte × contenu) traitée par un pool de N en parallèle : l'extraction
  // locale, le STT et le T1 (OpenRouter) se recouvrent. Le 429 est géré par retry côté STT
  // (analyser_video.py) et appelerModele. Cache par contenu → la reprise ignore le déjà-fait, même
  // interrompue en plein vol (aucun état partagé n'est écrit avant la fin d'un contenu).
  const taches = [];
  for (const compte of config.pilote.createurs) {
    try {
      for (const contenu of chargerPiloteCompte(dataDir, compte).contenus) taches.push({ compte, contenu });
    } catch {
      journal.push({ compte, absent: true });
    }
  }
  const concurrence = Math.max(1, config.pilote.niveau1Concurrence ?? 5);
  let budgetEpuise = false;

  const traiter = async ({ compte, contenu }) => {
    if (budgetEpuise) return;
    const cleCache = { contenu: contenu.id, modele: "luna", mode: "niveau1", versionPrompt: "1" };
    const deja = cache.lire(cleCache);
    if (deja) { resultats[contenu.id] = deja; journal.push({ compte, id: contenu.id, statut: "cache" }); return; }
    let analyse = null;
    if (contenu.format === "video") {
      const dejaTranscrit = existsSync(join(dataDir, "analyse", `${contenu.id}.json`));
      // Fichier vidéo absent ET pas de transcription en cache : on NE cache PAS un T1 dégradé (sans
      // parole) — sinon la reprise le sauterait. On note « video-manquante », à refaire une fois le
      // fichier restauré (incident du 30/09 : le dossier videos/ a disparu en plein niveau 1).
      if (!dejaTranscrit && !existsSync(join(dataDir, "videos", `${contenu.id}.mp4`))) {
        journal.push({ compte, id: contenu.id, statut: "video-manquante" });
        return;
      }
      try {
        analyse = await transcrire(dataDir, contenu, racineVideo);
        // Transcription facturée à la durée, seulement si fraîche. OpenRouter (whisper-large-v3)
        // ~0,0000075 $/s ; Groq (secours) ~0,111 $/h. Poste budget « groq » = transcription.
        if (!dejaTranscrit && analyse?.duree_s) {
          const parSeconde = analyse.backend === "openrouter" ? 0.0000075 : 0.111 / 3600;
          budget.ajouter("groq", analyse.duree_s * parSeconde);
        }
      } catch (e) {
        // Transcription en échec (fichier corrompu/absent, réseau) → ne pas cacher un T1 sans parole ;
        // à refaire à la reprise.
        journal.push({ compte, id: contenu.id, statut: "transcription-echec", detail: e.message.slice(0, 120) });
        return;
      }
    }
    if (!budget.peut(0.0001)) { budgetEpuise = true; journal.push({ compte, id: contenu.id, statut: "budget-epuise" }); return; }
    const { texte, medias } = inputNiveau1(dataDir, contenu, analyse);
    try {
      const r = await appelerModele({
        cle: cles.openrouter,
        modele: MODELES.LUNA.modele,
        messages: construireMessages(prompt, texte, medias),
        schema,
        schemaNom: "niveau1",
        maxSortie: 700,
        retryFormat: 2,
      });
      budget.ajouter("modeles", r.coutUsd ?? 0);
      cache.ecrire(cleCache, r.valeur, r.coutUsd ?? 0);
      writeFileSync(join(sortieDir, `${contenu.id}.json`), JSON.stringify({ id: contenu.id, compte, valeur: r.valeur, coutUsd: r.coutUsd }, null, 1));
      resultats[contenu.id] = r.valeur;
      journal.push({ compte, id: contenu.id, statut: "ok", dans_niche: r.valeur.dans_niche, sous_niche: r.valeur.sous_niche });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte, id: contenu.id, statut: "echec", detail: (e.message ?? "").slice(0, 120) });
    }
  };

  // Pool : N workers tirent dans la liste jusqu'à épuisement (ou budget épuisé).
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrence, taches.length) }, async () => {
      while (i < taches.length && !budgetEpuise) await traiter(taches[i++]);
    }),
  );
  return { resultats, journal };
}

// --- Niveaux 2 à 4 (fiche §5) : un seul modèle retenu par niveau, sur le bon sous-ensemble --------

/** Sorties Niveau 1 (map id → valeur T1). */
export function chargerNiveau1(dataDir) {
  const dir = join(dataDir, "sorties", "niveau1");
  const m = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const o = JSON.parse(readFileSync(join(dir, f), "utf8"));
    m[o.id] = o.valeur;
  }
  return m;
}

/** Transcriptions (map id → analyse). */
function chargerAnalyses(dataDir) {
  const dir = join(dataDir, "analyse");
  const m = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const o = JSON.parse(readFileSync(join(dir, f), "utf8"));
    m[o.id] = o;
  }
  return m;
}

/** Tous les contenus des créateurs retenus, à plat. */
export function tousLesContenus(dataDir, config) {
  const all = [];
  for (const compte of config.pilote.createurs) {
    try { all.push(...chargerPiloteCompte(dataDir, compte).contenus); } catch { /* dataset absent */ }
  }
  return all;
}

/** Ids des contrastés (top/bas 15 % dans la niche) sur l'ensemble des créateurs retenus. */
/** Créateurs retenus pour le calcul/grille/rapport : `createurs` moins `comptesExclus`. */
export const createursRetenus = (config) =>
  config.pilote.createurs.filter((c) => !(config.pilote.comptesExclus ?? []).includes(c));

export function idsContrastes(dataDir, config, niveau1) {
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const ids = new Set();
  for (const compte of createursRetenus(config)) {
    let jeu;
    try { jeu = chargerPiloteCompte(dataDir, compte); } catch { continue; }
    const enrichis = enrichir(jeu.contenus, niveau1, params);
    const c = contrastesInNiche(enrichis, config.pilote.contrastesPct);
    for (const id of [...c.hauts, ...c.bas]) ids.add(id);
  }
  return ids;
}

const ctxBase = (dataDir, racineVideo) => ({ dataDir, analyses: chargerAnalyses(dataDir), racineVideo, python: "python" });

/** Un contenu a-t-il une sortie T2 (qwen-vl ou secours gemini-flash) ? */
function aSortieT2(dataDir, id) {
  const dir = join(dataDir, "sorties", "t2");
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((n) => n.startsWith(`${id}__qwen-vl`) || n.startsWith(`${id}__gemini-flash`));
}

/**
 * Niveau 2 (qwen-vl, mode « images séparées ») sur les contenus dans la niche (Niveau 1), puis
 * SECOURS gemini-flash (fiche §3) sur les contenus que qwen-vl a ratés (échec de format).
 */
export async function executerNiveau2({ dataDir, config, cles, budget, disjoncteur, racineVideo }) {
  const niveau1 = chargerNiveau1(dataDir);
  const contenus = tousLesContenus(dataDir, config).filter((c) => enNicheN1(niveau1[c.id]));
  const cache = creerCache(dataDir);
  const ctx = ctxBase(dataDir, racineVideo);
  const commun = { tache: "t2", ctx, cle: cles.openrouter, budget, disjoncteur, cache, sortieDir: join(dataDir, "sorties"), filtreModes: ["a"], disqualifierSurFormat: false };
  const journal = await emettreTache({ ...commun, contenus, filtreCandidats: ["qwen-vl"] });
  // Secours : les contenus sans aucune sortie T2 après qwen-vl passent par gemini-flash.
  const rates = contenus.filter((c) => !aSortieT2(dataDir, c.id));
  let secours = [];
  if (rates.length) secours = await emettreTache({ ...commun, contenus: rates, filtreCandidats: ["gemini-flash"] });
  return { journal, secours, nContenus: contenus.length, nRates: rates.length };
}

/** Niveau 3 (qwen-omni, vidéo native) sur les contrastés, puis réinjection du verbatim Groq. */
export async function executerNiveau3({ dataDir, config, cles, budget, disjoncteur, racineVideo }) {
  const niveau1 = chargerNiveau1(dataDir);
  const contrastes = idsContrastes(dataDir, config, niveau1);
  const analyses = chargerAnalyses(dataDir);
  const contenus = tousLesContenus(dataDir, config).filter((c) => contrastes.has(c.id));
  const cache = creerCache(dataDir);
  const journal = await emettreTache({
    tache: "t3", contenus, ctx: { ...ctxBase(dataDir, racineVideo), analyses }, cle: cles.openrouter,
    budget, disjoncteur, cache, sortieDir: join(dataDir, "sorties"),
    filtreCandidats: ["qwen-omni"], disqualifierSurFormat: false,
  });
  // Réinjection du texte parlé (Groq) dans la chronologie (§5), champ verbatim à côté de « entend ».
  const dir3 = join(dataDir, "sorties", "t3");
  const sortie = join(dataDir, "sorties", "niveau3");
  mkdirSync(sortie, { recursive: true });
  let reinjectes = 0;
  const fichiersT3 = existsSync(dir3) ? readdirSync(dir3) : [];
  for (const c of contenus) {
    // Le nom de colonne T3 inclut l'entrée (qwen-omni:video → « qwen-omni_video »).
    const nom = fichiersT3.find((n) => n.startsWith(`${c.id}__qwen-omni`));
    if (!nom) continue;
    const o = JSON.parse(readFileSync(join(dir3, nom), "utf8"));
    const chrono = reinjecterVerbatim(o.valeur?.chronologie ?? [], analyses[c.id]?.transcription ?? []);
    writeFileSync(join(sortie, `${c.id}.json`), JSON.stringify({ id: c.id, chronologie: chrono, gabarit: o.valeur?.gabarit, hypothese: o.valeur?.hypothese }, null, 1));
    reinjectes++;
  }
  return { journal, nContrastes: contenus.length, reinjectes };
}

/** Niveau 4 (gemini-flash) : commentaires (scrapeforge) puis classement, sur les contrastés. */
export async function executerNiveau4({ dataDir, config, veilleConfig, cles, budget, disjoncteur, racineVideo, gestionnaire, tailleTranche }) {
  const niveau1 = chargerNiveau1(dataDir);
  const contrastes = idsContrastes(dataDir, config, niveau1);
  const contenus = tousLesContenus(dataDir, config).filter((c) => contrastes.has(c.id));
  const taille = tailleTranche ?? config.pilote.commentaires?.tailleTranche ?? 15;
  // Collecte reprenable PAR POST, par tranches, coût réel et échec visibles (Tâche 3, fiche §5).
  const commentaires = await collecterCommentairesReprenable({ dataDir, contenus, veilleConfig, cles, budget, gestionnaire, tailleTranche: taille });
  // Classement des commentaires (gemini-flash) sur les seuls posts qui en ont (cache idempotent).
  const avecComs = contenus.filter((c) => (commentaires[c.id]?.commentaires?.length ?? 0) > 0);
  const cache = creerCache(dataDir);
  const journal = await emettreTache({
    tache: "t4", contenus: avecComs, ctx: { ...ctxBase(dataDir, racineVideo), commentaires }, cle: cles.openrouter,
    budget, disjoncteur, cache, sortieDir: join(dataDir, "sorties"),
    filtreCandidats: ["gemini-flash"], disqualifierSurFormat: false,
  });
  const totalComs = Object.values(commentaires).reduce((s, v) => s + (v.commentaires?.length ?? 0), 0);
  return { journal, nContrastes: contenus.length, nAvecComs: avecComs.length, totalComs };
}

/**
 * Collecte des commentaires des contrastés, REPRENABLE PAR POST (Tâche 3, fiche §5) : un fichier par
 * post dans projets/<nom>/donnees/commentaires/<id>.json. Traite les posts manquants PAR TRANCHES, avec le
 * coût réel et l'échec VISIBLES à chaque tranche. Une reprise saute les posts déjà en cache (aucun
 * double paiement) ; le cache est réamorcé depuis l'ancien commentaires-pilote.json (posts déjà
 * payés). Une tranche entièrement vide (0/n même après le secours clockworks) est traitée comme un
 * échec : NON mise en cache, donc réessayée au passage suivant. Rend la map id → { commentaires }.
 */
export async function collecterCommentairesReprenable({ dataDir, contenus, veilleConfig, cles, budget, gestionnaire, tailleTranche = 15, commenter = (a) => tiktok.commentaires(a) }) {
  const cacheDir = join(dataDir, "commentaires");
  mkdirSync(cacheDir, { recursive: true });
  mkdirSync(join(dataDir, "sorties"), { recursive: true });
  const cheminPost = (id) => join(cacheDir, `${id}.json`);
  const n = veilleConfig.tiktok.commentairesParVideo;
  const prixCom = veilleConfig.couts.apifyTiktok.commentaire;

  // Réamorçage : les posts déjà obtenus (ancien fichier agrégé, payés) peuplent le cache par post.
  const ancienChemin = join(dataDir, "commentaires-pilote.json");
  if (existsSync(ancienChemin)) {
    const ancien = JSON.parse(readFileSync(ancienChemin, "utf8"));
    for (const [id, v] of Object.entries(ancien)) {
      if ((v?.commentaires?.length ?? 0) > 0 && !existsSync(cheminPost(id))) writeFileSync(cheminPost(id), JSON.stringify(v, null, 1));
    }
  }

  const commentaires = {};
  const aFaire = [];
  for (const c of contenus) {
    if (existsSync(cheminPost(c.id))) commentaires[c.id] = JSON.parse(readFileSync(cheminPost(c.id), "utf8"));
    else aFaire.push(c);
  }
  console.log(`[commentaires] ${contenus.length} contrastés — ${contenus.length - aFaire.length} déjà en cache, ${aFaire.length} à collecter (tranches de ${tailleTranche}).`);

  const tranches = [];
  for (let i = 0; i < aFaire.length; i += tailleTranche) tranches.push(aFaire.slice(i, i + tailleTranche));
  for (const [i, tranche] of tranches.entries()) {
    if (!budget.peut(tranche.length * n * prixCom)) {
      console.error(`[commentaires] budget insuffisant avant la tranche ${i + 1}/${tranches.length} — arrêt, reprise au prochain passage.`);
      break;
    }
    const avant = budget.lignes.apify;
    const parPost = await commenter({ gagnants: tranche.map((c) => ({ representante: c })), config: veilleConfig, cles, budget, gestionnaire });
    const coutTranche = budget.lignes.apify - avant;
    const cle = gestionnaire?.courante()?.nom ?? "APIFY_TOKEN";
    const avecComs = tranche.filter((c) => (parPost.get(c.id) ?? []).length > 0);
    if (!avecComs.length) {
      console.error(`[commentaires] tranche ${i + 1}/${tranches.length} ÉCHEC : 0/${tranche.length} post avec commentaire — NON mise en cache (reprise au prochain passage). Coût réel ${usd(coutTranche)} (clé ${cle}).`);
      continue;
    }
    for (const c of tranche) {
      const entree = { commentaires: (parPost.get(c.id) ?? []).map((x) => ({ texte: x.text, likes: x.diggCount ?? 0 })) };
      commentaires[c.id] = entree;
      writeFileSync(cheminPost(c.id), JSON.stringify(entree, null, 1));
    }
    console.log(`[commentaires] tranche ${i + 1}/${tranches.length} : ${avecComs.length}/${tranche.length} posts avec commentaire, coût réel ${usd(coutTranche)} (clé ${cle}). Cumul Apify ${usd(budget.lignes.apify)}.`);
  }

  // Fichier agrégé (tous les posts connus) reconstruit depuis le cache, pour l'aval (t4, rapport).
  const agrege = {};
  for (const c of contenus) agrege[c.id] = commentaires[c.id] ?? { commentaires: [] };
  writeFileSync(ancienChemin, JSON.stringify(agrege, null, 1));
  return agrege;
}

/**
 * Collecte des métadonnées (50 derniers contenus) d'une liste de comptes candidats, pour le filtre
 * §4.2 fait plus tard (sans repayer). Multi-clés : bascule sur la clé suivante quand un compte est à
 * sec. Idempotent : un candidat déjà collecté est sauté (reprise sans perte ni double paiement).
 * Sauve projets/<nom>/donnees/candidats-collecte/<compte>.json + attribue le coût à la clé qui a servi.
 */
export async function executerCollecteCandidats({ dataDir, config, prixTiktok, gestionnaire, aujourdhui }) {
  const liste = JSON.parse(readFileSync(join(dataDir, "candidats.json"), "utf8")).candidats;
  const dossier = join(dataDir, "candidats-collecte");
  mkdirSync(dossier, { recursive: true });
  const n = config.pilote.metadataParCompte;
  const journal = [];
  for (const c of liste) {
    const chemin = join(dossier, `${c.compte}.json`);
    if (existsSync(chemin)) { journal.push({ compte: c.compte, saute: "déjà collecté" }); continue; }
    if (gestionnaire.epuise()) { journal.push({ compte: c.compte, saute: "toutes les clés épuisées" }); continue; }
    try {
      const res = await tiktok.collecterProfil({
        compte: c.compte, pays: config.niche.pays, nombre: n, gestionnaire,
        plafondUsd: Math.max(0.5, prixTiktok.clockworks.parRun + n * prixTiktok.clockworks.parVideo), aujourdhui, avecEpinglees: true,
      });
      const cout = res.coutReel && res.coutReel > 0 ? res.coutReel : prixTiktok.clockworks.parRun + res.contenus.length * prixTiktok.clockworks.parVideo;
      gestionnaire.ajouterDepense(res.cle, cout);
      writeFileSync(chemin, JSON.stringify({ compte: c.compte, sousNiche: c.sousNiche, collecteLe: aujourdhui.toISOString(), cle: res.cle, runId: res.runId, contenus: res.contenus, bruts: res.bruts }, null, 1));
      journal.push({ compte: c.compte, contenus: res.contenus.length, cle: res.cle, cout: Number(cout.toFixed(4)) });
    } catch (e) {
      journal.push({ compte: c.compte, erreur: e.message.slice(0, 120) });
    }
  }
  return journal;
}

/**
 * Agrège des créateurs candidats depuis des contenus de recherche : compte ≥ 20 contenus, actif
 * ≤ 90 j, francophone (part FR ≥ seuil), hors comptes déjà connus. Pur. Rend la liste triée.
 */
export function extraireCandidats(contenus, { existants, sousNicheParTerme, seuilFr = 0.5 }) {
  const parCompte = new Map();
  for (const c of contenus) {
    const compte = (c.annonceur ?? "").replace(/^@/, "");
    if (!compte || existants.has(compte)) continue;
    if (!parCompte.has(compte)) parCompte.set(compte, { compte, ids: new Set(), videosCompte: 0, abonnes: 0, minJours: Infinity, termes: new Map(), textes: [] });
    const e = parCompte.get(compte);
    e.ids.add(c.id);
    e.videosCompte = Math.max(e.videosCompte, c.metriques?.videosCreateur ?? 0);
    e.abonnes = Math.max(e.abonnes, c.metriques?.abonnes ?? 0);
    e.minJours = Math.min(e.minJours, c.jours ?? Infinity);
    e.termes.set(c._terme, (e.termes.get(c._terme) ?? 0) + 1);
    if (c.texte) e.textes.push(c.texte);
  }
  const out = [];
  for (const e of parCompte.values()) {
    if (e.videosCompte < 20 || e.minJours > 90) continue;
    const fr = partFrancais(e.textes);
    if (fr.part != null && fr.part < seuilFr) continue; // légendes clairement non francophones
    const termeDom = [...e.termes.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.push({ compte: e.compte, sousNiche: sousNicheParTerme[termeDom] ?? "autre_niche", apparitions: e.ids.size, videosCompte: e.videosCompte, abonnes: e.abonnes, recence: e.minJours, scoreFr: fr.part == null ? null : Number(fr.part.toFixed(2)) });
  }
  return out.sort((a, b) => b.apparitions - a.apparitions || a.recence - b.recence);
}

/**
 * Filtre §4.2 sur les candidats DÉJÀ collectés (candidats-collecte/), sans repayer la collecte.
 * Deux garde-fous avant le classement payant : la langue (≥ 70 % de légendes FR, sinon écarté sans
 * appel modèle) puis la part dans la niche (règle 60/30). Sauve un profil par compte. Rend les profils.
 */
export async function filtrerCandidatsCollectes({ dataDir, config, cles, budget, seuilFr = 0.7 }) {
  const dossier = join(dataDir, "candidats-collecte");
  if (!existsSync(dossier)) return [];
  const categories = config.niche.categories;
  const seuils = config.pilote.filtre;
  const sortie = join(dataDir, "candidats-profils");
  mkdirSync(sortie, { recursive: true });
  const profils = [];
  for (const f of readdirSync(dossier).filter((x) => x.endsWith(".json"))) {
    const cheminProfil = join(sortie, f);
    if (existsSync(cheminProfil)) { profils.push(JSON.parse(readFileSync(cheminProfil, "utf8"))); continue; } // déjà classé : on ne repaie pas
    const o = JSON.parse(readFileSync(join(dossier, f), "utf8"));
    const textes = o.contenus.map((c) => c.texte);
    const fr = partFrancais(textes);
    const base = { compte: o.compte, sousNicheSupposee: o.sousNiche, nContenus: o.contenus.length, partFrancais: fr.part == null ? null : Number(fr.part.toFixed(2)) };
    // 1) Langue : écarté sans classer si clairement pas assez francophone.
    if (fr.part != null && fr.part < seuilFr) {
      const p = { ...base, decision: "ecarte_langue", profil: null };
      profils.push(p);
      writeFileSync(join(sortie, `${o.compte}.json`), JSON.stringify(p, null, 1));
      continue;
    }
    if (!cles.openrouter) { profils.push({ ...base, decision: "non_classe" }); continue; }
    // 2) Classement de la niche (Luna), + deuxième regard si trop d'indéterminés.
    let { classifications, coutUsd } = await classerLegendes({ cle: cles.openrouter, niche: config.niche, contenus: o.contenus });
    let coutModeles = coutUsd;
    if (profilCompte(classifications, categories, seuils).deuxiemeRegardRequis) {
      const c2 = await deuxiemeRegard({ cle: cles.openrouter, niche: config.niche, contenus: o.contenus, classifications });
      classifications = c2.classifications;
      coutModeles += c2.coutUsd;
    }
    budget.ajouter("modeles", coutModeles);
    const profil = profilCompte(classifications, categories, seuils);
    const p = {
      ...base, decision: profil.decision, partDansNiche: Number(profil.partDansNiche.toFixed(3)),
      sousNicheDominante: profil.sousNicheDominante, profil, exemplesLegendes: exemplesLegendes(o.contenus),
    };
    profils.push(p);
    writeFileSync(join(sortie, `${o.compte}.json`), JSON.stringify(p, null, 1));
  }
  return profils;
}

/**
 * Sélection ÉQUILIBRÉE de `cible` comptes parmi les retenus, répartis entre sous-niches : on prend en
 * tourniquet la meilleure part-dans-niche de chaque sous-niche jusqu'à `cible`. Pur.
 */
export function selectionnerEquilibre(profils, cible = 20) {
  const retenus = profils.filter((p) => p.decision === "retenu");
  const parSousNiche = new Map();
  for (const p of retenus) {
    const sn = p.sousNicheDominante ?? p.sousNicheSupposee ?? "autre_niche";
    if (!parSousNiche.has(sn)) parSousNiche.set(sn, []);
    parSousNiche.get(sn).push(p);
  }
  for (const l of parSousNiche.values()) l.sort((a, b) => (b.partDansNiche ?? 0) - (a.partDansNiche ?? 0));
  const choisis = [];
  let reste = true;
  while (choisis.length < cible && reste) {
    reste = false;
    for (const l of parSousNiche.values()) {
      if (l.length) { choisis.push(l.shift()); reste = true; if (choisis.length >= cible) break; }
    }
  }
  return choisis;
}

const exemplesLegendes = (contenus, n = 3) =>
  contenus
    .map((c) => (c.texte || "").replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .slice(0, n);

/**
 * Exécute le filtre sur tous les comptes du plan. Sauve un profil par compte. Rend { profils,
 * journal }. En dry-run : n'appelle rien, rend le plan estimé.
 */
export async function executerFiltre({ dataDir, config, prixTiktok, cles, budget, disjoncteur, aujourdhui, dryRun }) {
  const plan = planifierFiltre(config, prixTiktok);
  const dossier = join(dataDir, "comptes");
  const journal = [];
  const profils = [];
  const seuils = config.pilote.filtre;
  const categories = config.niche.categories;

  for (const appel of plan) {
    if (dryRun) {
      journal.push({ id: appel.id, compte: appel.compte, estimationApify: Number(appel.estimationApify.toFixed(4)), dryRun: true });
      continue;
    }
    if (!budget.peut(appel.estimationApify)) {
      journal.push({ id: appel.id, compte: appel.compte, saute: true, raison: `budget insuffisant (reste ${budget.reste().toFixed(3)} $)` });
      continue;
    }

    // 1) Métadonnées seules des 50 derniers contenus.
    const plafondRun = Math.max(CAP_MIN_CLOCKWORKS, budget.reste());
    const res = await tiktok.collecterProfil({
      compte: appel.compte,
      pays: config.niche.pays,
      nombre: appel.n,
      cles,
      plafondUsd: plafondRun,
      aujourdhui,
      avecEpinglees: true,
    });
    const estimeItems = prixTiktok.clockworks.parRun + res.contenus.length * prixTiktok.clockworks.parVideo;
    const coutApify = res.coutReel && res.coutReel > 0 ? res.coutReel : estimeItems;
    disjoncteur.verifierCout(appel.id, appel.estimationApify, coutApify);
    budget.ajouter("apify", coutApify);

    // 2) Classement des légendes (Luna, un appel).
    let classifications = [];
    let coutModeles = 0;
    let noteDeuxiemeRegard = null;
    if (res.contenus.length && cles.openrouter) {
      const c1 = await classerLegendes({ cle: cles.openrouter, niche: config.niche, contenus: res.contenus });
      classifications = c1.classifications;
      coutModeles += c1.coutUsd;
      // 3) Profil provisoire ; deuxième regard si trop d'indéterminés.
      let profilProv = profilCompte(classifications, categories, seuils);
      if (profilProv.deuxiemeRegardRequis) {
        const c2 = await deuxiemeRegard({ cle: cles.openrouter, niche: config.niche, contenus: res.contenus, classifications });
        classifications = c2.classifications;
        coutModeles += c2.coutUsd;
        noteDeuxiemeRegard = c2.erreur ? `échec (${c2.erreur})` : `${c2.relus} couvertures relues`;
      }
    }
    if (coutModeles > 0) budget.ajouter("modeles", coutModeles);

    const profil = profilCompte(classifications, categories, seuils);
    const enregistrement = {
      compte: appel.compte,
      estCreateur1: appel.estCreateur1,
      collecteLe: aujourdhui.toISOString(),
      nContenus: res.contenus.length,
      profil,
      exemplesLegendes: exemplesLegendes(res.contenus),
      deuxiemeRegard: noteDeuxiemeRegard,
      classifications: res.contenus.map((c, i) => ({
        id: c.id,
        categorie: classifications[i]?.categorie ?? "indetermine",
        confiance: classifications[i]?.confiance ?? 0,
        legende: (c.texte || "").replace(/\s+/g, " ").trim().slice(0, 140),
      })),
      cout: { apify: Number(coutApify.toFixed(4)), modeles: Number(coutModeles.toFixed(4)) },
      runId: res.runId,
    };
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, `${appel.compte}.json`), JSON.stringify(enregistrement, null, 1));
    profils.push(enregistrement);
    journal.push({
      id: appel.id,
      compte: appel.compte,
      nContenus: res.contenus.length,
      partDansNiche: Number(profil.partDansNiche.toFixed(3)),
      decision: profil.decision,
      coutApify: Number(coutApify.toFixed(4)),
      coutModeles: Number(coutModeles.toFixed(4)),
      deuxiemeRegard: noteDeuxiemeRegard,
    });
  }

  return { plan, profils, journal };
}

/**
 * Propose le créateur 2 (fiche §4.3) : parmi les candidats retenus, celui qui a le meilleur écart
 * réussites/flops. À l'Arrêt A on n'a pas encore les lifts ; on approxime l'écart par la part dans
 * la niche (plus le compte est niché, plus le contraste réussite/flop est lisible), en écartant les
 * comptes non « retenu ». Rend { propose, raison, classement } ; propose = null si aucun retenu.
 */
export function proposerCreateur2(profils, createur1) {
  const candidats = profils
    .filter((p) => p.compte !== createur1 && p.profil.decision === "retenu")
    .sort((a, b) => b.profil.partDansNiche - a.profil.partDansNiche);
  if (!candidats.length) return { propose: null, raison: "aucun candidat retenu (≥ 60 % dans la niche)", classement: profils.map((p) => ({ compte: p.compte, decision: p.profil.decision })) };
  const propose = candidats[0];
  return {
    propose: propose.compte,
    raison: `retenu, part dans la niche la plus forte (${(propose.profil.partDansNiche * 100).toFixed(0)} %), sous-niche dominante « ${propose.profil.sousNicheDominante} »`,
    classement: candidats.map((p) => ({ compte: p.compte, partDansNiche: Number(p.profil.partDansNiche.toFixed(3)), sousNiche: p.profil.sousNicheDominante })),
  };
}
