#!/usr/bin/env node
// moteur/savoir/refaire.mjs
// Réécrit des fiches existantes depuis leur matière gardée, sans rien repayer : tri de la cible, classement et déroulé
// passent par `claude -p` (abonnement, 0 $). Classement et déroulé ne sont rappelés que si la consigne ou le modèle ont
// changé depuis la dernière écriture ; le tri est refait à chaque fois.
//
//   node savoir/refaire.mjs --ids <id,id> | --depuis AAAA-MM-JJ | --tout   [--dry-run] [--compte kairn]
//
// --depuis : les fiches vues pour la première fois ce jour-là ou après ; --tout : toute la base, grosse passe comprise.
// La matière vient de donnees/brut/tiktok/matieres/ (fiches de la veille) ou de donnees/banc/<compte>/ (grosse passe,
// par savoir/importer.mjs). Une fiche sans matière est laissée telle quelle et signalée.
// Cible : chaque contenu repasse par le tri des cibles (lib/tri-cibles.mjs) en lecture complète, avec la consigne du
// moment et le second avis. Une nouvelle cible ne tient que si un deuxième tri, lancé sur ces seules fiches, rend la même :
// un cas limite change d'avis d'un passage à l'autre. La fiche est alors déplacée (relevés et jugement gardés, ancien
// fichier supprimé). Si les deux tris ne s'accordent pas, ou si le tri rend « aucune », « incertaine » ou une autre langue,
// la fiche garde sa cible et c'est signalé.
// Une fiche « matiere_douteuse » (savoir/marquer.mjs) est laissée telle quelle : il n'y a rien de juste à en tirer.
// Une série suit la cible de ses fiches détaillées quand elles sont toutes passées sous la même ; son corps se recalcule
// en code. --dry-run fait le tri et liste les changements de cible sans rien écrire.
// Ne bougent pas : les relevés, le jugement. Le passage quotidien suivant commite les fiches.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SAVOIR, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { AUTRE_LANGUE, estPertinent, trierParCible } from "../lib/tri-cibles.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { lireCriteres, plancherDe } from "../sources/gagnants.mjs";
import { DOSSIER_CACHE, DOSSIER_IMAGES, DOSSIER_MATIERES, cheminMatiere, classerMatiere, deroulerMatiere, ficheDepuisMatiere, garderMatiere, lireGrilles } from "./depuis-veille.mjs";
import { deplacerContenu, deplacerSerie, ecrireContenu, ecrireSerie } from "./ecrire.mjs";
import { contenuGrossePasse, principal as importer } from "./importer.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { regroupePlusieurs } from "./fiche.mjs";
import { corpsRecette } from "./recette.mjs";
import { corpsSerie } from "./serie.mjs";

/** Tris menés de front : un contenu par appel, en lecture complète. */
const TRIS_DE_FRONT = 4;

const court = (id) => id.replace(/^tiktok-/, "");

/** Fiches visées : { ids } (avec ou sans préfixe), { depuis } (date de première vue) ou { tout }. Pur. */
export function choisir(fiches, { ids = null, depuis = null, tout = false }) {
  if (ids) {
    const voulus = new Set(ids.map(court));
    const trouves = fiches.filter((f) => voulus.has(court(f.donnees.id)));
    const absents = [...voulus].filter((id) => !trouves.some((f) => court(f.donnees.id) === id));
    if (absents.length) throw new Error(`aucune fiche pour : ${absents.join(", ")}`);
    return trouves;
  }
  if (depuis) return fiches.filter((f) => f.donnees.vu_le >= depuis);
  if (tout) return fiches;
  throw new Error("préciser --ids <id,id>, --depuis AAAA-MM-JJ ou --tout");
}

/** D'où vient la matière d'une fiche : « serie » (série ou recette), « matiere », « grosse-passe », ou null si elle n'est plus sur le disque. */
export function origineMatiere(d, { dossierMatieres, dataDir }) {
  if (regroupePlusieurs(d)) return "serie";
  if (existsSync(cheminMatiere(court(d.id), dossierMatieres))) return "matiere";
  return d.decouvert_par === "grosse-passe" && existsSync(join(dataDir, "analyse", `${court(d.id)}.json`)) ? "grosse-passe" : null;
}

export const lireMatiere = (d, dossierMatieres) => JSON.parse(readFileSync(cheminMatiere(court(d.id), dossierMatieres), "utf8"));

