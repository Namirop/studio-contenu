#!/usr/bin/env node
// moteur/outils/essai-relecteur.mjs
// Essai à blanc du tri et du relecteur sur toutes les fiches de la base et sur les cas jugés : chaque lecteur lit chaque
// contenu `--passages` fois, seul, en entier. Par `claude -p`, 0 $ ; rien n'est changé dans savoir/. Les lectures
// s'ajoutent à donnees/essai-relecteur/lectures.jsonl : un essai interrompu reprend où il en était.
//
//   node outils/essai-relecteur.mjs lire [--lecteurs tri,tri-second-avis,fiche-relecture] [--passages 2] [--de-front 4]
//                                        [--nom v2] [--consigne <fichier>]   --consigne : texte figé, pour un tri seulement
//   node outils/essai-relecteur.mjs bilan                     stabilité, désaccords, accord avec Romain
//   node outils/essai-relecteur.mjs decisions --vers <fichier.json> [--nom v2]   ce que la relecture changerait, fiche par
//     fiche, à relire puis à appliquer tel quel : npm run savoir:relire -- --appliquer <fichier.json> --ecrire
//
// Un lecteur est une tâche de modeles.json ; `--nom` distingue deux états de la consigne.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { appelerTache } from "../lib/modeles.mjs";
import { AUCUNE, INCERTAINE, blocContenu, consigneTri, exclusionsDe } from "../lib/tri-cibles.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { contenuDeCas, convient, lireCas } from "../savoir/cas-juges.mjs";
import { DOSSIER_MATIERES } from "../savoir/depuis-veille.mjs";
import { ecrireAtomique } from "../savoir/ecrire.mjs";
import { listerFiches } from "../savoir/index.mjs";
import { lireJournal, tranchesParRomain } from "../savoir/journal-relectures.mjs";
import { TACHE as RELECTEUR, lire, reglageRelecture, trancher } from "../savoir/lecteur-fiche.mjs";
import { contenuDeFiche, court } from "../savoir/matiere.mjs";
import { cibleCourante } from "../savoir/ranger.mjs";

export const DOSSIER = join(RACINE_STUDIO, "donnees", "essai-relecteur");
const FICHIER = join(DOSSIER, "lectures.jsonl");

/** Contenus à lire : toutes les fiches qui ont leur matière, puis les cas jugés sans fiche. Rend [{ id, contenu }]. */
export function aLire(compte) {
  const dossiers = { dossierMatieres: DOSSIER_MATIERES, dataDir: cheminsBanc(compte).dataDir };
  const fiches = listerFiches().map((f) => f.donnees).filter((d) => d.type === "contenu" && !d.matiere_douteuse).map((d) => ({ id: court(d.id), contenu: contenuDeFiche(d, dossiers) })).filter((x) => x.contenu);
  const vus = new Set(fiches.map((f) => f.id));
  return [...fiches, ...lireCas(compte).filter((c) => !vus.has(c.id)).map((c) => ({ id: c.id, contenu: contenuDeCas(c) }))];
}

export const lireLectures = (fichier = FICHIER) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

async function menerLectures({ compte, lecteurs, passages, deFront, nom, consigne }) {
  const cpt = lireCompte(compte);
  const veille = lireVeilleCompte(compte);
  const fait = new Set(lireLectures().map((l) => [l.nom, l.lecteur, l.passage, l.id].join("|")));
  const contenus = aLire(compte);
  mkdirSync(DOSSIER, { recursive: true });
  const systeme = consigne ? readFileSync(consigne, "utf8") : consigneTri({ cibles: cpt.cibles, langues: cpt.marque.langues, exclusions: exclusionsDe(veille), consignesCibles: veille.decouverte?.consignes_cibles });
  const enumere = { type: "string", enum: [...Object.keys(cpt.cibles), AUCUNE, INCERTAINE] };
  // Une consigne figée date d'avant les raisons : son schéma aussi.
  const champs = { ...(consigne ? {} : { raison: { type: "string", minLength: 5, maxLength: 300 } }), cible: enumere, langue: { type: "string", enum: [...cpt.marque.langues, "autre"] } };
  const schema = { type: "object", additionalProperties: false, required: Object.keys(champs), properties: champs };
  const relecture = reglageRelecture({ compte: cpt, veille, nom: compte });
  for (let passage = 1; passage <= passages; passage++) for (const lecteur of lecteurs) {
    const file = contenus.filter((c) => !fait.has([nom, lecteur, passage, c.id].join("|")));
    const debut = Date.now();
    let echecs = 0;
    await Promise.all(Array.from({ length: deFront }, async () => {
      while (file.length) {
        const { id, contenu } = file.shift();
        const t = Date.now();
        try {
          const r = lecteur === RELECTEUR ? await lire(contenu, relecture) : (await appelerTache(lecteur, { systeme, schema, consigne: blocContenu(contenu, 1, true) })).resultat;
          appendFileSync(FICHIER, `${JSON.stringify({ nom, lecteur, passage, id, duree_s: (Date.now() - t) / 1000, ...r })}\n`);
        } catch (e) { echecs++; console.error(`  ${id} : ${String(e.message).slice(0, 140)}`); }
      }
    }));
    console.log(`${nom} ${lecteur}, passage ${passage} : ${contenus.length} contenus, ${echecs} échec(s), ${Math.round((Date.now() - debut) / 1000)} s`);
  }
}

