// moteur/sources/nos-posts.mjs
// Source « nos-posts » : compteurs publics des posts du compte, par l'actor Apify clockworks/tiktok-scraper.
//   - collecterProfils : les N derniers contenus de chaque compte TikTok du compte (import d'un historique, 1.7) ;
//   - releverPostsDus  : une requête par URL pour chaque post dû (J+1, J+2, J+7, J+30), jamais une collecte de
//                        profil (1.8). Écrit un relevé « collecte » par post rendu.
// Tout passe d'abord par un dry-run qui chiffre (prix de moteur/config.json, couts.apifyTiktok.clockworks) et
// lit le crédit restant des clés ; le plafond vient de compte.yaml. Instagram : pas de collecteur, signalé.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { clesApify, creditApify, creerGestionnaireCles, parRenouvellement } from "../lib/apify-cles.mjs";
import { coutRun, lancerRun } from "../lib/apify.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { ajouterReleves, relevesDus } from "../stats/registre.mjs";

const ACTOR = "clockworks~tiktok-scraper";
// clockworks refuse un plafond de run sous 0,50 $ : c'est une borne de sécurité, la facture reste à l'item.
const PLAFOND_MIN_RUN = 0.5;
const DOSSIER_BRUT = join(RACINE_STUDIO, "donnees", "brut", "nos-posts");

/** Prix des actors TikTok (moteur/config.json) : clockworks { parVideo, parRun }, recherche de photos { photo: { parResultat, parRun } }. */
export function prixClockworks() {
  const t = JSON.parse(readFileSync(join(RACINE_STUDIO, "moteur", "config.json"), "utf8")).couts.apifyTiktok;
  return { ...t.clockworks, photo: t.photos };
}

/** Coût estimé de `items` contenus rendus en `runs` runs. */
export const estimer = (items, runs = 1, prix = prixClockworks()) => items * prix.parVideo + runs * prix.parRun;

const usd = (n) => `${n.toFixed(3)} $`;

function clesDuCompte(compte) {
  chargerEnv(join(RACINE_STUDIO, "moteur"));
  const cles = clesApify(process.env, lireCompte(compte).apify.ordre_cles);
  if (!cles.length) throw new Error("aucune clé Apify dans le .env (noms attendus : compte.yaml, apify.ordre_cles)");
  return cles;
}

/**
 * Clés dont l'API Apify reconnaît le compte, dans l'ordre (une clé invalide ou révoquée fait refuser le run en 401,
 * ce que la rotation, prévue pour un quota épuisé, ne rattrape pas). Rend aussi les clés écartées.
 */
export async function clesValides(cles, lire = creditApify) {
  const lus = await Promise.all(cles.map(async (c) => ({ c, credit: await lire(c.token) })));
  return { valides: lus.filter((x) => x.credit?.compte).map((x) => ({ ...x.c, reste: x.credit.reste ?? null, fin: x.credit.fin ?? null })), ecartees: lus.filter((x) => !x.credit?.compte).map((x) => x.c.nom) };
}

/**
 * Gestionnaire des clés Apify valides du compte : dans l'ordre de compte.yaml, ou, quand le budget adaptatif est actif,
 * celle qui se renouvelle le plus tôt d'abord (son crédit se perdrait).
 */
export async function gestionnaire(compte) {
  const { valides, ecartees } = await clesValides(clesDuCompte(compte));
  if (ecartees.length) console.log(`Clés Apify écartées (compte introuvable) : ${ecartees.join(", ")}.`);
  if (!valides.length) throw new Error("aucune clé Apify valide");
  const a = lireVeilleCompte(compte).quotidien?.decouverte.adaptatif;
  return creerGestionnaireCles(a?.actif ? parRenouvellement(valides, a.marge_par_cle_usd) : valides);
}

/** Crédit restant de chaque clé (lecture gratuite de l'API Apify). */
export async function credits(compte) {
  return Promise.all(clesDuCompte(compte).map(async (c) => ({ nom: c.nom, ...(await creditApify(c.token)) })));
}