/** Contenu complet d'une fiche de la veille, tel que le tri le lit : légende, paroles, textes lus sur les images. */
export function contenuMatiere(d, m) {
  const lus = m.classement ? [m.classement.texte_couverture, ...(m.classement.slides ?? []).map((s) => s.description)] : [];
  return { ...m.contenu, id: d.id, annonceur: m.contenu.annonceur ?? `@${m.createur}`, langue: m.langue, transcription: m.transcription ?? null, ecrits: lus.filter(Boolean).join("\n") };
}

const verdict = (t) => (!t ? "non triée" : t.langue === AUTRE_LANGUE ? "autre langue" : t.cible);

/** Fiches que le premier tri enverrait sous une autre cible : celles à trier une deuxième fois. Pur. */
export const aConfirmer = (fiches, tri) => fiches.filter((d) => estPertinent(tri[d.id]) && tri[d.id].cible !== d.cible);

/**
 * Cible de chaque fiche après le tri (`tri` et `second` : { id: { cible, langue } }, `second` pour les fiches de
 * `aConfirmer`). Rend { cibles (id → cible), deplacees [{ id, de, vers }], gardees [{ id, cible, motif }] } : sans cible
 * du compte dans une de ses langues, ou sans accord des deux tris, l'ancienne reste. Pur.
 */
export function ciblesApresTri(fiches, tri, second = {}) {
  const cibles = new Map();
  const deplacees = [];
  const gardees = [];
  for (const d of fiches) {
    const t = tri[d.id];
    const s = second[d.id];
    const change = estPertinent(t) && t.cible !== d.cible;
    const confirme = change && estPertinent(s) && s.cible === t.cible;
    if (!estPertinent(t)) gardees.push({ id: d.id, cible: d.cible, motif: verdict(t) });
    else if (confirme) deplacees.push({ id: d.id, de: d.cible, vers: t.cible });
    else if (change) gardees.push({ id: d.id, cible: d.cible, motif: `${verdict(t)}, puis ${verdict(s)}` });
    cibles.set(d.id, confirme ? t.cible : d.cible);
  }
  return { cibles, deplacees, gardees };
}

/** Cible que doit prendre une série : celle de ses fiches détaillées si elles sont toutes sous la même, sinon la sienne. Pur. */
export function cibleSerie(d, cibleDe) {
  const vues = new Set(d.fiches.map((id) => cibleDe.get(id)).filter(Boolean));
  return vues.size === 1 ? [...vues][0] : d.cible;
}

/**
 * Rend { refaites, sansMatiere, douteuses, echecs, deplacees, gardees } : ids, et pour le tri les changements de cible et les
 * fiches qui gardent la leur faute de verdict. `appel`, `grilles` et les dossiers sont remplaçables en test.
 */
