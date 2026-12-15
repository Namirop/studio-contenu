#!/usr/bin/env node
// moteur/savoir/importer.mjs
// Amorçage de la base de savoir (PLAN-2026-12 §6.7) depuis la grosse passe, GRATUIT : aucune analyse n'est
// relancée. Seuls les contenus gagnants aux critères validés (comptes/kairn/veille.yaml, section gagnants)
// entrent, et seulement si leur sous-niche a une cible (grille.yaml, cibles_par_sous_niche). Une fiche déjà écrite
// garde sa cible : c'est le tri de savoir/refaire.mjs qui la change, jamais un nouvel import. Un gagnant déjà dans une
// fiche série n'en reçoit pas une à lui. Les sections sont
// écrites en code depuis les données déjà payées : chiffres du rejeu, décomposition plan par plan (niveau 3)
// quand elle existe, hook transcrit, commentaires les plus aimés.
//
//   node savoir/importer.mjs [--echantillon 10 | --ids <id,id>] [--enrichir] [--graine 2026] [--donnees <banc>]
//
// --enrichir : le déroulé est écrit par `claude -p` (abonnement, 0 $) depuis la transcription (savoir/enrichir.mjs).
// Une section sans donnée porte « non collecté », jamais un vide.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

import { SAVOIR, cheminsBanc } from "../lib/chemins.mjs";
import { lireVeilleCompte, sansExclus } from "../lib/veille-compte.mjs";
import { lireCriteres } from "../sources/gagnants.mjs";
import { aleatoire, chargerJeuClasse, regrouper, statuerTous, tableauFamilles, tirer } from "../outils/rejouer-criteres.mjs";
import { ecrireContenu } from "./ecrire.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { regroupePlusieurs, rendreCorps } from "./fiche.mjs";
import { enrichirDeroule } from "./enrichir.mjs";

const DOMAINE = "apprentissage";
const NIVEAUX = { "réplique": "réplique", tendance: "tendance", signature: "signature", "non concluant": "non concluant", sous_moyenne: "sous la moyenne du créateur", "non mesurable": "non mesurable", absent: "non mesurable" };
const lire = (f) => JSON.parse(readFileSync(f, "utf8"));
const lireSi = (f) => (existsSync(f) ? lire(f) : null);
const pct = (x) => (x == null ? "—" : `${(x * 100).toFixed(1).replace(".", ",")} %`);
const nb = (x) => Math.round(x).toLocaleString("fr-FR").replace(/ | /g, " ");
const humain = (role) => role.replace(/_/g, " ").replace(/\s+/g, " ").trim();
const traitsVrais = (t) => ["chiffre_hook", "adresse_tu"].filter((k) => t?.[k] === true);

/** Commentaires à citer : les plus aimés, assez longs pour dire quelque chose, au plus `n`. Pur. */
export function parolesACiter(commentaires, n = 3) {
  return (commentaires ?? [])
    .filter((c) => {
      const t = (c.texte ?? "").trim();
      const lettres = (t.match(/\p{L}/gu) ?? []).length;
      return t.length >= 15 && t.length <= 220 && lettres >= 10;
    })
    .sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))
    .slice(0, n);
}

/** Sections d'une fiche de contenu, écrites depuis les données. Pur. */
export const NON_COLLECTE = "Non collecté";

/** Section « Ce qu'on en tire » : le niveau de chaque famille d'une fiche. `fiche` : { familles, etiquettes }. Pur. */
export function lignesNiveaux(fiche, familles) {
  const tirer = ["hook", "structure", "format"].map((axe) => {
    const fam = fiche.familles[axe];
    if (!fam) return `- ${axe} : étiquette « ${fiche.etiquettes[axe]} », sans famille dans la grille.`;
    return `- ${axe} \`${fam}\` (« ${fiche.etiquettes[axe]} ») : niveau « ${NIVEAUX[familles[`${axe}|${fam}`]] ?? "non mesurable"} » chez les créateurs mesurés.`;
  });
  return [...tirer, "- Ces niveaux viennent de vidéos françaises : ils ne s'appliquent pas tels quels à un carrousel."].join("\n");
}

