#!/usr/bin/env node
// scripts/comparer-actors.mjs
// Mesure la couverture de l'actor économique face à l'officiel, sur une collecte réelle.
//
// Rejoue avec l'économique, sans bascule, exactement les recherches d'une collecte faite avec
// l'officiel (mêmes requêtes, mêmes limites, mêmes filtres de dates, même tri), applique le même
// filtre sur le nom des annonceurs, puis compare les deux ensembles de pubs.
//
//   node scripts/comparer-actors.mjs donnees/collecte-2026-09-24-FR.json

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { collecterApify, urlBibliotheque } from "../lib/apify.mjs";
import { chargerEnv, lireConfig } from "../lib/config-veille.mjs";
import { depuisApify, estGagnante, normaliserTexte, regrouper } from "../lib/pubs.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = lireConfig(RACINE);
const cles = chargerEnv(RACINE);
const [fichier] = process.argv.slice(2);
if (!fichier) throw new Error("usage : node scripts/comparer-actors.mjs <collecte officielle>");

// Recherches de la collecte officielle du 24/09 : Speechify par page, les six autres annonceurs
// par nom (filtrés ensuite sur le nom de la page), puis les mots-clés.
const PAYS = "FR";
const ANNONCEURS_PAR_NOM = ["Readwise", "Headway", "Blinkist", "Imprint", "Knowt", "Quizlet"];
const recherches = [
  { pays: PAYS, pageId: "248986568895243", limite: 40, nom: "Speechify" },
  ...ANNONCEURS_PAR_NOM.map((nom) => ({ pays: PAYS, motCle: nom, limite: 40, nom })),
  ...["retenir", "mémoriser", "oublier", "flashcards", "révision"].map((motCle) => ({ pays: PAYS, motCle, limite: 20 })),
];

const officielles = JSON.parse(readFileSync(join(RACINE, fichier), "utf8")).pubs;
const dateCollecte = fichier.match(/(\d{4}-\d{2}-\d{2})/)[1];
const aujourdhui = new Date(`${dateCollecte}T12:00:00`);

console.log(`Collecte économique : ${recherches.length} recherches…`);
const { items, cout, journal } = await collecterApify({
  token: cles.apify,
  actor: "economique",
  recherches,
  filtres: config.collecte,
  prix: config.couts.apify,
  plafondUsd: 0.6,
  secours: false,
});
writeFileSync(join(RACINE, "donnees", `comparaison-${dateCollecte}-${PAYS}.json`), JSON.stringify(items));

// Même traitement que la collecte officielle d'alors : filtre sur le nom de page pour les
// annonceurs cherchés par nom, dédoublonnage par identifiant.
const nomParUrl = new Map(recherches.map((r) => [urlBibliotheque(r), r.nom]));
const economiques = [
  ...new Map(
    items
      .map((i) => ({ pub: depuisApify(i, PAYS, aujourdhui), nom: nomParUrl.get(i.inputUrl) }))
      .filter(({ pub, nom }) => !nom || nom === "Speechify" || normaliserTexte(pub.annonceur).includes(normaliserTexte(nom)))
      .map(({ pub }) => [pub.id, pub]),
  ).values(),
];

const idsO = new Set(officielles.map((p) => p.id));
const idsE = new Set(economiques.map((p) => p.id));
const communs = [...idsO].filter((id) => idsE.has(id));
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)} %` : "—");

console.log(`\nCoût de l'économique : ${cout.toFixed(3)} $`);
console.log("\nPar recherche (économique) :");
for (const j of journal) {
  const quoi = decodeURIComponent(j.url.match(/[?&](?:q|view_all_page_id)=([^&]+)/)[1]).replace(/\+/g, " ");
  console.log(`  ${quoi.padEnd(20)} ${String(j.pubs).padStart(3)} pubs${j.raison ? ` (${j.raison})` : ""}`);
}

console.log("\nEnsembles après le même filtre :");
console.log(`  officiel : ${idsO.size} pubs · économique : ${idsE.size} pubs`);
console.log(`  pubs de l'officiel retrouvées par l'économique : ${communs.length} / ${idsO.size} = ${pct(communs.length, idsO.size)}`);
console.log(`  pubs de l'économique absentes de l'officiel : ${idsE.size - communs.length}`);

console.log("\nPar annonceur (officiel → retrouvées) :");
const parAnnonceur = Map.groupBy(officielles, (p) => p.annonceur);
for (const [nom, pubs] of [...parAnnonceur].sort((a, b) => b[1].length - a[1].length).slice(0, 12)) {
  const n = pubs.filter((p) => idsE.has(p.id)).length;
  console.log(`  ${nom.slice(0, 32).padEnd(32)} ${String(pubs.length).padStart(3)} → ${String(n).padStart(3)} (${pct(n, pubs.length)})`);
}

// Ce qui compte au bout du compte : les mêmes gagnants.
const gagnants = (pubs) => new Set(regrouper(pubs).filter((g) => estGagnante(g, config.selection)).map((g) => g.cle));
const gO = gagnants(officielles);
const gE = gagnants(economiques);
const gCommuns = [...gO].filter((k) => gE.has(k)).length;
console.log(`\nGagnants : officiel ${gO.size}, économique ${gE.size}, communs ${gCommuns} = ${pct(gCommuns, gO.size)} de l'officiel`);

// Sur les pubs communes, les champs utiles concordent-ils ?
const parIdE = new Map(economiques.map((p) => [p.id, p]));
const ecarts = { debut: 0, fin: 0, actif: 0, format: 0, texte: 0 };
let videosO = 0;
let videosE = 0;
for (const id of communs) {
  const o = officielles.find((p) => p.id === id);
  const e = parIdE.get(id);
  for (const champ of Object.keys(ecarts)) if (o[champ] !== e[champ]) ecarts[champ]++;
  if (o.videoUrl) videosO++;
  if (o.videoUrl && e.videoUrl) videosE++;
}
console.log(`\nSur les ${communs.length} pubs communes :`);
console.log(`  écarts de champ : ${Object.entries(ecarts).map(([c, n]) => `${c} ${n}`).join(", ")}`);
console.log(`  URL vidéo : ${videosO} chez l'officiel, présentes aussi chez l'économique pour ${videosE} (${pct(videosE, videosO)})`);
