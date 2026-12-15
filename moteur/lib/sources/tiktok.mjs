// lib/sources/tiktok.mjs
// Source « tiktok_organique » : vidéos et carrousels TikTok, sans compte ni cookie.
//
// Actors Apify :
//   - clockworks/tiktok-scraper : découverte (hashtags, mots-clés, comptes) et vidéos récentes
//     d'un créateur, pour sa médiane de vues. Seul à rendre les stats du créateur (abonnés,
//     likes totaux, nombre de vidéos), sur lesquelles repose le critère de surperformance ;
//   - apidojo/tiktok-scraper : URL directe du fichier vidéo des seules gagnantes, 12 fois moins
//     cher que le téléchargement de clockworks, qui reste en secours ;
//   - scrapeforge/tiktok-comments-extractor : commentaires des gagnantes (0,0005 $ l'un, -60 %),
//     schéma d'entrée identique à clockworks ; clockworks/tiktok-comments-scraper (0,00125 $) en
//     secours automatique (échec ou vide inattendu). Comparaison du catalogue le 29/09/2026 :
//     apidojo/epctex plafonnent à 10 commentaires par vidéo, novi/xtdata exigent un plafond de
//     run ≥ 3 $ qu'un compte Apify gratuit ne peut pas réserver (voir archive/2026-10/moteur-docs/arret-a-commentaires.md).
// La comparaison du 24/09/2026 sur 3 hashtags a écarté apidojo pour la découverte : 4 % de
// vidéos en commun avec clockworks, et aucune stat de créateur.
//
// Gagnant : surperformance face aux habitudes du créateur, jamais les vues brutes (voir
// `selectionner`).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { lancerRun, parLots, coutRun } from "../apify.mjs";

const ACTORS = {
  clockworks: "clockworks~tiktok-scraper",
  apidojo: "apidojo~tiktok-scraper",
  commentaires: "scrapeforge~tiktok-comments-extractor",
  commentairesSecours: "clockworks~tiktok-comments-scraper",
};
// clockworks refuse un plafond de run sous 0,50 $ : c'est une borne, la facture reste à la vidéo.
const PLAFOND_MIN_CLOCKWORKS = 0.5;
/** Une fiche cite trois paroles : en dessous, un relevé de commentaires ne vaut pas son run. */
const COMMENTAIRES_MIN = 3;
/** Actor de commentaires par nom : son identifiant, son prix au commentaire, son plafond de run le plus bas. */
export const actorCommentaires = (nom, prix) => ({
  scrapeforge: { actor: ACTORS.commentaires, prix: prix.commentaire, plafondMin: 0.05 },
  clockworks: { actor: ACTORS.commentairesSecours, prix: prix.commentaireSecours, plafondMin: PLAFOND_MIN_CLOCKWORKS },
})[nom];
const JOUR_MS = 86_400_000;
/** Un hashtag ou un profil se demande borné dans le temps, ce que clockworks facture en plus ; une recherche, non. */
const prixParResultat = (p, type) => p.parVideo + (["hashtag", "compte"].includes(type) ? p.filtreDate ?? 0 : 0);
const estUneVideo = (i) => Boolean(i.id && i.authorMeta);

