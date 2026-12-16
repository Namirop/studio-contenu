// moteur/savoir/controle.mjs
// Part de Romain dans la relecture : chaque semaine, quelques fiches à vérifier dans le bilan hebdomadaire, que le
// relecteur tourne ou non. D'abord celles qui attendent sa décision (« à vérifier »), puis celles des cibles rares du compte
// (`cibles_rares`), et toujours un tirage au hasard parmi toutes les fiches qu'il n'a jamais jugées. Réponse :
// savoir/corriger.mjs. Le taux de fiches bien rangées ne vient que de ses réponses au tirage au hasard : les autres fiches
// sont choisies, les compter ne dirait rien de la base.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { cheminsCompte } from "../lib/chemins.mjs";
import { aleatoire, tirer } from "../outils/rejouer-criteres.mjs";
import { ROMAIN, convient } from "./cas-juges.mjs";
import { dernieres, tranchesParRomain } from "./journal-relectures.mjs";
import { court } from "./matiere.mjs";
import { cibleCourante } from "./ranger.mjs";

export const HASARD = "hasard";
export const A_VERIFIER = "a-verifier";
export const RARE = "cible-rare";

export const fichierControles = (compte) => join(cheminsCompte(compte).relecture, "controles.jsonl");
/** Contrôles demandés, un par semaine : { semaine, le, fiches: [{ n, id, motif, cible }] }. */
export const lireControles = (compte = "kairn", fichier = fichierControles(compte)) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
export function noterControle(controle, compte = "kairn", fichier = fichierControles(compte)) {
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(controle)}\n`);
}

const graine = (texte) => [...texte].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/** Une fiche par cible à chaque tour, dans l'ordre de `cibles`. Au hasard dans chaque cible. Pur. */
function alterner(fiches, cibles, rnd) {
  const files = cibles.map((c) => { const l = fiches.filter((d) => cibleCourante(d) === c); return tirer(l, l.length, rnd); });
  return Array.from({ length: Math.max(0, ...files.map((f) => f.length)) }, (_, i) => files.flatMap((f) => f.slice(i, i + 1))).flat();
}

/**
 * Fiches de la semaine. `fiches` : frontmatters ; `juges` : contenus que Romain a déjà jugés (Set) ; `total`, `hasardMin` et
 * `ciblesRares` : veille.yaml, quotidien.relecture.controle. Le tirage au hasard se fait en premier, sur toutes les fiches
 * jamais jugées : choisir d'abord les autres le fausserait. Même semaine, même tirage. Pur.
 */
export function choisirControle({ fiches, journal, juges = new Set(), semaine, total, hasardMin, ciblesRares = [] }) {
  const tranches = tranchesParRomain(journal);
  const derniere = dernieres(journal);
  const libres = fiches.filter((d) => d.type === "contenu" && !d.matiere_douteuse && !tranches.has(court(d.id)) && !juges.has(court(d.id))).sort((a, b) => a.id.localeCompare(b.id));
  const rnd = aleatoire(graine(semaine));
  const tirage = tirer(libres, libres.length, rnd);
  const reste = libres.filter((d) => !tirage.slice(0, hasardMin).includes(d));
  const depuis = (d) => derniere.get(court(d.id))?.le ?? "";
  const attente = reste.filter((d) => d.a_verifier).sort((a, b) => depuis(a).localeCompare(depuis(b)));
  const rares = alterner(reste.filter((d) => !d.a_verifier), ciblesRares, rnd);
  const choisies = [...attente.map((d) => [d, A_VERIFIER]), ...rares.map((d) => [d, RARE])].slice(0, total - hasardMin);
  const prises = new Set(choisies.map(([d]) => d));
  const tirees = tirage.filter((d) => !prises.has(d)).slice(0, total - choisies.length);
  return {
    enAttente: libres.filter((d) => d.a_verifier).length,
    fiches: [...choisies, ...tirees.map((d) => [d, HASARD])].map(([d, motif], i) => ({ n: i + 1, id: court(d.id), motif, cible: cibleCourante(d) })),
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
