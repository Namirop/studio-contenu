// moteur/sources/gagnants-trouves.mjs
// Ce que la découverte et les comptes suivis partagent :
//   - lancer un run (clockworks pour les vidéos et les profils, scrapingmonkey pour les posts photo) ;
//   - traiter la collecte d'un créateur : trier toutes ses vidéos, les juger aux critères v3, tenir sa base ;
//   - accueillir un gagnant : un relevé s'il a déjà une fiche, sinon une place dans la file des fiches
//     (savoir/depuis-veille.mjs), sans rien payer ;
//   - compléter la file (transcription Whisper, commentaires) dans ce qui reste du plafond du poste : ce qui dépasse
//     attend le passage suivant, sans être perdu.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { coutRun, lancerRun } from "../lib/apify.mjs";
import { creerBudget, prixTranscription } from "../lib/budget-veille.mjs";
import { BRUT_TIKTOK, RACINE_STUDIO } from "../lib/chemins.mjs";
import { lireConfig } from "../lib/config-veille.mjs";
import { nosComptes } from "../lib/compte.mjs";
import { actorCommentaires, depuisTiktok, tiktok } from "../lib/sources/tiktok.mjs";
import { AUCUNE, AUTRE_LANGUE, INCERTAINE, trierParCible } from "../lib/tri-cibles.mjs";
import { estExclu, lireVeilleCompte } from "../lib/veille-compte.mjs";
import { mesurerVideo } from "../lib/video.mjs";
import { ajouterReleveFiche, completerMatiere, fichesExistantes, incompletes, lireFile, mettreEnFile } from "../savoir/depuis-veille.mjs";
import { STATUTS, STATUTS_GAGNANTS, plancherDe, statutsCreateur } from "./gagnants.mjs";

export const DOSSIER_BASES = join(BRUT_TIKTOK, "bases");
export const PAYS = { fr: "FR", en: "US" };
const CLOCKWORKS = "clockworks~tiktok-scraper";
const PHOTOS = "scrapingmonkey~tiktok-scraper";
const PLAFOND_MIN_RUN = 0.5; // clockworks refuse un plafond de run plus bas ; la facture reste à l'item
const BASE_MAX = 60; // contenus gardés par créateur dans sa base

