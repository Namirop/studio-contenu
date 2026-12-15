// lib/apify.mjs
// Collecte dans la bibliothèque publicitaire publique de Meta via deux actors Apify, sans compte :
//   - « economique » : igolaizola/facebook-ad-library-scraper, une recherche par run ;
//   - « officiel » : apify/facebook-ads-scraper, plusieurs recherches par run, et seul capable de
//     retrouver une pub par son identifiant.
// L'économique est le choix par défaut ; une recherche qu'il rate est relancée sur l'officiel :
// run en échec, délai dépassé, ou résultat vide alors que la même recherche avait déjà donné des
// pubs (un vide sur une recherche jamais fructueuse est normal : Readwise ne diffuse pas en France). Les deux rendent la même donnée Meta, l'économique en snake_case : on
// la ramène au format de l'officiel.

import { estQuotaEpuise } from "./apify-cles.mjs";

const API = "https://api.apify.com/v2";
export const ACTORS = {
  officiel: "apify~facebook-ads-scraper",
  economique: "igolaizola~facebook-ad-library-scraper",
};
const ETATS_FINAUX = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);
const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Erreur qu'un nouvel essai ne corrigera pas : token invalide, entrée refusée. */
export class ErreurDefinitive extends Error {}

/** URL de la Ad Library pour une recherche : annonceur (par page), mot-clé ou pub précise. */
export function urlBibliotheque({ pays, pageId, motCle, adId }) {
  if (adId) return `https://www.facebook.com/ads/library/?id=${adId}`;
  const p = new URLSearchParams({ active_status: "all", ad_type: "all", country: pays });
  if (pageId) {
    p.set("view_all_page_id", pageId);
    p.set("search_type", "page");
  } else {
    p.set("q", motCle);
    p.set("search_type", "keyword_unordered");
  }
  p.set("media_type", "all");
  return `https://www.facebook.com/ads/library/?${p}`;
}

/** Coût maximal d'une recherche : lancement du run (économique) + pubs. */
export function coutMaxRecherche(actor, limite, prix) {
  const p = prix[actor];
  return p.parRun + limite * p.parPub;
}

/**
 * Lance les recherches et rend leurs pubs au format de l'actor officiel, chacune marquée de
 * `inputUrl` (l'URL de la recherche d'origine).
 *
 * `recherches` : [{ pays, pageId?, motCle?, adId?, limite }]
 * `filtres` : { tri, fenetreMois, ancienneteMinJours }
 * `dejaFructueuses` : URL de recherches qui ont déjà rendu des pubs lors d'une exécution passée.
 * Rend `{ items, cout, journal }` ; `journal` dit, recherche par recherche, quel actor a servi et
 * pourquoi l'officiel a pris le relais le cas échéant.
 */
export async function collecterApify({
  token,
  actor,
  recherches,
  filtres,
  prix,
  plafondUsd,
  secours = true,
  dejaFructueuses = new Set(),
  delaiEconomiqueMs = 8 * 60_000,
}) {
  let cout = 0;
  const items = [];
  const journal = [];
  let aRelancer = recherches;

  if (actor === "economique") {
    aRelancer = [];
    const resultats = await parLots(recherches, 3, async (r) => {
      const max = coutMaxRecherche("economique", r.limite, prix);
      if (cout + max > plafondUsd) return { r, erreur: "plafond atteint" };
      cout += max; // réservé avant le lancement, ajusté ensuite
      try {
        const run = await lancerRun({
          token,
          actor: ACTORS.economique,
          entree: entreeEconomique(r, filtres),
          maxItems: r.limite,
          plafondUsd: max,
          delaiMaxMs: delaiEconomiqueMs,
        });
        cout += prix.economique.parRun + run.items.length * prix.economique.parPub - max;
        return { r, run };
      } catch (erreur) {
        return { r, erreur: erreur.message };
      }
    });
    for (const { r, run, erreur } of resultats) {
      const url = urlBibliotheque(r);
      const reussi = run?.statut === "SUCCEEDED";
      if (reussi && (run.items.length || !dejaFructueuses.has(url))) {
        items.push(...run.items.map((i) => ({ ...enCamelCase(i), inputUrl: url })));
        journal.push({ url, actor: "economique", pubs: run.items.length });
        continue;
      }
      const raison = erreur ?? (reussi ? "vide alors qu'elle avait déjà donné des pubs" : `run ${run.statut}`);
      journal.push({ url, actor: "economique", pubs: 0, raison });
      if (erreur !== "plafond atteint") aRelancer.push({ ...r, raisonSecours: raison });
    }
    if (!secours) aRelancer = [];
  }

  // Officiel : toutes les recherches de même limite dans un seul run.
  const parLimite = Map.groupBy(aRelancer, (r) => r.limite);
  for (const [limite, lot] of parLimite) {
    const max = lot.length * coutMaxRecherche("officiel", limite, prix);
    const plafond = Math.min(max, plafondUsd - cout);
    if (plafond < prix.officiel.parPub) {
      lot.forEach((r) => journal.push({ url: urlBibliotheque(r), actor: "officiel", pubs: 0, raison: "plafond atteint" }));
      continue;
    }
    const urls = lot.map(urlBibliotheque);
    const run = await lancerRun({
      token,
      actor: ACTORS.officiel,
      entree: entreeOfficielle(urls, limite, filtres),
      maxItems: limite * urls.length,
      plafondUsd: plafond,
    });
    cout += run.items.length * prix.officiel.parPub;
    items.push(...run.items);
    lot.forEach((r, i) => {
      const n = run.items.filter((item) => item.inputUrl === urls[i]).length;
      journal.push({ url: urls[i], actor: "officiel", pubs: n, secours: actor === "economique", raison: r.raisonSecours });
    });
  }
  return { items: items.filter((i) => i.adArchiveID ?? i.adArchiveId), cout, journal };
}

