#!/usr/bin/env node
// moteur/outils/docs-check.mjs
// Vérificateur des docs du studio (npm run docs:check à la racine), porté de Limier (scripts/docs/verifier-docs.mjs)
// sans les hooks de session. Logique pure dans docs.mjs.
//
//   node moteur/outils/docs-check.mjs                 contrôles (b) à (f) ; code 1 s'il y a un signalement
//   node moteur/outils/docs-check.mjs --depuis <ref>  ajoute (a) : docs à relire depuis <ref>
//
// Contrôles : (a) chemins couverts modifiés sans que leur doc bouge ; (b) chemins de la carte absents ; (c) chemins
// morts cités dans un doc tenu ; (d) doc actif absent de la carte ; (e) en-tête « role: » manquant ; (f) doc tenu
// hors de ses règles de tenue ; (g) `npm run x` cité sans script x.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { aUnRole, cheminsCites, docsARelire, ecartsDeTenue, scriptsCites } from "./docs.mjs";
import { RACINE_STUDIO } from "../lib/chemins.mjs";

/** Quel doc décrit quels chemins. Tout doc actif y figure, avec [] s'il ne décrit aucun chemin. */
export const CARTE = {
  "CLAUDE.md": ["moteur/lib/chemins.mjs", "package.json", ".gitignore"],
  "README.md": [
    "package.json", "moteur/package.json", "moteur/veille.mjs", "moteur/banc.mjs",
    "moteur/carrousel.mjs", "moteur/carrousels/", "moteur/stats/", "moteur/sources/", ".env.example", "moteur/lib/chemins.mjs", "moteur/lib/sources/",
    "moteur/savoir/",
  ],
  "docs/regles/README.md": ["moteur/outils/docs-check.mjs", "moteur/outils/docs.mjs"],
  "docs/regles/couts.md": [
    "moteur/config.json", "comptes/*/banc/config.json", "moteur/carrousels/config.json", "moteur/lib/budget-veille.mjs",
    "moteur/lib/budget-projet.mjs", "moteur/carrousels/budget.mjs",
  ],
  "docs/regles/donnees.md": [".gitignore", "donnees/README.md", "moteur/outils/sauvegarde.mjs", "moteur/outils/donnees-check.mjs"],
  "docs/regles/redaction.md": ["comptes/*/voix/", "moteur/carrousels/redaction.mjs"],
  "docs/regles/gagnants.md": [
    "moteur/sources/gagnants.mjs", "comptes/*/veille.yaml", "savoir/domaines/apprentissage/grille.yaml", "moteur/savoir/perennite.mjs", "moteur/outils/rejouer-criteres.mjs",
  ],
  "docs/regles/relecture.md": ["comptes/*/consignes-tri.yaml", "comptes/*/veille.yaml", "moteur/lib/tri-cibles.mjs", "moteur/savoir/"],
  "docs/regles/scripts.md": ["comptes/*/compte.yaml", "moteur/lib/generateur.mjs", "moteur/lib/scripts-garde-fous.mjs", "moteur/lib/scripts-matiere.mjs", "moteur/lib/scripts-registre.mjs", "moteur/savoir/sorties-comptes.mjs"],
  "docs/regles/veille.md": ["comptes/*/regards.md"],
  "docs/regles/images.md": ["moteur/carrousels/choix-b.mjs", "moteur/carrousels/idees.mjs", "moteur/carrousels/aveugle.mjs", "moteur/carrousels/controle-rendu.mjs", "moteur/carrousels/construites.mjs"],
  "docs/decisions.md": [],
  "docs/a-faire.md": [],
  "PLAN-2026-12.md": [],
  "CADRAGE-2026-12.md": [],
  "DIAGNOSTIC-2026-12.md": [],
};

/** Docs tenus : budget de lignes, longueur des lignes de prose ; `auPresent` refuse les mots d'histoire. */
export const DOCS_TENUS = {
  "CLAUDE.md": { maxLignes: 100, maxCaracteres: 120 },
  "README.md": { maxLignes: 300, maxCaracteres: 120 },
  "docs/regles/README.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/couts.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/donnees.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/redaction.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/gagnants.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/relecture.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/veille.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/regles/images.md": { maxLignes: 200, maxCaracteres: 120, auPresent: true },
  "docs/a-faire.md": { maxLignes: 200, maxCaracteres: 120 },
};

const git = (...args) => execFileSync("git", args, { cwd: RACINE_STUDIO, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
const lignes = (s) => s.split(/\r?\n/).filter(Boolean);
const existe = (chemin) => existsSync(join(RACINE_STUDIO, chemin));
const lire = (chemin) => readFileSync(join(RACINE_STUDIO, chemin), "utf8");
/** Chemin ignoré par git : hors git par construction, il peut manquer sur une machine ou dans un worktree. */
const estIgnore = (chemin) => {
  try { execFileSync("git", ["check-ignore", "-q", chemin], { cwd: RACINE_STUDIO }); return true; }
  catch (e) { if (e.status === 1) return false; throw e; }
};

/** Docs actifs : les .md de la racine et de docs/, suivis ou nouveaux (pas ceux ignorés par git). */
function docsActifs() {
  const fichiers = [...lignes(git("ls-files")), ...lignes(git("ls-files", "--others", "--exclude-standard"))];
  return [...new Set(fichiers)].filter((f) => f.endsWith(".md") && (/^[^/]+\.md$/.test(f) || f.startsWith("docs/")) && existe(f));
}

function scriptsNpm() {
  const noms = new Set();
  for (const p of ["package.json", "moteur/package.json"]) {
    if (existe(p)) for (const nom of Object.keys(JSON.parse(lire(p)).scripts ?? {})) noms.add(nom);
  }
  return noms;
}

const signalements = [];
const signaler = (quoi, elements) => elements.length && signalements.push({ quoi, elements });

const args = process.argv.slice(2);
const i = args.indexOf("--depuis");
if (i >= 0 && args[i + 1]) {
  const modifies = [...lignes(git("diff", "--name-only", "--no-renames", args[i + 1])), ...lignes(git("ls-files", "--others", "--exclude-standard"))];
  for (const { doc, aCauseDe } of docsARelire(modifies, CARTE)) signaler(`à relire : ${doc}, à cause de`, aCauseDe);
}

signaler("carte : chemin absent", [...Object.keys(CARTE), ...Object.values(CARTE).flat().filter((m) => !m.includes("*"))].filter((m) => !existe(m)));

const actifs = docsActifs();
signaler("doc actif absent de la carte", actifs.filter((d) => !(d in CARTE)));
signaler("en-tête role: manquant", actifs.filter((d) => !aUnRole(lire(d))));

const scripts = scriptsNpm();
for (const [doc, regles] of Object.entries(DOCS_TENUS)) {
  if (!existe(doc)) continue;
  const texte = lire(doc);
  signaler(`${doc} : chemin cité absent`, cheminsCites(texte).filter((c) => !existe(c.replace(/\/$/, "")) && !estIgnore(c)));
  signaler(`${doc} : tenue`, ecartsDeTenue(texte, regles));
  signaler(`${doc} : script npm inexistant`, scriptsCites(texte).filter((s) => !scripts.has(s)));
}

if (!signalements.length) {
  console.log(`Docs : ${actifs.length} docs actifs, rien à signaler.`);
} else {
  for (const { quoi, elements } of signalements) {
    console.log(`${quoi} :`);
    for (const e of elements) console.log(`  - ${e}`);
  }
  process.exitCode = 1;
}
