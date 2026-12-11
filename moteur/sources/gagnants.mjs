// moteur/sources/gagnants.mjs
// Critères « gagnant » v3 (PLAN-2026-12 §6.2), PURS : aucune horloge, aucun réseau ; seul lireCriteres lit un fichier.
// Un contenu organique se juge contre la base de son créateur (médiane des vues de ses contenus les plus
// proches dans le temps) et contre un plancher de vues par langue ; une pub Meta se juge sur sa durée de
// diffusion et ses variantes. Les seuils sont des données de compte : section `gagnants` de
// comptes/<compte>/veille.yaml (docs/regles/gagnants.md). Le rejeu (outils/rejouer-criteres.mjs) les fait varier.

import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";

import { cheminsCompte } from "../lib/chemins.mjs";
import { mediane } from "../lib/performance.mjs";
import { valeurPortee } from "../lib/pubs.mjs";

const positif = z.number().positive();
const entier = z.number().int().positive();
const part = z.number().gt(0).lte(1);

/** Section `gagnants` de veille.yaml : stricte, une clé mal orthographiée est refusée plutôt qu'ignorée. */
export const SchemaCriteres = z.strictObject({
  base: z.strictObject({ taille: entier, min: entier, age_min_jours: z.number().int().min(0) }),
  age_confirme_jours: z.number().int().min(0),
  portee: z.strictObject({ ratio: positif }),
  percee: z.strictObject({ ratio: positif, part_plancher: part }),
  utilite: z.strictObject({ ratio_min: positif, part_plancher: part, enreg_min: part, partages_min: part, multiple_createur: positif }),
  flop: z.strictObject({ ratio_max: positif }),
  planchers: z.record(z.string().regex(/^[a-z]{2}$/), entier),
  pubs: z.strictObject({
    jours_active: entier, jours_avec_variantes: entier, variantes_min: entier, jours_passee: entier,
    jours_permanente: entier, portee_forte: entier,
  }),
});

/** Critères au format du calcul, depuis la section `gagnants` validée. */
export function versCriteres(g) {
  return {
    base: { taille: g.base.taille, min: g.base.min, ageMinJours: g.base.age_min_jours },
    ageConfirmeJours: g.age_confirme_jours,
    portee: { ratio: g.portee.ratio },
    percee: { ratio: g.percee.ratio, partPlancher: g.percee.part_plancher },
    utilite: {
      ratioMin: g.utilite.ratio_min, partPlancher: g.utilite.part_plancher, enregMin: g.utilite.enreg_min,
      partagesMin: g.utilite.partages_min, multipleCreateur: g.utilite.multiple_createur,
    },
    flop: { ratioMax: g.flop.ratio_max },
    planchers: { ...g.planchers },
    pubs: {
      joursActive: g.pubs.jours_active, joursAvecVariantes: g.pubs.jours_avec_variantes, variantesMin: g.pubs.variantes_min,
      joursPassee: g.pubs.jours_passee, joursPermanente: g.pubs.jours_permanente, porteeForte: g.pubs.portee_forte,
    },
  };
}

