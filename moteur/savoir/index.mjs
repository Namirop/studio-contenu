// moteur/savoir/index.mjs
// Index de la base de savoir (PLAN-2026-12 §6.7), régénérés depuis les fiches, sans appel payant :
//   - savoir/index.md : domaines, nombre de fiches, date de la dernière ;
//   - savoir/domaines/<domaine>/index.md : cibles, familles les plus représentées ;
//   - savoir/domaines/<domaine>/<cible>/index.md : une ligne par fiche, la plus récente en tête.
//   - savoir/domaines/<domaine>/hors-sujet.md : fiches gardées qui ne servent aucune cible ; elles ne sont dans aucun autre
//     index et ne comptent nulle part.
//   - savoir/domaines/<domaine>/perennite.md : ancienneté des patterns (savoir/perennite.mjs), si la grille a des seuils.
// Un index de cible ne dépasse pas MAX_LIGNES : au-delà, il se découpe par trimestre de publication.
//
//   node savoir/index.mjs        (ou npm run savoir:index à la racine)

import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SAVOIR } from "../lib/chemins.mjs";
import { ecrireAtomique } from "./ecrire.mjs";
import { lireFiche, regroupePlusieurs } from "./fiche.mjs";
import { FICHIER as PERENNITE, lireSeuils, perennite, rendrePerennite } from "./perennite.mjs";

export const MAX_LIGNES = 200;
const ROLE = (quoi) => `---\nrole: ${quoi} (régénéré par moteur/savoir/index.mjs, ne pas modifier à la main).\n---\n`;
const LIBELLE_GAGNANT = { portee: "portée", utilite: "utilité" };

/** Fiches sous `racine`, contenus, séries et recettes : [{ chemin, donnees }]. Les index ne sont pas des fiches. */
export function listerFiches(racine = SAVOIR) {
  const dom = join(racine, "domaines");
  if (!existsSync(dom)) return [];
  const out = [];
  for (const d of readdirSync(dom, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    for (const c of readdirSync(join(dom, d.name), { withFileTypes: true }).filter((e) => e.isDirectory())) {
      for (const f of readdirSync(join(dom, d.name, c.name)).filter((x) => x.endsWith(".md") && !x.startsWith("index"))) {
        const chemin = join(dom, d.name, c.name, f);
        out.push({ chemin, donnees: lireFiche(readFileSync(chemin, "utf8")).donnees });
      }
    }
  }
  return out;
}

/** Index présents dans les dossiers de cible, et pages hors sujet des domaines. */
function indexDeCibles(racine) {
  const dom = join(racine, "domaines");
  if (!existsSync(dom)) return [];
  return readdirSync(dom, { withFileTypes: true }).filter((e) => e.isDirectory())
    .flatMap((d) => readdirSync(join(dom, d.name), { withFileTypes: true }).filter((e) => e.isDirectory()).map((c) => join(dom, d.name, c.name)))
    .flatMap((dossier) => readdirSync(dossier).filter((x) => x.startsWith("index") && x.endsWith(".md")).map((x) => join(dossier, x)))
    .concat(readdirSync(dom).map((d) => join(dom, d, HORS_SUJET)).filter(existsSync));
}

const court = (s, n) => (!s ? "—" : s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s).replace(/\s+/g, " ").replace(/\|/g, "/");
const ratio = (x) => `×${x.toFixed(1).replace(".", ",")}`;
const trimestre = (d) => `${d.slice(0, 4)}-T${Math.ceil(Number(d.slice(5, 7)) / 3)}`;
const compter = (xs) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));

function tableCible(fiches) {
  const L = ["| Publié le | Créateur | Gagnant | Ratio | Hook | Accroche | Fiche |", "|---|---|---|--:|---|---|---|"];
  for (const { donnees: d } of [...fiches].sort((a, b) => b.donnees.publie_le.localeCompare(a.donnees.publie_le) || a.donnees.id.localeCompare(b.donnees.id))) {
    if (regroupePlusieurs(d)) {
      const [bas, haut] = [Math.min, Math.max].map((f) => ratio(f(...d.contenus.map((c) => c.gagnant.ratio))));
      const recent = d.contenus.find((c) => c.publie_le === d.publie_le);
      L.push(`| ${d.publie_le} | ${d.createur ?? `${new Set(d.contenus.map((c) => c.createur)).size} créateurs`} | ${d.type === "recette" ? "recette" : "série"} de ${d.contenus.length} | ${bas === haut ? bas : `${bas} à ${haut}`} | ${d.patterns.hook ?? "—"} | ${court(recent.hook ?? recent.couverture, 80)} | [${d.id}](${d.id}.md) |`);
      continue;
    }
    L.push(`| ${d.publie_le} | ${d.createur} | ${LIBELLE_GAGNANT[d.gagnant.type]} | ${ratio(d.gagnant.ratio)} | ${d.patterns.hook ?? "—"} | ${court(d.hook, 80)} | [${d.id}](${d.id}.md) |`);
  }
  return L;
}

const estDouteuse = (f) => Boolean(f.donnees.matiere_douteuse);

/** Table d'une cible, suivie des fiches à ne pas utiliser : qui lit l'index pour choisir ses fiches ne doit pas les prendre. */
function corpsCible(fiches) {
  const douteuses = fiches.filter(estDouteuse).sort((a, b) => a.donnees.id.localeCompare(b.donnees.id));
  return [
    ...tableCible(fiches.filter((f) => !estDouteuse(f))),
    ...(douteuses.length ? ["", "## Matière douteuse : ne pas utiliser", "", "Transcription inventée ou illisible. Les chiffres sont justes, le texte ne l'est pas.", "",
      ...douteuses.map(({ donnees: d }) => `- [${d.id}](${d.id}.md) (${d.createur}) : ${court(d.matiere_douteuse, 200)}`)] : []),
  ];
}