export function sectionsContenu({ c, brut, niveau3, familles, paroles, derouleEnrichi = null }) {
  const m = brut.metriques;
  const pourquoi = [
    `${nb(m.vues)} vues à ${brut.jours} jours, soit ×${c.ratio.toFixed(1).replace(".", ",")} la base de ${c.createur} (médiane de ${nb(c.base)} vues sur ses ${c.nBase} contenus voisins).`,
  ];
  if (c.statut === "gagnant_utilite" || c.aussiUtilite) {
    pourquoi.push(`${c.statut === "gagnant_utilite" ? "Gagnant d'utilité" : "Il coche aussi l'utilité"} : ${pct(c.enreg)} d'enregistrements et ${pct(c.partages)} de partages par vue.`);
  }
  if (niveau3?.hypothese) pourquoi.push(`Lecture de la vidéo (grosse passe) : ${niveau3.hypothese.trim()}`);

  const deroule = derouleEnrichi
    ?? (niveau3?.gabarit?.length
      ? niveau3.gabarit.map((g) => `- ${String(g.seconde).replace(".", ",")} s : ${humain(g.role)}`).join("\n")
      : `${NON_COLLECTE} : pas de décomposition plan par plan pour ce contenu (structure « ${c.structureFine} »${m.duree ? `, ${Math.round(m.duree)} s` : ""}).`);

  const parolesTexte = paroles.length
    ? paroles.map((p) => `- « ${p.texte.replace(/\s+/g, " ").trim()} »${p.likes ? ` (${p.likes} j'aime)` : ""}`).join("\n")
    : `${NON_COLLECTE} : la grosse passe n'a relevé les commentaires que des contenus les plus contrastés.`;

  return { "Pourquoi il gagne": pourquoi.join("\n\n"), "Déroulé": deroule, "Ce qu'on en tire": lignesNiveaux(c, familles), "Paroles de spectateurs": parolesTexte };
}

/** Frontmatter d'une fiche de contenu. Pur. */
export function donneesContenu({ c, brut, cible, vuLe, hook, texteEcran, langueParlee = null }) {
  const m = brut.metriques;
  return {
    type: "contenu",
    id: `tiktok-${c.id}`,
    plateforme: "tiktok",
    format: brut.format === "carrousel" ? "carrousel" : "video",
    url: brut.lien,
    createur: c.createur,
    langue: "fr",
    domaine: DOMAINE,
    cible,
    publie_le: brut.debut,
    vu_le: vuLe,
    gagnant: { type: c.statut === "gagnant_utilite" ? "utilite" : "portee", statut: "confirme", ratio: Number(c.ratio.toFixed(1)), base: c.nBase, critere: 3 },
    releves: [{ le: vuLe, vues: m.vues, likes: m.likes, partages: m.partages, enregistrements: m.enregistrements, abonnes: m.abonnes ?? null }],
    patterns: {
      hook: c.familles.hook, structure: c.familles.structure, format: c.familles.format,
      traits: traitsVrais(c.traits), public: c.traits?.public ?? null, promesse: c.traits?.promesse ?? null, ouverture: c.traits?.ouverture ?? null,
    },
    etiquettes: c.etiquettes,
    hook,
    texte_ecran: texteEcran,
    legende: brut.texte?.trim() || null,
    ...(brut.format === "carrousel" ? { slides: brut.slides ?? null } : { duree_s: m.duree ? Math.round(m.duree) : null }),
    decouvert_par: "grosse-passe",
    ...(langueParlee ? { langue_parlee: langueParlee } : {}),
  };
}

const pilotes = new Map();
/**
 * Contenu complet d'une fiche de la grosse passe, tel que le tri des cibles le lit : légende, paroles transcrites,
 * textes lus à l'écran plan par plan. `d` : frontmatter de la fiche.
 */
export function contenuGrossePasse(d, dataDir) {
  const id = d.id.replace(/^tiktok-/, "");
  const fichier = join(dataDir, "pilote", `${d.createur}.json`);
  if (!pilotes.has(fichier)) pilotes.set(fichier, existsSync(fichier) ? lire(fichier).contenus : []);
  const brut = pilotes.get(fichier).find((x) => String(x.id) === id) ?? { texte: d.legende ?? "", format: d.format, metriques: {} };
  const niveau3 = lireSi(join(dataDir, "sorties", "niveau3", `${id}.json`));
  return {
    ...brut, id: d.id, annonceur: brut.annonceur ?? `@${d.createur}`, langue: d.langue,
    transcription: lireSi(join(dataDir, "analyse", `${id}.json`))?.transcription ?? null,
    ecrits: (niveau3?.chronologie ?? []).map((s) => s.texte_ecran).filter(Boolean).join("\n"),
  };
}

function option(args, nom, defaut) {
  const i = args.indexOf(nom);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
}

/** `cibles` (Map id sans préfixe → cible) : cibles décidées par l'appelant, qui passent avant celles des fiches en place. */
export async function principal(args = process.argv.slice(2), { cibles = null } = {}) {
  const banc = cheminsBanc("kairn");
  const dataDir = resolve(option(args, "--donnees", banc.dataDir));
  const echantillon = args.includes("--echantillon") ? Number(option(args, "--echantillon", "10")) : null;
  const graine = Number(option(args, "--graine", "2026"));
  const config = sansExclus(lire(join(banc.dir, "config.json")), lireVeilleCompte("kairn"));
  const grille = parse(readFileSync(join(SAVOIR, "domaines", DOMAINE, "grille.yaml"), "utf8"));
  const criteres = lireCriteres("kairn");

  const A = chargerJeuClasse(dataDir, config);
  const statues = statuerTous(A.parCreateur, criteres);
  const classes = Object.fromEntries(Object.entries(statues).map(([k, cs]) => [k, cs.filter((x) => A.classes.has(x.id))]));
  const familles = Object.fromEntries(tableauFamilles(classes, grille).map((f) => [`${f.axe}|${f.famille}`, f.niveauLiftV3]));
  const commentaires = lireSi(join(dataDir, "commentaires-pilote.json")) ?? {};
  const enPlace = new Map(listerFiches().filter((f) => f.donnees.type === "contenu").map((f) => [f.donnees.id.replace(/^tiktok-/, ""), f.donnees.cible]));

  const gagnants = Object.values(classes).flat()
    .filter((c) => c.statut === "gagnant_portee" || c.statut === "gagnant_utilite")
    .map((c) => ({ ...c, cible: cibles?.get(c.id) ?? enPlace.get(c.id) ?? grille.cibles_par_sous_niche?.[c.sousNiche] ?? null }));
  const sansCible = gagnants.filter((c) => !c.cible);
  const enSerie = new Set(listerFiches().filter((f) => regroupePlusieurs(f.donnees)).flatMap((f) => f.donnees.contenus.map((c) => c.id.replace(/^tiktok-/, ""))));
  const eligibles = gagnants.filter((c) => c.cible && !enSerie.has(c.id)).sort((a, b) => a.id.localeCompare(b.id));
  const ids = option(args, "--ids", null)?.split(",").map((x) => x.replace(/^tiktok-/, ""));
  const choisis = ids ? eligibles.filter((c) => ids.includes(c.id)) : echantillon ? tirer(eligibles, echantillon, aleatoire(graine)) : eligibles;
  const enrichir = args.includes("--enrichir");

  const bruts = new Map();
  for (const compte of new Set(choisis.map((c) => c.createur))) {
    const jeu = lire(join(dataDir, "pilote", `${compte}.json`));
    for (const x of jeu.contenus) bruts.set(String(x.id), { ...x, collecteLe: jeu.collecteLe });
  }

  const ecrits = [];
  for (const g of choisis) {
    const brut = bruts.get(g.id);
    const regroupe = regrouper(g, grille);
    const c = {
      ...g, structureFine: g.structure,
      familles: { hook: regroupe.hook, structure: regroupe.structure, format: regroupe.format },
      etiquettes: { hook: g.hook, structure: g.structure, format: g.format },
      traits: regroupe.traits,
    };
    const niveau3 = lireSi(join(dataDir, "sorties", "niveau3", `${g.id}.json`));
    const analyse = lireSi(join(dataDir, "analyse", `${g.id}.json`));
    const hook = (analyse?.segments_0_3 ?? []).map((s) => s.text).join(" ").trim() || null;
    const texteEcran = (niveau3?.chronologie ?? []).filter((s) => (s.debut_s ?? 0) < 3).map((s) => s.texte_ecran).filter(Boolean).join(" ").trim() || null;
    const vuLe = brut.collecteLe.slice(0, 10);
    const donnees = donneesContenu({ c, brut, cible: g.cible, vuLe, hook, texteEcran, langueParlee: analyse?.langue_parlee ?? null });
    const derouleEnrichi = enrichir
      ? await enrichirDeroule({ id: g.id, etiquettes: c.etiquettes, analyse, niveau3, dossierCache: join(dataDir, "savoir-cache") })
      : null;
    const corps = rendreCorps(sectionsContenu({ c, brut, niveau3, familles, derouleEnrichi, paroles: parolesACiter(commentaires[g.id]?.commentaires) }));
    if (enrichir) console.log(`  ${g.id} : déroulé ${derouleEnrichi ? "écrit" : "non collecté"}`);
    ecrits.push(ecrireContenu({ donnees, corps }));
  }
  const index = ecrireIndex();
  console.log(`Gagnants aux critères validés : ${gagnants.length}, dont ${sansCible.length} sans cible (${[...new Set(sansCible.map((c) => c.sousNiche))].join(", ")}).`);
  console.log(`${ids ? `Sélection de ${choisis.length}` : echantillon ? `Échantillon de ${choisis.length} (graine ${graine})` : `Import complet : ${choisis.length}`} fiches écrites ; ${index.length} index régénérés.`);
  return ecrits;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal();
