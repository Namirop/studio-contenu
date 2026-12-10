#!/usr/bin/env node
// scripts/copier-images.mjs — reprend les images d'un carrousel (en général la version anglaise)
// pour le même carrousel dans l'autre langue : blocs image (candidates, crédits) dans le JSON de
// texte, fonds copiés dans le dossier de sortie de la langue cible (aucune dépendance entre dossiers).
//   node scripts/copier-images.mjs <dossier source> <texte cible.json> <date AAAA-MM-JJ>
// Puis : node carrousel.mjs generer <texte cible.json>

import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve, join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { dossierSortie } from "../lib/sortie.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), ".."); // dossiers relatifs : au dossier courant
const [source, cible, date] = process.argv.slice(2);
if (!source || !cible || !date) { console.error("usage : copier-images.mjs <dossier source> <texte.json> <date>"); process.exit(1); }

const src = JSON.parse(readFileSync(resolve(source, "slides.json"), "utf8"));
const txt = JSON.parse(readFileSync(cible, "utf8"));
const fonds = join(dossierSortie(RACINE, txt.langue, date, txt.sujet), "fonds");
mkdirSync(fonds, { recursive: true });
// Crédit « recadré » / « cropped » : dans la langue du carrousel cible.
const traduireCredit = (a) => (txt.langue === "fr" ? a.replace("(cropped)", "(recadré)") : a.replace("(recadré)", "(cropped)"));

txt.slides.forEach((s, i) => {
  const image = src.slides[i]?.image;
  if (!image?.chemin) return; // slides sans image (Kairn, tier list)
  const dest = join(fonds, basename(image.chemin));
  copyFileSync(resolve(image.chemin), dest);
  s.image = { ...image, chemin: dest, candidates: (image.candidates || []).map((c) => ({ ...c, auteur: traduireCredit(c.auteur || "") })) };
});
writeFileSync(cible, JSON.stringify(txt, null, 2));
console.log(`images copiées dans ${fonds}`);
