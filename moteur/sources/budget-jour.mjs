// moteur/sources/budget-jour.mjs
// Assemble le budget adaptatif de la découverte (lib/budget-adaptatif.mjs) : soldes et dates de renouvellement des clés
// Apify, coût des postes fixes des jours à venir, mots-clés dus et créateurs en attente de base. Réglé par veille.yaml,
// quotidien.decouverte.adaptatif ; inactif, le calcul est seulement affiché et les parts fixes s'appliquent.
// Le budget d'un jour est noté à son premier passage (donnees/journaux/budgets.jsonl) et repris tel quel ensuite : un
// second passage ne doit pas se refaire un budget sur le crédit restant.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { budgetDuJour, clesIllisibles, repartir } from "../lib/budget-adaptatif.mjs";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { jourDe } from "../lib/depenses.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { lireVus, nombreACollecter } from "../lib/vus.mjs";
import { incompletes } from "../savoir/depuis-veille.mjs";
import { ECHEANCES_J } from "../stats/registre.mjs";
import { estLent, etatComptes } from "./comptes-suivis.mjs";
import { besoinsDuJour } from "./decouverte.mjs";
import { coutMatiere, prixMatiere } from "./gagnants-trouves.mjs";
import { estimer, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_BUDGETS = join(RACINE_STUDIO, "donnees", "journaux", "budgets.jsonl");
const JOUR = 86_400_000;
const HORIZON_JOURS = 31; // un cycle d'Apify : toutes les clés se renouvellent d'ici là

/**
 * Coût des postes fixes, jour par jour à partir d'aujourd'hui : [{ nos_posts, comptes_suivis, pubs_meta }].
 * `suivis` : [{ nombre, lent }], `nombre` = contenus de la prochaine collecte (une première collecte en prend plus).
 * `metaDues(date)` : les pubs Meta passent-elles ce jour-là ? Pur.
 */
export function chargesFixes({ maintenant, jours = HORIZON_JOURS, postsParJour, plafondPosts, suivis, reglagesSuivis: r, metaDues, plafondMeta, prix }) {
  const posts = Math.min(plafondPosts, postsParJour * ECHEANCES_J.length * prix.parVideo + prix.parRun);
  const passages = suivis.map(() => 0);
  return Array.from({ length: jours }, (_, j) => {
    const date = new Date(new Date(maintenant).getTime() + j * JOUR);
    let cout = 0;
    for (const [i, s] of suivis.entries()) {
      if (!(s.lent ? r.jours_lents : r.jours).includes(date.getDay())) continue;
      cout += estimer(passages[i]++ ? r.contenus : s.nombre, 1, prix);
    }
    return { nos_posts: posts, comptes_suivis: cout ? Math.min(r.plafond_passage_usd, cout + r.fiches_usd) : 0, pubs_meta: metaDues(date) ? plafondMeta : 0 };
  });
}

/** Budget noté pour le jour de `date`, ou null. */
export function budgetNote(date, fichier = FICHIER_BUDGETS) {
  if (!existsSync(fichier)) return null;
  return readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).findLast((b) => b.jour === jourDe(date)) ?? null;
}

