#!/usr/bin/env node
// moteur/savoir/autonomie.mjs
// Autonomie de la relecture, par étapes :
//   1. le relecteur corrige les cas sûrs ; Romain valide chaque règle (savoir/apprendre.mjs) ;
//   2. les règles qui passent leur test s'appliquent seules, et le bilan hebdomadaire le dit.
// Le passage à l'étape 2 est proposé, jamais pris : après `semaines` contrôles répondus, si Romain a accepté toutes les
// règles et si les erreurs nettes restent sous `erreurs_max`. Le retour à l'étape 1 est automatique si elles remontent.
// Erreur nette : fiche tirée au hasard que Romain range ailleurs, sans la dire cas limite. Sous `cas_min` réponses, le
// taux ne dit rien : ni proposition, ni retour. Réglages : veille.yaml, quotidien.relecture.
//
//   npm run savoir:etape            où on en est
//   npm run savoir:etape -- 2       décision de Romain (1 pour revenir)

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { cheminsCompte } from "../lib/chemins.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { lireRegles } from "./apprendre.mjs";
import { reponsesControle, taux } from "./controle.mjs";
import { ecrireAtomique } from "./ecrire.mjs";
import { lireJournal } from "./journal-relectures.mjs";

const SEMAINE = 7 * 86_400_000;
const fichierEtat = (compte) => join(cheminsCompte(compte).relecture, "etat.json");
export const lireEtat = (compte = "kairn", fichier = fichierEtat(compte)) => (existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : { etape: 1, depuis: null, motif: null });
export const ecrireEtat = (etat, compte = "kairn", fichier = fichierEtat(compte)) => ecrireAtomique(fichier, `${JSON.stringify(etat)}\n`);

/**
 * Bilan de l'étape en cours sur les `semaines` dernières semaines. Rend { etape, semaines, nettes: { n, erreurs }, regles:
 * { acceptees, refusees, enAttente }, proposer, revenir, manque } ; `manque` : ce qui empêche la proposition. Pur.
 */
export function bilanAutonomie({ etat, journal, regles, reglages, maintenant }) {
  const { semaines, erreurs_max: max } = reglages.autonomie;
  const casMin = reglages.taux_cas_min;
  const depuis = Math.max(etat.depuis ? Date.parse(etat.depuis) : 0, maintenant - semaines * SEMAINE);
  const reponses = reponsesControle(journal);
  const total = taux(reponses.filter((r) => Date.parse(r.le) >= depuis)).total;
  const part = total.n ? total.nettes / total.n : null;
  const mesurable = total.n >= casMin;
  const repondues = new Set(reponses.filter((r) => !etat.depuis || Date.parse(r.le) >= Date.parse(etat.depuis)).map((r) => r.semaine)).size;
  const compter = (s) => regles.filter((r) => r.statut === s && r.par !== "relecteur").length;
  const bilan = { acceptees: compter("appliquee"), refusees: compter("refusee"), enAttente: compter("proposee") };
  const manque = [
    ...(repondues < semaines ? [`${repondues} semaine(s) de contrôle répondues sur ${semaines}`] : []),
    ...(!mesurable ? [`${total.n} réponses sur ${casMin}`] : part >= max ? [`${total.nettes} erreur(s) nette(s) sur ${total.n}`] : []),
    ...(!bilan.acceptees ? ["aucune règle acceptée pour l'instant"] : []), ...(bilan.refusees ? [`${bilan.refusees} règle(s) refusée(s)`] : []), ...(bilan.enAttente ? [`${bilan.enAttente} règle(s) sans réponse`] : []),
  ];
  return { etape: etat.etape, semaines: repondues, nettes: { n: total.n, erreurs: total.nettes }, regles: bilan, manque, proposer: etat.etape === 1 && !manque.length, revenir: etat.etape === 2 && mesurable && part >= max };
}

/** Retour automatique à l'étape 1 si le taux est remonté. Rend l'état en vigueur. */
export function ajusterEtape(compte, bilan, maintenant, fichier) {
  if (!bilan.revenir) return lireEtat(compte, fichier);
  const etat = { etape: 1, depuis: new Date(maintenant).toISOString(), motif: `retour automatique : ${bilan.nettes.erreurs} erreur(s) nette(s) sur ${bilan.nettes.n}` };
  ecrireEtat(etat, compte, fichier);
  return etat;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v, positionals: [etape] } = parseArgs({ allowPositionals: true, options: { compte: { type: "string", default: "kairn" } } });
  if (etape && !["1", "2"].includes(etape)) { console.error("usage : npm run savoir:etape [-- 1|2]"); process.exit(1); }
  if (etape) ecrireEtat({ etape: Number(etape), depuis: new Date().toISOString(), motif: "décision de Romain" }, v.compte);
  const etat = lireEtat(v.compte);
  const b = bilanAutonomie({ etat, journal: lireJournal(v.compte), regles: lireRegles(v.compte), reglages: lireVeilleCompte(v.compte).quotidien.relecture, maintenant: Date.now() });
  console.log(`Étape ${etat.etape}${etat.depuis ? ` depuis le ${etat.depuis.slice(0, 10)} (${etat.motif})` : ""}. ${b.proposer ? "Passage à l'étape 2 possible." : b.etape === 1 ? `Pour l'étape 2, il manque : ${b.manque.join(" ; ")}.` : `Erreurs nettes : ${b.nettes.erreurs} sur ${b.nettes.n}.`}`);
}