/**
 * Clé valide la plus créditée du compte, pour une source qui ne gère qu'une clé (pubs Meta) ; null si aucune clé
 * n'est lisible. `lus` : ce que rend credits. Pur.
 */
export const plusCreditee = (lus) => lus.filter((c) => c.compte && c.reste != null).sort((a, b) => b.reste - a.reste)[0] ?? null;

const afficherCredits = (liste) => console.log(`Crédit Apify : ${liste.map((c) => `${c.nom} ${c.reste == null ? "illisible" : usd(c.reste)}`).join(" ; ")}.`);

function sauverBrut(nom, items) {
  mkdirSync(DOSSIER_BRUT, { recursive: true });
  const f = join(DOSSIER_BRUT, nom);
  writeFileSync(f, JSON.stringify(items, null, 1));
  return f;
}

/**
 * Les `nombre` derniers contenus de chaque compte TikTok du compte (canaux tiktok-*), au format commun.
 * Dry-run : le coût maximal (nombre × comptes) et le crédit, rien d'autre.
 */
export async function collecterProfils({ compte = "kairn", nombre = 40, dryRun = true, aujourdhui = new Date() } = {}) {
  const c = lireCompte(compte);
  const canaux = Object.entries(c.canaux).filter(([, x]) => x.plateforme === "tiktok" && x.compte);
  const cout = estimer(nombre * canaux.length, canaux.length);
  const plafond = c.plafonds.collecte_profils_usd;
  console.log(`Collecte des profils : ${canaux.map(([id, x]) => `${x.compte} (${id})`).join(", ")}, ${nombre} contenus au plus chacun.`);
  console.log(`Coût maximal : ${usd(cout)} (${nombre * canaux.length} contenus × ${prixClockworks().parVideo} $ + ${canaux.length} runs), plafond ${usd(plafond)}.`);
  if (cout > plafond) throw new Error(`coût maximal ${usd(cout)} au-dessus du plafond ${usd(plafond)} : baisser --nombre`);
  afficherCredits(await credits(compte));
  if (dryRun) { console.log("[dry-run] aucun run lancé."); return null; }
  const g = await gestionnaire(compte);
  const resultat = {};
  let total = 0;
  for (const [id, x] of canaux) {
    const run = await lancerRun({
      token: g.courante().token, gestionnaire: g, actor: ACTOR, maxItems: nombre, plafondUsd: Math.max(PLAFOND_MIN_RUN, estimer(nombre, 1) * 1.5),
      garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 15 * 60_000,
      entree: { profiles: [x.compte.slice(1)], resultsPerPage: nombre, profileSorting: "latest", excludePinnedPosts: false, shouldDownloadSlideshowImages: false },
    });
    const servi = g.cles.find((k) => k.nom === run.cle)?.token;
    const reel = await coutRun(servi, run.runId, { resultats: run.items.length });
    total += reel ?? estimer(run.items.length, 1);
    const f = sauverBrut(`${aujourdhui.toISOString().slice(0, 10)}-profil-${id}.json`, run.items);
    resultat[id] = run.items.map((i) => depuisTiktok(i, x.langue === "en" ? "US" : "FR", aujourdhui));
    console.log(`  ${x.compte} : ${run.items.length} contenus (${run.statut}), coût ${reel == null ? "illisible" : usd(reel)} → ${f}`);
  }
  console.log(`Coût réel total : ${usd(total)}.`);
  return { contenus: resultat, cout: total };
}

/** Relevé d'un item clockworks au format du registre. */
export function releveDepuisItem(post, item, le) {
  const m = depuisTiktok(item, null, new Date(le)).metriques;
  return {
    post: post.id, le, age_h: Math.round((Date.parse(le) - Date.parse(post.publie_le)) / 36e5), origine: "collecte",
    vues: m.vues, likes: m.likes, commentaires: m.commentaires, partages: m.partages, enregistrements: m.enregistrements,
    prive: { passage_slide: null, temps_moyen_s: null, sources: null },
  };
}

