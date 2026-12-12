// moteur/sources/gagnants-trouves.mjs
// Ce que la découverte et les comptes suivis partagent : lancer un run clockworks, et accueillir un gagnant v3.
// Accueillir un gagnant : s'il a déjà une fiche, elle reçoit un relevé ; sinon, dans ce qui reste du plafond du poste,
// sa vidéo est transcrite si TikTok ne donne pas de sous-titres et ses commentaires sont relevés ; puis il entre dans la file des fiches (savoir/depuis-veille.mjs) et dans
// donnees/brut/tiktok/gagnants.jsonl, d'où sortent les propositions hebdomadaires de mots-clés (sources/hebdo.mjs).

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { coutRun, lancerRun } from "../lib/apify.mjs";
import { creerBudget } from "../lib/budget-veille.mjs";
import { BRUT_TIKTOK, RACINE_STUDIO } from "../lib/chemins.mjs";
import { lireConfig } from "../lib/config-veille.mjs";
import { tiktok } from "../lib/sources/tiktok.mjs";
import { mesurerVideo } from "../lib/video.mjs";
import { ajouterReleveFiche, fichesExistantes, lireFile, lireSousTitres, mettreEnFile } from "../savoir/depuis-veille.mjs";

export const FICHIER_GAGNANTS = join(BRUT_TIKTOK, "gagnants.jsonl");
const ACTOR = "clockworks~tiktok-scraper";
const PLAFOND_MIN_RUN = 0.5; // clockworks refuse un plafond de run plus bas ; la facture reste à l'item

/**
 * Run clockworks. Rend { items, cout } ; `estimation` sert de coût quand la facture n'est pas encore lisible, et de
 * base au plafond du run.
 */
export async function runClockworks(g, entree, maxItems, estimation) {
  const run = await lancerRun({ token: g.courante()?.token, gestionnaire: g, actor: ACTOR, entree, maxItems, plafondUsd: Math.max(PLAFOND_MIN_RUN, estimation * 1.5), garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 15 * 60_000 });
  const cout = await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId, { resultats: run.items.length });
  return { items: run.items, cout: cout ?? estimation };
}

/** Commentaires les plus aimés des gagnants : { id: [{ texte, likes }] } et coût. Un échec n'empêche pas la fiche. */
export async function releverCommentaires({ compte, gagnants, gestionnaire, plafond }) {
  const budget = creerBudget(plafond);
  const config = lireConfig(join(RACINE_STUDIO, "moteur"), compte);
  const parPost = await tiktok.commentaires({ gagnants: gagnants.map((g) => ({ representante: { id: g.id, lien: g.contenu.lien } })), config, cles: {}, budget, gestionnaire })
    .catch((e) => (console.error(`  commentaires : échec (${String(e.message).slice(0, 120)})`), new Map()));
  return { parId: Object.fromEntries([...parPost].map(([id, cs]) => [id, cs.map((c) => ({ texte: c.text, likes: c.diggCount }))])), cout: budget.total() };
}

/**
 * Vidéos gagnantes sans sous-titres automatiques (une sur deux environ) : fichier retrouvé (apidojo, clockworks en
 * secours), transcrit par Whisper et découpé en plans (lib/video.mjs), comme dans la veille complète. Environ 0,002 $
 * par vidéo. Rend { parId: { id: { transcription, plans: [{ t, base64 }] } }, cout } ; un échec laisse le contenu sans.
 */
