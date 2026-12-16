// moteur/savoir/controle.mjs
// Part de Romain dans la relecture : chaque semaine, quelques fiches à vérifier dans le bilan hebdomadaire. D'abord celles
// que le relecteur a laissées « à vérifier », puis un tirage au hasard parmi celles où le tri et le relecteur sont
// d'accord : sans lui, une erreur commune aux deux modèles ne se verrait jamais. Réponse : savoir/corriger.mjs.
// Le taux de fiches bien rangées ne vient que des réponses de Romain, et seulement du tirage au hasard : les fiches « à
// vérifier » sont choisies parce qu'elles sont douteuses, les compter ferait baisser le taux sans rien dire de la base.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { cheminsCompte } from "../lib/chemins.mjs";
import { aleatoire, tirer } from "../outils/rejouer-criteres.mjs";
import { ROMAIN, convient } from "./cas-juges.mjs";
import { dernieres, tranchesParRomain } from "./journal-relectures.mjs";
import { court } from "./matiere.mjs";
import { cibleCourante } from "./ranger.mjs";

const JOUR = 86_400_000;
export const HASARD = "hasard";
export const A_VERIFIER = "a-verifier";

export const fichierControles = (compte) => join(cheminsCompte(compte).relecture, "controles.jsonl");
/** Contrôles demandés, un par semaine : { semaine, le, fiches: [{ n, id, motif, cible }] }. */
export const lireControles = (compte = "kairn", fichier = fichierControles(compte)) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
export function noterControle(controle, compte = "kairn", fichier = fichierControles(compte)) {
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(controle)}\n`);
}

const graine = (texte) => [...texte].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/**
 * Fiches de la semaine. `fiches` : frontmatters ; `total` et `hasardMin` : veille.yaml, quotidien.relecture.controle. Les
 * fiches d'accord de la semaine d'abord, puis de toute la base s'il n'y en a pas assez. Même semaine, même tirage. Pur.
 */
export function choisirControle({ fiches, journal, semaine, maintenant, total, hasardMin }) {
  const tranches = tranchesParRomain(journal);
  const derniere = dernieres(journal);
  const libres = fiches.filter((d) => d.type === "contenu" && !d.matiere_douteuse && !tranches.has(court(d.id)));
  const attente = libres.filter((d) => d.a_verifier).sort((a, b) => (derniere.get(court(a.id))?.le ?? "").localeCompare(derniere.get(court(b.id))?.le ?? "") || a.id.localeCompare(b.id));
  const accords = libres.filter((d) => derniere.get(court(d.id))?.issue === "accord").sort((a, b) => a.id.localeCompare(b.id));
  const recents = accords.filter((d) => maintenant - Date.parse(derniere.get(court(d.id)).le) <= 7 * JOUR);
  const rnd = aleatoire(graine(semaine));
  const premiers = attente.slice(0, total - hasardMin);
  const besoin = total - premiers.length;
  const tirees = tirer(recents, besoin, rnd);
  tirees.push(...tirer(accords.filter((d) => !recents.includes(d)), besoin - tirees.length, rnd));
  return {
    enAttente: attente.length,
    fiches: [...premiers.map((d) => [d, A_VERIFIER]), ...tirees.map((d) => [d, HASARD])].map(([d, motif], i) => ({ n: i + 1, id: court(d.id), motif, cible: cibleCourante(d) })),
  };
}

/** Réponses de Romain à un contrôle, la dernière par contenu : [{ id, le, semaine, motif, cible, juste, nette }]. Pur. */
export function reponsesControle(journal) {
  const lignes = journal.filter((l) => l.par === ROMAIN && l.origine.startsWith("controle:"));
  return [...dernieres(lignes).values()].map((l) => {
    const [, semaine, motif] = l.origine.split(":");
    const juste = convient(l.jugement, l.de);
    return { id: l.id, le: l.le, semaine, motif, cible: l.de, juste, nette: !juste && !l.jugement.incertain };
  });
}

/** Taux de fiches bien rangées, par cible montrée et en tout, sur le tirage au hasard. Pur. */
export function taux(reponses) {
  const hasard = reponses.filter((r) => r.motif === HASARD);
  const compter = (l) => ({ n: l.length, justes: l.filter((r) => r.juste).length, nettes: l.filter((r) => r.nette).length });
  return { total: compter(hasard), parCible: [...Map.groupBy(hasard, (r) => r.cible)].map(([cible, l]) => ({ cible, ...compter(l) })).sort((a, b) => b.n - a.n || a.cible.localeCompare(b.cible)) };
}
