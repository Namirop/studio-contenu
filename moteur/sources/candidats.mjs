// moteur/sources/candidats.mjs
// Créateurs que la découverte juge dignes d'une base, suivis par cible : arrivés (trouvés par une sonde, au-dessus du
// plancher, sans base encore valide), jugés (leur base est là), en attente, expirés (attente dépassée). Un créateur compte
// une fois par arrivée. Les trois événements sont notés au fil du passage dans donnees/brut/tiktok/candidats.jsonl ;
// l'attente se lit dans l'état de la découverte.
// Sert au dry-run du jour, au bilan hebdomadaire et au point sur une période (`veille.mjs point`), avec le nombre de clés
// Apify qu'il faudrait pour juger tout le monde.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { clesAAjouter } from "../lib/budget-adaptatif.mjs";
import { BRUT_TIKTOK } from "../lib/chemins.mjs";
import { jourDe } from "../lib/depenses.mjs";

export const FICHIER_CANDIDATS = join(BRUT_TIKTOK, "candidats.jsonl");
const JOUR = 86_400_000;
/** Crédit mensuel d'un compte Apify gratuit, et durée de son cycle. */
const CREDIT_CLE_USD = 5;
const CYCLE_JOURS = 30;
/** Postes du journal des passages qui ne dépensent rien, ou dont la ligne répète le coût d'autres postes. */
const SANS_COUT = new Set(["facture"]);

export function lireCandidats(depuis = 0, fichier = FICHIER_CANDIDATS) {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => Date.parse(e.le) >= depuis);
}

/** Note des événements { le, evenement: "arrive" | "juge" | "expire", createur, cible, langue, … }. */
export function noterCandidats(evenements, fichier = FICHIER_CANDIDATS) {
  if (!evenements.length) return;
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, evenements.map((e) => `${JSON.stringify(e)}\n`).join(""));
}

/**
 * Compte par cible : [{ cible, arrives, juges, payes, attente, expires }], dans l'ordre de `cibles`, puis les autres
 * (« incertaine »). `payes` : jugés par une base payée pour eux. `enAttente` : [{ cible }]. Pur.
 */
export function bilanCandidats({ evenements, enAttente, cibles }) {
  const toutes = [...new Set([...cibles, ...evenements.map((e) => e.cible), ...enAttente.map((c) => c.cible)])];
  const n = (cible, f) => evenements.filter((e) => e.cible === cible && f(e)).length;
  return toutes.map((cible) => ({
    cible, arrives: n(cible, (e) => e.evenement === "arrive"), juges: n(cible, (e) => e.evenement === "juge"), payes: n(cible, (e) => e.evenement === "juge" && e.cout > 0),
    attente: enAttente.filter((c) => c.cible === cible).length, expires: n(cible, (e) => e.evenement === "expire"),
  }));
}

/** Lignes d'un tableau texte du bilan des candidats. Pur. */
export const lignesCandidats = (bilan) => [
  "  cible            arrivés   jugés   en attente   expirés",
  ...[...bilan, { cible: "total", ...Object.fromEntries(["arrives", "juges", "attente", "expires"].map((k) => [k, bilan.reduce((s, b) => s + b[k], 0)])) }]
    .map((b) => `  ${b.cible.padEnd(15)} ${String(b.arrives).padStart(8)} ${String(b.juges).padStart(7)} ${String(b.attente).padStart(12)} ${String(b.expires).padStart(9)}`),
];

/**
 * Rythme d'une période, d'après les journaux : { jours, passages, cout, coutParJour, candidats, candidatsParPassage,
 * bases, sondesUsd, sondesUsdParPassage }. `jours` : jours du calendrier, de `depuis` ou du premier passage connu s'il est plus récent,
 * jusqu'à `maintenant` compris. Le coût d'un passage est sa facture Apify quand elle est notée, plus les pubs Meta (un
 * autre processus), sinon la somme de ses postes. `candidats` : ceux des sondes, pas ceux repris du banc des mots-clés
 * (`banc`), arrivés une seule fois. Null s'il n'y a aucun passage. Pur.
 */
export function rythme({ passages, depenses, evenements, depuis, maintenant }) {
  const dans = (x) => jourDe(x.le) >= jourDe(depuis) && Date.parse(x.le) <= new Date(maintenant).getTime();
  const utiles = passages.filter(dans);
  if (!utiles.length) return null;
  const jourUtc = (j) => Date.parse(`${j}T00:00:00Z`);
  const premier = utiles.map((p) => jourDe(p.le)).sort()[0];
  const jours = Math.round((jourUtc(jourDe(maintenant)) - jourUtc(premier)) / JOUR) + 1;
  let cout = 0;
  for (const [, postes] of Map.groupBy(utiles, (p) => p.le)) {
    const facture = postes.find((p) => p.poste === "facture")?.details?.total;
    const somme = (l) => l.filter((p) => !SANS_COUT.has(p.poste)).reduce((s, p) => s + (p.cout ?? 0), 0);
    cout += facture == null ? somme(postes) : facture + somme(postes.filter((p) => p.poste === "pubs_meta"));
  }
  const decouvertes = utiles.filter((p) => p.poste === "decouverte").length;
  const evts = evenements.filter(dans);
  const candidats = evts.filter((e) => e.evenement === "arrive" && !e.banc).length;
  const sondesUsd = depenses.filter((d) => dans(d) && d.poste === "decouverte" && ["sonde", "photo"].includes(d.quoi)).reduce((s, d) => s + d.cout, 0);
  const parPassage = (x) => (decouvertes ? x / decouvertes : 0);
  return {
    jours, passages: decouvertes, cout, coutParJour: cout / jours, candidats, candidatsParPassage: parPassage(candidats),
    bases: evts.filter((e) => e.evenement === "juge" && e.cout > 0).length, sondesUsd, sondesUsdParPassage: parPassage(sondesUsd),
  };
}

/**
 * Crédit qu'il faudrait pour juger tous les candidats au rythme d'arrivée mesuré, un passage par jour : { parJour, cles,
 * sousMargeLe, clesRegime }. `clesRegime` : clés à ajouter une fois la file jugée et les crédits bonus dépensés, quand
 * chaque clé ne donne plus que le crédit de son plan. `coutCandidat` : sa base et la matière de ses fiches ; `fixesParJour` : moyenne des postes fixes ;
 * `enAttente` : créateurs déjà en file, jugés en plus sur la période. Null sans mesure. Pur.
 */
export function besoinPourTout({ mesure, coutCandidat, fixesParJour, enAttente, credits, margeParCle, maintenant, jours = 30 }) {
  if (!mesure?.passages) return null;
  const regime = mesure.candidatsParPassage * coutCandidat + mesure.sondesUsdParPassage + fixesParJour;
  const parJour = regime + (enAttente * coutCandidat) / jours;
  const donne = credits.reduce((s, c) => s + Math.max(0, (c.renouvele ?? c.limite ?? c.reste) - margeParCle), 0);
  const clesRegime = Math.max(0, Math.ceil((regime * CYCLE_JOURS - donne) / (CREDIT_CLE_USD - margeParCle) - 1e-9));
  return { parJour, ...clesAAjouter({ cles: credits, parJour, margeParCle, maintenant, jours, creditCle: CREDIT_CLE_USD }), clesRegime };
}