const ecrireJson = (f, x) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
export const lireBase = (createur) => { const f = join(DOSSIER_BASES, `${createur}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
export const estGagnant = (statut) => STATUTS_GAGNANTS.has(statut);

// ---------------------------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------------------------

const jetonDe = (g, run) => g.cles.find((k) => k.nom === run.cle)?.token;

/** Run clockworks. Rend { items, cout } ; `estimation` sert de coût quand la facture n'est pas encore lisible. */
export async function runClockworks(g, entree, maxItems, estimation) {
  const run = await lancerRun({ token: g.courante()?.token, gestionnaire: g, actor: CLOCKWORKS, entree, maxItems, plafondUsd: Math.max(PLAFOND_MIN_RUN, estimation * 1.5), garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 15 * 60_000 });
  return { items: run.items, cout: (await coutRun(jetonDe(g, run), run.runId, { resultats: run.items.length })) ?? estimation };
}

/**
 * Recherche de posts photo (carrousels), que clockworks ne rend pas. L'actor échoue un run sur cinq environ : un
 * second essai, puis une erreur.
 */
export async function runPhotos(g, { requete, langue }, maxItems, estimation) {
  let cout = 0;
  for (let essai = 1; ; essai++) {
    const run = await lancerRun({
      token: g.courante()?.token, gestionnaire: g, actor: PHOTOS, maxItems, plafondUsd: estimation * 1.5, garder: (i) => Boolean(i.id && i.username), delaiMaxMs: 8 * 60_000,
      entree: { mode: "searchPhotos", searchTerms: [requete], maxResults: maxItems, maxTotalResults: maxItems, country: PAYS[langue], language: langue },
    });
    cout += (await coutRun(jetonDe(g, run), run.runId, { resultats: run.items.length })) ?? (run.items.length ? estimation : 0);
    if (run.items.length || run.statut === "SUCCEEDED") return { items: run.items, cout };
    if (essai === 2) throw Object.assign(new Error(`recherche photo en échec deux fois (${run.statut})`), { cout });
  }
}

// ---------------------------------------------------------------------------------------------
// Un créateur
// ---------------------------------------------------------------------------------------------

/** Contenu au format des critères gagnant (sources/gagnants.mjs) depuis le format commun. Pur. */
export const versCriteres = (c) => ({
  ...c, dateMs: Date.parse(c.debut), isPinned: Boolean(c.isPinned),
  vues: c.metriques?.vues ?? 0, enregistrements: c.metriques?.enregistrements ?? 0, partages: c.metriques?.partages ?? 0,
});

/** Le jugement v3 gardé avec un gagnant. Pur. */
export const jugementDe = (s) => ({ statut: s.statut, aussiUtilite: Boolean(s.aussiUtilite), ratio: s.ratio, base: s.base, nBase: s.nBase, enreg: s.enreg, partages: s.partages });

/**
 * Base d'un créateur après une collecte : contenus fusionnés par id (la dernière mesure gagne ; la cible et la langue
 * du public déjà triées restent), les plus récents. Les paroles n'y entrent pas. Pur.
 */
export function fusionnerBase(base, contenus, { createur, langue, le }) {
  const parId = new Map((base?.contenus ?? []).map((c) => [c.id, c]));
  for (const { transcription: _paroles, ...c } of contenus) {
    const avant = parId.get(c.id);
    parId.set(c.id, { ...c, ...((c.cible ?? avant?.cible) ? { cible: c.cible ?? avant.cible, public: c.public ?? avant?.public ?? langue } : {}) });
  }
  return { createur, langue, le, contenus: [...parId.values()].sort((a, b) => (b.debut ?? "").localeCompare(a.debut ?? "")).slice(0, BASE_MAX) };
}

/**
 * Note dans les bases de leurs créateurs que des contenus ne servent aucune cible, après leur lecture complète : sans
 * fiche, la collecte suivante les reprendrait pour de nouveaux gagnants et repaierait leur matière. `ecartes` : [{ id,
 * createur }].
 */
export function ecarterDesBases(ecartes, { lire = lireBase, ecrire = (b) => ecrireJson(join(DOSSIER_BASES, `${b.createur}.json`), b) } = {}) {
  for (const [createur, l] of Map.groupBy(ecartes, (e) => e.createur)) {
    const base = lire(createur);
    const ids = new Set(l.map((e) => e.id));
    if (base?.contenus.some((c) => ids.has(c.id))) ecrire({ ...base, contenus: base.contenus.map((c) => (ids.has(c.id) ? { ...c, cible: AUCUNE } : c)) });
  }
}

/** Le contenu sert-il une cible du compte, ou pourrait-il en servir une (« incertaine ») ? Pur. */
export const peutServir = (c) => Boolean(c.cible) && c.cible !== AUCUNE && c.public !== AUTRE_LANGUE;

/** Part des `n` derniers contenus tranchés d'une base qui servent une cible ; les incertaines ne comptent pas. Pur. */
export function partDomaineBase(base, n = 30) {
  const tranches = base.contenus.filter((c) => c.cible && c.cible !== INCERTAINE).slice(0, n);
  return tranches.length ? tranches.filter(peutServir).length / tranches.length : null;
}

/**
 * Juge aux critères v3 les contenus `ids` d'une base, chacun au plancher de vues de la langue de son public. Rend
 * { gagnants, percees } : [{ contenu, jugement }], parmi ceux qui servent ou pourraient servir une cible. Pur.
 */
export function jugerBase(base, ids, criteres) {
  const enCriteres = base.contenus.map(versCriteres);
  const parLangue = Object.fromEntries(Object.keys(PAYS).map((l) => [l, new Map(statutsCreateur(enCriteres, { langue: l, criteres }).map((s) => [s.id, s]))]));
  const juges = base.contenus.filter((c) => ids.has(c.id) && peutServir(c)).map((c) => ({ contenu: c, jugement: jugementDe((parLangue[c.public] ?? parLangue[base.langue]).get(c.id)) }));
  return { gagnants: juges.filter((j) => estGagnant(j.jugement.statut)), percees: juges.filter((j) => j.jugement.statut === STATUTS.PERCEE) };
}

/**
 * Traite la collecte d'un créateur : tri des contenus encore sans cible (0 $), base mise à jour et écrite, jugement
 * de tout ce qui vient d'être relevé. Les gagnants « incertaine » d'un créateur surtout hors du domaine (moins de
 * `partMin`) ne valent pas une analyse complète : ils s'arrêtent là. Un contenu vu trop jeune est rejugé à la collecte suivante. Rend { base,
 * contenus, gagnants, percees, partDomaine } ; chaque gagnant est prêt pour `accueillirGagnants`.
 */
export async function traiterCreateur({ createur, langue, items, le, maintenant, compte, veille, criteres, decouvertPar, partMin = 0, trier = trierParCible, avant = lireBase(createur), ecrire = (b) => ecrireJson(join(DOSSIER_BASES, `${createur}.json`), b) }) {
  const contenus = items.map((i) => ({ ...depuisTiktok(i, PAYS[langue], maintenant), isPinned: Boolean(i.isPinned), langue }));
  const connus = new Map((avant?.contenus ?? []).filter((x) => x.cible).map((x) => [x.id, x]));
  const aTrier = contenus.filter((x) => !connus.has(x.id));
  const tri = aTrier.length ? await trier({ contenus: aTrier, compte, veille, secondAvis: (l) => plancherDe(l, criteres), origine: `${decouvertPar}:${createur}` }) : {};
  for (const c of aTrier) if (tri[c.id]) Object.assign(c, { cible: tri[c.id].cible, public: tri[c.id].langue });
  const base = fusionnerBase(avant, contenus, { createur, langue, le });
  ecrire(base);
  const partDomaine = partDomaineBase(base);
  const garder = ({ contenu }) => contenu.cible !== INCERTAINE || partDomaine == null || partDomaine >= partMin;
  const juges = jugerBase(base, new Set(contenus.map((c) => c.id)), criteres);
  const [gagnants, percees] = [juges.gagnants.filter(garder), juges.percees.filter(garder)];
  const paroles = new Map(contenus.map((c) => [c.id, c.transcription]));
  return { base, contenus, percees: percees.map((p) => p.contenu), partDomaine, gagnants: gagnants.map((g) => versGagnant(g, { createur, decouvertPar, le, transcription: paroles.get(g.contenu.id) })) };
}

/** Gagnant prêt pour la file. Pur. */
export const versGagnant = ({ contenu, jugement }, { createur, decouvertPar, le, transcription }) => ({ id: contenu.id, createur, langue: contenu.public && contenu.public !== AUTRE_LANGUE ? contenu.public : contenu.langue, cible: contenu.cible, decouvert_par: decouvertPar, le, jugement, contenu, ...(transcription !== undefined ? { transcription } : {}) });

// ---------------------------------------------------------------------------------------------
// Gagnants
// ---------------------------------------------------------------------------------------------

/** Ce qu'un passage journalise d'un gagnant. Pur. */
export const resumeGagnant = (g) => ({ id: g.id, lien: g.contenu.lien, createur: g.createur, langue: g.langue, cible: g.cible, statut: g.jugement.statut, ratio: g.jugement.ratio, motcle: g.contenu.motcle ?? null, mot: g.contenu.mot ?? null, le: g.le, publie_le: g.contenu.debut ?? null });

/** Commentaires les plus aimés : { parId: { id: [{ texte, likes }] }, cout }. Un échec n'empêche pas la fiche. */
export async function releverCommentaires({ compte, gagnants, gestionnaire, plafond, nombre }) {
  const budget = creerBudget(plafond);
  const config = lireConfig(join(RACINE_STUDIO, "moteur"), compte);
  config.tiktok.commentairesParVideo = nombre;
  const { ordre, delai_max_min } = lireVeilleCompte(compte).quotidien.commentaires;
  const parPost = await tiktok.commentaires({ gagnants: gagnants.map((g) => ({ representante: { id: g.id, lien: g.contenu.lien } })), config, cles: {}, budget, gestionnaire, ordre, delaiPremierMs: delai_max_min * 60_000 })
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
      budget.ajouter("groq", prixTranscription(m, config.couts));
      parId[r.id] = { transcription: m.transcription?.length ? m.transcription.map(({ start, end, text }) => ({ start, end, text })) : null, langue_parlee: m.langue_parlee, plans: m.plan_images };
    } catch (e) { console.error(`  vidéo ${r.id} : échec (${String(e.message).slice(0, 120)})`); }
  }
  return { parId, cout: budget.total() };
}

const services = { nous: nosComptes, fiches: fichesExistantes, file: lireFile, relever: ajouterReleveFiche, mettreEnFile, videos: regarderVideos, commentaires: releverCommentaires, incompletes, completerMatiere };

/**
 * Accueille des gagnants { id, createur, langue, cible, decouvert_par, le, jugement, contenu, transcription? }, sans
 * rien payer. Un post d'un de nos comptes n'entre jamais dans la base partagée. Rend ceux qui n'avaient ni fiche ni place
 * dans la file.
 */
export async function accueillirGagnants(gagnants, s = services) {
  const nous = s.nous?.() ?? new Map();
  gagnants = gagnants.filter((g) => !estExclu(nous, g.createur));
  if (!gagnants.length) return [];
  const fiches = s.fiches();
  const file = s.file();
  for (const g of gagnants) if (fiches.has(g.id)) s.relever(fiches.get(g.id), g.contenu, g.le);
  const nouveaux = [...new Map(gagnants.filter((g) => !fiches.has(g.id) && !file[g.id]).map((g) => [g.id, g])).values()];
  if (nouveaux.length) await s.mettreEnFile(nouveaux);
  return nouveaux;
}

/** Coût estimé de ce qui manque à un gagnant en file : sa vidéo à transcrire, ses commentaires. Pur. */
export function coutMatiere(m, { prix, nombre }) {
  const muette = m.contenu.format === "video" && !m.transcription?.length;
  return nombre * prix.commentaire + (muette ? prix.apidojo.parVideo + ((m.contenu.metriques?.duree ?? 60) / 3600) * prix.sttUsdParHeure : 0);
}

/**
 * Paie ce qui manque aux gagnants en file, les plus anciens d'abord, sous `plafond`. Le reste attend le passage
 * suivant. Rend { completes, enAttente, cout }.
 */
export async function completerFile({ compte, gestionnaire, plafond, nombre, prix, s = services }) {
  const attente = s.incompletes();
  const lot = [];
  let prevu = 0;
  for (const m of attente) {
    const c = coutMatiere(m, { prix, nombre });
    if (prevu + c > plafond + 1e-9) break;
    prevu += c;
    lot.push(m);
  }
  if (!lot.length) return { completes: 0, enAttente: attente.length, cout: 0 };
  const muettes = lot.filter((m) => m.contenu.format === "video" && !m.transcription?.length);
  const vues = muettes.length ? await s.videos({ compte, gagnants: muettes, gestionnaire, plafond }) : { parId: {}, cout: 0 };
  const paroles = await s.commentaires({ compte, gagnants: lot, gestionnaire, plafond: plafond - vues.cout, nombre });
  for (const m of lot) s.completerMatiere(m.id, { ...(vues.parId[m.id] ?? {}), commentaires: paroles.parId[m.id] ?? [] });
  return { completes: lot.length, enAttente: attente.length - lot.length, cout: vues.cout + paroles.cout };
}

/** Prix dont `completerFile` a besoin (moteur/config.json) ; les commentaires au prix du premier actor de `ordre`. */
export function prixMatiere(ordre) {
  const c = JSON.parse(readFileSync(join(RACINE_STUDIO, "moteur", "config.json"), "utf8")).couts;
  return { commentaire: actorCommentaires(ordre[0], c.apifyTiktok).prix, apidojo: c.apifyTiktok.apidojo, sttUsdParHeure: c.groqUsdParHeure };
}
