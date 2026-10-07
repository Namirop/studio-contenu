// moteur/lib/collecte.mjs
// Collecte du jeu du banc, UNIQUEMENT via lib/sources (format commun depuisTiktok) — aucun appel
// Apify direct ici, pour qu'on puisse changer d'outil de collecte sans toucher au moteur. Plafond
// dur (config.collecte.plafondApifyUsd) tenu par le budget (reste passé en plafond de run) et par
// le disjoncteur (+50 % sur une étape). Tout le brut est sauvé sous projets/<nom>/donnees/collecte/ pour
// relancer l'analyse sans repayer la collecte.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tiktok } from "../../lib/sources/tiktok.mjs";

// clockworks refuse un plafond de run sous 0,50 $ : c'est une borne du cap, pas un coût minimum
// (maxItems borne la charge réelle bien en deçà : ~0,19 $ pour 50 contenus).
const CAP_MIN_CLOCKWORKS = 0.5;

/** Plan des appels de collecte, dans l'ordre de priorité (requis d'abord). Pur, testable. */
export function planifierCollecte(config, prixTiktok) {
  const c = config.collecte;
  const p = prixTiktok.clockworks;
  const profil = (compte, n) => ({
    id: `profil:${compte}`,
    type: "profil",
    compte,
    n,
    estimation: p.parRun + n * p.parVideo,
  });
  return [
    // Les 3 vidéos de Romain d'abord : requises pour le jeu et peu coûteuses.
    {
      id: "posts:romain",
      type: "posts",
      urls: c.videosRomain,
      n: c.videosRomain.length,
      estimation: p.parRun + c.videosRomain.length * p.parVideo,
    },
    ...c.principaux.map((compte) => profil(compte, c.contenusParPrincipal)),
    profil(c.autreCreateur, c.contenusAutre),
  ];
}

export const estimerTotal = (plan) => plan.reduce((s, a) => s + a.estimation, 0);

// Champs vérifiés au §5.1 : nom → accès dans l'item brut clockworks.
const CHAMPS = [
  ["vues", (i) => i.playCount],
  ["likes", (i) => i.diggCount],
  ["commentaires", (i) => i.commentCount],
  ["partages", (i) => i.shareCount],
  ["enregistrements", (i) => i.collectCount],
  ["duree", (i) => i.videoMeta?.duration],
  ["date", (i) => i.createTimeISO ?? i.createTime],
  ["legende", (i) => i.text],
  ["hashtags", (i) => i.hashtags],
  ["son", (i) => i.musicMeta],
  ["carrousel", (i) => i.isSlideshow],
  ["abonnes", (i) => i.authorMeta?.fans],
  ["lien", (i) => i.webVideoUrl],
];

const rempli = (v) => {
  if (v === null || v === undefined) return false;
  if (typeof v === "string") return v.trim() !== "";
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "object") return Object.keys(v).length > 0;
  return true; // nombres (0 compris : 0 vue est une valeur connue) et booléens définis
};

/**
 * Taux de remplissage par champ (§5.1). Pur. `bloquant` si rempli à moins de 90 %. `nonNuls`
 * compte, pour les champs numériques, ceux strictement > 0 (un champ toujours à 0 est présent mais
 * muet — le cas des enregistrements si TikTok ne les expose pas).
 */
export function auditChamps(bruts) {
  const n = bruts.length || 1;
  return CHAMPS.map(([champ, get]) => {
    const vals = bruts.map(get);
    const remplis = vals.filter(rempli).length;
    const nonNuls = vals.filter((v) => typeof v === "number" && v > 0).length;
    return { champ, remplis, nonNuls, total: bruts.length, taux: remplis / n, bloquant: remplis / n < 0.9 };
  });
}

/**
 * Repère les vidéos épinglées, qui faussent l'ordre et la médiane. Deux signaux : un éventuel
 * drapeau explicite (isPinned/pinned), et l'ordre — en tri « latest », une épinglée est remontée
 * au-dessus de posts plus récents (sa date casse l'ordre décroissant). Pur, testable.
 */
export function detecterEpinglees(bruts) {
  const dateDe = (i) => Date.parse(i.createTimeISO ?? "") || (i.createTime ?? 0) * 1000;
  const flagPresent = bruts.some((i) => i.isPinned !== undefined || i.pinned !== undefined);
  const parFlag = bruts.filter((i) => i.isPinned || i.pinned).map((i) => String(i.id));
  const parOrdre = [];
  let maxApres = -Infinity;
  for (let i = bruts.length - 1; i >= 0; i--) {
    const d = dateDe(bruts[i]);
    if (d < maxApres) parOrdre.push(String(bruts[i].id));
    maxApres = Math.max(maxApres, d);
  }
  return { flagPresent, parFlag, parOrdre };
}

/**
 * Lance les appels du plan dans l'ordre, en tenant le budget et le disjoncteur. Sauve chaque
 * résultat (brut + format commun) sous projets/<nom>/donnees/collecte/. En dry-run, n'appelle rien et
 * rend seulement le journal estimé.
 */
export async function executerCollecte({ dataDir, config, prixTiktok, cles, budget, disjoncteur, aujourdhui, dryRun }) {
  const plan = planifierCollecte(config, prixTiktok);
  const dossier = join(dataDir, "collecte");
  const journal = [];
  const resultats = {};

  for (const appel of plan) {
    if (!dryRun && !budget.peut(appel.estimation)) {
      journal.push({
        id: appel.id,
        saute: true,
        raison: `budget insuffisant (reste ${budget.reste().toFixed(3)} $, estimé ${appel.estimation.toFixed(3)} $)`,
      });
      continue;
    }
    if (dryRun) {
      journal.push({ id: appel.id, type: appel.type, estimation: Number(appel.estimation.toFixed(4)), dryRun: true });
      continue;
    }

    const plafondRun = Math.max(CAP_MIN_CLOCKWORKS, budget.reste());
    const res =
      appel.type === "posts"
        ? await tiktok.collecterPosts({ urls: appel.urls, pays: config.niche.pays, cles, plafondUsd: plafondRun, aujourdhui })
        : await tiktok.collecterProfil({ compte: appel.compte, pays: config.niche.pays, nombre: appel.n, cles, plafondUsd: plafondRun, aujourdhui });

    // usageTotalUsd est parfois en retard à la fin du run (lu à 0). On ne sous-compte jamais le
    // budget : à défaut d'un coût réel > 0, on retient l'estimation (parRun + items × parVideo).
    const estimeItems = prixTiktok.clockworks.parRun + res.contenus.length * prixTiktok.clockworks.parVideo;
    const coutMesure = res.coutReel && res.coutReel > 0 ? res.coutReel : null;
    const cout = coutMesure ?? estimeItems;
    disjoncteur.verifierCout(appel.id, appel.estimation, cout);
    budget.ajouter("apify", cout);
    resultats[appel.id] = res;
    journal.push({
      id: appel.id,
      contenus: res.contenus.length,
      cout: Number(cout.toFixed(4)),
      coutEstime: coutMesure === null,
      statut: res.statut,
    });

    mkdirSync(dossier, { recursive: true });
    writeFileSync(
      join(dossier, `${appel.id.replace(/:/g, "_")}.json`),
      JSON.stringify(
        {
          appel: { id: appel.id, type: appel.type, compte: appel.compte, n: appel.n },
          runId: res.runId,
          cout,
          coutEstime: coutMesure === null,
          collecteLe: aujourdhui.toISOString(),
          contenus: res.contenus,
          bruts: res.bruts,
        },
        null,
        1,
      ),
    );
  }

  return { resultats, journal, coutApify: budget.lignes.apify };
}
