// moteur/savoir/ranger.mjs
// Change la cible d'une fiche déjà écrite, ou la met hors sujet. Seul chemin pour le faire : la réécriture
// (savoir/refaire.mjs), le relecteur (savoir/relire.mjs) et les décisions de Romain (savoir/corriger.mjs) y passent.
// Une fiche hors sujet (« aucune ») reste dans son dossier, marquée `hors_sujet` : les index, les comptes par cible, la
// pérennité, les séries, les recettes et le générateur l'ignorent (fiche.mjs, estEcartee).
// Une fiche qui change de dossier laisserait un lien mort dans la série ou la recette qui la cite : les regroupements
// touchés sont recalculés. Un regroupement qui perd sa dernière fiche détaillée la suit sous sa nouvelle cible.

import { readFileSync } from "node:fs";

import { SAVOIR } from "../lib/chemins.mjs";
import { AUCUNE } from "../lib/tri-cibles.mjs";
import { annoter, deplacerContenu, deplacerSerie } from "./ecrire.mjs";
import { estEcartee, lireFiche, regroupePlusieurs } from "./fiche.mjs";
import { listerFiches } from "./index.mjs";
import { corpsRecette, recetteCommune } from "./recette.mjs";
import { corpsSerie, recetteDe } from "./serie.mjs";

/** Cible d'une fiche telle qu'elle compte : « aucune » quand elle est hors sujet. */
export const cibleCourante = (d) => (d.hors_sujet ? AUCUNE : d.cible);

const cleDe = (g, d = g) => (g.type === "recette" ? recetteCommune(d) : recetteDe(d));

/** Recalcule les regroupements qui citent la fiche `id`, ou dont elle suit désormais la recette. */
function suivreRegroupements(id, racine) {
  const toutes = listerFiches(racine);
  const deplacee = toutes.find((f) => f.donnees.id === id).donnees;
  for (const { chemin, donnees: g } of toutes.filter((f) => regroupePlusieurs(f.donnees))) {
    const cite = g.fiches.includes(id);
    if (!cite && cleDe(g) !== cleDe(g, deplacee)) continue;
    const restantes = g.fiches.filter((x) => x !== id);
    const cible = g.cible === deplacee.cible || restantes.length ? g.cible : deplacee.cible;
    const cle = cleDe({ ...g, cible });
    const memes = toutes.map((f) => f.donnees).filter((d) => d.type === "contenu" && !estEcartee(d) && d.cible === cible && cleDe(g, d) === cle).sort((a, b) => a.publie_le.localeCompare(b.publie_le)).map((d) => d.id);
    const fiches = [...new Set([...(cible === g.cible ? restantes : []), ...(cible === deplacee.cible ? [id] : []), ...memes.filter((x) => x !== id)])];
    const donnees = { ...g, cible, fiches };
    deplacerSerie(chemin, { donnees, corps: (g.type === "recette" ? corpsRecette : corpsSerie)(donnees) }, racine);
  }
}

/**
 * Range la fiche de `chemin` sous `cible` (« aucune » : hors sujet), avec sa raison et qui l'a décidé. Rend le chemin
 * d'arrivée. L'appelant régénère les index.
 */
export function rangerFiche(chemin, { cible, raison = null, par }, racine = SAVOIR) {
  const avant = lireFiche(readFileSync(chemin, "utf8")).donnees;
  annoter(chemin, { a_verifier: undefined, cible_par: par, raison_cible: raison ?? undefined, hors_sujet: cible === AUCUNE ? raison ?? "ne sert aucune cible" : undefined });
  if (cible === AUCUNE || cible === avant.cible) return chemin;
  const arrivee = deplacerContenu(chemin, cible, racine);
  suivreRegroupements(avant.id, racine);
  return arrivee;
}