export function noterBudget(ligne, fichier = FICHIER_BUDGETS) {
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(ligne)}\n`);
}

/**
 * Budget de la découverte pour `maintenant`. `credits` : ce que rend credits() (nos-posts.mjs). Rend { actif, calcul,
 * repartition, parts, motif } : `parts` remplace les parts fixes de veille.yaml, ou vaut null si elles s'appliquent ;
 * `motif` dit pourquoi le calcul est impossible. N'écrit rien.
 */
export function budgetDecouverte({ compte, maintenant = new Date(), credits, metaDues, note = budgetNote(maintenant) }) {
  const { etat, reglages, veille } = etatComptes(compte, maintenant);
  const d = veille.quotidien.decouverte;
  const a = d.adaptatif;
  const illisibles = credits.length ? clesIllisibles(credits, maintenant) : ["aucune clé"];
  if (illisibles.length) return { actif: a.actif, calcul: null, repartition: null, parts: null, motif: `solde ou date de renouvellement illisible (${illisibles.join(", ")})` };
  const prix = prixClockworks();
  const cpt = lireCompte(compte);
  const vus = lireVus();
  const suivis = Object.entries(etat.comptes).filter(([, c]) => c.statut === "suivi")
    .map(([nom, c]) => ({ nombre: nombreACollecter(nom, vus, { premiere: 30, suivantes: reglages.contenus }), lent: estLent(c, reglages.passages_lents) }));
  const charges = chargesFixes({
    maintenant, suivis, reglagesSuivis: reglages, metaDues, plafondMeta: veille.quotidien.pubs_meta.plafond_passage_usd, prix,
    postsParJour: Object.values(cpt.canaux).filter((c) => c.plateforme === "tiktok" && c.compte).reduce((s, c) => s + c.heures.length, 0),
    plafondPosts: cpt.plafonds.releve_quotidien_usd,
  });
  const calcul = budgetDuJour({ cles: credits, charges, margeParCle: a.marge_par_cle_usd, plafondJour: a.plafond_jour_usd, maintenant });
  if (note) calcul.budget = note.budget;
  // Les cibles prioritaires sont jugées le jour même, au-delà du rythme s'il le faut : jusqu'au plafond de sécurité, sans
  // toucher à la marge ni aux postes fixes.
  const plafondPrioritaire = note?.plafond_prioritaire ?? Math.max(calcul.budget, Math.min(a.plafond_jour_usd, calcul.libre));
  const b = besoinsDuJour({ compte, maintenant });
  const enFile = incompletes().reduce((s, m) => s + coutMatiere(m, { prix: prixMatiere(veille.quotidien.commentaires.ordre), nombre: veille.quotidien.commentaires_par_fiche }), 0);
  const repartition = repartir({
    budget: calcul.budget, plafondPrioritaire, prioritairesEnAttente: b.prioritairesEnAttente, coutSonde: b.coutSonde, coutPhoto: b.coutPhoto, coutBase: b.coutBase, rereleves: b.coutRereleves, fichesEnAttente: enFile,
    ficheParBase: a.fiche_par_base_usd, createursEnAttente: b.createursEnAttente, createursParSonde: a.createurs_par_sonde,
    socle: a.socle, sondesDues: Math.min(b.sondesDues, a.max_jour.sondes), photosDues: Math.min(b.photosDues, a.max_jour.photos), basesMax: a.max_jour.bases,
  });
  return { actif: a.actif, calcul, repartition, parts: a.actif ? repartition.parts : null, motif: null, createursEnAttente: b.createursEnAttente, prioritairesEnAttente: b.prioritairesEnAttente, plafondPrioritaire, charges, coutCandidat: b.coutBase + a.fiche_par_base_usd, note: Boolean(note), suivis: suivis.length };
}

const usd = (n, d = 2) => `${n.toFixed(d)} $`;
const NOMS = { nos_posts: "nos posts", comptes_suivis: "comptes suivis", pubs_meta: "pubs Meta" };

/** Le calcul complet, ligne par ligne. Pur. */
export function afficherBudget(b, { plafondJour, fixe }) {
  if (!b.calcul) return [`Budget adaptatif impossible : ${b.motif}. Réglage fixe (${usd(fixe)} par jour).`];
  const { calcul: c, repartition: r } = b;
  const L = [`Budget adaptatif${b.actif ? "" : " (calculé, pas appliqué : veille.yaml quotidien.decouverte.adaptatif.actif)"} :`];
  L.push("  clé               crédit   renouvelée le   jours   marge   postes fixes   reste   par jour");
  for (const k of c.cles) {
    const fixes = Object.values(k.reserves).reduce((s, x) => s + x, 0);
    const suivant = new Date(Date.parse(k.fin) + 1000).toISOString().slice(0, 10);
    L.push(`  ${k.nom.padEnd(16)} ${usd(k.reste).padStart(7)}   ${suivant.padEnd(13)} ${String(k.jours).padStart(5)} ${usd(k.marge).padStart(7)} ${usd(fixes).padStart(12)} ${usd(k.libre).padStart(9)} ${usd(k.part, 3).padStart(9)}`);
  }
  const fixes = Object.values(c.reserves).reduce((s, x) => s + x, 0);
  L.push(`  total : crédit ${usd(c.credit)} − marge ${usd(c.marge)} − postes fixes ${usd(fixes)} (${Object.entries(c.reserves).filter(([, m]) => m > 0).map(([p, m]) => `${NOMS[p]} ${usd(m)}`).join(", ") || "aucun"} ; ${b.suivis} comptes suivis) = ${usd(c.libre)}.`);
  if (c.nonCouvert > 0.005) L.push(`  ${usd(c.nonCouvert)} de postes fixes ne sont pas couverts par le crédit restant avant renouvellement.`);
  L.push(`  budget du jour : rythme de ${usd(c.brut)} par jour → ${usd(c.budget)}${b.note ? " (fixé au premier passage du jour)" : ""} ; les cibles prioritaires peuvent aller jusqu'à ${usd(b.plafondPrioritaire)} en tout (plafond de sécurité ${usd(plafondJour)}).`);
  L.push(`  répartition au rythme : ${r.bases} bases ${usd(r.parts.bases_usd)}, ${r.sondes} sondes ${usd(r.parts.sondes_usd)}, ${r.photos} recherches de photos ${usd(r.parts.photos_usd)}, re-relevés ${usd(r.parts.rereleves_usd)}, matière des fiches ${usd(r.parts.fiches_usd)}, non affecté ${usd(Math.max(0, r.inutilise))} (${b.createursEnAttente} créateurs en attente de base, dont ${b.prioritairesEnAttente} prioritaires).`);
  if (r.basesPrevues > r.bases) L.push(`  au-delà du rythme : ${r.basesPrevues - r.bases} bases de plus pour juger aujourd'hui toutes les cibles prioritaires en attente.`);
  return L;
}
