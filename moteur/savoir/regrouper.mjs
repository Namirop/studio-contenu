#!/usr/bin/env node
// moteur/savoir/regrouper.mjs
// Applique la règle des fiches série (savoir/serie.mjs) aux fiches déjà écrites : dans chaque recette qui a plus de
// FICHES_PAR_RECETTE fiches, les meilleures gardent la leur et les autres deviennent une ligne de la fiche série.
//   - les meilleures : le plus haut ratio de vues par rapport à la base du créateur ; à égalité, la plus récente ;
//   - une fiche « matiere_douteuse » ou hors sujet ne compte pas et n'est ni gardée au titre d'une recette, ni regroupée ;
//   - une fiche regroupée perd son fichier (déroulé, mécanique, paroles de spectateurs). Sa ligne garde les chiffres de
//     chaque relevé, l'accroche, la couverture et le lien ; sa matière reste sur le disque.
//
//   node savoir/regrouper.mjs              liste ce qui serait fait, n'écrit rien
//   node savoir/regrouper.mjs --ecrire     le fait
import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SAVOIR } from "../lib/chemins.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { ecrireSerie } from "./ecrire.mjs";
import { estEcartee } from "./fiche.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { FICHES_PAR_RECETTE, ajouterALaSerie, recetteDe } from "./serie.mjs";

const parMerite = (a, b) => b.donnees.gagnant.ratio - a.donnees.gagnant.ratio || b.donnees.publie_le.localeCompare(a.donnees.publie_le);

/**
 * Regroupements à faire : [{ recette, gardees, regroupees, serie }], fiches { chemin, donnees } de la meilleure à la
 * moins bonne, `serie` : { donnees, corps } une fois les regroupées ajoutées. Les plus grosses recettes d'abord. Pur.
 */
export function prevoirSeries(fiches) {
  const saines = fiches.filter((f) => !estEcartee(f.donnees) && recetteDe(f.donnees));
  const recettes = Map.groupBy(saines, (f) => recetteDe(f.donnees));
  return [...recettes].map(([recette, toutes]) => {
    const contenus = toutes.filter((f) => f.donnees.type === "contenu").sort(parMerite);
    const gardees = contenus.slice(0, FICHES_PAR_RECETTE);
    const regroupees = contenus.slice(FICHES_PAR_RECETTE);
    const ids = gardees.map((f) => f.donnees.id);
    let serie = null;
    for (const f of regroupees) serie = ajouterALaSerie({ existante: serie?.donnees ?? toutes.find((x) => x.donnees.type === "serie")?.donnees ?? null, fiches: ids }, f.donnees);
    return { recette, gardees, regroupees, serie };
  }).filter((r) => r.regroupees.length).sort((a, b) => b.regroupees.length - a.regroupees.length || a.recette.localeCompare(b.recette));
}

const ligne = ({ donnees: d }) => {
  const r = d.releves.at(-1);
  return `${d.id} ×${d.gagnant.ratio} · ${r.vues} vues · ${((r.enregistrements / r.vues) * 100).toFixed(1)} % enregistrés · ${d.publie_le} · ${(d.hook ?? d.couverture ?? "—").replace(/\s+/g, " ").slice(0, 70)}`;
};

/** Rend les regroupements, faits ou seulement prévus. Les séries sont écrites avant que les fiches soient retirées. */
export function regrouper({ ecrire = false, racine = SAVOIR, log = console.log } = {}) {
  const prevus = prevoirSeries(listerFiches(racine));
  log(`${prevus.length} recette(s) à plus de ${FICHES_PAR_RECETTE} fiches : ${prevus.reduce((n, r) => n + r.regroupees.length, 0)} fiche(s) à regrouper, ${prevus.reduce((n, r) => n + r.gardees.length, 0)} gardées en entier.`);
  for (const r of prevus) {
    log(`\n${r.recette.split("|").join(" · ")}  →  ${r.serie.donnees.id}`);
    for (const f of r.gardees) log(`  garde    ${ligne(f)}`);
    for (const f of r.regroupees) log(`  regroupe ${ligne(f)}`);
    if (!ecrire) continue;
    ecrireSerie(r.serie, racine);
    for (const f of r.regroupees) rmSync(f.chemin);
  }
  if (ecrire && prevus.length) ecrireIndex(racine);
  if (!ecrire) log("\ndry-run : rien n'a été écrit (--ecrire pour le faire).");
  return prevus;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ecrire = process.argv.includes("--ecrire");
  const verrou = ecrire ? prendreVerrou() : null;
  try { regrouper({ ecrire }); } catch (e) { console.error(e.message); process.exitCode = 1; } finally { verrou?.rendre(); }
}