/**
 * Relevé des posts dus. Dry-run : la liste des posts dus, ceux qu'on ne sait pas relever (Instagram, sans URL),
 * le coût et le crédit. Vrai passage : un run sur les URL dues, un relevé « collecte » par post rendu.
 * `urls` (essai) : relève ces URL-là sans rien écrire, pour vérifier ce que l'actor rend.
 */
export async function releverPostsDus({ compte = "kairn", dryRun = true, maintenant = new Date(), urls = null, isoMaintenant } = {}) {
  const c = lireCompte(compte);
  const dus = urls ? [] : relevesDus(compte, maintenant);
  const relevables = dus.filter((d) => d.post.plateforme === "tiktok" && d.post.url);
  const ecartes = dus.filter((d) => !relevables.includes(d));
  const liste = urls ?? relevables.map((d) => d.post.url);
  const plafond = c.plafonds.releve_quotidien_usd;
  const cout = liste.length ? estimer(liste.length, 1) : 0;
  if (!urls) {
    console.log(`Relevés dus : ${dus.length} (${relevables.length} relevables par URL TikTok).`);
    for (const d of relevables) console.log(`  ${d.post.id}  J+${d.echeance}  ${d.age_h} h  ${d.post.url}`);
    for (const d of ecartes) console.log(`  ${d.post.id}  J+${d.echeance}  non relevable (${d.post.plateforme === "tiktok" ? "sans URL" : "Instagram : capture ou relevé manuel"})`);
  } else console.log(`Essai sur ${urls.length} URL.`);
  console.log(`Coût : ${usd(cout)} (${liste.length} × ${prixClockworks().parVideo} $ + 1 run), plafond ${usd(plafond)} par jour.`);
  if (cout > plafond) throw new Error(`coût ${usd(cout)} au-dessus du plafond ${usd(plafond)} : relever en plusieurs jours`);
  if (!liste.length) return { releves: [], cout: 0 };
  afficherCredits(await credits(compte));
  if (dryRun) { console.log("[dry-run] aucun run lancé, rien d'écrit."); return null; }
  const g = await gestionnaire(compte);
  const run = await lancerRun({
    token: g.courante().token, gestionnaire: g, actor: ACTOR, maxItems: liste.length, plafondUsd: Math.max(PLAFOND_MIN_RUN, cout * 1.5),
    garder: (i) => Boolean(i.id), delaiMaxMs: 10 * 60_000,
    entree: { postURLs: liste, shouldDownloadSlideshowImages: false, shouldDownloadVideos: false },
  });
  const reel = await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId, { resultats: run.items.length });
  const jour = maintenant.toISOString().slice(0, 10);
  sauverBrut(`${jour}-releve${urls ? "-essai" : ""}.json`, run.items);
  const parId = new Map(run.items.map((i) => [String(i.id), i]));
  const rendus = liste.filter((u) => parId.has(u.match(/\/(?:video|photo)\/(\d+)/)?.[1]));
  console.log(`Actor : ${run.items.length} items pour ${liste.length} URL (${run.statut}), coût réel ${reel == null ? "illisible" : usd(reel)}.`);
  for (const u of liste.filter((x) => !rendus.includes(x))) console.log(`  non rendue : ${u}`);
  if (urls) {
    for (const i of run.items) console.log(`  ${i.id} ${i.isSlideshow ? "carrousel" : "vidéo"} : ${i.playCount} vues, ${i.diggCount} likes, ${i.collectCount} enregistrements`);
    return { items: run.items, cout: reel };
  }
  const le = isoMaintenant ?? (await import("../stats/posts.mjs")).isoParis(maintenant);
  const releves = relevables.filter((d) => parId.has(d.post.id_plateforme)).map((d) => releveDepuisItem(d.post, parId.get(d.post.id_plateforme), le));
  ajouterReleves(compte, releves);
  console.log(`${releves.length} relevés écrits dans comptes/${compte}/posts/releves.jsonl.`);
  return { releves, cout: reel };
}