export async function refaireFiches({ compte = "kairn", choix, dryRun = false, log = console.log, appel = null, racine = SAVOIR, dossierMatieres = DOSSIER_MATIERES, dossierImages = DOSSIER_IMAGES, dossierCache = DOSSIER_CACHE, dataDir = cheminsBanc(compte).dataDir, grilles = null } = {}) {
  const choisies = choisir(listerFiches(racine), choix);
  const douteuses = choisies.filter((f) => f.donnees.matiere_douteuse).map((f) => f.donnees.id);
  if (douteuses.length) log(`${douteuses.length} fiche(s) à la matière douteuse, laissées telles quelles : ${douteuses.join(", ")}`);
  const visees = choisies.filter((f) => !f.donnees.matiere_douteuse).map((f) => ({ d: f.donnees, chemin: f.chemin, origine: origineMatiere(f.donnees, { dossierMatieres, dataDir }) }));
  const sansMatiere = visees.filter((v) => !v.origine).map((v) => v.d.id);
  const n = (o) => visees.filter((v) => v.origine === o).length;
  log(`${visees.length} fiche(s) : ${n("matiere")} depuis la matière de la veille, ${n("grosse-passe")} depuis la grosse passe, ${n("serie")} série(s), ${sansMatiere.length} sans matière. Coût : 0 $.`);
  if (sansMatiere.length) log(`  sans matière, laissées telles quelles : ${sansMatiere.join(", ")}`);

  // Tri de la cible, sur le contenu complet de chaque fiche qui a sa matière.
  const aTrier = visees.filter((v) => v.origine === "matiere" || v.origine === "grosse-passe");
  for (const v of aTrier) if (v.origine === "matiere") v.m = lireMatiere(v.d, dossierMatieres);
  const contenus = aTrier.map((v) => (v.m ? contenuMatiere(v.d, v.m) : contenuGrossePasse(v.d, dataDir)));
  const trier = async (lot) => (lot.length
    ? trierParCible({ contenus: lot, compte: lireCompte(compte), veille: lireVeilleCompte(compte), complet: true, parallele: TRIS_DE_FRONT, appel, ...(appel ? {} : { secondAvis: (l) => plancherDe(l, lireCriteres(compte)) }) })
    : {});
  const fiches = aTrier.map((v) => v.d);
  const tri = await trier(contenus);
  const changent = new Set(aConfirmer(fiches, tri).map((d) => d.id));
  const second = await trier(contenus.filter((c) => changent.has(c.id)));
  const { cibles, deplacees, gardees } = ciblesApresTri(fiches, tri, second);
  log(`Tri de la cible : ${deplacees.length} fiche(s) changent de cible, ${gardees.length} gardent la leur faute de verdict ou d'accord.`);
  for (const x of deplacees) log(`  ${x.id} : ${x.de} → ${x.vers}`);
  for (const x of gardees) log(`  ${x.id} : reste ${x.cible} (tri : ${x.motif})`);
  if (dryRun) return { refaites: [], sansMatiere, douteuses, echecs: [], deplacees, gardees };

  const refaites = [];
  const echecs = [];
  let lues = grilles;
  for (const v of aTrier) {
    const { d, origine } = v;
    const cible = cibles.get(d.id);
    try {
      // La fiche change d'abord de dossier, telle quelle : la réécriture la retrouve là, avec ses relevés.
      if (cible !== d.cible) deplacerContenu(v.chemin, cible, racine);
      if (origine === "grosse-passe") {
        if (!(await importer(["--ids", court(d.id), "--enrichir"], { cibles: new Map([[court(d.id), cible]]) })).length) throw new Error("n'est plus un gagnant aux critères actuels, texte inchangé");
      } else {
        const m = Object.assign(v.m, { cible });
        lues ??= lireGrilles(compte, d.domaine);
        await classerMatiere(m, { grilleFine: lues.grilleFine, dossierImages, appel });
        garderMatiere(m, dossierMatieres);
        const f = ficheDepuisMatiere({ matiere: m, classement: m.classement, deroule: await deroulerMatiere(m, { dossierCache, appel }), grille: lues.grille, familles: lues.familles });
        Object.assign(f.donnees, { domaine: d.domaine, cible });
        ecrireContenu(f, racine);
      }
      refaites.push(d.id);
      log(`  ${d.id} : réécrite (${refaites.length}/${visees.length - sansMatiere.length})`);
    } catch (e) {
      echecs.push(d.id);
      log(`  ${d.id} : échec, texte inchangé (${String(e.message).slice(0, 200)})`);
    }
  }

  // Les séries en dernier : elles suivent la cible où leurs fiches détaillées viennent d'arriver.
  const cibleDe = new Map(listerFiches(racine).filter((f) => f.donnees.type === "contenu").map((f) => [f.donnees.id, f.donnees.cible]));
  for (const { d, chemin } of visees.filter((v) => v.origine === "serie")) {
    try {
      const donnees = { ...d, cible: cibleSerie(d, cibleDe) };
      const serie = { donnees, corps: (d.type === "recette" ? corpsRecette : corpsSerie)(donnees) };
      if (donnees.cible !== d.cible) { deplacerSerie(chemin, serie, racine); deplacees.push({ id: d.id, de: d.cible, vers: donnees.cible }); } else ecrireSerie(serie, racine);
      refaites.push(d.id);
      log(`  ${d.id} : série recalculée (${refaites.length}/${visees.length - sansMatiere.length})`);
    } catch (e) {
      echecs.push(d.id);
      log(`  ${d.id} : échec, série inchangée (${String(e.message).slice(0, 200)})`);
    }
  }
  if (refaites.length || deplacees.length) ecrireIndex(racine);
  log(`${refaites.length} réécrite(s), ${echecs.length} échec(s), ${sansMatiere.length} sans matière.`);
  return { refaites, sansMatiere, douteuses, echecs, deplacees, gardees };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : null; };
  const dryRun = args.includes("--dry-run");
  // Le passage quotidien écrit les mêmes fiches : jamais les deux à la fois.
  const verrou = dryRun ? null : prendreVerrou();
  if (verrou?.interrompu) console.log(`Attention : le passage quotidien du ${verrou.interrompu} ne s'est pas terminé.`);
  try {
    const r = await refaireFiches({ compte: option("--compte") ?? "kairn", choix: { ids: option("--ids")?.split(",") ?? null, depuis: option("--depuis"), tout: args.includes("--tout") }, dryRun });
    if (r.echecs.length) process.exitCode = 1;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally { verrou?.rendre(); }
}
