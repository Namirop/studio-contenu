#!/usr/bin/env node
// moteur/savoir/perennite.mjs
// Pérennité des patterns (PLAN-2026-12, tâche 2.13) : un pattern gagne-t-il depuis longtemps chez plusieurs créateurs, ou
// seulement en ce moment ? Par famille de la grille (hook, structure, format) et par recette (même langue, même cible,
// mêmes étiquettes fines, savoir/recette.mjs) : première et dernière apparition, créateurs, plateformes, étiquette.
//   - une apparition = un gagnant de la base, à sa date de publication : fiches détaillées, et lignes des fiches série et
//     recette ; une fiche « matière douteuse » ou hors sujet ne compte pas ;
//   - sous `createurs_min` créateurs : non tranché, « n sur N » ;
//   - durable : `duree_durable_mois` ou plus entre la première et la dernière apparition ; tendance : tout tient en
//     `duree_tendance_mois` ; entre les deux, non tranché ;
//   - l'étiquette doit rester la même quand on retire n'importe quel créateur, sinon non tranché.
// Seuils : clé `perennite` de savoir/domaines/<domaine>/grille.yaml. Limite : la première apparition est la plus ancienne
// que nous ayons vue, pas la naissance du pattern. La page savoir/domaines/<domaine>/perennite.md s'écrit avec les index
// (savoir/index.mjs). Pur, sauf la lecture des seuils.
//
//   node savoir/perennite.mjs [--domaine apprentissage] [--createurs 4] [--tendance 3] [--durable 9]
//     affiche la page avec ces seuils, et ce que donneraient d'autres ; n'écrit rien

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { z } from "zod";

import { SAVOIR } from "../lib/chemins.mjs";
import { estEcartee, regroupePlusieurs } from "./fiche.mjs";
import { listerFiches } from "./index.mjs";
import { recetteCommune } from "./recette.mjs";

const JOURS_PAR_MOIS = 365.25 / 12;
export const AXES = ["hook", "structure", "format"];
export const FICHIER = "perennite.md";

/**
 * Apparitions de la base : un gagnant par ligne, une seule fois même s'il est dans une fiche et dans un regroupement.
 * `donnees` : frontmatters. Pur.
 */
export function apparitions(donnees) {
  const vues = new Map();
  for (const d of donnees.filter((x) => !estEcartee(x))) {
    const commun = { plateforme: d.plateforme, langue: d.langue, recette: recetteCommune(d) };
    const format = (f) => d.patterns.format ?? (f === "carrousel" ? "carrousel" : null);
    const ajouter = (x, createur) => { if (!vues.has(x.id)) vues.set(x.id, { id: x.id, createur, publie_le: x.publie_le, ...commun, familles: { hook: d.patterns.hook, structure: d.patterns.structure, format: format(x.format) } }); };
    if (regroupePlusieurs(d)) for (const c of d.contenus) ajouter(c, c.createur ?? d.createur);
    else ajouter(d, d.createur);
  }
  return [...vues.values()];
}

/** Mois entre la première et la dernière date d'une liste d'apparitions. Pur. */
export function etendueMois(apps) {
  if (!apps.length) return 0;
  const t = apps.map((a) => Date.parse(a.publie_le));
  return (Math.max(...t) - Math.min(...t)) / 86_400_000 / JOURS_PAR_MOIS;
}

const selonDuree = (mois, s) => (mois >= s.duree_durable_mois ? "durable" : mois <= s.duree_tendance_mois ? "tendance" : null);

/**
 * Étiquette d'un pattern : { etiquette: "durable" | "tendance" | null, raison }. `raison` n'est donnée que si rien n'est
 * tranché. Pur.
 */
export function etiqueter(apps, s) {
  const createurs = [...new Set(apps.map((a) => a.createur))];
  if (createurs.length < s.createurs_min) return { etiquette: null, raison: `${createurs.length} sur ${s.createurs_min} créateurs` };
  const etiquette = selonDuree(etendueMois(apps), s);
  if (!etiquette) return { etiquette: null, raison: `${etendueMois(apps).toFixed(1).replace(".", ",")} mois, entre les deux seuils` };
  const decisifs = createurs.filter((c) => selonDuree(etendueMois(apps.filter((a) => a.createur !== c)), s) !== etiquette);
  return decisifs.length ? { etiquette: null, raison: `${etiquette} seulement avec ${decisifs.join(", ")}` } : { etiquette, raison: null };
}

/** Ligne de mesure d'un pattern. Pur. */
export function mesurer(nom, apps, seuils) {
  const dates = apps.map((a) => a.publie_le).sort();
  return { nom, gagnants: apps.length, createurs: new Set(apps.map((a) => a.createur)).size, plateformes: [...new Set(apps.map((a) => a.plateforme))].sort(), premiere: dates[0], derniere: dates.at(-1), mois: etendueMois(apps), ...etiqueter(apps, seuils) };
}

const ordre = (a, b) => b.createurs - a.createurs || b.gagnants - a.gagnants || a.nom.localeCompare(b.nom);

