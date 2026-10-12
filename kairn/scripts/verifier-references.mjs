#!/usr/bin/env node
// scripts/verifier-references.mjs — vérifie chaque DOI de science/references.json auprès de Crossref
// (titre, année, premier auteur). À lancer après tout ajout à la bibliographie.
//   node scripts/verifier-references.mjs

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const { references } = JSON.parse(readFileSync(join(RACINE, "science", "references.json"), "utf8"));

const normaliser = (s) => String(s).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, " ").trim();

let erreurs = 0;
for (const r of references) {
  if (!r.doi) { console.log(`-  ${r.id} : pas de DOI (livre/chapitre), à vérifier à la main.`); continue; }
  await new Promise((ok) => setTimeout(ok, 400)); // Crossref limite le débit (HTTP 429)
  try {
    const rep = await fetch(`https://api.crossref.org/works/${encodeURIComponent(r.doi)}`, {
      headers: { "User-Agent": "kairn-studio/0.1 (verification bibliographie)" },
    });
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    const m = (await rep.json()).message;
    const titre = (m.title || [""])[0];
    const annee = (m.issued?.["date-parts"]?.[0]?.[0]) ?? "?";
    const auteur = m.author?.[0]?.family || "?";
    const okAnnee = r.court.includes(String(annee));
    const okAuteur = normaliser(r.court).includes(normaliser(auteur).split(" ")[0]);
    const okTitre = normaliser(r.citation).includes(normaliser(titre).slice(0, 40));
    const ok = okAnnee && okAuteur && okTitre;
    if (!ok) erreurs++;
    console.log(`${ok ? "ok" : "!!"} ${r.id} : ${auteur} ${annee} — ${titre}`);
  } catch (e) {
    erreurs++;
    console.log(`!! ${r.id} : ${e.message}`);
  }
}
process.exit(erreurs ? 1 : 0);