/** Critères d'un compte, lus dans sa veille.yaml ; une section absente ou invalide est une erreur, pas un défaut. */
export function lireCriteres(compte = "kairn", chemin = cheminsCompte(compte).veille) {
  const veille = parse(readFileSync(chemin, "utf8")) ?? {};
  const r = SchemaCriteres.safeParse(veille.gagnants);
  if (!r.success) throw new Error(`${chemin}, section gagnants invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return versCriteres(r.data);
}

export const STATUTS = Object.freeze({
  PORTEE: "gagnant_portee",
  PERCEE: "en_train_de_percer",
  UTILITE: "gagnant_utilite",
  FLOP: "flop",
  NEUTRE: "neutre",
  JEUNE: "jeune",
  BASE_FAIBLE: "base_faible",
});

/** Statuts qui comptent comme gagnant confirmé (la percée attend ses re-relevés). */
export const STATUTS_GAGNANTS = new Set([STATUTS.PORTEE, STATUTS.UTILITE]);

/** Plancher de vues pour une langue ; une langue sans plancher déclaré est une erreur de config, pas un 0. */
export function plancherDe(langue, criteres) {
  const p = criteres.planchers[langue];
  if (p == null) throw new Error(`aucun plancher de vues pour la langue « ${langue} »`);
  return p;
}

const tauxDe = (c, champ) => (c.vues > 0 ? (c[champ] ?? 0) / c.vues : null);

/**
 * Base du créateur pour `cible` : parmi ses autres contenus, hors épinglés et hors contenus de moins de
 * `ageMinJours` (leurs vues n'ont pas fini de monter), les `taille` plus proches dans le temps.
 * Sous `min` voisins, la base est « faible » : le ratio se calcule mais ne fait jamais un gagnant.
 * Les taux d'enregistrement et de partage médians se lisent sur les mêmes voisins, pour que la
 * comparaison d'utilité soit locale dans le temps comme celle des vues.
 * Contenus attendus : { id, dateMs, vues, enregistrements, partages, isPinned, jours }.
 */
export function baseCreateur(cible, contenus, { taille, min, ageMinJours }) {
  const voisins = contenus
    .filter((c) => c.id !== cible.id && !c.isPinned && c.jours >= ageMinJours)
    .sort((a, b) => Math.abs(a.dateMs - cible.dateMs) - Math.abs(b.dateMs - cible.dateMs))
    .slice(0, taille);
  const med = mediane(voisins.map((c) => c.vues));
  return {
    n: voisins.length,
    faible: voisins.length < min || !med,
    mediane: med,
    enregMedian: mediane(voisins.map((c) => tauxDe(c, "enregistrements")).filter((x) => x != null)),
    partagesMedian: mediane(voisins.map((c) => tauxDe(c, "partages")).filter((x) => x != null)),
  };
}

/**
 * Statut v3 d'un contenu organique. `base` vient de baseCreateur, `plancher` de plancherDe.
 * Ordre de décision : base faible (jamais gagnant ni flop), puis âge : sous `ageConfirmeJours` seule la
 * percée se décide ; au-delà, portée avant utilité (un contenu qui coche les deux reste de portée, avec
 * `aussiUtilite`), puis flop, sinon neutre.
 * Rend { statut, ratio, enreg, partages, aussiUtilite }.
 */
export function statutContenu(contenu, base, plancher, criteres) {
  const ratio = base.mediane ? contenu.vues / base.mediane : null;
  const enreg = tauxDe(contenu, "enregistrements");
  const partages = tauxDe(contenu, "partages");
  const sortie = (statut, aussiUtilite = false) => ({ statut, ratio, enreg, partages, aussiUtilite });
  if (base.faible || ratio == null) return sortie(STATUTS.BASE_FAIBLE);

  if (contenu.jours < criteres.ageConfirmeJours) {
    const p = criteres.percee;
    return sortie(ratio >= p.ratio && contenu.vues >= plancher * p.partPlancher ? STATUTS.PERCEE : STATUTS.JEUNE);
  }

  const u = criteres.utilite;
  const seuilEnreg = Math.max(u.enregMin, u.multipleCreateur * (base.enregMedian ?? 0));
  const seuilPartages = Math.max(u.partagesMin, u.multipleCreateur * (base.partagesMedian ?? 0));
  const utile = ratio >= u.ratioMin && contenu.vues >= plancher * u.partPlancher
    && ((enreg ?? 0) >= seuilEnreg || (partages ?? 0) >= seuilPartages);

  if (ratio >= criteres.portee.ratio && contenu.vues >= plancher) return sortie(STATUTS.PORTEE, utile);
  if (utile) return sortie(STATUTS.UTILITE, true);
  if (ratio <= criteres.flop.ratioMax) return sortie(STATUTS.FLOP);
  return sortie(STATUTS.NEUTRE);
}

/**
 * Statuts v3 de tous les contenus d'un créateur (même langue). Chaque contenu porte en sortie sa base
 * (`base`, `nBase`) et son statut. Les contenus non jugés (hors niche…) servent quand même de base :
 * l'appelant passe tout ce qui a été collecté.
 */
export function statutsCreateur(contenus, { langue, criteres }) {
  const plancher = plancherDe(langue, criteres);
  return contenus.map((c) => {
    const base = baseCreateur(c, contenus, criteres.base);
    return { ...c, base: base.mediane, nBase: base.n, ...statutContenu(c, base, plancher, criteres) };
  });
}

/**
 * Statut v3 d'une pub Meta (groupe de variantes). Gagnante active : encore diffusée et ≥ `joursActive`,
 * ou ≥ `joursAvecVariantes` avec ≥ `variantesMin` variantes actives. Gagnante passée : arrêtée après
 * ≥ `joursPassee`. `signalFaible` (plus d'un an, peu de variantes, portée faible) se lit à côté, sans
 * retirer le statut : il sert au classement, comme avant.
 * Groupe attendu : { jours, actif, variantesActives, variantes, portee } ; `criteres` = lireCriteres(…).pubs.
 */
export function statutPub(groupe, criteres) {
  const variantesActives = groupe.variantesActives ?? (groupe.actif ? groupe.variantes ?? 1 : 0);
  let statut = "non_gagnante";
  if (groupe.actif && (groupe.jours >= criteres.joursActive
    || (groupe.jours >= criteres.joursAvecVariantes && variantesActives >= criteres.variantesMin))) statut = "gagnante_active";
  else if (!groupe.actif && groupe.jours >= criteres.joursPassee) statut = "gagnante_passee";
  const signalFaible = groupe.jours > criteres.joursPermanente
    && (groupe.variantes ?? 1) < criteres.variantesMin
    && valeurPortee(groupe.portee) < criteres.porteeForte;
  return { statut, signalFaible };
}

/** Ordre d'affichage des pubs : actives fortes, actives faibles, passées fortes, passées faibles. */
export function classerPubs(groupes, criteres) {
  const rang = (g) => {
    const { statut, signalFaible } = statutPub(g, criteres);
    return ({ gagnante_active: 0, gagnante_passee: 2, non_gagnante: 4 }[statut]) + (signalFaible ? 1 : 0);
  };
  return [...groupes].sort((a, b) => rang(a) - rang(b) || b.jours - a.jours);
}
