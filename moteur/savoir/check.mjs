// moteur/savoir/check.mjs
// Contrôle de la base de savoir (PLAN-2026-12 §6.7). Refuse, avec le fichier en cause :
//   1. un frontmatter qui ne passe pas le schéma de son type ;
//   2. un nom de fichier différent de l'id ;
//   3. une famille absente de la grille du domaine, ou une cible absente de tout compte.yaml ;
//   4. une section obligatoire manquante ou vide (« Non collecté » compte comme remplie : la donnée manque, la section le dit) ;
//   5. un champ interdit (stats de nos posts, coûts, champs du registre) ;
//   6. un lien interne mort ;
//   7. un index qui diffère de celui qu'on régénère ;
//   8. un fichier sans l'en-tête « généré », ou dont le corps ne correspond plus à son empreinte ;
//   9. un gagnant d'un de nos propres comptes.
// Code de sortie 1 au moindre écart.
//
//   node savoir/check.mjs        (ou npm run savoir:check à la racine)

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { RACINE_STUDIO, SAVOIR } from "../lib/chemins.mjs";
import { nosComptes } from "../lib/compte.mjs";
import { CHAMPS_INTERDITS, empreinte, lireFiche, schemaDe, sectionsDe } from "./fiche.mjs";
import { construireIndex, listerFiches } from "./index.mjs";

/** Cibles déclarées par au moins un compte (comptes/<compte>/compte.yaml, clé cibles). */
export function ciblesConnues(racineStudio = RACINE_STUDIO) {
  const dir = join(racineStudio, "comptes");
  const cibles = new Set();
  for (const c of readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const f = join(dir, c.name, "compte.yaml");
    if (existsSync(f)) for (const k of Object.keys(parse(readFileSync(f, "utf8"))?.cibles ?? {})) cibles.add(k);
  }
  return cibles;
}

/** Familles par axe de la grille d'un domaine (savoir/domaines/<domaine>/grille.yaml). null si pas de grille. */
export function famillesDuDomaine(racine, domaine) {
  const f = join(racine, "domaines", domaine, "grille.yaml");
  if (!existsSync(f)) return null;
  const axes = parse(readFileSync(f, "utf8")).axes ?? {};
  return Object.fromEntries(Object.entries(axes).map(([axe, fams]) => [axe, new Set(Object.keys(fams))]));
}

/** Clés interdites, à toute profondeur du frontmatter. Pur. */
export function champsInterdits(objet, interdits = CHAMPS_INTERDITS, chemin = "") {
  if (!objet || typeof objet !== "object") return [];
  return Object.entries(objet).flatMap(([k, v]) => [
    ...(interdits.includes(k) ? [`${chemin}${k}`] : []),
    ...champsInterdits(v, interdits, `${chemin}${k}.`),
  ]);
}

/** Liens Markdown relatifs vers un fichier .md qui n'existe pas. Pur hormis la lecture de l'existence. */
export function liensMorts(texte, dossier) {
  return [...texte.matchAll(/\]\(([^)\s]+\.md)\)/g)].map((m) => m[1]).filter((l) => !/^[a-z]+:/i.test(l) && !existsSync(join(dossier, l)));
}

/** Tous les écarts de la base : [{ fichier, ecart }]. */
export function verifier(racine = SAVOIR, racineStudio = RACINE_STUDIO) {
  const ecarts = [];
  const signaler = (chemin, ecart) => ecarts.push({ fichier: relative(racine, chemin), ecart });
  const cibles = ciblesConnues(racineStudio);
  const nous = nosComptes(racineStudio);
  let fiches = [];
  try { fiches = listerFiches(racine); } catch (e) { signaler(racine, `lecture des fiches : ${e.message}`); return ecarts; }

  for (const { chemin } of fiches) {
    const fiche = lireFiche(readFileSync(chemin, "utf8"));
    const d = fiche.donnees;
    if (!fiche.enTete) signaler(chemin, "en-tête « généré » absent (8)");
    if (d.empreinte !== empreinte(fiche.corps)) signaler(chemin, "corps modifié hors du script : empreinte différente (8)");
    const r = schemaDe(d).safeParse(d);
    if (!r.success) for (const i of r.error.issues) signaler(chemin, `schéma : ${i.path.join(".")} : ${i.message} (1)`);
    if (basename(chemin, ".md") !== d.id) signaler(chemin, `nom de fichier différent de l'id ${d.id} (2)`);
    if (!cibles.has(d.cible)) signaler(chemin, `cible « ${d.cible} » absente des compte.yaml (3)`);
    const familles = famillesDuDomaine(racine, d.domaine);
    if (!familles) signaler(chemin, `domaine « ${d.domaine} » sans grille.yaml (3)`);
    else for (const axe of ["hook", "structure", "format"]) {
      const v = d.patterns?.[axe];
      if (v != null && !familles[axe]?.has(v)) signaler(chemin, `famille de ${axe} « ${v} » absente de la grille (3)`);
    }
    for (const s of sectionsDe(d)) if (!fiche.sections[s]) signaler(chemin, `section « ${s} » manquante ou vide (4)`);
    for (const c of champsInterdits(d)) signaler(chemin, `champ interdit : ${c} (5)`);
    for (const c of [d, ...(d.contenus ?? [])]) if (nous.has(String(c.createur ?? "").replace(/^@/, "").toLowerCase())) signaler(chemin, `contenu de notre compte ${c.createur} (9)`);
    for (const l of liensMorts(fiche.corps, dirname(chemin))) signaler(chemin, `lien mort : ${l} (6)`);
  }

  for (const [chemin, attendu] of construireIndex(fiches, racine)) {
    if (!existsSync(chemin)) { signaler(chemin, "index absent : lancer savoir:index (7)"); continue; }
    const texte = readFileSync(chemin, "utf8");
    if (texte.replace(/\r\n/g, "\n") !== attendu) signaler(chemin, "index différent de sa régénération : lancer savoir:index (7)");
    for (const l of liensMorts(texte, dirname(chemin))) signaler(chemin, `lien mort : ${l} (6)`);
  }
  return ecarts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ecarts = verifier();
  const n = listerFiches().length;
  if (!ecarts.length) console.log(`Savoir : ${n} fiches, rien à signaler.`);
  else {
    for (const e of ecarts) console.log(`${e.fichier} : ${e.ecart}`);
    process.exitCode = 1;
  }
}
