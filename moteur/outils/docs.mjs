// moteur/outils/docs.mjs
// Logique pure du vérificateur de docs, portée de Limier (scripts/docs/docs.mjs) sans les hooks de session :
// couverture de la carte, chemins cités, scripts npm cités, en-tête role:, règles de tenue. Aucun accès disque ici.

/** Motif de la carte : « a/b.mjs » = ce fichier ; « a/ » = tout le dossier ; « * » = un segment de chemin. */
export function estCouvert(fichier, motif) {
  const re = new RegExp("^" + motif.split("*").map(echapper).join("[^/]+") + (motif.endsWith("/") ? "" : "$"));
  return re.test(fichier);
}

function echapper(s) {
  return s.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

/** Docs dont un chemin couvert a changé sans qu'ils bougent : [{ doc, aCauseDe }]. */
export function docsARelire(modifies, carte) {
  const touches = new Set(modifies);
  const resultat = [];
  for (const [doc, motifs] of Object.entries(carte)) {
    if (touches.has(doc)) continue;
    const aCauseDe = [...new Set(modifies.filter((f) => motifs.some((m) => estCouvert(f, m))))].sort();
    if (aCauseDe.length) resultat.push({ doc, aCauseDe });
  }
  return resultat;
}

/**
 * Racines qu'un chemin cité doit avoir pour être vérifié. `donnees/` n'en est pas : `moteur/donnees/` et
 * `kairn/donnees/` se citent aussi en relatif à leur dossier, le chemin serait ambigu.
 */
const RACINES = ["moteur/", "kairn/", "commun/", "comptes/", "savoir/", "docs/", "archive/"];
const RACINE_FICHIERS = /^[A-Z][\w-]*\.md$|^package\.json$/;

/** Chemins cités entre accents graves qui commencent par une racine connue ; les gabarits (<…>, *, AAAA…) sont ignorés. */
export function cheminsCites(texte) {
  const chemins = new Set();
  for (const [, passage] of texte.matchAll(/`([^`\n]+)`/g)) {
    for (let mot of passage.split(/\s+/)) {
      mot = mot.replace(/^["'(]+/, "").replace(/[),;:.'"»]+$/, "").replace(/#.*$/, "").replace(/:\d+$/, "");
      if (!mot || /[<>*{}$…|]|AAAA|\bNN\b|XX/.test(mot)) continue;
      if (RACINES.some((r) => mot.startsWith(r)) || RACINE_FICHIERS.test(mot)) chemins.add(mot);
    }
  }
  return [...chemins];
}

/** Scripts npm cités (`npm run x`, partout dans le texte). */
export function scriptsCites(texte) {
  const noms = new Set();
  for (const [, nom] of texte.matchAll(/\bnpm run(?:\s+-s)?\s+([a-z][\w:.-]*[\w])/g)) noms.add(nom);
  return [...noms];
}

/** Mots qui racontent l'histoire d'une règle au lieu de la dire au présent. */
const HISTOIRE = [
  { motif: /\b[0-3]\d\/[01]\d\b/, quoi: "date JJ/MM" },
  { motif: /\b20\d\d-[01]\d-[0-3]\d\b/, quoi: "date AAAA-MM-JJ" },
  { motif: /\bdésormais\b/i, quoi: "« désormais »" },
];

/**
 * Écarts d'un doc à ses règles de tenue : plus de `maxLignes` lignes, ligne de prose de plus de `maxCaracteres`
 * caractères (tableaux exemptés), et, si `auPresent`, mots d'histoire. Frontmatter et blocs de code exclus.
 */
export function ecartsDeTenue(texte, { maxLignes, maxCaracteres, auPresent = false }) {
  const ecarts = [];
  const lignes = texte.replace(/^﻿/, "").replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").split(/\r?\n/);
  if (lignes.length > maxLignes) ecarts.push(`${lignes.length} lignes (max ${maxLignes})`);
  let dansCode = false;
  lignes.forEach((ligne, i) => {
    if (/^\s*```/.test(ligne)) dansCode = !dansCode;
    if (dansCode) return;
    if (!ligne.startsWith("|") && [...ligne].length > maxCaracteres)
      ecarts.push(`ligne ${i + 1} : ${[...ligne].length} caractères (max ${maxCaracteres})`);
    if (auPresent) for (const { motif, quoi } of HISTOIRE) if (motif.test(ligne)) ecarts.push(`ligne ${i + 1} : ${quoi}`);
  });
  return ecarts;
}

/** Le doc commence-t-il par un frontmatter qui porte « role: … » ? */
export function aUnRole(texte) {
  const fm = texte.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  return Boolean(fm && /^role:\s*\S/m.test(fm[1]));
}
