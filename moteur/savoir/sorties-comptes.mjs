#!/usr/bin/env node
// moteur/savoir/sorties-comptes.mjs
// Comptes suivis dont les fiches ne servent jamais à nos scripts. Chaque script garde les fiches qu'il a regardées et
// celles où il n'a rien trouvé à reprendre (lib/scripts-registre.mjs). Un compte est proposé à la sortie, dans le bilan
// hebdomadaire, quand `fiches_min` de ses fiches au moins ont été regardées, pour `scripts_min` scripts de sa propre
// cible au moins, sans qu'aucune n'ait jamais servi à personne.
// Rien ne sort tout seul : Romain répond par oui ou non.
//
//   npm run veille:sortir                       les comptes proposés, et pourquoi
//   npm run veille:sortir -- <compte> oui       il n'est plus suivi, ni reproposé au suivi (lib/veille-compte.mjs)
//   npm run veille:sortir -- <compte> non       il reste ; reproposé seulement après `fiches_min` fiches de plus
//
// Les réponses s'ajoutent à comptes/<compte>/relecture/sorties-comptes.jsonl, avec la raison donnée : elles diront un
// jour si la sortie peut se passer d'accord.

import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fichierSorties, lireSorties } from "../lib/sorties.mjs";
import { estAncien, fichesUtilisees, lireScripts } from "../lib/scripts-registre.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { listerFiches } from "./index.mjs";

/**
 * Ce que les scripts ont fait des fiches : Map id → « servie » (utilisée, ou jugée utile au moins une fois) ou « rien »
 * (regardée, jamais utile). Pur.
 */
export function usageDesFiches(scripts) {
  const usage = new Map();
  for (const s of scripts.filter((x) => !estAncien(x) && x.matiere)) {
    for (const id of s.matiere.sans_interet) if (!usage.has(id)) usage.set(id, "rien");
    for (const id of [...s.matiere.choisies.map((f) => f.id), ...s.matiere.autres_utiles, ...fichesUtilisees(s).map((f) => f.id)]) usage.set(id, "servie");
  }
  return usage;
}

const plusFrequent = (l) => [...Map.groupBy(l, (x) => x)].sort((a, b) => b[1].length - a[1].length)[0]?.[0];

/**
 * Comptes suivis à sortir : [{ compte, regardees, scripts, raison }]. `scripts` : ceux de la cible du compte (la plus
 * fréquente de ses fiches) qui en ont regardé ; un lot d'une autre cible ne lui prend qu'une accroche, il ne prouve rien.
 * `fiches` : frontmatters ; `reponses` : réponses de Romain ; un « non » ne revient qu'après `min` fiches de plus. Pur.
 */
export function sortiesProposees({ scripts, fiches, suivis, reponses = [], min, scriptsMin }) {
  const usage = usageDesFiches(scripts);
  const derniere = new Map(reponses.map((r) => [r.compte, r]));
  return suivis.flatMap((compte) => {
    const siennes = fiches.filter((d) => d.createur === compte && usage.has(d.id));
    const seuil = min + (derniere.get(compte)?.regardees ?? 0);
    if (siennes.length < seuil || siennes.some((d) => usage.get(d.id) === "servie")) return [];
    const cible = plusFrequent(siennes.map((d) => d.cible));
    const ids = new Set(siennes.map((d) => d.id));
    const nScripts = scripts.filter((s) => s.matiere && s.cible === cible && s.matiere.sans_interet.some((id) => ids.has(id))).length;
    if (nScripts < scriptsMin) return [];
    const raison = `${siennes.length} fiches regardées, dont pour ${nScripts} scripts de sa cible (${cible}), aucune n'a servi. Surtout « ${plusFrequent(siennes.map((d) => d.etiquettes.structure))} »`;
    return [{ compte, regardees: siennes.length, scripts: nScripts, raison }];
  }).sort((a, b) => b.regardees - a.regardees || a.compte.localeCompare(b.compte));
}

/** Comptes à proposer aujourd'hui. */
export const proposerSorties = (compte = "kairn", veille = lireVeilleCompte(compte)) => sortiesProposees({
  scripts: lireScripts(compte), fiches: listerFiches().map((f) => f.donnees), suivis: veille.tiktok.comptes, reponses: lireSorties(compte), min: veille.quotidien.hebdo.sortie_fiches_min, scriptsMin: veille.quotidien.hebdo.sortie_scripts_min,
});

/** Section du bilan hebdomadaire ; vide quand rien n'est proposé. Pur. */
export function rendreSorties(proposees) {
  if (!proposees.length) return [];
  return ["## Comptes suivis à sortir ?", "", "Leurs fiches ne servent jamais à nos scripts. Sans réponse, rien ne change.", "",
    ...proposees.map((p) => `- @${p.compte} : ${p.raison}.`), "", "```bash", `npm run veille:sortir -- ${proposees[0].compte} oui   # ou non`, "```", ""];
}

/** Garde la réponse de Romain, avec ce qui lui était proposé. Seul un compte proposé reçoit une réponse. */
export function repondre(nom, reponse, { compte = "kairn", proposees = proposerSorties(compte), fichier = fichierSorties(compte), maintenant = new Date() } = {}) {
  if (!["oui", "non"].includes(reponse)) throw new Error(`réponse « ${reponse} » : oui ou non`);
  const p = proposees.find((x) => x.compte === nom.replace(/^@/, ""));
  if (!p) throw new Error(`@${nom.replace(/^@/, "")} n'est pas proposé à la sortie (${proposees.map((x) => `@${x.compte}`).join(", ") || "aucun compte proposé"})`);
  const ligne = { le: maintenant.toISOString().slice(0, 10), compte: p.compte, reponse, regardees: p.regardees, scripts: p.scripts, raison: p.raison };
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(ligne)}\n`);
  return ligne;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [nom, reponse] = process.argv.slice(2);
  try {
    if (!nom) {
      const proposees = proposerSorties();
      console.log(proposees.length ? proposees.map((p) => `@${p.compte} : ${p.raison}.`).join("\n") : "Aucun compte à sortir.");
    } else {
      const r = repondre(nom, reponse);
      console.log(`@${r.compte} : ${r.reponse === "oui" ? "sorti des comptes suivis" : "gardé"}.`);
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
