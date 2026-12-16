#!/usr/bin/env node
// moteur/outils/reclasser-pubs.mjs
// Essaie, à blanc, une liste d'angles et le second tri sur les pubs gagnantes du dernier passage, à partir des analyses
// gardées. Le fichier porte `angles` (même forme que dans veille.yaml) et, au besoin, `contenu` (exclusions du
// second tri, clé pertinence.contenu). Aucun appel payant (tâches par claude -p), rien n'est écrit dans les données ni dans veille.yaml.
//
//   node outils/reclasser-pubs.mjs --angles <fichier.yaml> [--passages 2] [--gagnants <meta_ads.json>] [--json <sortie>]
//
// Chaque classement passe `passages` fois : une pub dont l'angle change d'un passage à l'autre est notée « instable ».

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";

import { classerAngles, repartition } from "../lib/angles.mjs";
import { dossierVeille } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { langueEcartee, languesAdressees } from "../lib/langue-adressee.mjs";
import { estPayante } from "../lib/modeles.mjs";
import { consigneComplete, trierComplet } from "../lib/pertinence.mjs";
import { PROJET_DEFAUT } from "../lib/projet.mjs";
import { SchemaVeilleCompte, lireVeilleCompte } from "../lib/veille-compte.mjs";

const { values: o } = parseArgs({ options: { angles: { type: "string" }, passages: { type: "string", default: "2" }, gagnants: { type: "string" }, json: { type: "string" }, compte: { type: "string", default: PROJET_DEFAUT } } });
for (const t of ["angles", "pertinence-complete", "langue-adressee"]) if (estPayante(t)) throw new Error(`tâche « ${t} » sur un canal payant : cet outil ne passe que par claude -p`);
const veille = lireVeilleCompte(o.compte);
const propose = o.angles ? parse(readFileSync(o.angles, "utf8")) : {};
const angles = propose.angles ? SchemaVeilleCompte.shape.angles.parse(propose.angles) : veille.angles;
const consigne = consigneComplete({ ...veille.pertinence, ...(propose.contenu ? { contenu: propose.contenu } : {}) });
const fichier = o.gagnants ?? join(dossierVeille(o.compte, PROJET_DEFAUT), "donnees", "gagnants", "meta_ads.json");
const { date, lignes } = JSON.parse(readFileSync(fichier, "utf8"));
const pubs = lignes.filter((l) => l.analyse);
const attendues = lireCompte(o.compte).marque.langues;
const n = Number(o.passages);
const fois = async (f) => { const r = []; for (let i = 0; i < n; i++) r.push(await f()); return r; };

const avis = await fois(async () => (await trierComplet({ gagnants: pubs, consigne })).avis);
const { langues } = await languesAdressees(pubs, { attendues });
const classements = await fois(async () => (await classerAngles(pubs, angles)).angles.map((a) => a?.angle ?? null));
const resultat = pubs.map((p, i) => ({
  annonceur: p.annonceur, pays: p.pays, lien: p.representante.lien, hook: p.analyse.hook, avant: p.analyse.angle,
  horsLangue: langueEcartee(langues[i], attendues), avis: avis.map((a) => a[i]), angles: classements.map((c) => c[i]),
}));
const gardees = resultat.filter((r) => !r.horsLangue && !r.avis.every((a) => a && !a.pertinent));
const tableau = (titre, cles) => { console.log(`\n${titre} (${cles.length})`); for (const r of repartition(cles)) console.log(`  ${String(r.n).padStart(3)}  ${(r.part * 100).toFixed(0).padStart(3)} %  ${r.cle}`); };
console.log(`Pubs gagnantes du ${date}, ${n} passage(s) par classement.`);
tableau("Avant, toutes", resultat.map((r) => r.avant));
tableau("Avant, une fois les hors sujet et hors langue sorties", gardees.map((r) => r.avant));
for (let i = 0; i < n; i++) tableau(`Après, passage ${i + 1}`, gardees.map((r) => r.angles[i]));
console.log("\nSorties :");
for (const r of resultat.filter((x) => !gardees.includes(x))) console.log(`  ${r.annonceur} : ${r.horsLangue ? `s'adresse en ${r.horsLangue}` : r.avis[0].motif}`);
const partage = resultat.filter((r) => new Set(r.avis.map((a) => a?.pertinent)).size > 1);
if (partage.length) console.log(`Second tri partagé, gardées : ${partage.map((r) => `${r.annonceur} (${r.avis.find((a) => a && !a.pertinent)?.motif})`).join(" ; ")}`);
console.log("\nPubs qui changent :");
for (const r of gardees.filter((x) => x.angles.some((a) => a !== x.avant))) console.log(`  ${r.annonceur} (${r.pays}) : ${r.avant} → ${[...new Set(r.angles)].join(" / ")}${new Set(r.angles).size > 1 ? "  [instable]" : ""} — ${r.hook.replace(/\s+/g, " ").slice(0, 70)}`);
if (o.json) writeFileSync(o.json, JSON.stringify(resultat, null, 1));