const jourIso = (ms) => new Date(ms).toISOString().slice(0, 10);

function entreeEconomique(r, filtres) {
  const entree = {
    maxItems: r.limite,
    country: r.pays,
    category: "all",
    mediaType: "all",
    activeStatus: "all",
    sortBy: filtres.tri === "total_impressions" ? "impressions" : "mostRecent",
  };
  if (r.pageId) entree.pageId = r.pageId;
  else entree.query = r.motCle;
  if (filtres.fenetreMois) {
    const d = new Date();
    d.setMonth(d.getMonth() - filtres.fenetreMois);
    entree.minDate = jourIso(d.getTime());
  }
  // Une pub lancée il y a moins de N jours ne peut pas être gagnante : inutile de la payer.
  if (filtres.ancienneteMinJours > 0) {
    entree.maxDate = jourIso(Date.now() - filtres.ancienneteMinJours * 86_400_000);
  }
  return entree;
}

function entreeOfficielle(urls, limite, filtres) {
  const entree = { startUrls: urls.map((url) => ({ url })), resultsLimit: limite, sorting: filtres.tri };
  if (filtres.fenetreMois) entree.onlyAdsNewerThan = `${filtres.fenetreMois} months`;
  if (filtres.ancienneteMinJours > 0) entree.onlyAdsOlderThan = `${filtres.ancienneteMinJours} days`;
  return entree;
}

/** snake_case → camelCase, récursif : `ad_archive_id` → `adArchiveId`, `video_hd_url` → `videoHdUrl`. */
export function enCamelCase(valeur) {
  if (Array.isArray(valeur)) return valeur.map(enCamelCase);
  if (!valeur || typeof valeur !== "object") return valeur;
  return Object.fromEntries(
    Object.entries(valeur).map(([k, v]) => [k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()), enCamelCase(v)]),
  );
}

export async function parLots(elements, concurrence, tache) {
  const resultats = new Array(elements.length);
  let suivant = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrence, elements.length) }, async () => {
      while (suivant < elements.length) {
        const i = suivant++;
        resultats[i] = await tache(elements[i]);
      }
    }),
  );
  return resultats;
}

/** Runs lancés par ce processus ({ runId, jeton }) : leur facture se relit en fin de passage (factureDesRuns). */
export const runsLances = [];

const estUnePubMeta = (i) => i.adArchiveID ?? i.ad_archive_id;

/**
 * Lance un actor, attend la fin du run et lit son dataset. `garder` écarte les lignes qui ne
 * sont pas des résultats (l'actor Meta officiel rend une ligne « totalCount » pour une recherche
 * vide, par exemple). `couperMs` : au-delà, le run est arrêté chez Apify et ce qu'il a déjà rendu est lu (`coupe`
 * vaut vrai dans le résultat), au lieu d'attendre `delaiMaxMs` et d'échouer.
 */