/** Pérennité de toute la base : { familles: { hook: […], … }, recettes: […] }, les plus reprises d'abord. Pur. */
export function perennite(donnees, seuils) {
  const apps = apparitions(donnees);
  const par = (cle) => [...Map.groupBy(apps.filter((a) => cle(a)), cle)].map(([nom, l]) => mesurer(nom, l, seuils)).sort(ordre);
  return { apparitions: apps.length, familles: Object.fromEntries(AXES.map((axe) => [axe, par((a) => a.familles[axe])])), recettes: par((a) => a.recette) };
}

const texteEtiquette = (m) => (m.etiquette ? `**${m.etiquette}**` : `non tranché : ${m.raison}`);
const tableau = (titre, lignes) => [`| ${titre} | Gagnants | Créateurs | Plateformes | Première vue | Dernière vue | Étiquette |`, "|---|--:|--:|---|---|---|---|",
  ...lignes.map((m) => `| ${m.nom.split("|").join(" · ")} | ${m.gagnants} | ${m.createurs} | ${m.plateformes.join(", ")} | ${m.premiere} | ${m.derniere} | ${texteEtiquette(m)} |`)];

/** Page Markdown de la pérennité d'un domaine. Les recettes d'un seul créateur ne sont que comptées. Pur. */
export function rendrePerennite(domaine, p, s) {
  const communes = p.recettes.filter((r) => r.createurs > 1);
  return [
    "---", `role: Pérennité des patterns du domaine ${domaine} (régénéré par moteur/savoir/index.mjs, ne pas modifier à la main).`, "---", "",
    `# Pérennité des patterns : ${domaine}`, "",
    `D'après ${p.apparitions} gagnants de la base, à leur date de publication.`, "",
    "**À lire avant de s'en servir : la première vue est la plus ancienne que nous ayons dans la base, pas la naissance du pattern.** Nos collectes prennent surtout les derniers contenus de chaque créateur : un pattern ancien peut paraître récent, jamais l'inverse. Une étiquette dit depuis quand ça gagne chez ceux que nous suivons, pas que ça gagnera encore.", "",
    `- **durable** : ${s.duree_durable_mois} mois ou plus entre la première et la dernière vue, chez ${s.createurs_min} créateurs ou plus ;`,
    `- **tendance** : tout tient en ${s.duree_tendance_mois} mois, chez ${s.createurs_min} créateurs ou plus ;`,
    "- **non tranché** : pas assez de créateurs, durée entre les deux, ou étiquette qui tombe quand on retire un seul créateur.", "",
    ...AXES.flatMap((axe) => [`## Familles de ${axe}`, "", ...tableau("Famille", p.familles[axe]), ""]),
    "## Recettes", "", "Même langue, même cible, mêmes étiquettes de hook et de structure.", "",
    ...(communes.length ? tableau("Recette", communes) : ["Aucune recette n'est reprise par deux créateurs."]), "",
    `${p.recettes.length - communes.length} autres recettes n'ont qu'un créateur : non tranché, 1 sur ${s.createurs_min}.`,
  ].join("\n") + "\n";
}

/** Ce que donnent plusieurs jeux de seuils : une ligne de comptes par jeu. Pur. */
export function comparerSeuils(donnees, jeux) {
  return jeux.map((s) => {
    const p = perennite(donnees, s);
    const compter = (l) => ["durable", "tendance", null].map((e) => l.filter((m) => m.etiquette === e).length);
    return { seuils: s, familles: compter(Object.values(p.familles).flat()), recettes: compter(p.recettes) };
  });
}

const Seuils = z.strictObject({ createurs_min: z.number().int().min(2), duree_tendance_mois: z.number().positive(), duree_durable_mois: z.number().positive() })
  .refine((s) => s.duree_tendance_mois < s.duree_durable_mois, { message: "duree_tendance_mois doit être sous duree_durable_mois" });

/** Seuils de la grille d'un domaine ; null si elle n'en a pas. */
export function lireSeuils(domaine, racine = SAVOIR) {
  const f = join(racine, "domaines", domaine, "grille.yaml");
  const s = existsSync(f) ? parse(readFileSync(f, "utf8"))?.perennite : null;
  return s ? Seuils.parse(s) : null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values: v } = parseArgs({ options: { domaine: { type: "string", default: "apprentissage" }, createurs: { type: "string" }, tendance: { type: "string" }, durable: { type: "string" } } });
  const poses = lireSeuils(v.domaine) ?? {};
  const seuils = Seuils.parse({ createurs_min: Number(v.createurs ?? poses.createurs_min), duree_tendance_mois: Number(v.tendance ?? poses.duree_tendance_mois), duree_durable_mois: Number(v.durable ?? poses.duree_durable_mois) });
  const donnees = listerFiches().map((f) => f.donnees).filter((d) => d.domaine === v.domaine);
  console.log(rendrePerennite(v.domaine, perennite(donnees, seuils), seuils));
  console.log("Autres seuils (durable / tendance / non tranché) :");
  const jeux = [3, 4, 6].flatMap((c) => [6, 9, 12].map((d) => ({ createurs_min: c, duree_tendance_mois: seuils.duree_tendance_mois, duree_durable_mois: d })));
  for (const c of comparerSeuils(donnees, jeux)) console.log(`  ${c.seuils.createurs_min} créateurs, ${c.seuils.duree_durable_mois} mois : familles ${c.familles.join(" / ")}, recettes ${c.recettes.join(" / ")}`);
}
