#!/usr/bin/env node
// moteur/savoir/refaire.mjs
// Réécrit des fiches existantes depuis leur matière gardée, sans rien repayer : classement et déroulé passent par
// `claude -p` (abonnement, 0 $), et seulement si la consigne ou le modèle ont changé depuis la dernière écriture.
//
//   node savoir/refaire.mjs --ids <id,id> | --depuis AAAA-MM-JJ | --tout   [--dry-run] [--compte kairn]
//
// --depuis : les fiches vues pour la première fois ce jour-là ou après ; --tout : toute la base, grosse passe comprise.
// La matière vient de donnees/brut/tiktok/matieres/ (fiches de la veille) ou de donnees/banc/<compte>/ (grosse passe,
// par savoir/importer.mjs). Une fiche sans matière est laissée telle quelle et signalée. Ne bougent pas : les relevés,
// la cible, le jugement. Une fiche série se recalcule en code. Le passage quotidien suivant commite les fiches.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SAVOIR, cheminsBanc } from "../lib/chemins.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { DOSSIER_CACHE, DOSSIER_IMAGES, DOSSIER_MATIERES, cheminMatiere, classerMatiere, deroulerMatiere, ficheDepuisMatiere, garderMatiere, lireGrilles } from "./depuis-veille.mjs";
import { ecrireContenu, ecrireSerie } from "./ecrire.mjs";
import { principal as importer } from "./importer.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { corpsSerie } from "./serie.mjs";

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

/** D'où vient la matière d'une fiche : « serie », « matiere », « grosse-passe », ou null si elle n'est plus sur le disque. */
export function origineMatiere(d, { dossierMatieres, dataDir }) {
  if (d.type === "serie") return "serie";
  if (existsSync(cheminMatiere(court(d.id), dossierMatieres))) return "matiere";
  return d.decouvert_par === "grosse-passe" && existsSync(join(dataDir, "analyse", `${court(d.id)}.json`)) ? "grosse-passe" : null;
}

/** Rend { refaites, sansMatiere, echecs } (ids). `appel`, `grilles` et les dossiers sont remplaçables en test. */
export async function refaireFiches({ compte = "kairn", choix, dryRun = false, log = console.log, appel = null, racine = SAVOIR, dossierMatieres = DOSSIER_MATIERES, dossierImages = DOSSIER_IMAGES, dossierCache = DOSSIER_CACHE, dataDir = cheminsBanc(compte).dataDir, grilles = null } = {}) {
  const visees = choisir(listerFiches(racine), choix).map((f) => ({ d: f.donnees, origine: origineMatiere(f.donnees, { dossierMatieres, dataDir }) }));
  const sansMatiere = visees.filter((v) => !v.origine).map((v) => v.d.id);
  const n = (o) => visees.filter((v) => v.origine === o).length;
  log(`${visees.length} fiche(s) : ${n("matiere")} depuis la matière de la veille, ${n("grosse-passe")} depuis la grosse passe, ${n("serie")} série(s), ${sansMatiere.length} sans matière. Coût : 0 $.`);
  if (sansMatiere.length) log(`  sans matière, laissées telles quelles : ${sansMatiere.join(", ")}`);
  if (dryRun) return { refaites: [], sansMatiere, echecs: [] };

  const refaites = [];
  const echecs = [];
  let lues = grilles;
  for (const { d, origine } of visees.filter((v) => v.origine)) {
    try {
      if (origine === "serie") ecrireSerie({ donnees: d, corps: corpsSerie(d) }, racine);
      else if (origine === "grosse-passe") {
        if (!(await importer(["--ids", court(d.id), "--enrichir"])).length) throw new Error("n'est plus un gagnant aux critères actuels, laissée telle quelle");
      } else {
        const m = JSON.parse(readFileSync(cheminMatiere(court(d.id), dossierMatieres), "utf8"));
        lues ??= lireGrilles(compte, d.domaine);
        await classerMatiere(m, { grilleFine: lues.grilleFine, dossierImages, appel });
        garderMatiere(m, dossierMatieres);
        const f = ficheDepuisMatiere({ matiere: m, classement: m.classement, deroule: await deroulerMatiere(m, { dossierCache, appel }), grille: lues.grille, familles: lues.familles });
        Object.assign(f.donnees, { domaine: d.domaine, cible: d.cible });
        ecrireContenu(f, racine);
      }
      refaites.push(d.id);
      log(`  ${d.id} : réécrite (${refaites.length}/${visees.length - sansMatiere.length})`);
    } catch (e) {
      echecs.push(d.id);
      log(`  ${d.id} : échec, fiche inchangée (${String(e.message).slice(0, 200)})`);
    }
  }
  if (refaites.length) ecrireIndex(racine);
  log(`${refaites.length} réécrite(s), ${echecs.length} échec(s), ${sansMatiere.length} sans matière.`);
  return { refaites, sansMatiere, echecs };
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