export async function lancerRun({ token, gestionnaire, actor, entree, maxItems, plafondUsd, delaiMaxMs = 20 * 60_000, couperMs = null, garder = estUnePubMeta }) {
  const parametres = new URLSearchParams({
    maxItems: String(maxItems),
    maxTotalChargeUsd: plafondUsd.toFixed(4),
  });
  const corpsBody = JSON.stringify(entree);
  // Clé courante (multi-comptes) ou clé unique. Bascule sur la suivante si le compte est à sec (402).
  let cle = gestionnaire ? gestionnaire.courante() : { nom: null, token };
  let run;
  while (true) {
    if (!cle?.token) throw new ErreurDefinitive("aucune clé Apify disponible (quota épuisé sur toutes les clés)");
    const reponse = await avecReprise(() =>
      fetch(`${API}/acts/${actor}/runs?${parametres}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cle.token}`, "Content-Type": "application/json" },
        body: corpsBody,
      }),
    );
    const corps = await reponse.json().catch(() => ({}));
    if (reponse.ok && corps.data?.id) {
      run = corps.data;
      runsLances.push({ runId: run.id, jeton: cle.token });
      break;
    }
    if (gestionnaire && estQuotaEpuise(reponse.status, corps)) {
      cle = gestionnaire.basculer(); // compte à sec → clé suivante
      continue;
    }
    throw new ErreurDefinitive(
      `Apify refuse le lancement de ${actor} (HTTP ${reponse.status}) : ${JSON.stringify(corps).slice(0, 300)}`,
    );
  }

  const entetes = { Authorization: `Bearer ${cle.token}` };
  const debut = Date.now();
  let coupe = false;
  while (!ETATS_FINAUX.has(run.status)) {
    if (couperMs != null && !coupe && Date.now() - debut >= couperMs) {
      coupe = true;
      await avecReprise(() => fetch(`${API}/actor-runs/${run.id}/abort`, { method: "POST", headers: entetes })).catch(() => {});
    }
    if (Date.now() - debut > delaiMaxMs) {
      throw new Error(`run Apify ${run.id} non terminé après ${delaiMaxMs / 60_000} min`);
    }
    // Au plus tard à l'heure de la coupure ; un run arrêté finit en une ou deux secondes.
    await attendre(coupe ? 1000 : couperMs == null ? 5000 : Math.min(5000, Math.max(0, couperMs - (Date.now() - debut))));
    try {
      const etat = await fetch(`${API}/actor-runs/${run.id}`, { headers: entetes });
      if (etat.ok) run = (await etat.json()).data ?? run;
    } catch {
      // Coupure réseau pendant l'attente : le run continue côté Apify, on relit au tour suivant.
    }
  }

  // Un run arrêté par le plafond (ABORTED) garde les pubs déjà payées : on les lit quand même.
  const dataset = await avecReprise(() =>
    fetch(`${API}/datasets/${run.defaultDatasetId}/items?clean=true`, { headers: entetes }),
  );
  if (!dataset.ok) throw new Error(`dataset du run ${run.id} illisible (HTTP ${dataset.status})`);
  const items = await dataset.json();
  return { statut: run.status, runId: run.id, items: items.filter(garder), cle: cle.nom, coupe };
}

/**
 * Facture d'un run terminé (réponse `actor-runs` de l'API) : { complete, montant }. Apify inscrit les résultats
 * payants quelques secondes après la fin du run : lue trop tôt, la facture ne porte que le démarrage (0,001 $ au lieu
 * de 0,038 $, mesuré le 12/12/2026). Elle est complète quand un événement compte au moins `resultats` unités et que
 * le montant couvre ces unités. Pur.
 */
export function factureRun(data, resultats) {
  const montant = typeof data?.usageTotalUsd === "number" ? data.usageTotalUsd : null;
  if (montant == null) return { complete: false, montant: null };
  const evenements = data.pricingInfo?.pricingPerEvent?.actorChargeEvents;
  if (!resultats || !evenements) return { complete: true, montant };
  const comptes = data.chargedEventCounts ?? {};
  const prixDe = (e) => e?.eventPriceUsd ?? Math.min(...Object.values(e?.eventTieredPricingUsd ?? { x: 0 }).map((v) => v?.tieredEventPriceUsd ?? v ?? 0));
  const du = Object.entries(comptes).reduce((s, [k, n]) => s + n * (prixDe(evenements[k]) || 0), 0);
  return { complete: Math.max(0, ...Object.values(comptes)) >= resultats && montant >= du * 0.95, montant };
}

/**
 * Coût réel facturé d'un run terminé, lu sur l'API Apify. Sert au moteur, qui journalise le coût réel du run plutôt
 * qu'une estimation. `resultats` : nombre de résultats rendus ; la facture est alors relue jusqu'à ce qu'elle les
 * compte (factureRun), 40 s au plus. Rend `null` si l'info est illisible ou reste incomplète (l'appelant retombe
 * alors sur son estimation).
 */
export async function coutRun(token, runId, { resultats = 0, essais = 10, pauseMs = 4000 } = {}) {
  for (let i = 0; i < essais; i++) {
    try {
      const reponse = await fetch(`${API}/actor-runs/${runId}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!reponse.ok) return null;
      const f = factureRun((await reponse.json()).data, resultats);
      if (f.complete) return f.montant;
      if (f.montant == null) return null;
    } catch {
      return null;
    }
    if (i < essais - 1) await attendre(pauseMs);
  }
  return null;
}

/** Facture totale des runs lancés par ce processus, relue sur l'API : { total, runs, illisibles }. */
export async function factureDesRuns(runs = runsLances) {
  let total = 0;
  let illisibles = 0;
  for (const r of runs) {
    const montant = await coutRun(r.jeton, r.runId);
    if (montant == null) illisibles++;
    else total += montant;
  }
  return { total, runs: runs.length, illisibles };
}

/** Réessaie sur erreur réseau, 429 et 5xx ; rend la réponse sinon. */
async function avecReprise(requete, essais = 4) {
  for (let i = 0; ; i++) {
    try {
      const reponse = await requete();
      if (reponse.status !== 429 && reponse.status < 500) return reponse;
      if (i >= essais - 1) return reponse;
    } catch (erreur) {
      if (i >= essais - 1) throw erreur;
    }
    await attendre(2000 * 2 ** i);
  }
}