export async function regarderVideos({ compte, gagnants, gestionnaire, plafond }) {
  const moteur = join(RACINE_STUDIO, "moteur");
  const config = lireConfig(moteur, compte);
  const budget = creerBudget(plafond);
  const groupes = gagnants.map((g) => ({ representante: { id: g.id, lien: g.contenu.lien, format: "video", videoUrl: null }, duree: g.contenu.metriques?.duree ?? 60 }));
  const parId = {};
  await tiktok.completer({ gagnants: groupes, config, cles: {}, budget, gestionnaire }).catch((e) => console.error(`  vidéos : échec (${String(e.message).slice(0, 120)})`));
  for (const { representante: r, duree } of groupes) {
    const stt = (duree / 3600) * config.couts.groqUsdParHeure;
    if (!r.videoUrl || !budget.peut(stt)) continue;
    try {
      const m = await mesurerVideo({ url: r.videoUrl, racine: moteur, id: r.id, reglages: config.video, entetes: r.mediaApify ? { Authorization: `Bearer ${gestionnaire.courante().token}` } : undefined });
      if (m.transcription) budget.ajouter("groq", stt);
      parId[r.id] = { transcription: m.transcription?.length ? m.transcription.map(({ start, end, text }) => ({ start, end, text })) : null, plans: m.plan_images };
    } catch (e) { console.error(`  vidéo ${r.id} : échec (${String(e.message).slice(0, 120)})`); }
  }
  return { parId, cout: budget.total() };
}

/** Le jugement v3 gardé avec un gagnant. Pur. */
export const jugementDe = (s) => ({ statut: s.statut, aussiUtilite: Boolean(s.aussiUtilite), ratio: s.ratio, base: s.base, nBase: s.nBase, enreg: s.enreg, partages: s.partages });

/** Ce qu'un passage journalise d'un gagnant. Pur. */
export const resumeGagnant = (g) => ({ id: g.id, lien: g.contenu.lien, createur: g.createur, langue: g.langue, cible: g.cible, statut: g.jugement.statut, ratio: g.jugement.ratio, motcle: g.contenu.motcle ?? null, le: g.le });

const services = {
  fiches: fichesExistantes, file: lireFile, relever: ajouterReleveFiche, sousTitres: lireSousTitres, videos: regarderVideos, commentaires: releverCommentaires, mettreEnFile,
  archiver: (lignes) => { mkdirSync(dirname(FICHIER_GAGNANTS), { recursive: true }); appendFileSync(FICHIER_GAGNANTS, lignes.map((l) => `${JSON.stringify(l)}\n`).join("")); },
};

/**
 * Accueille des gagnants { id, createur, langue, cible, decouvert_par, le, jugement, contenu, transcription? }.
 * Rend { nouveaux, cout } : `nouveaux` = ceux qui n'avaient ni fiche ni place dans la file.
 */
export async function accueillirGagnants({ gagnants, compte, gestionnaire, plafond, s = services }) {
  if (!gagnants.length) return { nouveaux: [], cout: 0 };
  const fiches = s.fiches();
  const file = s.file();
  for (const g of gagnants) if (fiches.has(g.id)) s.relever(fiches.get(g.id), g.contenu, g.le);
  const nouveaux = [...new Map(gagnants.filter((g) => !fiches.has(g.id) && !file[g.id]).map((g) => [g.id, g])).values()];
  if (!nouveaux.length) return { nouveaux, cout: 0 };
  const transcrits = [];
  for (const g of nouveaux) transcrits.push({ ...g, transcription: g.transcription ?? (g.contenu.format === "video" ? await s.sousTitres(g.contenu) : null) });
  let cout = 0;
  const muettes = transcrits.filter((g) => g.contenu.format === "video" && !g.transcription);
  const vues = muettes.length && plafond > 0 ? await s.videos({ compte, gagnants: muettes, gestionnaire, plafond }) : { parId: {}, cout: 0 };
  cout += vues.cout;
  const paroles = plafond - cout > 0 ? await s.commentaires({ compte, gagnants: nouveaux, gestionnaire, plafond: plafond - cout }) : { parId: {}, cout: 0 };
  cout += paroles.cout;
  const complets = transcrits.map((g) => ({ ...g, ...(vues.parId[g.id] ?? {}), commentaires: paroles.parId[g.id] ?? [] }));
  await s.mettreEnFile(complets);
  s.archiver(complets.map((g) => ({ ...resumeGagnant(g), decouvert_par: g.decouvert_par, texte: g.contenu.texte, hashtags: g.contenu.hashtags, commentaires: g.commentaires.slice(0, 10).map((c) => c.texte) })));
  return { nouveaux, cout };
}

export function lireGagnants(fichier = FICHIER_GAGNANTS) {
  return existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
}
