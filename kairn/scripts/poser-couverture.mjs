#!/usr/bin/env node
// scripts/poser-couverture.mjs — pose une image Wikimedia Commons en couverture d'un carrousel
// existant (slides.json), avec son crédit, puis le rendu se refait par `generer`.
//   node scripts/poser-couverture.mjs <dossier> "<titre exact du fichier Commons>" [--filtre "<filtre ffmpeg>"] [--scan]
// --filtre : recadrage / nettoyage (ex. "crop=iw*0.8:ih*0.8:iw*0.1:ih*0.1,format=gray") ;
// --scan   : image sur fond noir (IRM…), affichée en couleur sans fondu ;
// --couleur : gravure colorée, fondue dans la page sans passer en gris.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { USER_AGENT, versCandidate, telechargerCommons } from "../lib/commons.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (nom) => { const i = args.indexOf(nom); return i === -1 ? null : args[i + 1]; };
const [dossier, titre] = args;
if (!dossier || !titre) { console.error("usage : poser-couverture.mjs <dossier> \"<titre Commons>\" [--filtre …] [--scan]"); process.exit(1); }

const d = resolve(dossier); // relatif au dossier courant
const j = JSON.parse(readFileSync(join(d, "slides.json"), "utf8"));

const url = new URL("https://commons.wikimedia.org/w/api.php");
for (const [k, v] of Object.entries({ action: "query", format: "json", titles: `File:${titre}`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1600" })) url.searchParams.set(k, v);
const page = Object.values((await (await fetch(url, { headers: { "User-Agent": USER_AGENT } })).json()).query.pages)[0];
const cand = versCandidate(page, "couverture", { largeurMin: 0 });
if (!cand) throw new Error("image introuvable ou licence non acceptée.");

mkdirSync(join(d, "fonds"), { recursive: true });
const brut = join(d, "fonds", "01-source.jpg");
await telechargerCommons(cand.rendu, brut);
const dest = join(d, "fonds", "01.jpg");
const filtre = opt("--filtre");
execFileSync("ffmpeg", ["-v", "error", "-y", "-i", brut, ...(filtre ? ["-vf", filtre] : []), "-q:v", "2", dest]);

const img = j.slides[0].image || {};
delete img.style;
j.slides[0].image = {
  ...img,
  ...(args.includes("--scan") ? { style: "scan" } : args.includes("--couleur") ? { style: "couleur" } : {}),
  chemin: dest,
  choisie: cand.id,
  candidates: [{ ...cand, note: null, raison: "choisie à la main" }, ...(img.candidates || []).filter((c) => c.id !== cand.id)],
};
writeFileSync(join(d, "slides.json"), JSON.stringify(j, null, 2));
console.log(`couverture posée : ${cand.auteur} (${cand.licence})`);