export const mediane = (valeurs) => {
  const v = [...valeurs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Vidéo ou carrousel rendu par clockworks → contenu au format commun (lib/pubs.mjs). */
export function depuisTiktok(item, pays, aujourdhui) {
  const a = item.authorMeta ?? {};
  const cree = new Date(item.createTimeISO ?? item.createTime * 1000);
  const images = (item.slideshowImageLinks ?? []).map((l) => l.downloadLink || l.tiktokLink).filter(Boolean);
  return {
    id: String(item.id),
    source: "tiktok_organique",
    collecteur: "apify:clockworks",
    pays,
    annonceur: `@${a.name}`,
    pageId: String(a.id ?? a.name),
    debut: cree.toISOString().slice(0, 10),
    fin: null,
    actif: true,
    // Pour une vidéo organique, « jours » est l'âge du post, pas une durée de diffusion.
    jours: Math.max(0, Math.round((aujourdhui - cree) / JOUR_MS)),
    plateformes: ["TIKTOK"],
    texte: item.text ?? "",
    titre: "",
    cta: "",
    format: item.isSlideshow ? "carrousel" : "video",
    // Nombre réel de slides d'un carrousel (la collation Meta, plus bas, vaut 1 ici et ne le dit pas).
    slides: item.isSlideshow ? images.length || null : null,
    hashtags: (item.hashtags ?? []).map((h) => h?.name).filter(Boolean),
    videoUrl: null,
    imageUrl: item.videoMeta?.coverUrl ?? null,
    // Sous-titres automatiques dans la langue parlée (WebVTT, gratuits, lien à durée limitée) ; une traduction
    // automatique (source MT) n'est pas ce qui est dit, elle ne compte pas.
    sousTitres: (item.videoMeta?.subtitleLinks ?? []).filter((l) => l.source === "ASR").map((l) => l.tiktokLink || l.downloadLink)[0] ?? null,
    images,
    creation: null,
    collation: 1,
    portee: null,
    lien: item.webVideoUrl,
    recherche: "",
    publicite: Boolean(item.isAd || item.isSponsored),
    metriques: {
      vues: item.playCount ?? 0,
      likes: item.diggCount ?? 0,
      enregistrements: item.collectCount ?? 0,
      partages: item.shareCount ?? 0,
      commentaires: item.commentCount ?? 0,
      abonnes: a.fans ?? 0,
      likesCreateur: a.heart ?? 0,
      videosCreateur: a.video ?? 0,
      duree: item.videoMeta?.duration ?? null,
    },
  };
}

/** Post photo rendu par scrapingmonkey (recherche de photos) → format commun, comme un carrousel de clockworks. */
export function depuisPhoto(item, pays, aujourdhui) {
  const cree = new Date(item.createTimeIso ?? item.createTime * 1000);
  const s = item.stats ?? {};
  const images = item.imageUrls ?? [];
  return {
    id: String(item.id), source: "tiktok_organique", collecteur: "apify:scrapingmonkey", pays,
    annonceur: `@${item.username}`, pageId: String(item.authorId ?? item.username),
    debut: cree.toISOString().slice(0, 10), fin: null, actif: true, jours: Math.max(0, Math.round((aujourdhui - cree) / JOUR_MS)),
    plateformes: ["TIKTOK"], texte: item.description ?? "", titre: "", cta: "", format: "carrousel", slides: item.imageCount ?? (images.length || null),
    hashtags: (item.hashtags ?? []).map((h) => (typeof h === "string" ? h : h?.name)).filter(Boolean),
    videoUrl: null, imageUrl: item.coverUrl ?? images[0] ?? null, sousTitres: null, images, creation: null, collation: 1, portee: null,
    lien: item.url, recherche: "", publicite: Boolean(item.isAd),
    metriques: { vues: s.playCount ?? 0, likes: s.diggCount ?? 0, enregistrements: s.collectCount ?? 0, partages: s.shareCount ?? 0, commentaires: s.commentCount ?? 0, abonnes: item.followersCount ?? null, likesCreateur: item.heartsCount ?? null, videosCreateur: item.videosCount ?? null, duree: null },
  };
}

const idDepuisUrl = (u) => u?.match(/\/(?:video|photo)\/(\d+)/)?.[1] ?? "";

/**
 * Commentaire brut de l'un des deux actors → forme commune lue en aval (paroles.mjs, banc.mjs) :
 * `text` et `diggCount` suffisent au tri par likes et aux citations, `videoId` relie au post.
 * scrapeforge rend commentId/videoId/videoUrl/createTimeISO/replies ; clockworks
 * cid/videoWebUrl/submittedVideoUrl. `replies`/`replyCount` sont conservés mais non peuplés tant
 * que la collecte reste à `maxRepliesPerComment: 0`.
 */
export function depuisCommentaire(item) {
  const ref = item.videoUrl ?? item.videoWebUrl ?? item.submittedVideoUrl ?? "";
  return {
    cid: String(item.commentId ?? item.cid ?? ""),
    text: item.text ?? "",
    diggCount: item.diggCount ?? 0,
    videoId: String(item.videoId ?? idDepuisUrl(ref)),
    createTimeISO: item.createTimeISO ?? (item.createTime ? new Date(item.createTime * 1000).toISOString() : null),
    replyCount: item.replyCount ?? 0,
    replies: item.replies ?? [],
  };
}

/**
 * Filtre grossier, gratuit : la vidéo a fait beaucoup plus de vues que son créateur n'a
 * d'abonnés, ou beaucoup de vues pour un petit compte.
 */
export function passeFiltreGrossier(m, s) {
  return m.vues >= s.vuesParAbonne * m.abonnes || (m.abonnes < s.petitCompteAbonnes && m.vues >= s.vuesPetitCompte);
}

/**
 * Référence gratuite : likes de la vidéo rapportés à la moyenne de likes du créateur (total de
 * ses likes / nombre de vidéos). Rend « gagnante », « ecartee » ou « mediane » (il faut la
 * médiane de ses vues pour trancher). La moyenne est tirée vers le haut par les vidéos virales :
 * la dépasser de 10 fois est une vraie surperformance.
 */
export function classerParLikes(m, s) {
  if (!m.videosCreateur || !m.likesCreateur) return { verdict: "mediane", ratioLikes: null };
  const ratioLikes = m.likes / (m.likesCreateur / m.videosCreateur);
  if (ratioLikes >= s.ratioLikesGagnant) return { verdict: "gagnante", ratioLikes };
  if (ratioLikes < s.ratioLikesEcarte) return { verdict: "ecartee", ratioLikes };
  return { verdict: "mediane", ratioLikes };
}

const pseudo = (g) => g.annonceur.replace(/^@/, "");

/** Multiplicateur rapporté au seuil de sa base : 1 = tout juste gagnante. */
export const margeAuSeuil = (sp, s) =>
  sp.multiplicateur / (sp.base === "mediane" ? s.multiplicateurMediane : s.ratioLikesGagnant);

function lireMedianes(racine) {
  const chemin = join(racine, "donnees", "medianes-tiktok.json");
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
}

export const tiktok = {
  id: "tiktok_organique",
  libelle: "TikTok organique",
  critere: "surperformance face à la médiane du créateur",

  cleRecherche: (r) => `tiktok:${r.type === "sonde" ? "motcle" : r.type}:${r.valeur}`,

  coutMax(r, config) {
    const p = config.couts.apifyTiktok.clockworks;
    return p.parRun + r.limite * prixParResultat(p, r.type);
  },

  /**
   * Recherches de la semaine : hashtags d'abord, comptes suivis, mots-clés actifs et en sonde. Un compte suivi
   * est relevé sur `nombreCompte(compte)` contenus (lib/vus.mjs : sa base à la première collecte, les plus
   * récents ensuite) ; sans registre, sur `videosParCompte`.
   */
  planifier({ config, motsCles, nombreCompte = () => config.tiktok.videosParCompte }) {
    const t = config.tiktok;
    const pays = t.pays;
    const cleEtat = `tiktok_organique:${pays}`;
    const plan = motsCles.planifier(cleEtat, t.motsCles, config.exploration);
    const sondes = [];
    let reste = t.budgetSondeUsd;
    let sondeCoupee = null;
    for (const motCle of plan.sondes) {
      const r = { pays, type: "sonde", origine: "motcle", valeur: motCle, motCle, limite: t.sondeVideos };
      const cout = this.coutMax(r, config);
      if (cout > reste + 1e-9) {
        sondeCoupee = `plafond de sonde atteint, reportés : ${plan.sondes.slice(sondes.length).join(", ")}`;
        break;
      }
      reste -= cout;
      sondes.push(r);
    }
    const recherches = [
      ...t.hashtags.map((h) => ({ pays, type: "hashtag", origine: "hashtag", valeur: h, limite: t.videosParHashtag })),
      ...t.comptes.map((c) => ({ pays, type: "compte", origine: "compte", valeur: c, limite: nombreCompte(c) })),
      ...plan.normaux.map((m) => ({ pays, type: "motcle", origine: "motcle", valeur: m, motCle: m, limite: t.videosParMotCleSpecifique[m] ?? t.videosParMotCle })),
      ...sondes,
    ];
    return [{ pays, cleEtat, libelle: `TikTok ${pays}`, recherches, plan, sondes, sondeCoupee }];
  },

  async chercher({ pays, recherches, config, cles, plafondUsd, aujourdhui }) {
    if (!cles.apify) throw new Error("APIFY_TOKEN absent du .env : collecte impossible");
    const t = config.tiktok;
    const p = config.couts.apifyTiktok.clockworks;
    const parRecherche = new Map(recherches.map((r) => [this.cleRecherche(r), []]));
    const journal = [];
    let reserve = 0;
    let cout = 0;
    let payees = 0;
    const limiteDate = aujourdhui.getTime() - t.fenetreJours * JOUR_MS;

    await parLots(recherches, 3, async (r) => {
      const cle = this.cleRecherche(r);
      const max = this.coutMax(r, config);
      if (reserve + max > plafondUsd) {
        journal.push({ url: cle, pubs: 0, raison: "plafond atteint" });
        return;
      }
      reserve += max;
      const entree = { resultsPerPage: r.limite, shouldDownloadSlideshowImages: true };
      if (r.type === "hashtag") Object.assign(entree, { hashtags: [r.valeur], oldestPostDateUnified: `${t.fenetreJours} days` });
      else if (r.type === "compte") Object.assign(entree, { profiles: [r.valeur], profileSorting: "latest", excludePinnedPosts: true, oldestPostDateUnified: `${t.fenetreJours} days` });
      // Recherche : sans filtre de date payant, la date est filtrée ici.
      else Object.assign(entree, { searchQueries: [r.valeur], searchSection: "/video" });
      try {
        const run = await lancerRun({
          token: cles.apify, actor: ACTORS.clockworks, entree, maxItems: r.limite,
          plafondUsd: Math.max(PLAFOND_MIN_CLOCKWORKS, max), garder: estUneVideo, delaiMaxMs: 10 * 60_000,
        });
        cout += p.parRun + run.items.length * prixParResultat(p, r.type);
        payees += run.items.length;
        const gardes = run.items
          .map((i) => depuisTiktok(i, pays, aujourdhui))
          // Organique seulement, et publié dans la fenêtre.
          .filter((c) => !c.publicite && new Date(c.debut).getTime() >= limiteDate);
        parRecherche.get(cle).push(...gardes);
        journal.push({ url: cle, pubs: gardes.length });
      } catch (erreur) {
        journal.push({ url: cle, pubs: 0, raison: erreur.message });
      }
    });
    return { parRecherche, cout, payees, journal, collecteur: "apify:clockworks" };
  },

  /**
   * Gagnantes, en trois temps pour limiter le coût :
   *   1. ratio de likes face à la moyenne du créateur, gratuit, sur toutes les vidéos :
   *      ≥ ratioLikesGagnant gagnante ; < ratioLikesEcarte écartée, sauf si la vidéo a au moins
   *      autant de vues que le créateur a d'abonnés : elle est alors « repêchée » vers la médiane ;
   *   2. entre les deux seulement : filtre grossier gratuit (vues face aux abonnés) ;
   *   3. pour les ambiguës qui le passent et les repêchées : médiane des vues des dernières vidéos
   *      du créateur (en cache 30 jours, medianesMaxParExecution au plus) ; gagnante à
   *      multiplicateurMediane fois cette médiane.
   * Le filtre grossier ne passe pas en premier : les vues d'un compte moyen ou gros restent
   * normalement sous ses abonnés, et il écartait leurs surperformances avant tout calcul.
   * Le repêchage vient de la moyenne de likes, calculée sur toute la carrière du créateur : un
   * ancien succès la gonfle et ferait écarter une vraie surperformance récente.
   * Enregistrements / vues et partages / vues sont calculés pour le rapport, sans servir de critère.
   */
  async selectionner({ groupes, config, cles, budget, dryRun, racine, date }) {
    const s = config.tiktok.surperformance;
    const p = config.couts.apifyTiktok.clockworks;
    const notes = { ambigues: 0, candidates: 0, gagnantesParLikes: 0, ecarteesParLikes: 0, repechees: 0, medianesEnCache: 0, medianesCalculees: 0, medianesReportees: 0, cout: 0, estimation: 0 };
    const gagnants = [];
    const aMesurer = [];

    for (const g of groupes) {
      const m = g.representante.metriques;
      g.metriques = { ...m, enregistrementsParVue: m.vues ? m.enregistrements / m.vues : 0, partagesParVue: m.vues ? m.partages / m.vues : 0 };
      const { verdict, ratioLikes } = classerParLikes(m, s);
      g.surperformance = { base: "likes", ratioLikes, multiplicateur: ratioLikes, mediane: null };
      if (verdict === "gagnante") {
        notes.gagnantesParLikes++;
        gagnants.push(g);
      } else if (verdict === "ecartee") {
        if (m.vues < m.abonnes) notes.ecarteesParLikes++;
        else {
          notes.repechees++;
          aMesurer.push(g);
        }
      } else {
        notes.ambigues++;
        if (!passeFiltreGrossier(m, s)) continue;
        notes.candidates++;
        aMesurer.push(g);
      }
    }

    const chemin = join(racine, "donnees", "medianes-tiktok.json");
    const cache = lireMedianes(racine);
    const frais = (c) => c && (Date.parse(date) - Date.parse(c.date)) / JOUR_MS < s.cacheMedianeJours;
    const createurs = [...new Set(aMesurer.map(pseudo))];
    const aCalculer = createurs.filter((c) => !frais(cache[c]));
    notes.medianesEnCache = createurs.length - aCalculer.length;
    const coutParCreateur = s.videosMediane * p.parVideo;
    let lot = aCalculer.slice(0, s.medianesMaxParExecution);
    while (lot.length && !dryRun && !budget.peut(p.parRun + lot.length * coutParCreateur)) lot = lot.slice(0, -1);
    notes.medianesReportees = aCalculer.length - lot.length;
    notes.estimation = lot.length ? p.parRun + lot.length * coutParCreateur : 0;

    if (lot.length && !dryRun) {
      const idsCandidats = new Set(aMesurer.map((g) => g.representante.id));
      const run = await lancerRun({
        token: cles.apify, actor: ACTORS.clockworks, garder: estUneVideo, delaiMaxMs: 15 * 60_000,
        entree: { profiles: lot, resultsPerPage: s.videosMediane, profileSorting: "latest", excludePinnedPosts: true },
        maxItems: lot.length * s.videosMediane,
        plafondUsd: Math.max(PLAFOND_MIN_CLOCKWORKS, notes.estimation),
      });
      notes.cout = p.parRun + run.items.length * p.parVideo;
      budget.ajouter("apify", notes.cout);
      for (const createur of lot) {
        // La vidéo candidate elle-même ne compte pas dans la référence de son créateur.
        const vues = run.items
          .filter((i) => i.authorMeta?.name === createur && !idsCandidats.has(String(i.id)))
          .map((i) => i.playCount ?? 0);
        if (vues.length) cache[createur] = { date, mediane: mediane(vues), videos: vues.length };
      }
      notes.medianesCalculees = lot.length;
      writeFileSync(chemin, JSON.stringify(cache, null, 1));
    }

    for (const g of aMesurer) {
      const c = cache[pseudo(g)];
      if (!frais(c) || !c.mediane) continue;
      const multiplicateur = g.metriques.vues / c.mediane;
      g.surperformance = { ...g.surperformance, base: "mediane", mediane: c.mediane, multiplicateur };
      if (multiplicateur >= s.multiplicateurMediane) gagnants.push(g);
    }
    // Deux bases, deux échelles : on classe sur la marge au-dessus du seuil de chaque base
    // (×20 likes pour un seuil de 10 vaut ×10 vues pour un seuil de 5), jamais sur le chiffre brut.
    for (const g of gagnants) g.surperformance.marge = margeAuSeuil(g.surperformance, s);
    gagnants.sort((a, b) => b.surperformance.marge - a.surperformance.marge);
    return { gagnants, notes };
  },

  /** Fichier vidéo des gagnantes à analyser : apidojo (par lots de 10), puis clockworks en secours. */
  async completer({ gagnants, config, cles, budget, gestionnaire, forcerSecours = false }) {
    const videos = gagnants.filter((g) => g.representante.format === "video" && !g.representante.videoUrl);
    const token = gestionnaire ? gestionnaire.courante()?.token : cles?.apify;
    if (!videos.length || !token) return;
    const prix = config.couts.apifyTiktok;
    const coutApidojo = videos.length * prix.apidojo.parVideo;
    // `forcerSecours` : apidojo gratuit ne rend l'URL vidéo que sur les tout premiers runs d'un
    // compte, puis renvoie `noResults` (cap d'essai / throttling TikTok, mesuré le 30/09 : la même
    // vidéo passe de « URL OK » à « noResults » sur la même clé en quelques minutes). Sur du volume
    // il ne résout rien et fait perdre ~30 s par lot. On le saute alors pour aller droit à clockworks.
    if (!forcerSecours && budget.peut(coutApidojo)) {
      // apidojo/tiktok-scraper plafonne à ~10 vidéos résolues par run : on découpe en lots de 10
      // (frais de run apidojo = 0 $), sinon le reste tombe sur le secours clockworks, ~17× plus cher.
      const parId = new Map();
      let resolus = 0;
      for (let i = 0; i < videos.length; i += 10) {
        const lot = videos.slice(i, i + 10);
        let run;
        try {
          run = await lancerRun({
            token, gestionnaire, actor: ACTORS.apidojo, garder: (x) => Boolean(x.id),
            entree: { startUrls: lot.map((g) => g.representante.lien), maxItems: lot.length },
            maxItems: lot.length, plafondUsd: Math.max(0.01, lot.length * prix.apidojo.parVideo * 2),
          });
        } catch (e) {
          // Plus de .catch silencieux : un échec apidojo doit se voir (incident 30/09).
          console.error(`[apidojo] lot ${Math.floor(i / 10) + 1} en échec : ${(e.message ?? "").slice(0, 200)}`);
          run = { items: [] };
        }
        budget.ajouter("apify", run.items.length * prix.apidojo.parVideo);
        for (const it of run.items) {
          const url = it.video?.url;
          if (url) { parId.set(String(it.id), url); resolus += 1; }
        }
      }
      for (const g of videos) g.representante.videoUrl = parId.get(g.representante.id) ?? null;
      // « 0 (ou peu) résolu sur N » = échec visible : apidojo tourne mais ne rend pas d'URL vidéo
      // (compte Apify dont le tier gratuit n'inclut plus le téléchargement — cas de la clé 3 le 30/09).
      // On le signale avant de basculer sur le secours clockworks (~17× plus cher).
      if (resolus < videos.length) {
        console.error(`[apidojo] ${resolus}/${videos.length} vidéos résolues (URL présente) — ${videos.length - resolus} → secours clockworks. Vérifier la clé Apify si 0 résolu.`);
      }
    }
    const manquantes = videos.filter((g) => !g.representante.videoUrl);
    const coutSecours = prix.clockworks.parRun + manquantes.length * (prix.clockworks.parVideo + prix.telechargement);
    if (!manquantes.length || !budget.peut(coutSecours)) return;
    const run = await lancerRun({
      token, gestionnaire, actor: ACTORS.clockworks, garder: estUneVideo,
      entree: { postURLs: manquantes.map((g) => g.representante.lien), shouldDownloadVideos: true },
      maxItems: manquantes.length, plafondUsd: Math.max(PLAFOND_MIN_CLOCKWORKS, coutSecours),
    }).catch(() => ({ items: [] }));
    budget.ajouter("apify", prix.clockworks.parRun + run.items.length * (prix.clockworks.parVideo + prix.telechargement));
    for (const g of manquantes) {
      const item = run.items.find((i) => String(i.id) === g.representante.id);
      // Fichier rangé dans le stockage Apify du run : il se lit avec le jeton.
      if (item?.mediaUrls?.[0]) Object.assign(g.representante, { videoUrl: item.mediaUrls[0], mediaApify: true });
    }
  },

  /**
   * Commentaires les plus likés des gagnantes analysées, par id de post. scrapeforge (économique)
   * en primaire ; clockworks en secours si le run échoue ou revient totalement vide alors que des
   * gagnantes populaires ont bien des commentaires (anomalie de l'actor, pas des vidéos sans
   * commentaire). Les deux partagent le même schéma d'entrée ; la sortie est ramenée à la forme
   * commune par `depuisCommentaire`.
   */
  async commentaires({ gagnants, config, cles, budget, gestionnaire, tailleLot = 15, ordre = ["scrapeforge", "clockworks"], delaiPremierMs = null }) {
    const n = config.tiktok.commentairesParVideo;
    // Multi-clés (comme les vidéos) : clé courante de l'ordre + bascule auto sur quota épuisé (402), sinon la seule
    // cles.apify. Évite de buter sur une clé de base déjà à sec.
    const token = gestionnaire ? gestionnaire.courante()?.token : cles?.apify;
    if (!gagnants.length || !token) return new Map();
    const garder = (i) => Boolean((i.commentId ?? i.cid) && i.text);
    // Lots : scrapeforge plafonne le nb de posts traités par run (mesuré le 30/09 : ~26 posts sur 190
    // en un seul run, le reste rendu vide).
    const enLots = (arr) => { const o = []; for (let i = 0; i < arr.length; i += tailleLot) o.push(arr.slice(i, i + tailleLot)); return o; };
    const items = [];
    let manquants = gagnants;

    // Chaque actor ne reçoit que les posts encore sans commentaire. Le premier est coupé après `delaiPremierMs`, tous
    // ses lots compris : ce qu'il a déjà rendu est gardé, le reste passe au suivant.
    for (const [rang, nom] of ordre.entries()) {
      if (!manquants.length) break;
      const { actor, prix, plafondMin } = actorCommentaires(nom, config.couts.apifyTiktok);
      if (rang) console.error(`[commentaires] ${manquants.length}/${gagnants.length} posts sans commentaire → secours ${nom}.`);
      const fin = rang === 0 && delaiPremierMs != null ? Date.now() + delaiPremierMs : null;
      for (const [i, groupe] of enLots(manquants).entries()) {
        if (fin != null && Date.now() >= fin) break;
        // Budget court : moins de commentaires par post plutôt que des posts sans aucun.
        const parPost = Math.min(n, Math.floor((budget.reste() + 1e-9) / (groupe.length * prix)));
        if (parPost < Math.min(n, COMMENTAIRES_MIN)) { console.error(`[commentaires] ${nom} : budget insuffisant (${budget.reste().toFixed(3)} $), ${manquants.length - i * tailleLot} posts restent sans commentaire.`); break; }
        const max = groupe.length * parPost;
        try {
          const run = await lancerRun({
            token, gestionnaire, actor, garder,
            entree: { postURLs: groupe.map((g) => g.representante.lien), commentsPerPost: parPost, maxRepliesPerComment: 0 },
            maxItems: max, plafondUsd: Math.max(plafondMin, max * prix), couperMs: fin == null ? null : Math.max(0, fin - Date.now()),
          });
          items.push(...run.items);
          budget.ajouter("apify", run.items.length * prix);
          if (run.coupe) console.error(`[commentaires] ${nom} coupé après ${Math.round(delaiPremierMs / 60_000)} min : ${run.items.length} commentaires gardés.`);
        } catch (e) {
          console.error(`[commentaires] ${nom}, lot ${i + 1} en échec : ${(e.message ?? "").slice(0, 200)}`);
        }
      }
      const servis = new Set(items.map((it) => String(depuisCommentaire(it).videoId)));
      manquants = gagnants.filter((g) => !servis.has(String(g.representante.id)));
    }

    const normalises = items.map(depuisCommentaire);
    const parPost = new Map();
    for (const g of gagnants) {
      const id = g.representante.id;
      const siens = normalises.filter((c) => String(c.videoId) === String(id));
      parPost.set(id, siens.sort((a, b) => b.diggCount - a.diggCount).slice(0, n));
    }
    return parPost;
  },

  // --- Collecte pour le moteur (banc Phase 0) ---------------------------------------------------
  // Le moteur ne lit les contenus QUE par ces méthodes : elles rendent le format commun
  // (depuisTiktok) et gardent tout appel Apify ici, dans la source. `plafondUsd` borne la charge
  // réelle du run (maxTotalChargeUsd) ; le coût réel du run est lu sur l'API (usageTotalUsd) et
  // retombe sur l'estimation si illisible. Additif : la veille hebdomadaire n'appelle rien de ceci.

  /**
   * Profil complet d'un créateur : les `nombre` derniers contenus (vidéos ET carrousels) au format
   * commun, plus les items bruts (pour l'audit champ×remplissage du §5.1) et le coût réel. Les
   * épinglées sont gardées par défaut (le banc doit pouvoir les repérer) ; la date n'est pas filtrée.
   * `tri` : « latest » (défaut) ou « oldest » (premières vidéos du compte). `telecharger` : les
   * fichiers vidéo sont rangés dans le stockage du run (`mediaUrls`, lecture avec le jeton), ce qui
   * évite de repayer la résolution des URL ensuite. Inactifs par défaut (Kairn inchangé).
   */
  async collecterProfil({ compte, pays, nombre, cles, gestionnaire, plafondUsd, aujourdhui, avecEpinglees = true, tri = "latest", telecharger = false }) {
    const token = gestionnaire ? gestionnaire.courante()?.token : cles?.apify;
    if (!token) throw new Error("aucune clé Apify disponible : collecte impossible");
    const run = await lancerRun({
      token,
      gestionnaire,
      actor: ACTORS.clockworks,
      garder: estUneVideo,
      delaiMaxMs: 15 * 60_000,
      entree: {
        profiles: [compte],
        resultsPerPage: nombre,
        profileSorting: tri,
        excludePinnedPosts: !avecEpinglees,
        shouldDownloadSlideshowImages: true,
        ...(telecharger ? { shouldDownloadVideos: true } : {}),
      },
      maxItems: nombre,
      plafondUsd,
    });
    // Coût lu avec la clé qui a réellement servi le run (après une éventuelle bascule).
    const tokenServi = gestionnaire ? gestionnaire.cles.find((c) => c.nom === run.cle)?.token ?? token : token;
    return {
      contenus: run.items.map((i) => depuisTiktok(i, pays, aujourdhui)),
      bruts: run.items,
      coutReel: await coutRun(tokenServi, run.runId, { resultats: run.items.length }),
      runId: run.runId,
      statut: run.statut,
      cle: run.cle,
    };
  },

  /**
   * Recherches ciblées (hashtags / mots-clés) pour découvrir des créateurs, au format commun.
   * `termes` : [{ type: "hashtag"|"motcle", valeur }]. Multi-clés via `gestionnaire`. Rend
   * { contenus, journal } — les contenus portent `_terme` (la recherche d'origine).
   */
  async rechercher({ termes, pays, nombre, cles, gestionnaire, aujourdhui, fenetreJours = 90 }) {
    const token = gestionnaire ? gestionnaire.courante()?.token : cles?.apify;
    if (!token) throw new Error("aucune clé Apify disponible : recherche impossible");
    const contenus = [];
    const journal = [];
    for (const t of termes) {
      const entree =
        t.type === "hashtag"
          ? { hashtags: [t.valeur], resultsPerPage: nombre, oldestPostDateUnified: `${fenetreJours} days` }
          : { searchQueries: [t.valeur], searchSection: "/video", resultsPerPage: nombre };
      try {
        const run = await lancerRun({
          token, gestionnaire, actor: ACTORS.clockworks, garder: estUneVideo,
          entree, maxItems: nombre, delaiMaxMs: 10 * 60_000,
          plafondUsd: Math.max(PLAFOND_MIN_CLOCKWORKS, nombre * 0.005 + 0.001),
        });
        const gardes = run.items
          .map((i) => ({ ...depuisTiktok(i, pays, aujourdhui), _terme: t.valeur }))
          .filter((c) => !c.publicite);
        contenus.push(...gardes);
        journal.push({ terme: t.valeur, contenus: gardes.length, cle: run.cle });
      } catch (e) {
        journal.push({ terme: t.valeur, erreur: (e.message ?? "").slice(0, 100) });
      }
    }
    return { contenus, journal };
  },

  /** Contenus précis par URL de post (vidéos fournies à la main), au format commun. */
  async collecterPosts({ urls, pays, cles, plafondUsd, aujourdhui }) {
    if (!cles.apify) throw new Error("APIFY_TOKEN absent : collecte impossible");
    const run = await lancerRun({
      token: cles.apify,
      actor: ACTORS.clockworks,
      garder: estUneVideo,
      delaiMaxMs: 15 * 60_000,
      entree: { postURLs: urls, shouldDownloadSlideshowImages: true },
      maxItems: urls.length,
      plafondUsd,
    });
    return {
      contenus: run.items.map((i) => depuisTiktok(i, pays, aujourdhui)),
      bruts: run.items,
      coutReel: await coutRun(cles.apify, run.runId, { resultats: run.items.length }),
      runId: run.runId,
      statut: run.statut,
    };
  },
};
