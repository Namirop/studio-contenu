// moteur/savoir/recette.mjs
// Fiche « recette » : la même recette refaite par beaucoup de créateurs n'apprend plus rien après quelques fiches, et une
// cible abondante noierait la base. Règle, qui s'ajoute à celle des séries (savoir/serie.mjs, un seul créateur) :
//   - recette = même langue, même cible, mêmes étiquettes fines de hook et de structure, tous créateurs confondus ;
//     « autre » ne décrit aucune recette ;
//   - dès que FICHES_PAR_RECETTE_COMMUNE fiches complètes la décrivent, le gagnant suivant ajoute une ligne (chiffres,
//     accroche, lien, créateur) à la fiche recette, sans déroulé ; une autre recette garde sa fiche complète ;
//   - une fiche « matière douteuse » ou hors sujet ne compte pas ; une fiche déjà écrite n'est jamais fondue dans une recette ;
//   - un gagnant qui a déjà sa série y va : elle dit plus que la recette.
// Le corps se recalcule en code depuis le frontmatter. Tout est pur ici ; ecrire.mjs écrit.
//
//   node savoir/recette.mjs [--max N]     recettes de la base et ce qu'un plafond de N changerait, sans rien écrire

import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { estEcartee, rendreCorps, SECTIONS_SERIE } from "./fiche.mjs";
import { listerFiches } from "./index.mjs";
import { avecReleve, entreeDe, etendueRatios, ligneTableau, sansRecette, slug } from "./serie.mjs";

export const FICHES_PAR_RECETTE_COMMUNE = 8;

/** Recette commune d'une fiche, ou null si une de ses étiquettes est « autre ». */
export const recetteCommune = ({ langue, cible, etiquettes: e }) => ([e.hook, e.structure].some(sansRecette) ? null : [langue, cible, e.hook, e.structure].join("|"));

const idRecette = (d) => `recette-${d.langue}-${slug(d.etiquettes.hook).slice(0, 40).replace(/-$/, "")}-${createHash("sha256").update(recetteCommune(d)).digest("hex").slice(0, 4)}`;

/** Fiches complètes de chaque recette : Map recette → frontmatters. `donnees` : frontmatters. Pur. */
export function fichesParRecette(donnees) {
  const completes = donnees.filter((d) => d.type === "contenu" && !estEcartee(d) && recetteCommune(d));
  return Map.groupBy(completes, recetteCommune);
}

/**
 * Fiche recette que doit rejoindre un nouveau gagnant, d'après le frontmatter `d` de la fiche qu'il aurait eue et les
 * fiches existantes ([{ donnees }]). Rend { existante, fiches }, ou null s'il a droit à sa propre fiche.
 */
export function recettePour(d, fiches, max = FICHES_PAR_RECETTE_COMMUNE) {
  const recette = recetteCommune(d);
  if (!recette) return null;
  const autres = fiches.map((f) => f.donnees).filter((x) => x.id !== d.id);
  const completes = fichesParRecette(autres).get(recette) ?? [];
  if (completes.length < max) return null;
  return {
    existante: autres.find((x) => x.type === "recette" && recetteCommune(x) === recette) ?? null,
    fiches: completes.sort((a, b) => a.publie_le.localeCompare(b.publie_le)).map((x) => x.id),
  };
}

/** Corps Markdown d'une fiche recette. */
export function corpsRecette(d) {
  const createurs = new Set(d.contenus.map((c) => c.createur));
  const recette = [
    `Recette très reprise pour la cible ${d.cible} (${d.langue}), tous créateurs confondus : hook « ${d.etiquettes.hook} », structure « ${d.etiquettes.structure} ».`,
    `Fiches détaillées : ${d.fiches.map((id) => `[${id}](${id}.md)`).join(", ")}. Autres gagnants : ${d.contenus.length}, de ${createurs.size} créateur${createurs.size > 1 ? "s" : ""}, ${etendueRatios(d.contenus)} la base du créateur.`,
  ];
  const lignes = ["| Publié le | Créateur | Gagnant | Ratio | Vues | Enregistrements | Partages | Accroche | Contenu |", "|---|---|---|--:|--:|--:|--:|---|---|"];
  for (const c of [...d.contenus].sort((a, b) => b.publie_le.localeCompare(a.publie_le))) lignes.push(ligneTableau(c, [c.createur]));
  return rendreCorps({ "La recette": recette.join("\n\n"), Relevés: lignes.join("\n") }, SECTIONS_SERIE);
}

const fiche = (donnees) => ({ donnees, corps: corpsRecette(donnees) });
const derniere = (contenus, champ) => contenus.map((c) => c[champ]).sort().at(-1);

/** Fiche recette { donnees, corps } après l'ajout du gagnant dont `d` aurait été le frontmatter. */
export function ajouterALaRecette({ existante, fiches }, d) {
  const contenus = [...(existante?.contenus ?? []).filter((c) => c.id !== d.id), { ...entreeDe(d), createur: d.createur }];
  return fiche({
    type: "recette", id: existante?.id ?? idRecette(d), plateforme: d.plateforme, langue: d.langue, domaine: d.domaine, cible: d.cible,
    publie_le: derniere(contenus, "publie_le"), vu_le: derniere(contenus, "vu_le"),
    patterns: { hook: d.patterns.hook, structure: d.patterns.structure }, etiquettes: { hook: d.etiquettes.hook, structure: d.etiquettes.structure }, fiches, contenus,
  });
}

/** Fiche recette { donnees, corps } où le contenu `id` a un relevé de plus. */
export const releverDansRecette = (d, id, releve) => fiche(avecReleve(d, id, releve));

/** Ce qu'un plafond de `max` aurait changé : [{ recette, createurs, completes, enTrop }], les plus grosses d'abord. Pur. */
export const effetPlafond = (donnees, max) => [...fichesParRecette(donnees)]
  .map(([recette, l]) => ({ recette, createurs: new Set(l.map((d) => d.createur)).size, completes: l.length, enTrop: Math.max(0, l.length - max) }))
  .sort((a, b) => b.completes - a.completes || a.recette.localeCompare(b.recette));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--max");
  const max = i >= 0 ? Number(process.argv[i + 1]) : FICHES_PAR_RECETTE_COMMUNE;
  const donnees = listerFiches().map((f) => f.donnees);
  const effet = effetPlafond(donnees, max);
  console.log(`${donnees.filter((d) => d.type === "contenu").length} fiches complètes, ${effet.length} recettes.`);
  for (const n of [...new Set([3, 4, 5, 6, max])].sort((a, b) => a - b)) console.log(`  plafond ${n} : ${effetPlafond(donnees, n).reduce((s, r) => s + r.enTrop, 0)} fiche(s) auraient été une ligne`);
  for (const r of effet.slice(0, 10)) console.log(`  ${r.completes} fiches, ${r.createurs} créateur(s)${r.completes >= max ? " : la suivante sera une ligne" : ""} — ${r.recette.split("|").join(" · ")}`);
}
