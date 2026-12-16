#!/usr/bin/env node
// moteur/savoir/relire.mjs
// Relecture des fiches (tâche « fiche-relecture ») : après l'écriture des fiches, un autre modèle que le tri relit chaque
// nouvelle fiche sans savoir où elle est rangée (savoir/lecteur-fiche.mjs).
//   - d'accord avec la fiche : rien ne change ;
//   - pas d'accord : seconde lecture. Si les deux concordent et sont sûres, sa cible l'emporte et le cas entre au registre
//     (savoir/cas-juges.mjs) ; sinon la fiche garde sa cible, marquée `a_verifier`, et attend Romain ;
//   - une fiche que Romain a tranchée n'est jamais relue.
// Tout est noté dans le journal (savoir/journal-relectures.mjs), avec l'avant et l'après ; savoir/corriger.mjs annule.
// Ce qu'on peut reprendre va dans comptes/<compte>/relecture/a-reprendre.jsonl, jamais dans savoir/ ni dans le tri.
// Les gagnants réduits à une ligne de série ou de recette ne sont pas des fiches : ils ne sont pas relus.
// Réglages : veille.yaml, quotidien.relecture. Coût : 0 $ (claude -p).
//
//   node savoir/relire.mjs [--ids <id,id> | --depuis AAAA-MM-JJ] [--ecrire]   sans --ecrire : liste, n'écrit rien
//   node savoir/relire.mjs --appliquer <essai.json> [--sauf <id,id>] [--ecrire]   applique des lectures déjà faites
//     (outils/essai-relecteur.mjs decisions), sans rappeler le modèle

import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { SAVOIR, cheminsBanc, cheminsCompte } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { RELECTEUR, ecrireCas, garderContenu, lireCas, poserCas } from "./cas-juges.mjs";
import { DOSSIER_MATIERES } from "./depuis-veille.mjs";
import { annoter } from "./ecrire.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { lireJournal, noterRelecture, tranchesParRomain } from "./journal-relectures.mjs";
import { RIEN, lire, reglageRelecture, trancher } from "./lecteur-fiche.mjs";
import { contenuDeFiche, court } from "./matiere.mjs";
import { cibleCourante, rangerFiche } from "./ranger.mjs";

/** Lectures menées de front : au-delà, la machine manque de mémoire et la CLI échoue. */
const DE_FRONT = 4;

/** Fichiers de la relecture d'un compte ; remplaçables en test. */
export const fichiersRelecture = (compte) => ({ journal: join(cheminsCompte(compte).relecture, "relectures.jsonl"), reprendre: join(cheminsCompte(compte).relecture, "a-reprendre.jsonl"), cas: cheminsCompte(compte).casJuges });

/** Fiches à relire : contenus à la matière saine, jamais relus ni tranchés par Romain. `ids` ou `depuis` (première vue). Pur. */
export function fichesARelire(fiches, journal, { ids = null, depuis = null }) {
  const voulus = ids && new Set(ids.map(court));
  const vues = new Set(journal.map((l) => l.id));
  const tranches = tranchesParRomain(journal);
  return fiches.filter(({ donnees: d }) => d.type === "contenu" && !d.matiere_douteuse && !tranches.has(court(d.id)) && (voulus ? voulus.has(court(d.id)) : !vues.has(court(d.id)) && d.vu_le >= depuis));
}

const sansIdees = ({ cible, certitude, raison }) => ({ cible, certitude, raison });

/** Motif d'une fiche qui attend Romain. Pur. */
export const motifAttente = (lectures) => `le relecteur dit ${lectures.map((l) => `${l.cible}${l.certitude === "sur" ? "" : " (cas limite)"}`).join(", puis ")} : ${lectures[0].raison}`;

/** Inscrit une relecture : journal, fiche, registre, idées à reprendre. L'appelant régénère les index. */
function inscrire({ fiche, contenu, lectures, resultat, compte, le, origine, racine, fichiers }) {
  const d = fiche.donnees;
  const id = court(d.id);
  const de = cibleCourante(d);
  const corrigee = resultat.issue === "corrigee";
  const jugement = corrigee ? { cible: resultat.cible, aussi: [], exclues: [], incertain: false } : undefined;
  // La fiche d'abord : si elle ne peut pas être rangée, rien ne dit qu'elle l'a été.
  if (corrigee) rangerFiche(fiche.chemin, { cible: resultat.cible, raison: resultat.raison, par: RELECTEUR }, racine);
  else if (resultat.issue === "a-verifier") annoter(fiche.chemin, { a_verifier: motifAttente(lectures) });
  noterRelecture({ le, id, par: RELECTEUR, origine, issue: resultat.issue, de, vers: resultat.cible, raison: resultat.raison, lectures: lectures.map(sansIdees), ...(d.raison_cible ? { raison_avant: d.raison_cible } : {}), ...(jugement ? { jugement } : {}) }, compte, fichiers.journal);
  if (jugement && contenu) ecrireCas(poserCas(lireCas(compte, fichiers.cas), { id, lien: d.url, createur: d.createur, ...jugement, raison: resultat.raison, par: RELECTEUR, le: le.slice(0, 10), origine, contenu: garderContenu(contenu) }), compte, fichiers.cas);
  const idee = lectures[0].reprendre;
  if (idee && idee.quoi !== RIEN) {
    mkdirSync(dirname(fichiers.reprendre), { recursive: true });
    appendFileSync(fichiers.reprendre, `${JSON.stringify({ le: le.slice(0, 10), id, createur: d.createur, lien: d.url, quoi: idee.quoi, phrase: idee.phrase })}\n`);
  }
}

