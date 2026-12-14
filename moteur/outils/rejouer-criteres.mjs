#!/usr/bin/env node
// moteur/outils/rejouer-criteres.mjs
// Rejeu des critères « gagnant » v3 (PLAN-2026-12 §6.3, seuils de comptes/kairn/veille.yaml) sur les données déjà collectées : AUCUN appel payant,
// aucun réseau. Deux jeux : les 582 contenus classés de la grosse passe (ils portent les étiquettes de la
// grille) et les ~6 400 contenus bruts des comptes candidats (compteurs seuls, pour régler les seuils).
// Produit : une annexe Markdown régénérée (chiffres bruts du rejeu, à côté du rapport rédigé) et un JSON
// complet hors git, que outils/tableur-bascules.py met en tableur.
//
//   node outils/rejouer-criteres.mjs [--donnees <banc>] [--veille <moteur/donnees>] [--graine 2026]
//
// Les parties de calcul sont exportées et pures ; seul `principal` lit et écrit des fichiers.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

import { RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { enrichir } from "../lib/arret-a.mjs";
import { chargerNiveau1, createursRetenus } from "../lib/pilote.mjs";
import { mediane } from "../lib/performance.mjs";
import { lireVeilleCompte, sansExclus } from "../lib/veille-compte.mjs";
import { AXES, familleDe, replication, replicationSansUn, tenueCategorie } from "../lib/calcul.mjs";
import { estGagnante, regrouper as regrouperPubs } from "../lib/pubs.mjs";
import { STATUTS, STATUTS_GAGNANTS, lireCriteres, statutPub, statutsCreateur } from "../sources/gagnants.mjs";

const TRAITS = ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];
const MIN_EFFECTIF = 5;
const LANGUE = "fr"; // les deux jeux sont français (niche FR de la grosse passe) : plancher français partout
const VARIANTES_UTILITE = [
  { enregMin: 0.045, partagesMin: 0.014, multipleCreateur: 2 },
  { enregMin: 0.045, partagesMin: 0.014, multipleCreateur: 1.5 },
  { enregMin: 0.035, partagesMin: 0.01, multipleCreateur: 2 },
  { enregMin: 0.035, partagesMin: 0.01, multipleCreateur: 1.5 },
];
export const GRILLE = { ratios: [3, 5, 8], planchers: [5_000, 10_000, 25_000], tailles: [10, 20, 30] };
const urlTikTok = (createur, id) => `https://www.tiktok.com/@${createur}/video/${id}`;

// ---------------------------------------------------------------------------------------------
// Calcul (pur)
// ---------------------------------------------------------------------------------------------

