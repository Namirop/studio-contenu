#!/usr/bin/env node
// moteur/outils/sauvegarde.mjs
// Copie hors du disque ce que git ne protège pas (liste dans lib/chemins.mjs, A_SAUVEGARDER), par robocopy.
//
//   node moteur/outils/sauvegarde.mjs --vers <dossier> --a-blanc   liste ce qui partirait, ne copie rien
//   node moteur/outils/sauvegarde.mjs --vers <dossier>             copie
//
// Copie sans purge (/E, pas /MIR) : un fichier supprimé dans le studio reste dans la sauvegarde. Un fichier déjà à
// jour n'est pas recopié. Dans donnees/, seuls les sous-dossiers dont la CLASSE n'est ni jetable ni
// regenerable-gratuit partent. Destination : argument --vers, ou variable SAUVEGARDE_VERS.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { A_SAUVEGARDER } from "../lib/chemins.mjs";

const NON_SAUVEGARDEES = new Set(["jetable", "regenerable-gratuit"]);

const args = process.argv.slice(2);
const i = args.indexOf("--vers");
const vers = (i >= 0 ? args[i + 1] : null) ?? process.env.SAUVEGARDE_VERS;
const aBlanc = args.includes("--a-blanc");
if (!vers) {
  console.error("Destination manquante : --vers <dossier> (ou SAUVEGARDE_VERS).");
  process.exit(2);
}

/** Exclusions de donnees/ : sous-dossiers jetables ou régénérables gratuitement (ou sans CLASSE, refusés par donnees:check). */
function exclusionsDonnees(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .filter((e) => {
      const f = join(dossier, e.name, "CLASSE");
      return !existsSync(f) || NON_SAUVEGARDEES.has(readFileSync(f, "utf8").trim());
    })
    .map((e) => e.name);
}

/**
 * Fichiers et octets « à copier » du résumé de robocopy. Ses libellés dépendent de la langue du système : on lit les
 * lignes à six nombres dans l'ordre (répertoires, fichiers, octets) et leur deuxième colonne (copiés).
 */
function resume(sortie) {
  const lignes = sortie.split(/\r?\n/).map((l) => l.match(/:\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/)).filter(Boolean);
  return { fichiers: Number(lignes[1]?.[2] ?? 0), octets: Number(lignes[2]?.[2] ?? 0) };
}

let echecs = 0;
let total = { fichiers: 0, octets: 0 };
console.log(`${aBlanc ? "À BLANC, rien n'est copié" : "Sauvegarde"} → ${vers}`);
for (const s of A_SAUVEGARDER) {
  if (!existsSync(s.chemin)) {
    console.log(`  ${s.dossier.padEnd(30)} absent, sauté`);
    continue;
  }
  const exclure = s.dossier === "donnees" ? exclusionsDonnees(s.chemin) : (s.exclure ?? []);
  const cible = join(vers, ...s.dossier.split("/"));
  const options = ["/E", "/R:1", "/W:1", "/BYTES", "/NJH", "/NDL", "/NFL", "/NP", ...(aBlanc ? ["/L"] : [])];
  if (exclure.length) options.push("/XD", ...exclure);
  const r = spawnSync("robocopy", [s.chemin, cible, ...options], { encoding: "latin1" });
  const { fichiers, octets } = resume(r.stdout ?? "");
  total = { fichiers: total.fichiers + fichiers, octets: total.octets + octets };
  const ok = r.status !== null && r.status < 8; // robocopy : 0 à 7 = succès, 8 et plus = échec
  if (!ok) echecs++;
  const mo = (octets / 1024 / 1024).toFixed(1);
  console.log(`  ${s.dossier.padEnd(30)} ${s.classe.padEnd(20)} ${String(fichiers).padStart(6)} fichiers  ${mo.padStart(8)} Mo${exclure.length ? `  (sans ${exclure.join(", ")})` : ""}${ok ? "" : "  ÉCHEC"}`);
}
console.log(`Total ${aBlanc ? "à copier" : "copié"} : ${total.fichiers} fichiers, ${(total.octets / 1024 / 1024).toFixed(1)} Mo.`);
if (echecs) process.exitCode = 1;