/**
 * Relit des fiches. `ecrire` faux : rend ce qui changerait. `lecturesDe(id)` : lectures déjà faites (essai), à la place du
 * modèle. `echeance` (ms) : les fiches restantes attendent le passage suivant. Rend { relues, accords, corrigees,
 * aVerifier, reprendre, sansMatiere, echecs } ; corrigees et aVerifier : [{ id, createur, de, vers, raison }].
 */
export async function relireFiches({ compte = "kairn", ids = null, depuis = null, ecrire = false, origine = "quotidien", lecturesDe = null, log = console.log, appel = null, racine = SAVOIR, dossiers = { dossierMatieres: DOSSIER_MATIERES, dataDir: cheminsBanc(compte).dataDir }, fichiers = fichiersRelecture(compte), echeance = Infinity, maintenant = new Date() } = {}) {
  const file = fichesARelire(listerFiches(racine), lireJournal(compte, fichiers.journal), { ids, depuis });
  const reglage = lecturesDe ? null : reglageRelecture({ compte: lireCompte(compte), veille: lireVeilleCompte(compte), nom: compte });
  const r = { relues: 0, accords: 0, corrigees: [], aVerifier: [], reprendre: 0, sansMatiere: [], echecs: [] };
  const total = file.length;
  const lues = [];
  await Promise.all(Array.from({ length: DE_FRONT }, async () => {
    while (file.length && Date.now() < echeance) {
      const fiche = file.shift();
      const d = fiche.donnees;
      const contenu = contenuDeFiche(d, dossiers);
      if (!contenu) { r.sansMatiere.push(d.id); continue; }
      try {
        const cible = cibleCourante(d);
        const faites = lecturesDe?.(court(d.id));
        if (lecturesDe && !faites) continue;
        const lectures = faites ?? [await lire(contenu, reglage, { appel })];
        if (!trancher(cible, lectures).issue) lectures.push(await lire(contenu, reglage, { appel }));
        lues.push({ fiche, contenu, lectures, resultat: trancher(cible, lectures) });
      } catch (e) { r.echecs.push({ id: d.id, erreur: String(e.message).slice(0, 200) }); }
    }
  }));
  // Les écritures ensuite, une par une : ranger une fiche peut en recalculer d'autres.
  for (const x of lues.sort((a, b) => a.fiche.donnees.id.localeCompare(b.fiche.donnees.id))) {
    const d = x.fiche.donnees;
    try {
      if (ecrire) inscrire({ ...x, compte, le: maintenant.toISOString(), origine, racine, fichiers });
    } catch (e) { r.echecs.push({ id: d.id, erreur: String(e.message).slice(0, 200) }); continue; }
    r.relues++;
    if (x.lectures[0].reprendre?.quoi !== RIEN) r.reprendre++;
    if (x.resultat.issue === "accord") { r.accords++; continue; }
    const ligne = { id: d.id, createur: d.createur, de: cibleCourante(d), vers: x.lectures[0].cible, raison: x.lectures[0].raison };
    (x.resultat.issue === "corrigee" ? r.corrigees : r.aVerifier).push(ligne);
    log(`  ${d.id} (@${d.createur}) : ${x.resultat.issue === "corrigee" ? `${ligne.de} → ${ligne.vers}, ${ligne.raison}` : `à vérifier, reste ${ligne.de} ; ${motifAttente(x.lectures)}`}`);
  }
  if (ecrire && (r.corrigees.length || r.aVerifier.length)) ecrireIndex(racine);
  for (const e of r.echecs) log(`  ${e.id} : lecture en échec, reprise au passage suivant (${e.erreur})`);
  log(`  ${r.relues} fiche(s) relue(s) sur ${total} : ${r.accords} d'accord, ${r.corrigees.length} corrigée(s), ${r.aVerifier.length} à vérifier, ${r.reprendre} avec une idée à reprendre${r.sansMatiere.length ? `, ${r.sansMatiere.length} sans matière` : ""}.`);
  return r;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v } = parseArgs({ options: { compte: { type: "string", default: "kairn" }, ids: { type: "string" }, depuis: { type: "string" }, appliquer: { type: "string" }, sauf: { type: "string", default: "" }, ecrire: { type: "boolean", default: false } } });
  const verrou = v.ecrire ? prendreVerrou() : null;
  try {
    if (!v.ids && !v.depuis && !v.appliquer) throw new Error("préciser --ids <id,id>, --depuis AAAA-MM-JJ ou --appliquer <essai.json>");
    const sauf = new Set(v.sauf.split(",").filter(Boolean).map(court));
    const essai = v.appliquer && new Map(JSON.parse(readFileSync(v.appliquer, "utf8")).fiches.filter((f) => !sauf.has(f.id)).map((f) => [f.id, f.lectures]));
    await relireFiches({ compte: v.compte, ids: essai ? [...essai.keys()] : v.ids?.split(",") ?? null, depuis: v.depuis, ecrire: v.ecrire, ...(essai ? { origine: "essai", lecturesDe: (id) => essai.get(id) } : { origine: "commande" }) });
    if (!v.ecrire) console.log("rien n'a été écrit (--ecrire pour le faire).");
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { verrou?.rendre(); }
}