/** Générateur pseudo-aléatoire à graine (mulberry32) : le tirage des exemples se rejoue à l'identique. */
export function aleatoire(graine) {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `k` éléments tirés sans remise (Fisher-Yates partiel), dans l'ordre du tirage. */
export function tirer(items, k, rnd) {
  const a = [...items];
  const n = Math.min(k, a.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(rnd() * (a.length - i));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

/** Critères dérivés pour une case de la grille de sensibilité (seuil de portée, plancher, taille de base). */
export function criteresCase({ ratio, plancher, taille }, base) {
  return {
    ...base,
    // Une base de 10 voisins ne peut pas atteindre un minimum de 12 : le minimum suit la taille.
    base: { ...base.base, taille, min: Math.min(base.base.min, taille) },
    portee: { ...base.portee, ratio },
    planchers: { ...base.planchers, [LANGUE]: plancher },
  };
}

/**
 * Statuts v3 de tous les créateurs. `parCreateur` : compte → contenus (tous, pour la base) ; rend
 * compte → contenus avec statut.
 */
export function statuerTous(parCreateur, criteres) {
  return Object.fromEntries(Object.entries(parCreateur).map(([c, cs]) => [c, statutsCreateur(cs, { langue: LANGUE, criteres })]));
}

/**
 * Une case de grille : gagnants de portée confirmés, part des deux créateurs qui en portent le plus,
 * créateurs sans aucun gagnant. `retenir` restreint les contenus comptés (ex. les 582 classés) ; tous
 * servent de base.
 */
export function caseGrille(parCreateur, criteres, retenir = () => true) {
  const statues = statuerTous(parCreateur, criteres);
  const parC = Object.entries(statues).map(([c, cs]) => ({ c, n: cs.filter((x) => retenir(x) && x.statut === STATUTS.PORTEE).length }));
  const total = parC.reduce((s, x) => s + x.n, 0);
  const top2 = [...parC].sort((a, b) => b.n - a.n).slice(0, 2).reduce((s, x) => s + x.n, 0);
  return {
    gagnants: total,
    partTop2: total ? top2 / total : null,
    createursSans: parC.filter((x) => x.n === 0).length,
    createurs: parC.length,
  };
}

export function grilleSensibilite(parCreateur, retenir, criteres, grille = GRILLE) {
  const out = [];
  for (const taille of grille.tailles) for (const ratio of grille.ratios) for (const plancher of grille.planchers) {
    out.push({ ratio, plancher, taille, ...caseGrille(parCreateur, criteresCase({ ratio, plancher, taille }, criteres), retenir) });
  }
  return out;
}

/** Gagnants d'utilité (statut propre, et portée qui coche aussi l'utilité) pour des variantes du critère. */
export function sensibiliteUtilite(parCreateur, retenir, variantes, base) {
  return variantes.map((v) => {
    const criteres = { ...base, utilite: { ...base.utilite, ...v } };
    const cs = Object.values(statuerTous(parCreateur, criteres)).flat().filter(retenir);
    return { ...v, utilite: cs.filter((c) => c.statut === STATUTS.UTILITE).length, porteeAussiUtile: cs.filter((c) => c.statut === STATUTS.PORTEE && c.aussiUtilite).length };
  });
}

/** Contenus jugés « base faible » selon le minimum de voisins exigé. */
export function sensibiliteMinBase(parCreateur, retenir, minimums, base) {
  return minimums.map((min) => {
    const criteres = { ...base, base: { ...base.base, min } };
    const cs = Object.values(statuerTous(parCreateur, criteres)).flat().filter(retenir);
    return { min, baseFaible: cs.filter((c) => c.statut === STATUTS.BASE_FAIBLE).length, portee: cs.filter((c) => c.statut === STATUTS.PORTEE).length };
  });
}

/**
 * Pubs Meta : groupes (même page, même texte) jugés par l'ancienne règle de la veille (`selection` de
 * moteur/config.json) et par statutPub v3. Les variantes actives comptent les membres encore diffusés,
 * ou la collation Meta d'un membre actif si elle est plus grande.
 */
export function rejouerPubs(pubs, selection, criteresPubs) {
  return regrouperPubs(pubs).map((g) => {
    const actifs = g.membres.filter((p) => p.actif);
    const variantesActives = actifs.length ? Math.max(actifs.length, ...actifs.map((p) => p.collation ?? 1)) : 0;
    const v3 = statutPub({ ...g, variantesActives }, criteresPubs);
    return { annonceur: g.annonceur, jours: g.jours, actif: g.actif, variantes: g.variantes, variantesActives, ancien: estGagnante(g, selection) ? "gagnante" : "non gagnante", ...v3 };
  });
}

/** Comptage croisé de deux clés d'une liste : { lignes, colonnes, cellules: { [l]: { [c]: n } } }. */
export function croiser(items, cleLigne, cleColonne) {
  const cellules = {};
  for (const it of items) {
    const l = cleLigne(it), c = cleColonne(it);
    cellules[l] ??= {};
    cellules[l][c] = (cellules[l][c] ?? 0) + 1;
  }
  const lignes = Object.keys(cellules).sort();
  const colonnes = [...new Set(items.map(cleColonne))].sort();
  return { lignes, colonnes, cellules };
}

/** Exemples par sens de bascule (ancien ≠ nouveau), `k` par sens, tirés à graine. */
export function exemplesParSens(items, cleAvant, cleApres, k, rnd) {
  const sens = new Map();
  for (const it of items) {
    const a = cleAvant(it), b = cleApres(it);
    if (a === b) continue;
    const s = `${a} → ${b}`;
    if (!sens.has(s)) sens.set(s, []);
    sens.get(s).push(it);
  }
  return [...sens.entries()].sort().map(([s, arr]) => ({ sens: s, total: arr.length, exemples: tirer(arr, k, rnd) }));
}

/**
 * Motif d'une bascule de gagnant entre l'ancienne veille et la v3, pour un contenu qui change de camp.
 * Perte : la première condition v3 qui manque ; gain : utilité, ou ratio ≥ seuil sur la base de 30.
 */
export function motifBascule(c, plancher) {
  if (ancienGagnant(c) === estGagnantV3(c)) return null;
  if (estGagnantV3(c)) return c.statut === STATUTS.UTILITE ? "gain : utilité" : "gain : ratio ≥ seuil sur la base v3";
  if (c.statut === STATUTS.BASE_FAIBLE) return "perte : base faible";
  if (c.statut === STATUTS.JEUNE || c.statut === STATUTS.PERCEE) return "perte : moins de 7 jours";
  if (c.vues < plancher) return "perte : sous le plancher";
  return "perte : ratio sous le seuil sur la base v3";
}

export function compterMotifs(cs, plancher) {
  const m = {};
  for (const c of cs) { const k = motifBascule(c, plancher); if (k) m[k] = (m[k] ?? 0) + 1; }
  return m;
}

/** Gagnant au sens de l'ancienne veille hebdomadaire : vues ≥ 5 × la médiane des 10 voisins. */
export const ancienGagnant = (c) => c.liftAncien != null && c.liftAncien >= 5;
export const estGagnantV3 = (c) => STATUTS_GAGNANTS.has(c.statut);

/** Contenu évaluable par les critères v3 : base suffisante et âge confirmé. */
export const evaluable = (c) => c.statut !== STATUTS.BASE_FAIBLE && c.statut !== STATUTS.JEUNE && c.statut !== STATUTS.PERCEE;

const tauxGagnants = (cs) => (cs.length ? cs.filter(estGagnantV3).length / cs.length : null);
/** Écart de taux de gagnants v3, catégorie contre complément, chez un créateur (neutre 0). */
export const ecartTaux = (dans, hors) => {
  const a = tauxGagnants(dans), b = tauxGagnants(hors);
  return a == null || b == null ? null : a - b;
};

/**
 * Niveaux des patterns sous trois mesures, pour chaque champ :
 *  - `avant` : lift = vues ÷ médiane des 10 voisins (le calcul de la bibliothèque actuelle) ;
 *  - `liftV3` : lift = ratio v3 (base de 30), contenus évaluables seulement ;
 *  - `statutsV3` : écart de taux de gagnants v3 (portée ou utilité) dans la catégorie et hors d'elle.
 * `contenus` : les classés, avec liftAncien, ratio, statut. `champs` et `valeurDe` permettent de passer
 * les familles au lieu des étiquettes fines. `sansUn` : le niveau `liftV3` doit tenir au retrait de n'importe quel créateur
 * (replicationSansUn) ; `brut` et `decisifs` disent ce qu'il valait et qui le portait.
 */
export function niveauxPatterns(parCreateur, champs, { sansUn = false } = {}) {
  const avec = (f) => Object.fromEntries(Object.entries(parCreateur).map(([c, cs]) => [c, cs.map((x) => ({ ...x, lift: f(x) }))]));
  const mesures = {
    avant: { par: avec((x) => x.liftAncien), opts: {} },
    liftV3: { par: avec((x) => (evaluable(x) ? x.ratio : null)), opts: {} },
    statutsV3: { par: avec((x) => (evaluable(x) ? x.ratio : null)), opts: { ecart: ecartTaux, neutre: 0, fort: 0.2 } },
  };
  const parCle = new Map();
  for (const champ of champs) {
    for (const [nom, m] of Object.entries(mesures)) {
      const robuste = sansUn && nom === "liftV3";
      for (const r of (robuste ? replicationSansUn : replication)(m.par, champ, { minEffectif: MIN_EFFECTIF, ...m.opts })) {
        const cle = `${champ}|${r.valeur}`;
        if (!parCle.has(cle)) parCle.set(cle, { champ, valeur: String(r.valeur) });
        parCle.get(cle)[nom] = r.niveau;
        if (robuste) Object.assign(parCle.get(cle), { brut: r.niveauBrut, decisifs: r.decisifs });
        parCle.get(cle)[`${nom}Createurs`] = r.nCreateurs;
        parCle.get(cle)[`${nom}Mesure`] = r.ratioMedian;
      }
    }
  }
  return [...parCle.values()].map((p) => ({ avant: "absent", liftV3: "absent", statutsV3: "absent", ...p }));
}

/** Applique la grille regroupée à un contenu classé : axes en familles, public réduit, traits retirés. */
export function regrouper(contenu, grille) {
  const traits = { ...contenu.traits };
  for (const t of grille.traits?.retires ?? []) delete traits[t];
  if (grille.traits?.public && traits.public != null) {
    traits.public = Object.entries(grille.traits.public).find(([, vs]) => vs.includes(traits.public))?.[0] ?? null;
  }
  const out = { ...contenu, traits };
  for (const axe of ["hook", "structure", "format"]) out[axe] = familleDe(grille.axes, axe, contenu[axe]);
  return out;
}

/** Tableau des familles : tenue (sur les contenus évaluables v3) et niveaux sous les trois mesures. */
export function tableauFamilles(parCreateur, grille) {
  const regroupe = Object.fromEntries(Object.entries(parCreateur).map(([c, cs]) => [c, cs.map((x) => regrouper(x, grille))]));
  const evalV3 = Object.fromEntries(Object.entries(regroupe).map(([c, cs]) => [c, cs.map((x) => ({ ...x, lift: evaluable(x) ? x.ratio : null }))]));
  const niveaux = new Map(niveauxPatterns(regroupe, ["hook", "structure", "format"], { sansUn: Boolean(grille.regle_tenue?.sans_un_createur) }).map((p) => [`${p.champ}|${p.valeur}`, p]));
  const out = [];
  for (const axe of ["hook", "structure", "format"]) {
    for (const famille of Object.keys(grille.axes[axe])) {
      const tenue = tenueCategorie(evalV3, axe, famille, grille.regle_tenue);
      const n = niveaux.get(`${axe}|${famille}`) ?? { avant: "absent", liftV3: "absent", statutsV3: "absent" };
      const tous = Object.values(regroupe).flat().filter((x) => x[axe] === famille);
      out.push({
        axe, famille, contenusClasses: tous.length, ...tenue,
        gagnantsV3: tous.filter(estGagnantV3).length,
        niveauLiftV3: tenue.tient ? n.liftV3 : "non mesurable",
        niveauBrut: tenue.tient ? n.brut ?? n.liftV3 : "non mesurable", decisifs: tenue.tient ? n.decisifs ?? [] : [],
        niveauStatutsV3: tenue.tient ? n.statutsV3 : "non mesurable",
        niveauAvant: n.avant,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Lecture des données (impur)
// ---------------------------------------------------------------------------------------------

const lire = (f) => JSON.parse(readFileSync(f, "utf8"));

/** Contenu au format du calcul, depuis le format commun de la collecte. */
function versCalcul(c, createur) {
  return {
    id: c.id, createur, dateMs: c.dateMs, jours: c.jours, isPinned: Boolean(c.isPinned),
    vues: c.metriques?.vues ?? 0, enregistrements: c.metriques?.enregistrements ?? 0, partages: c.metriques?.partages ?? 0,
    abonnes: c.metriques?.abonnes ?? null, format: c.format, texte: Array.from((c.texte ?? "").replace(/\s+/g, " ")).slice(0, 140).join(""), // par points de code : un emoji coupé en deux casse le xlsx
  };
}

/** Les candidats gardent date et épinglage dans le brut Apify seulement : on les recoud par id. */
function contenusCandidat(j) {
  const bruts = new Map((j.bruts ?? []).map((b) => [String(b.id), b]));
  return j.contenus.map((c) => {
    const b = bruts.get(String(c.id));
    if (!b) throw new Error(`candidat ${j.compte} : brut absent pour ${c.id}`);
    return { ...c, dateMs: Date.parse(b.createTimeISO ?? "") || (b.createTime ?? 0) * 1000, isPinned: Boolean(b.isPinned) };
  });
}

/** Ancien statut (banc) et ancien lift sur 10 voisins, ajoutés aux contenus d'un créateur. */
function avecAncien(contenus, collecte, niveau1, { n, ageMin }) {
  const anciens = new Map(enrichir(collecte, niveau1, { n, ageMin }).map((e) => [e.id, e]));
  return contenus.map((c) => ({ ...c, liftAncien: anciens.get(c.id)?.lift ?? null, statutAncien: anciens.get(c.id)?.statut ?? "absent" }));
}

export function chargerJeuClasse(dataDir, config) {
  const passe2 = lire(join(dataDir, "sorties", "passe2.json"));
  const niveau1 = chargerNiveau1(dataDir);
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const parCreateur = {};
  const classes = new Set();
  for (const compte of createursRetenus(config)) {
    const f = join(dataDir, "pilote", `${compte}.json`);
    if (!existsSync(f)) continue;
    const jeu = lire(f);
    let cs = avecAncien(jeu.contenus.map((c) => versCalcul(c, compte)), jeu.contenus, niveau1, params);
    cs = cs.map((c) => {
      const cl = passe2.final[c.id];
      const dansNiche = niveau1[c.id] && niveau1[c.id].dans_niche !== "non";
      if (cl && dansNiche) classes.add(c.id);
      return cl && dansNiche ? { ...c, hook: cl.hook, sujet: cl.sujet, structure: cl.structure, format: cl.format, traits: cl.traits, sousNiche: niveau1[c.id].sous_niche } : c;
    });
    parCreateur[compte] = cs;
  }
  return { parCreateur, classes };
}

function chargerCandidats(dataDir, config) {
  const dir = join(dataDir, "candidats-collecte");
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const parCreateur = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const j = lire(join(dir, f));
    const collecte = contenusCandidat(j);
    parCreateur[j.compte] = avecAncien(collecte.map((c) => versCalcul(c, j.compte)), collecte, {}, params);
  }
  return parCreateur;
}

/** Tous les contenus connus d'un créateur, toutes collectes confondues, sans doublon (la plus récente gagne). */
export function poolCreateur(dataDir, compte) {
  const sources = [
    join(dataDir, "pilote", `${compte}.json`),
    join(dataDir, "candidats-collecte", `${compte}.json`),
    join(dataDir, "collecte", `profil_${compte}.json`),
    join(dataDir, "bases", `${compte}.json`),
  ].filter(existsSync).map(lire).sort((a, b) => Date.parse(a.collecteLe) - Date.parse(b.collecteLe));
  const parId = new Map();
  for (const s of sources) {
    const cs = s.bruts?.length && !s.contenus[0]?.dateMs ? contenusCandidat({ compte, ...s }) : s.contenus;
    for (const c of cs) parId.set(String(c.id), versCalcul(c, compte));
  }
  return [...parId.values()];
}

/**
 * Témoins : les gagnantes de la dernière veille TikTok (moteur/donnees/gagnants) et les vidéos enregistrées par
 * Romain (collecte/posts_romain.json). Rend { origine, compte, contenu } au format commun, avec dateMs.
 */
export function casTemoins(dataDir, veilleDir) {
  const gagnantes = lire(join(veilleDir, "gagnants", "tiktok_organique.json"));
  return [
    ...gagnantes.lignes.map((l) => ({ origine: `veille du ${gagnantes.date}`, c: { ...l.representante, metriques: l.metriques, jours: l.jours, dateMs: Date.parse(l.debut) } })),
    ...lire(join(dataDir, "collecte", "posts_romain.json")).contenus.map((c) => ({ origine: "enregistrée par Romain", c: { ...c, dateMs: Date.parse(c.debut) } })),
  ].map(({ origine, c }) => ({ origine, compte: c.annonceur.replace(/^@/, ""), contenu: c }));
}

function evaluerTemoins(dataDir, veilleDir, criteres) {
  const medianesVeille = existsSync(join(veilleDir, "medianes-tiktok.json")) ? lire(join(veilleDir, "medianes-tiktok.json")) : {};
  return casTemoins(dataDir, veilleDir).map(({ origine, compte, contenu: c }) => {
    const cible = versCalcul(c, compte);
    const pool = poolCreateur(dataDir, compte).filter((x) => x.id !== cible.id);
    const [statue] = statutsCreateur([cible, ...pool], { langue: LANGUE, criteres }).filter((x) => x.id === cible.id);
    const veille = medianesVeille[compte];
    return {
      origine, compte, id: cible.id, url: c.lien ?? urlTikTok(compte, cible.id), jours: cible.jours, vues: cible.vues,
      abonnes: cible.abonnes, vuesParAbonne: cible.abonnes ? cible.vues / cible.abonnes : null,
      enreg: statue.enreg, nBase: statue.nBase, base: statue.base, ratio: statue.ratio, statut: statue.statut,
      baseVeille: veille ? { mediane: veille.mediane, videos: veille.videos } : null,
    };
  });
}

/** Dernière collecte de pubs Meta de la veille : croisement ancienne règle × statut v3. */
function chargerPubs(veilleDir, criteres) {
  const f = readdirSync(veilleDir).filter((x) => /^collecte-.*\.json$/.test(x)).sort().at(-1);
  if (!f) return null;
  const selection = lire(join(RACINE_STUDIO, "moteur", "config.json")).selection;
  const groupes = rejouerPubs(lire(join(veilleDir, f)).pubs ?? [], selection, criteres.pubs);
  return { fichier: f, pubs: groupes.length, croisement: croiser(groupes, (g) => g.ancien, (g) => g.statut + (g.signalFaible ? " (signal faible)" : "")) };
}

// ---------------------------------------------------------------------------------------------
// Annexe Markdown (régénérée)
// ---------------------------------------------------------------------------------------------

const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const nb = (x) => (x == null ? "—" : Math.round(x).toLocaleString("fr-FR").replace(/ | /g, " "));
const dec = (x, d = 2) => (x == null ? "—" : x.toFixed(d).replace(".", ","));

function tableauCroise(t, libelle) {
  const L = [`| ${libelle} | ${t.colonnes.join(" | ")} | total |`, `|---|${t.colonnes.map(() => "--:").join("|")}|--:|`];
  for (const l of t.lignes) {
    const tot = t.colonnes.reduce((s, c) => s + (t.cellules[l][c] ?? 0), 0);
    L.push(`| ${l} | ${t.colonnes.map((c) => t.cellules[l][c] ?? 0).join(" | ")} | ${tot} |`);
  }
  return L;
}

function annexe(r) {
  const L = [
    "---",
    "role: Chiffres bruts du rejeu des critères gagnant v3 (régénérés par moteur/outils/rejouer-criteres.mjs) ; le rapport rédigé est rejeu-criteres.md.",
    "---",
    "",
    "# Rejeu des critères v3 — annexe chiffrée",
    "",
    `Régénérée par \`node outils/rejouer-criteres.mjs\` (graine ${r.graine}). Aucun appel payant. Jeu A : ${r.jeuA.classes} contenus classés, ${r.jeuA.createurs} créateurs, ${r.jeuA.contenus} contenus pour les bases. Jeu B : ${r.jeuB.contenus} contenus, ${r.jeuB.createurs} comptes candidats. Plancher français partout (les deux jeux sont français).`,
    "",
    "## Statuts v3 aux seuils de veille.yaml",
    "",
    "| Statut | Jeu A (classés) | Jeu B (candidats) |",
    "|---|--:|--:|",
    ...Object.values(STATUTS).map((s) => `| ${s} | ${r.repartitionA[s] ?? 0} | ${r.repartitionB[s] ?? 0} |`),
    "",
  ];
  for (const [nom, g] of [["A (classés)", r.grilleA], ["B (candidats)", r.grilleB]]) {
    L.push(`## Grille de sensibilité — jeu ${nom}`, "", "Gagnants de portée confirmés · part des deux créateurs les plus représentés · créateurs sans gagnant.", "");
    for (const taille of GRILLE.tailles) {
      L.push(`Base de ${taille} voisins :`, "", `| ratio \\ plancher | ${GRILLE.planchers.map(nb).join(" | ")} |`, `|---|${GRILLE.planchers.map(() => "---").join("|")}|`);
      for (const ratio of GRILLE.ratios) {
        const cells = GRILLE.planchers.map((p) => g.find((x) => x.taille === taille && x.ratio === ratio && x.plancher === p))
          .map((x) => `${x.gagnants} · ${pct(x.partTop2)} · ${x.createursSans}/${x.createurs}`);
        L.push(`| ×${ratio} | ${cells.join(" | ")} |`);
      }
      L.push("");
    }
  }
  L.push("## Bascules — jeu A", "", "Statut du banc (réussite = au-dessus de la médiane des 10 voisins) × statut v3 :", "", ...tableauCroise(r.basculesA, "ancien \\ v3"), "");
  L.push("Ancien gagnant de la veille (×5 sur 10 voisins, sans plancher) × gagnant v3 (portée ou utilité) :", "", ...tableauCroise(r.basculesGagnantA, "ancien \\ v3"), "");
  L.push("Motifs des bascules de gagnant, jeu A : " + Object.entries(r.motifsA).map(([k, v]) => `${k} ${v}`).join(" · ") + ".", "");
  L.push("## Bascules — jeu B", "", ...tableauCroise(r.basculesB, "ancien \\ v3"), "", ...tableauCroise(r.basculesGagnantB, "ancien gagnant \\ v3"), "",
    "Motifs, jeu B : " + Object.entries(r.motifsB).map(([k, v]) => `${k} ${v}`).join(" · ") + ".", "");
  if (r.pubs) L.push(`## Pubs Meta — ${r.pubs.fichier}`, "", `${r.pubs.pubs} groupes (même page, même texte). Ancienne règle de la veille × statut v3 :`, "", ...tableauCroise(r.pubs.croisement, "ancienne \\ v3"), "");
  L.push("## Témoins", "", "| Origine | Compte | Âge (j) | Vues | Vues ÷ abonnés | Base v3 (n) | Ratio v3 | Statut v3 | Base de la veille | Lien |", "|---|---|--:|--:|--:|--:|--:|---|---|---|");
  for (const t of r.temoins) {
    L.push(`| ${t.origine} | ${t.compte} | ${t.jours} | ${nb(t.vues)} | ${dec(t.vuesParAbonne, 1)} | ${nb(t.base)} (${t.nBase}) | ${dec(t.ratio, 1)} | ${t.statut} | ${t.baseVeille ? `${nb(t.baseVeille.mediane)} sur ${t.baseVeille.videos} vidéos` : "—"} | [voir](${t.url}) |`);
  }
  L.push("", "## Effet sur les patterns (étiquettes fines)", "");
  const changes = r.patterns.filter((p) => p.avant !== p.statutsV3 || p.avant !== p.liftV3);
  L.push(`${r.patterns.length} patterns. Niveau changé sous le lift v3 : ${r.patterns.filter((p) => p.avant !== p.liftV3).length} ; sous les statuts v3 : ${r.patterns.filter((p) => p.avant !== p.statutsV3).length}. La bibliothèque actuelle est reproduite à l'identique par la mesure « avant » : ${r.reproductionBibliotheque}.`, "");
  L.push("| Champ | Valeur | Avant | Lift v3 | Statuts v3 |", "|---|---|---|---|---|");
  for (const p of changes) L.push(`| ${p.champ} | ${p.valeur} | ${p.avant} | ${p.liftV3} | ${p.statutsV3} |`);
  L.push("", "## Familles (§6.4) sur les statuts du rejeu", "", `Règle de tenue : ≥ ${r.regleTenue.contenus_min} contenus évaluables, ≥ ${r.regleTenue.createurs_min} créateurs, dont ≥ ${r.regleTenue.createurs_mesurables_min} avec ${r.regleTenue.effectif_cote} contenus de chaque côté. **${r.familles.filter((f) => f.tient).length} familles sur ${r.familles.length} passent.**`, "");
  const ligneFamille = (f) => `| ${f.axe} | ${f.famille} | ${f.contenusClasses} | ${f.contenus} | ${f.createurs} | ${f.mesurables} | ${f.tient ? "oui" : "non"} | ${f.gagnantsV3} | ${f.niveauAvant} | ${f.niveauLiftV3} | ${f.niveauStatutsV3} |`;
  const enteteFamille = ["| Axe | Famille | Classés | Évaluables v3 | Créateurs | Mesurables | Tient | Gagnants v3 | Niveau avant (lift 10) | Niveau lift v3 | Niveau statuts v3 |", "|---|---|--:|--:|--:|--:|---|--:|---|---|---|"];
  L.push(...enteteFamille, ...r.familles.map(ligneFamille), "");
  L.push("## Sensibilité du critère d'utilité", "", "| Enreg. min | Partages min | × médiane créateur | Utilité A | Portée aussi utile A | Utilité B | Portée aussi utile B |", "|--:|--:|--:|--:|--:|--:|--:|");
  r.utiliteA.forEach((u, i) => L.push(`| ${dec(u.enregMin * 100, 1)} % | ${dec(u.partagesMin * 100, 1)} % | ${dec(u.multipleCreateur, 1)} | ${u.utilite} | ${u.porteeAussiUtile} | ${r.utiliteB[i].utilite} | ${r.utiliteB[i].porteeAussiUtile} |`));
  L.push("", "## Minimum de voisins de la base — jeu B", "", "| Minimum | Base faible | Gagnants de portée |", "|--:|--:|--:|", ...r.minBaseB.map((m) => `| ${m.min} | ${m.baseFaible} | ${m.portee} |`), "");
  return L.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Principal
// ---------------------------------------------------------------------------------------------

function option(args, nom, defaut) {
  const i = args.indexOf(nom);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
}

const repartition = (cs) => cs.reduce((m, c) => ({ ...m, [c.statut]: (m[c.statut] ?? 0) + 1 }), {});
const avecLien = (c) => ({ ...c, url: urlTikTok(c.createur, c.id) });

export function principal(args = process.argv.slice(2)) {
  const banc = cheminsBanc("kairn");
  const dataDir = resolve(option(args, "--donnees", banc.dataDir));
  const veilleDir = resolve(option(args, "--veille", join(RACINE_STUDIO, "moteur", "donnees")));
  const graine = Number(option(args, "--graine", "2026"));
  const config = sansExclus(lire(join(banc.dir, "config.json")), lireVeilleCompte("kairn"));
  const grille = parseYaml(readFileSync(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"), "utf8"));
  const rnd = aleatoire(graine);
  const criteres = lireCriteres("kairn");
  const plancher = criteres.planchers[LANGUE];

  const A = chargerJeuClasse(dataDir, config);
  const B = chargerCandidats(dataDir, config);
  const statA = statuerTous(A.parCreateur, criteres);
  const statB = statuerTous(B, criteres);
  const classesA = Object.values(statA).flat().filter((c) => A.classes.has(c.id)).map(avecLien);
  const tousB = Object.values(statB).flat().map(avecLien);
  const parCreateurClasses = Object.fromEntries(Object.entries(statA).map(([c, cs]) => [c, cs.filter((x) => A.classes.has(x.id))]));

  const champs = [...AXES, ...TRAITS];
  const patterns = niveauxPatterns(parCreateurClasses, champs);
  const biblio = join(dataDir, "bibliotheque", "patterns.json");
  let reproductionBibliotheque = "bibliothèque absente";
  if (existsSync(biblio)) {
    const norm = (n) => ({ "réplique": "replique", "non concluant": "non_concluant" }[n] ?? n);
    const stockes = lire(biblio);
    const ecarts = stockes.filter((s) => norm(patterns.find((p) => p.champ === s.axe && p.valeur === s.valeur)?.avant) !== s.niveau);
    reproductionBibliotheque = ecarts.length ? `non, ${ecarts.length} écarts sur ${stockes.length}` : `oui, ${stockes.length} patterns sur ${stockes.length}`;
  }

  const sensAncien = (c) => c.statutAncien;
  const sensGagnant = (c) => (ancienGagnant(c) ? "gagnant" : "non gagnant");
  const sensGagnantV3 = (c) => (estGagnantV3(c) ? "gagnant" : "non gagnant");
  const resultat = {
    graine,
    jeuA: { classes: classesA.length, createurs: Object.keys(statA).length, contenus: Object.values(statA).flat().length },
    jeuB: { contenus: tousB.length, createurs: Object.keys(statB).length },
    repartitionA: repartition(classesA),
    repartitionB: repartition(tousB),
    grilleA: grilleSensibilite(A.parCreateur, (c) => A.classes.has(c.id), criteres),
    grilleB: grilleSensibilite(B, () => true, criteres),
    basculesA: croiser(classesA, sensAncien, (c) => c.statut),
    basculesGagnantA: croiser(classesA, sensGagnant, sensGagnantV3),
    basculesB: croiser(tousB, sensAncien, (c) => c.statut),
    basculesGagnantB: croiser(tousB, sensGagnant, sensGagnantV3),
    motifsA: compterMotifs(classesA, plancher),
    motifsB: compterMotifs(tousB, plancher),
    exemplesA: exemplesParSens(classesA, sensAncien, (c) => c.statut, 20, rnd),
    exemplesGagnantA: exemplesParSens(classesA, sensGagnant, sensGagnantV3, 20, rnd),
    exemplesGagnantB: exemplesParSens(tousB, sensGagnant, sensGagnantV3, 20, rnd),
    temoins: evaluerTemoins(dataDir, veilleDir, criteres),
    pubs: chargerPubs(veilleDir, criteres),
    patterns,
    reproductionBibliotheque,
    familles: tableauFamilles(parCreateurClasses, grille),
    utiliteA: sensibiliteUtilite(A.parCreateur, (c) => A.classes.has(c.id), VARIANTES_UTILITE, criteres),
    utiliteB: sensibiliteUtilite(B, () => true, VARIANTES_UTILITE, criteres),
    minBaseB: sensibiliteMinBase(B, () => true, [6, 9, 12, 15], criteres),
    regleTenue: grille.regle_tenue,
    contenusA: classesA,
  };

  const sortieJson = join(dataDir, "rejeu");
  mkdirSync(sortieJson, { recursive: true });
  writeFileSync(join(sortieJson, "rejeu-criteres.json"), JSON.stringify(resultat, null, 1));
  writeFileSync(join(banc.rapportsDir, "rejeu-criteres-annexe.md"), annexe(resultat));
  console.log(`Jeu A : ${classesA.length} classés · jeu B : ${tousB.length} candidats.`);
  console.log(`Gagnants v3 (portée + utilité) : A ${classesA.filter(estGagnantV3).length}, B ${tousB.filter(estGagnantV3).length}.`);
  console.log(`Familles qui tiennent : ${resultat.familles.filter((f) => f.tient).length} sur ${resultat.familles.length}.`);
  console.log(`JSON : ${join(sortieJson, "rejeu-criteres.json")}\nAnnexe : ${join(banc.rapportsDir, "rejeu-criteres-annexe.md")}`);
  return resultat;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) principal();