const HORS_SUJET = "hors-sujet.md";

/** Page des fiches hors sujet d'un domaine : ce qu'elles sont, d'où elles viennent, pourquoi elles sont sorties. */
const pageHorsSujet = (domaine, fiches) => [
  ROLE(`Fiches hors sujet du domaine ${domaine}`), `# ${domaine} : hors sujet`, "", "Gardées, mais écartées des index, des comptes par cible, de la pérennité et du générateur. Aucune ne sert de source.", "",
  ...[...fiches].sort((a, b) => a.donnees.id.localeCompare(b.donnees.id)).map(({ donnees: d }) => `- [${d.id}](${d.cible}/${d.id}.md) (${d.createur}, était ${d.cible}) : ${court(d.hors_sujet, 200)}`),
].join("\n") + "\n";

/** Tous les index attendus : Map chemin absolu → texte. Pur (à partir des fiches lues). */
export function construireIndex(toutes, racine = SAVOIR) {
  const out = new Map();
  const fiches = toutes.filter((f) => !f.donnees.hors_sujet);
  for (const [domaine, fs] of Map.groupBy(toutes.filter((f) => f.donnees.hors_sujet), (f) => f.donnees.domaine)) out.set(join(racine, "domaines", domaine, HORS_SUJET), pageHorsSujet(domaine, fs));
  const parDomaine = Map.groupBy(fiches, (f) => f.donnees.domaine);
  const derniere = (fs) => fs.map((f) => f.donnees.vu_le).sort().at(-1) ?? "—";

  const racineL = [ROLE("Index de la base de savoir"), "# Base de savoir", "", "| Domaine | Fiches | Dernière vue | Index |", "|---|--:|---|---|"];
  for (const [domaine, fs] of [...parDomaine].sort()) racineL.push(`| ${domaine} | ${fs.length} | ${derniere(fs)} | [index](domaines/${domaine}/index.md) |`);
  out.set(join(racine, "index.md"), racineL.join("\n") + "\n");

  for (const [domaine, fs] of parDomaine) {
    const parCible = Map.groupBy(fs, (f) => f.donnees.cible);
    const L = [ROLE(`Index du domaine ${domaine}`), `# Domaine ${domaine}`, "", "| Cible | Fiches | Dernière vue | Index |", "|---|--:|---|---|"];
    for (const [cible, cs] of [...parCible].sort()) L.push(`| ${cible} | ${cs.length} | ${derniere(cs)} | [index](${cible}/index.md) |`);
    for (const axe of ["hook", "structure", "format"]) {
      L.push("", `Familles de ${axe} les plus représentées : ${compter(fs.filter((f) => !regroupePlusieurs(f.donnees) && !estDouteuse(f)).map((f) => f.donnees.patterns[axe] ?? "sans famille")).slice(0, 6).map(([v, n]) => `\`${v}\` ${n}`).join(" · ")}.`);
    }
    const seuils = lireSeuils(domaine, racine);
    if (seuils) {
      L.push("", `Depuis quand chaque pattern gagne, et chez combien de créateurs : [pérennité](${PERENNITE}).`);
      out.set(join(racine, "domaines", domaine, PERENNITE), rendrePerennite(domaine, perennite(fs.map((f) => f.donnees), seuils), seuils));
    }
    out.set(join(racine, "domaines", domaine, "index.md"), L.join("\n") + "\n");

    for (const [cible, cs] of parCible) {
      const dossier = join(racine, "domaines", domaine, cible);
      const titre = [ROLE(`Index des fiches ${domaine} / ${cible}`), `# ${domaine} / ${cible}`, ""];
      if (cs.length + titre.length + 8 <= MAX_LIGNES) {
        out.set(join(dossier, "index.md"), [...titre, ...corpsCible(cs)].join("\n") + "\n");
        continue;
      }
      const parT = Map.groupBy(cs, (f) => trimestre(f.donnees.publie_le));
      const L2 = [...titre, "| Trimestre | Fiches | Index |", "|---|--:|---|"];
      for (const [t, ts] of [...parT].sort().reverse()) {
        L2.push(`| ${t} | ${ts.length} | [index](index-${t}.md) |`);
        out.set(join(dossier, `index-${t}.md`), [ROLE(`Index des fiches ${domaine} / ${cible}, ${t}`), `# ${domaine} / ${cible} — ${t}`, "", ...corpsCible(ts)].join("\n") + "\n");
      }
      out.set(join(dossier, "index.md"), L2.join("\n") + "\n");
    }
  }
  return out;
}

export function ecrireIndex(racine = SAVOIR) {
  const index = construireIndex(listerFiches(racine), racine);
  for (const [chemin, texte] of index) ecrireAtomique(chemin, texte);
  // Un dossier de cible vidé par un déplacement garderait un index qui pointe sur des fiches parties.
  const attendus = new Set([...index.keys()].map((c) => resolve(c)));
  for (const perime of indexDeCibles(racine).filter((c) => !attendus.has(resolve(c)))) rmSync(perime);
  return [...index.keys()].map((c) => relative(racine, c));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ecrits = ecrireIndex();
  console.log(`Index régénérés : ${ecrits.length} (${ecrits.join(", ")}).`);
}