/** Accord d'un lecteur avec les cas jugés, sur la moyenne de ses passages. Pur. */
export function accord(cas, parId) {
  const juges = cas.filter((c) => parId.get(c.id)?.length);
  const points = (l) => l.reduce((s, c) => { const r = parId.get(c.id); return s + r.filter((x) => convient(c, x.cible)).length / r.length; }, 0);
  return { n: juges.length, justes: points(juges) };
}

/** Part des contenus où tous les passages rendent la même cible. Pur. */
export function stabilite(parId) {
  const l = [...parId.values()].filter((r) => r.length > 1);
  return { n: l.length, stables: l.filter((r) => new Set(r.map((x) => x.cible)).size === 1).length };
}

function bilan({ compte }) {
  const lectures = lireLectures();
  const cas = lireCas(compte);
  const fiches = listerFiches().map((f) => f.donnees).filter((d) => d.type === "contenu" && !d.matiere_douteuse);
  const ids = new Set(fiches.map((d) => court(d.id)));
  const groupes = { "tous les cas": cas, "cas sûrs": cas.filter((c) => !c.incertain), "relecture du 16/12": cas.filter((c) => c.origine.startsWith("relecture")) };
  for (const [cle, l] of Map.groupBy(lectures, (x) => `${x.nom}:${x.lecteur}`)) {
    const parId = Map.groupBy(l.sort((a, b) => a.passage - b.passage), (x) => x.id);
    const base = new Map([...parId].filter(([id]) => ids.has(id)));
    const s = stabilite(base);
    const durees = l.map((x) => x.duree_s).sort((a, b) => a - b);
    console.log(`\n${cle} : stabilité ${s.stables}/${s.n} sur la base, ${stabilite(parId).stables}/${stabilite(parId).n} en tout ; ${durees[durees.length >> 1]?.toFixed(1)} s par lecture (médiane)`);
    for (const [g, cs] of Object.entries(groupes)) { const a = accord(cs, parId); console.log(`  ${g} : ${a.justes.toFixed(1)} sur ${a.n}`); }
    const change = fiches.filter((d) => base.get(court(d.id))?.[0].cible !== d.cible && base.has(court(d.id)));
    console.log(`  premier passage : ${change.length} fiches sur ${base.size} rangées ailleurs que dans la base`);
    if (l[0].lecteur !== RELECTEUR) continue;
    const issues = fiches.filter((d) => base.has(court(d.id))).map((d) => ({ d, lectures: base.get(court(d.id)), ...trancher(d.cible, base.get(court(d.id))) }));
    for (const [issue, xs] of Map.groupBy(issues, (x) => x.issue)) console.log(`  ${issue ?? "à relire"} : ${xs.length}`);
    for (const x of issues.filter((y) => y.issue !== "accord")) console.log(`    ${x.issue} ${x.d.id} ${x.d.cible} → ${x.lectures.map((r) => `${r.cible} (${r.certitude})`).join(" puis ")} : ${x.lectures[0].raison}`);
  }
}

/** Lectures du relecteur gardées telles quelles, pour être appliquées sans nouvel appel. Écrit { le, nom, fiches }. */
function decisions({ compte, nom, vers }) {
  const lues = Map.groupBy(lireLectures().filter((l) => l.nom === nom && l.lecteur === RELECTEUR).sort((a, b) => a.passage - b.passage), (l) => l.id);
  const tranches = tranchesParRomain(lireJournal(compte));
  const fiches = listerFiches().map((f) => f.donnees).filter((d) => d.type === "contenu" && !d.matiere_douteuse && lues.has(court(d.id)) && !tranches.has(court(d.id))).map((d) => {
    const toutes = lues.get(court(d.id)).map(({ cible, certitude, raison, reprendre }) => ({ cible, certitude, raison, reprendre }));
    // Comme au quotidien : la seconde lecture n'existe que si la première n'est pas d'accord avec la fiche.
    const lectures = trancher(cibleCourante(d), toutes.slice(0, 1)).issue ? toutes.slice(0, 1) : toutes.slice(0, 2);
    const t = trancher(cibleCourante(d), lectures);
    return { id: court(d.id), createur: d.createur, lien: d.url, de: cibleCourante(d), issue: t.issue, vers: t.cible, lectures };
  });
  ecrireAtomique(vers, `${JSON.stringify({ le: new Date().toISOString().slice(0, 10), nom, fiches }, null, 1)}\n`);
  console.log(`${fiches.length} fiches dans ${vers} : ${[...Map.groupBy(fiches, (f) => f.issue)].map(([i, l]) => `${l.length} ${i}`).join(", ")}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v, positionals: [action] } = parseArgs({ allowPositionals: true, options: { compte: { type: "string", default: "kairn" }, lecteurs: { type: "string", default: `tri,tri-second-avis,${RELECTEUR}` }, passages: { type: "string", default: "2" }, "de-front": { type: "string", default: "4" }, nom: { type: "string", default: "v2" }, consigne: { type: "string" }, vers: { type: "string" } } });
  if (action === "lire") await menerLectures({ compte: v.compte, lecteurs: v.lecteurs.split(","), passages: Number(v.passages), deFront: Number(v["de-front"]), nom: v.nom, consigne: v.consigne });
  else if (action === "bilan") bilan({ compte: v.compte });
  else if (action === "decisions" && v.vers) decisions({ compte: v.compte, nom: v.nom, vers: v.vers });
  else { console.error("usage : node outils/essai-relecteur.mjs lire | bilan | decisions --vers <fichier.json>"); process.exitCode = 1; }
}
