// moteur/savoir/serie.mjs
// Fiche « série » : un créateur qui refait la même recette n'apprend rien de neuf à la troisième fiche. Règle :
//   - recette = même créateur, même cible, même étiquette de hook et même étiquette de structure (étiquettes fines de la
//     grille, pas leurs familles). La cible en fait partie : un index de cible se lit seul ;
//   - une étiquette « autre » ne décrit aucune recette : jamais de série ;
//   - les FICHES_PAR_RECETTE premiers gagnants ont chacun leur fiche ; à partir du suivant, le gagnant ajoute un relevé à
//     la fiche série de sa recette (chiffres, accroche, lien), sans déroulé ;
//   - une fiche « matière douteuse » ou hors sujet ne compte pas : elle ne décrit rien, et n'entre dans aucune série ;
//   - un gagnant déjà dans une série qu'on revoit y met ses chiffres à jour ; une fiche déjà écrite n'est jamais fondue
//     dans une série.
// Le corps d'une série se recalcule en code depuis son frontmatter. Tout est pur ici ; ecrire.mjs écrit.

import { createHash } from "node:crypto";

import { estEcartee, rendreCorps, SECTIONS_SERIE } from "./fiche.mjs";

export const FICHES_PAR_RECETTE = 2;

/** Étiquette qui ne décrit aucune recette. */
export const sansRecette = (etiquette) => !etiquette || etiquette.trim().toLowerCase() === "autre";
export const slug = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ratio = (x) => `×${x.toFixed(1).replace(".", ",")}`;
const pct = (part, vues) => (vues ? `${((part / vues) * 100).toFixed(1).replace(".", ",")} %` : "—");
const nb = (x) => String(x).replace(/\B(?=(\d{3})+$)/g, " ");

/** Recette d'une fiche (contenu ou série), ou null si une de ses étiquettes est « autre ». */
export const recetteDe = ({ createur, cible, etiquettes: e }) => ([e.hook, e.structure].some(sansRecette) ? null : [createur, cible, e.hook, e.structure].join("|"));

export const idSerie = (d) => `serie-${slug(d.createur)}-${slug(d.etiquettes.hook).slice(0, 40).replace(/-$/, "")}-${createHash("sha256").update(recetteDe(d)).digest("hex").slice(0, 4)}`;

/**
 * Série que doit rejoindre un nouveau gagnant, d'après le frontmatter `d` de la fiche qu'il aurait eue et les fiches
 * existantes ([{ donnees }]). Rend { existante, fiches } (série déjà écrite ou null, ids des fiches détaillées), ou null
 * s'il a droit à sa propre fiche.
 */
export function seriePour(d, fiches) {
  const recette = recetteDe(d);
  if (!recette) return null;
  const memes = fiches.map((f) => f.donnees).filter((x) => x.id !== d.id && !estEcartee(x) && recetteDe(x) === recette);
  const existante = memes.find((x) => x.type === "serie") ?? null;
  const detaillees = memes.filter((x) => x.type === "contenu").sort((a, b) => a.publie_le.localeCompare(b.publie_le)).map((x) => x.id);
  return existante || detaillees.length >= FICHES_PAR_RECETTE ? { existante, fiches: detaillees } : null;
}

/** « de ×2,0 à ×9,0 » : étendue des ratios de contenus regroupés. */
export function etendueRatios(contenus) {
  const ratios = contenus.map((c) => c.gagnant.ratio);
  return ratios.length > 1 ? `de ${ratio(Math.min(...ratios))} à ${ratio(Math.max(...ratios))}` : `à ${ratio(ratios[0])}`;
}

/** Ligne de tableau d'un contenu regroupé ; `colonnes` s'insèrent après la date. */
export function ligneTableau(c, colonnes = []) {
  const r = c.releves.at(-1);
  const accroche = (c.hook ?? c.couverture ?? "—").replace(/\s+/g, " ").replace(/\|/g, "/");
  return `| ${[c.publie_le, ...colonnes, c.gagnant.type === "utilite" ? "utilité" : "portée", ratio(c.gagnant.ratio), nb(r.vues), pct(r.enregistrements, r.vues), pct(r.partages, r.vues), accroche, `[voir](${c.url})`].join(" | ")} |`;
}

/** Ce qu'un regroupement garde d'un gagnant, depuis le frontmatter de la fiche qu'il aurait eue. */
export const entreeDe = ({ id, url, format, publie_le, vu_le, gagnant, releves, hook, couverture = null }) => ({ id, url, format, publie_le, vu_le, gagnant, releves, hook, couverture });

/** Regroupement où le contenu `id` a un relevé de plus (un par date, le plus récent gagne). */
export const avecReleve = (d, id, releve) => ({ ...d, contenus: d.contenus.map((c) => (c.id !== id ? c : { ...c, releves: [...c.releves.filter((r) => r.le !== releve.le), releve].sort((a, b) => a.le.localeCompare(b.le)) })) });

const derniere = (contenus, champ) => contenus.map((c) => c[champ]).sort().at(-1);

/** Corps Markdown d'une série. */
export function corpsSerie(d) {
  const recette = [
    `${d.createur} refait la même recette pour la cible ${d.cible} : hook « ${d.etiquettes.hook} », structure « ${d.etiquettes.structure} ».`,
    `Fiches détaillées : ${d.fiches.map((id) => `[${id}](${id}.md)`).join(", ")}. Autres gagnants de la recette : ${d.contenus.length}, ${etendueRatios(d.contenus)} la base du créateur.`,
  ];
  const lignes = ["| Publié le | Gagnant | Ratio | Vues | Enregistrements | Partages | Accroche | Contenu |", "|---|---|--:|--:|--:|--:|---|---|"];
  for (const c of [...d.contenus].sort((a, b) => b.publie_le.localeCompare(a.publie_le))) lignes.push(ligneTableau(c));
  return rendreCorps({ "La recette": recette.join("\n\n"), Relevés: lignes.join("\n") }, SECTIONS_SERIE);
}

const fiche = (donnees) => ({ donnees, corps: corpsSerie(donnees) });

/** Série { donnees, corps } après l'ajout du gagnant dont `d` aurait été le frontmatter. */
export function ajouterALaSerie({ existante, fiches }, d) {
  const contenus = [...(existante?.contenus ?? []).filter((c) => c.id !== d.id), entreeDe(d)];
  return fiche({
    type: "serie", id: existante?.id ?? idSerie(d), plateforme: d.plateforme, createur: d.createur, langue: d.langue, domaine: d.domaine, cible: d.cible,
    publie_le: derniere(contenus, "publie_le"), vu_le: derniere(contenus, "vu_le"),
    patterns: { hook: d.patterns.hook, structure: d.patterns.structure }, etiquettes: { hook: d.etiquettes.hook, structure: d.etiquettes.structure }, fiches, contenus,
  });
}

/** Série { donnees, corps } où le contenu `id` a un relevé de plus. */
export const releverDansSerie = (d, id, releve) => fiche(avecReleve(d, id, releve));
