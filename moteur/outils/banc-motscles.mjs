#!/usr/bin/env node
// moteur/outils/banc-motscles.mjs
// Banc d'essai des mots-clés de la découverte TikTok (lot 2, avant 2.6) : on sonde chaque mot-clé candidat, on trie
// les résultats par cible, Romain valide le tri sur un échantillon, puis un rapport dit quels mots-clés garder.
//
//   node outils/banc-motscles.mjs extraire              candidats tirés des gagnants déjà collectés (gratuit)
//   node outils/banc-motscles.mjs liste                 liste complète par langue et cible (gratuit)
//   node outils/banc-motscles.mjs sonder [--lancer]     dry-run chiffré par défaut ; --lancer dépense (Apify)
//   node outils/banc-motscles.mjs trier                 tri par cible des résultats, par `claude -p` (0 $)
//   node outils/banc-motscles.mjs echantillon [--n 60] [--sortie echantillon-2.json]  tableau à remplir par Romain
//     (tableur-banc.py) ; un nouvel échantillon exclut les résultats des échantillons déjà jugés
//   node outils/banc-motscles.mjs comparer <avis.json>  accord entre Romain et le tri du modèle
//   node outils/banc-motscles.mjs rapport               rapport par mot-clé et recommandation
//
// Les mots-clés sont des données du compte (comptes/<compte>/mots-cles.yaml) ; les cibles, celles de compte.yaml.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";

import { BRUT_TIKTOK, RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { appelCli } from "../lib/claude-cli.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { lireCriteres, STATUTS_GAGNANTS } from "../sources/gagnants.mjs";
import { aleatoire, chargerJeuClasse, statuerTous, tirer } from "./rejouer-criteres.mjs";
import { chargerEnv } from "../lib/config-veille.mjs";
import { clesApify, creerGestionnaireCles } from "../lib/apify-cles.mjs";
import { coutRun, lancerRun } from "../lib/apify.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { clesValides } from "../sources/nos-posts.mjs";
import { ajouterReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { ecrireVus, enregistrerCollecte, lireVus } from "../lib/vus.mjs";

const COMPTE = "kairn";
const DOSSIER = join(BRUT_TIKTOK, "banc-motscles");
const JOUR = 86_400_000;
export const AUCUNE = "aucune";
// Hashtags sans contenu : ils ne disent rien d'une cible et ramènent tout TikTok.
const HASHTAGS_VIDES = new Set(["fyp", "fypシ", "fypage", "pourtoi", "pourtoii", "foryou", "foryoupage", "viral", "viralvideo", "tiktok", "trend", "trending", "xyzbca", "pov", "capcut", "tiktokfrance", "france", "humour", "fy", "parati", "explore", "explorepage"]);
const MOTS_VIDES = new Set("le la les un une des de du d l et ou à au aux en pour par sur dans avec sans ce cette ces son sa ses mon ma mes ton ta tes leur leurs qui que quoi est sont a ont c j je tu il elle on nous vous ils elles ne pas plus se s y n qu comme tout tous très si mais donc car the a an of to and in is you your for on with this that it ça peut mis fin jusqu avez autre autres fait faire être avoir suis es était veux peux dois va vais collaboration commerciale partenariat abonne abonnez abonnes commentaire commentaires commente like likes partage partagez suivre voir vidéo video partie part ici là bien même aussi ai chaque".split(" "));

// ---------------------------------------------------------------------------------------------
// Calcul (pur)
// ---------------------------------------------------------------------------------------------

const normaliser = (t) => t.toLowerCase().normalize("NFC");
export const hashtagsDe = (texte) => [...new Set((texte.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((h) => normaliser(h.slice(1))))];

/** Expressions de 2 à 3 mots d'une légende, sans hashtag ni mot vide en bord. Pur. */
export function expressionsDe(texte) {
  // Les élisions (j', d', l', qu', c', n', s') se détachent : « j'ai mis » ne doit pas passer pour une expression.
  const mots = normaliser(texte.replace(/#[\p{L}\p{N}_]+/gu, " ")).replace(/’/g, "'").replace(/\b(j|d|l|qu|c|n|s|m|t)'/g, "$1 ").split(/[^\p{L}'-]+/u).map((m) => m.replace(/^['-]+|['-]+$/g, "")).filter(Boolean);
  const out = new Set();
  for (let n = 2; n <= 3; n++) {
    for (let i = 0; i + n <= mots.length; i++) {
      const g = mots.slice(i, i + n);
      if (MOTS_VIDES.has(g[0]) || MOTS_VIDES.has(g[n - 1]) || g.some((m) => m.length < 2)) continue;
      out.add(g.join(" "));
    }
  }
  return [...out];
}

/**
 * Candidats tirés des gagnants : hashtags et expressions de légende portés par au moins `minCreateurs` créateurs
 * gagnants d'une même cible, les `max` plus partagés par cible. `gagnants` : [{ createur, cible, texte }]. Pur.
 */
export function candidatsDepuisGagnants(gagnants, { minCreateurs = 3, max = 5 } = {}) {
  const parCible = Map.groupBy(gagnants.filter((g) => g.cible), (g) => g.cible);
  const out = {};
  for (const [cible, gs] of parCible) {
    const compter = (extraire) => {
      const m = new Map();
      for (const g of gs) for (const x of extraire(g.texte)) (m.get(x) ?? m.set(x, new Set()).get(x)).add(g.createur);
      return [...m].filter(([, cs]) => cs.size >= minCreateurs).sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]));
    };
    const hashtags = compter((t) => hashtagsDe(t).filter((h) => !HASHTAGS_VIDES.has(h))).slice(0, max)
      .map(([h, cs]) => ({ requete: h, type: "hashtag", origine: "hashtag-gagnants", createurs: cs.size }));
    const expressions = compter(expressionsDe).slice(0, max)
      .map(([e, cs]) => ({ requete: e, origine: "legende-gagnants", createurs: cs.size }));
    out[cible] = [...hashtags, ...expressions];
  }
  return out;
}

/**
 * Liste complète [{ langue, cible, requete, type, origine }] sans doublon (langue, requête), manuelle d'abord. Une
 * requête de la section `exclus` de la liste manuelle ({ langue, requete, raison }) n'entre jamais, même extraite. Pur.
 */
export function fusionnerListes(manuelle, extraite) {
  // Un hashtag s'écrit avec ou sans « # » : la clé l'ignore.
  const cle = (langue, requete) => `${langue}|${normaliser(requete).replace(/^#/, "")}`;
  const vus = new Set((manuelle?.exclus ?? []).map((e) => cle(e.langue, e.requete)));
  const out = [];
  for (const source of [manuelle, extraite]) {
    for (const [langue, cibles] of Object.entries(source ?? {}).filter(([k]) => k !== "exclus")) {
      for (const [cible, mots] of Object.entries(cibles ?? {})) {
        for (const m of mots ?? []) {
          const k = cle(langue, m.requete);
          if (vus.has(k)) continue;
          vus.add(k);
          out.push({ langue, cible, requete: m.requete, type: m.type ?? "motcle", origine: m.origine });
        }
      }
    }
  }
  return out;
}

/** Coût d'une sonde : `resultats` contenus au prix Clockworks, plus le run. Pur. */
export const coutSonde = (resultats, prix) => resultats * prix.parVideo + prix.parRun;

/**
 * Ordre de sondage sous plafond : un mot-clé par case langue × cible à tour de rôle (aucune cible affamée), dans
 * l'ordre de la liste. Rend { retenus, coupes, cout }. Pur.
 */
export function planSondage(liste, { resultats, prix, plafond }) {
  const files = [...Map.groupBy(liste, (m) => `${m.langue}|${m.cible}`).values()].map((f) => [...f]);
  const ordre = [];
  while (files.some((f) => f.length)) for (const f of files) if (f.length) ordre.push(f.shift());
  const unite = coutSonde(resultats, prix);
  const n = Math.min(ordre.length, Math.floor((plafond + 1e-9) / unite));
  return { retenus: ordre.slice(0, n), coupes: ordre.slice(n), cout: n * unite, unite };
}

/** Consigne du tri par cible : cibles et publics du compte dans la langue, exclusions de la veille. Pur. */
const NOMS_LANGUES = { fr: "français", en: "anglais" };

export function consigneTri({ cibles, langue, exclusions, consignesCibles = {} }) {
  const lignes = Object.entries(cibles).map(([id, c]) => `- ${id} : ${consignesCibles[id] ?? `${c.public[langue] ?? c.public.fr} (geste : ${c.geste[langue] ?? c.geste.fr})`}`);
  return [
    "Tu ranges des vidéos TikTok, d'après leur légende et leur créateur, dans la cible qu'elles servent.",
    "Cibles :", ...lignes,
    `- ${AUCUNE} : aucune des cibles (hors sujet, ou sujet seulement effleuré).`,
    "", "Exclusions, à ranger dans « aucune » :", exclusions,
    `- les vidéos pour un public qui ne parle pas ${NOMS_LANGUES[langue] ?? langue} : légende écrite dans une autre langue (espagnol, vietnamien…), hors la langue qu'on y apprend.`,
    "", "Une seule cible par vidéo, la principale. En cas de doute réel entre une cible et « aucune », choisis « aucune ».",
  ].join("\n");
}

/** Échantillon de `n` résultats répartis sur les cibles du tri (dont « aucune »), à tour de rôle. Pur. */
export function echantillonStratifie(resultats, tri, n, rnd) {
  const parCible = Map.groupBy(resultats.filter((r) => tri[r.id]), (r) => tri[r.id].cible);
  const files = [...parCible.keys()].sort().map((c) => tirer(parCible.get(c), parCible.get(c).length, rnd));
  const out = [];
  while (out.length < n && files.some((f) => f.length)) for (const f of files) if (f.length && out.length < n) out.push(f.shift());
  return out;
}

/**
 * Accord entre l'avis de Romain et le tri du modèle. `avis` : id → cible, ou id → {cibles, incertain} quand Romain a
 * donné deux cibles (la première prioritaire) ou n'était pas sûr. `tri` : id → cible. Pur.
 * - `strict` : le modèle choisit la cible prioritaire de Romain ; `souple` : l'une de ses cibles.
 * - `surs` : les mêmes mesures sur les seules lignes où Romain était sûr.
 * - `parCible` (rappel) et `confusion` portent sur la cible prioritaire.
 */
export function accord(avis, tri) {
  const lu = (a) => (typeof a === "string" ? { cibles: [a], incertain: false } : a);
  const ids = Object.keys(avis).filter((id) => lu(avis[id])?.cibles?.length && tri[id]);
  const mesures = (liste) => ({
    n: liste.length,
    strict: liste.length ? liste.filter((id) => lu(avis[id]).cibles[0] === tri[id]).length / liste.length : null,
    souple: liste.length ? liste.filter((id) => lu(avis[id]).cibles.includes(tri[id])).length / liste.length : null,
  });
  const premiere = (id) => lu(avis[id]).cibles[0];
  const parCible = {};
  for (const c of new Set(ids.map(premiere))) {
    const chez = ids.filter((id) => premiere(id) === c);
    const reconnus = chez.filter((id) => tri[id] === c).length;
    parCible[c] = { romain: chez.length, reconnus, rappel: reconnus / chez.length, modele: ids.filter((id) => tri[id] === c).length };
  }
  const confusion = {};
  for (const id of ids) { confusion[premiere(id)] ??= {}; confusion[premiere(id)][tri[id]] = (confusion[premiere(id)][tri[id]] ?? 0) + 1; }
  const tout = mesures(ids);
  return { ...tout, global: tout.strict, surs: mesures(ids.filter((id) => !lu(avis[id]).incertain)), parCible, confusion };
}

/**
 * Statistiques d'un mot-clé : résultats, part pertinente par cible, part de moins de 30 jours, part de carrousels,
 * créateurs jamais vus (ni dans `createursConnus`), en tout et par cible. Pur.
 */
export function statsMotCle(resultats, tri, { maintenant, createursConnus }) {
  const n = resultats.length;
  const parCible = {};
  for (const r of resultats) { const c = tri[r.id]?.cible ?? "non trié"; parCible[c] = (parCible[c] ?? 0) + 1; }
  const pertinents = resultats.filter((r) => tri[r.id] && tri[r.id].cible !== AUCUNE).length;
  const recents = resultats.filter((r) => maintenant - Date.parse(r.debut) < 30 * JOUR).length;
  const createurs = new Set(resultats.map((r) => r.annonceur.replace(/^@/, "")));
  return {
    n, partPertinente: n ? pertinents / n : null,
    parCible: Object.fromEntries(Object.entries(parCible).map(([c, k]) => [c, k / n])),
    partRecente: n ? recents / n : null,
    partCarrousels: n ? resultats.filter((r) => r.format === "carrousel").length / n : null,
    nouveauxCreateurs: [...createurs].filter((c) => !createursConnus.has(c)).length,
    nouveauxParCible: Object.fromEntries([...Map.groupBy(resultats.filter((r) => tri[r.id]), (r) => tri[r.id].cible)]
      .map(([c, rs]) => [c, new Set(rs.map((r) => r.annonceur.replace(/^@/, ""))).size - new Set(rs.map((r) => r.annonceur.replace(/^@/, "")).filter((a) => createursConnus.has(a))).size])),
  };
}

/**
 * Statut d'un mot-clé pour sa cible (PLAN-2026-12 §6.5) : « actif » si assez de résultats dans la cible et assez
 * de créateurs jamais vus parmi eux, « retire » sous `partSurveilleMin`, « surveille » entre les deux. Pur.
 * `seuils` : section `decouverte` de veille.yaml.
 */
export function statutMotCle(s, cible, seuils) {
  const part = s.parCible[cible] ?? 0;
  if (part < seuils.part_surveille_min) return "retire";
  return part >= seuils.actif.part_cible_min && (s.nouveauxParCible?.[cible] ?? 0) >= seuils.actif.nouveaux_createurs_min ? "actif" : "surveille";
}

export const estSolide = (s, cible, seuils) => statutMotCle(s, cible, seuils) === "actif";

/**
 * Cible de rattachement d'un mot-clé : sa cible visée s'il y est actif, sinon la cible (hors « aucune ») où tombent
 * le plus de ses résultats si elle l'y rend actif ; à défaut la cible visée. `cibles` : cibles ouvertes dans la langue
 * du mot-clé (une case qui n'existe pas n'en reçoit pas). Rend { cible, statut, part }. Pur.
 */
export function rattacher(s, cibleVisee, seuils, cibles = null) {
  const vise = { cible: cibleVisee, statut: statutMotCle(s, cibleVisee, seuils), part: s.parCible[cibleVisee] ?? 0 };
  if (vise.statut === "actif") return vise;
  const [meilleure] = Object.entries(s.parCible).filter(([c]) => c !== AUCUNE && c !== cibleVisee && (!cibles || cibles.has(c))).sort((a, b) => b[1] - a[1]);
  if (meilleure && statutMotCle(s, meilleure[0], seuils) === "actif") return { cible: meilleure[0], statut: "actif", part: meilleure[1] };
  return vise;
}

/**
 * Cibles en surveillance seule : leurs mots-clés plafonnés à « surveille », et seulement les `max` meilleurs par part
 * dans la cible (le meilleur de chaque langue d'abord) ; les autres sont retirés. `mots` : [{ langue, cible, requete,
 * part, statut }]. Rend la liste avec les statuts corrigés. Pur.
 */
export function appliquerSurveillanceSeule(mots, surveillanceSeule = {}) {
  const out = mots.map((m) => ({ ...m }));
  for (const [cible, { max }] of Object.entries(surveillanceSeule)) {
    const siens = out.filter((m) => m.cible === cible && m.statut !== "retire").sort((a, b) => b.part - a.part);
    const meilleursParLangue = [...Map.groupBy(siens, (m) => m.langue).values()].map((l) => l[0]);
    const gardes = new Set([...meilleursParLangue, ...siens].filter((m, i, l) => l.indexOf(m) === i).slice(0, max));
    for (const m of out.filter((x) => x.cible === cible)) m.statut = gardes.has(m) ? "surveille" : "retire";
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Lecture, écriture, appels (impur)
// ---------------------------------------------------------------------------------------------

const lireYaml = (f) => (existsSync(f) ? parse(readFileSync(f, "utf8")) ?? {} : {});
const lireJson = (f, defaut = null) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const ecrireJson = (f, x) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
const FICHIERS = {
  manuelle: join(RACINE_STUDIO, "comptes", COMPTE, "mots-cles.yaml"),
  extraite: join(cheminsBanc(COMPTE).dir, "mots-cles-extraits.yaml"),
  listeMd: join(cheminsBanc(COMPTE).rapportsDir, "banc-motscles-liste.md"),
  rapportMd: join(cheminsBanc(COMPTE).rapportsDir, "banc-motscles.md"),
  resultats: join(DOSSIER, "resultats.json"),
  tri: join(DOSSIER, "tri.json"),
  echantillon: join(DOSSIER, "echantillon.json"),
  accord: join(DOSSIER, "accord.json"),
  valides: join(cheminsBanc(COMPTE).dir, "mots-cles-valides.yaml"),
};

function gagnantsCollectes(dataDir) {
  const config = lireJson(join(cheminsBanc(COMPTE).dir, "config.json"));
  const grille = lireYaml(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"));
  const criteres = lireCriteres(COMPTE);
  const cibleDe = (sn) => grille.cibles_par_sous_niche?.[sn] ?? null;
  const out = [];
  const A = chargerJeuClasse(dataDir, config);
  const textes = new Map();
  for (const compte of Object.keys(A.parCreateur)) for (const c of lireJson(join(dataDir, "pilote", `${compte}.json`)).contenus) textes.set(String(c.id), c.texte ?? "");
  for (const c of Object.values(statuerTous(A.parCreateur, criteres)).flat()) {
    if (A.classes.has(c.id) && STATUTS_GAGNANTS.has(c.statut)) out.push({ createur: c.createur, cible: cibleDe(c.sousNiche), texte: textes.get(c.id) ?? "" });
  }
  const dir = join(dataDir, "candidats-collecte");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const j = lireJson(join(dir, f));
    const bruts = new Map(j.bruts.map((b) => [String(b.id), b]));
    const cs = j.contenus.map((c) => ({ id: String(c.id), createur: j.compte, dateMs: Date.parse(bruts.get(String(c.id))?.createTimeISO ?? ""), jours: c.jours, isPinned: Boolean(bruts.get(String(c.id))?.isPinned), vues: c.metriques.vues, enregistrements: c.metriques.enregistrements, partages: c.metriques.partages, texte: c.texte ?? "" }));
    for (const c of Object.values(statuerTous({ [j.compte]: cs }, criteres)).flat()) if (STATUTS_GAGNANTS.has(c.statut)) out.push({ createur: j.compte, cible: cibleDe(j.sousNiche), texte: c.texte });
  }
  return out;
}

function liste() {
  return fusionnerListes(lireYaml(FICHIERS.manuelle), lireYaml(FICHIERS.extraite));
}

function ecrireListeMd(l) {
  const L = ["---", "role: Liste des mots-clés candidats du banc d'essai, par langue et par cible (régénérée par moteur/outils/banc-motscles.mjs liste).", "---", "", "# Banc d'essai des mots-clés — liste de départ", ""];
  const exclus = lireYaml(FICHIERS.manuelle).exclus ?? [];
  L.push(`${l.length} candidats. Origines : plan (§6.5), douleur (formulation de douleur du §6.5), carrousels (comptes de carrousels français), hashtag-gagnants et legende-gagnants (tirés des gagnants déjà collectés, gratuits). Une requête marquée # se cherche comme hashtag.`, "");
  for (const [langue, ms] of Map.groupBy(l, (m) => m.langue)) {
    L.push(`## ${langue}`, "");
    for (const [cible, mc] of Map.groupBy(ms, (m) => m.cible)) {
      L.push(`**${cible}** (${mc.length}) : ${mc.map((m) => `${m.type === "hashtag" ? "#" : ""}${m.requete} *(${m.origine})*`).join(" · ")}`, "");
    }
  }
  if (exclus.length) {
    L.push("## Retirés", "", "| Langue | Requête | Raison |", "|---|---|---|", ...exclus.map((e) => `| ${e.langue} | ${e.requete} | ${e.raison} |`), "");
  }
  mkdirSync(cheminsBanc(COMPTE).rapportsDir, { recursive: true });
  writeFileSync(FICHIERS.listeMd, L.join("\n"));
}

async function sonder({ lancer, plafond, resultats }) {
  const prix = lireJson(join(RACINE_STUDIO, "moteur", "config.json")).couts.apifyTiktok.clockworks;
  const plan = planSondage(liste(), { resultats, prix, plafond });
  console.log(`Sondage : ${plan.retenus.length} mots-clés × ${resultats} résultats à ${prix.parVideo} $ + ${prix.parRun} $ par run = ${plan.unite.toFixed(3)} $ l'unité.`);
  console.log(`Coût maximal : ${plan.cout.toFixed(2)} $, plafond ${plafond.toFixed(2)} $.`);
  for (const [cle, ms] of Map.groupBy(plan.retenus, (m) => `${m.langue} / ${m.cible}`)) console.log(`  ${cle} : ${ms.length}`);
  if (plan.coupes.length) console.log(`Coupés par le plafond (${plan.coupes.length}) : ${plan.coupes.map((m) => `${m.langue}:${m.requete}`).join(", ")}`);
  if (!lancer) { console.log("[dry-run] aucun run lancé. --lancer pour dépenser."); return null; }

  chargerEnv(join(RACINE_STUDIO, "moteur"));
  const { valides } = await clesValides(clesApify(process.env, lireCompte(COMPTE).apify.ordre_cles));
  if (!valides.length) throw new Error("aucune clé Apify valide");
  const g = creerGestionnaireCles(valides);
  const deja = lireJson(FICHIERS.resultats, []);
  const sondes = new Set(deja.map((r) => `${r.langue}|${r.motcle}`));
  const tous = [...deja];
  let depense = 0;
  let vus = lireVus();
  for (const m of plan.retenus) {
    if (sondes.has(`${m.langue}|${m.requete}`)) continue;
    // Le disjoncteur suit le coût réel : un run de plus ne part que s'il tient encore sous le plafond.
    if (depense + plan.unite > plafond) { console.log(`Plafond atteint (${depense.toFixed(2)} $) : arrêt avant « ${m.requete} ».`); break; }
    const entree = m.type === "hashtag"
      ? { hashtags: [m.requete], resultsPerPage: resultats }
      : { searchQueries: [m.requete], searchSection: "/video", resultsPerPage: resultats };
    const run = await lancerRun({
      token: g.courante().token, gestionnaire: g, actor: "clockworks~tiktok-scraper", entree, maxItems: resultats,
      plafondUsd: Math.max(0.5, plan.unite * 1.5), garder: (i) => Boolean(i.id && i.authorMeta), delaiMaxMs: 10 * 60_000,
    });
    const reel = await coutRun(g.cles.find((k) => k.nom === run.cle)?.token, run.runId);
    depense += reel ?? plan.unite;
    const maintenant = new Date();
    const contenus = run.items.map((i) => depuisTiktok(i, m.langue === "en" ? "US" : "FR", maintenant)).filter((c) => !c.publicite);
    tous.push(...contenus.map((c) => ({ ...c, langue: m.langue, cibleVisee: m.cible, motcle: m.requete, type: m.type })));
    ajouterReleves(contenus.map((c) => observationDepuisContenu(c, { le: maintenant.toISOString(), origine: `banc:${m.requete}` })));
    vus = enregistrerCollecte(vus, { contenus, le: maintenant.toISOString() });
    ecrireVus(vus);
    ecrireJson(FICHIERS.resultats, tous);
    console.log(`  ${m.langue}:${m.requete} : ${contenus.length} résultats, ${reel == null ? "coût illisible" : `${reel.toFixed(3)} $`} (cumul ${depense.toFixed(2)} $)`);
  }
  console.log(`Sondage fini : ${depense.toFixed(2)} $ ; ${tous.length} résultats → ${FICHIERS.resultats}`);
  return depense;
}

async function trier() {
  const resultats = lireJson(FICHIERS.resultats, []);
  if (!resultats.length) throw new Error(`aucun résultat de sondage (${FICHIERS.resultats}) : lancer d'abord sonder --lancer`);
  const compte = lireCompte(COMPTE);
  const veille = lireVeilleCompte(COMPTE);
  const tri = lireJson(FICHIERS.tri, {});
  const cibles = [...Object.keys(compte.cibles), AUCUNE];
  const schema = { type: "object", additionalProperties: false, required: ["resultats"], properties: { resultats: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "cible"], properties: { n: { type: "integer" }, cible: { type: "string", enum: cibles } } } } } };
  const exclusions = veille.pertinence.consigne.split(/\n/).filter((l) => l.trim().startsWith("- ")).join("\n");
  // Un lot ne mêle pas les langues : la consigne décrit les publics dans la langue du lot.
  const aTrier = [...new Map(resultats.filter((r) => !tri[r.id]).map((r) => [r.id, r])).values()].sort((a, b) => (a.langue ?? "").localeCompare(b.langue ?? ""));
  for (let i = 0; i < aTrier.length; i += 25) {
    const lot = aTrier.slice(i, i + 25).filter((r, _, l) => r.langue === l[0].langue);
    if (lot.length < Math.min(25, aTrier.length - i)) i -= 25 - lot.length; // le reste du lot repart avec sa langue
    const langue = lot[0].langue ?? "fr";
    const consigne = lot.map((r, n) => `${n}. [@${r.annonceur.replace(/^@/, "")}] ${Array.from((r.texte || "(sans légende)").replace(/\s+/g, " ")).slice(0, 300).join("")}`).join("\n");
    const { resultat } = await appelCli({ systeme: consigneTri({ cibles: compte.cibles, langue, exclusions, consignesCibles: veille.decouverte?.consignes_cibles }), consigne, modele: "claude-haiku-4-5", schema });
    for (const r of resultat.resultats) if (lot[r.n]) tri[lot[r.n].id] = { cible: r.cible };
    ecrireJson(FICHIERS.tri, tri);
  }
  console.log(`Tri : ${Object.keys(tri).length} résultats rangés par cible → ${FICHIERS.tri}`);
}

/** Créateurs déjà connus avant le banc : ceux de la grosse passe, des candidats et des bases collectées. */
function createursConnus(dataDir) {
  const out = new Set();
  for (const d of ["pilote", "candidats-collecte", "bases"]) {
    const dir = join(dataDir, d);
    if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) out.add(f.replace(/\.json$/, ""));
  }
  return out;
}

function ecrireRapport(dataDir) {
  const retenus = new Map(liste().map((m) => [`${m.langue}|${m.requete}`, m]));
  // Un mot-clé exclu après le sondage (exclus de mots-cles.yaml) sort du rapport et de la découverte.
  const resultats = lireJson(FICHIERS.resultats, []).filter((r) => retenus.has(`${r.langue}|${r.motcle}`));
  if (!resultats.length) throw new Error("aucun résultat de sondage : rien à rapporter");
  const tri = lireJson(FICHIERS.tri, {});
  const seuils = lireVeilleCompte(COMPTE).decouverte;
  if (!seuils) throw new Error("section decouverte absente de veille.yaml : seuils du statut des mots-clés inconnus");
  const connus = createursConnus(dataDir);
  const maintenant = Date.now();
  const pc = (x) => (x == null ? "—" : `${Math.round(x * 100)} %`);
  let mots = [];
  for (const [cle, rm] of Map.groupBy(resultats, (r) => `${r.langue}|${r.cibleVisee}|${r.motcle}`)) {
    const [langue, cible, requete] = cle.split("|");
    const st = statsMotCle(rm, tri, { maintenant, createursConnus: connus });
    const r = rattacher(st, cible, seuils, new Set([...retenus.values()].filter((m) => m.langue === langue).map((m) => m.cible)));
    mots.push({ langue, cible: r.cible, cibleVisee: cible, requete, type: retenus.get(`${langue}|${requete}`).type, st, part: r.part, statut: r.statut });
  }
  mots = appliquerSurveillanceSeule(mots, seuils.surveillance_seule);
  const L = ["---", "role: Rapport du banc d'essai des mots-clés (régénéré par moteur/outils/banc-motscles.mjs rapport).", "---", "", "# Banc d'essai des mots-clés — rapport", ""];
  const a = lireJson(FICHIERS.accord);
  if (a) L.push(`Tri par cible validé sur ${a.n} résultats jamais vus, jugés par Romain : accord ${pc(a.strict)} sur sa cible prioritaire, ${pc(a.souple)} sur l'une de ses cibles, ${pc(a.surs.strict)} sur les ${a.surs.n} lignes où il était sûr.`, "");
  L.push("Un mot-clé qui n'est pas actif dans sa cible visée est rattaché à la cible où tombent le plus de ses résultats, s'il y est actif (signalé « visé : … »).", "");
  L.push(`Statut (veille.yaml, decouverte) : **actif** si au moins ${pc(seuils.actif.part_cible_min)} des résultats sont dans la cible visée et au moins ${seuils.actif.nouveaux_createurs_min} créateurs jamais vus parmi eux ; **retiré** sous ${pc(seuils.part_surveille_min)} ; **surveillé** entre les deux. Cibles en surveillance seule : ${Object.entries(seuils.surveillance_seule).map(([c, { max }]) => `${c} (${max} mots-clés au plus)`).join(", ") || "aucune"}. L'âge des résultats est donné pour information.`, "");
  const cases = [...Map.groupBy(mots, (m) => `${m.langue} / ${m.cible}`)];
  const faibles = cases.filter(([, ms]) => ms.filter((m) => m.statut === "actif").length < 2).map(([c]) => c);
  L.push(`**Cases avec moins de 2 mots-clés actifs** : ${faibles.join(", ") || "aucune"}.`, "");
  for (const [c, ms] of cases) {
    L.push(`## ${c}`, "", "| Mot-clé | Résultats | Dans la cible | Créateurs jamais vus dans la cible | Pertinents (toutes cibles) | Moins de 30 j | Statut |", "|---|--:|--:|--:|--:|--:|---|");
    for (const m of ms.sort((x, y) => y.part - x.part)) L.push(`| ${m.type === "hashtag" ? "#" : ""}${m.requete}${m.cible !== m.cibleVisee ? ` (visé : ${m.cibleVisee})` : ""} | ${m.st.n} | ${pc(m.part)} | ${m.st.nouveauxParCible[m.cible] ?? 0} | ${pc(m.st.partPertinente)} | ${pc(m.st.partRecente)} | ${m.statut} |`);
    L.push("");
  }
  writeFileSync(FICHIERS.rapportMd, L.join("\n"));
  // Point de départ de la découverte quotidienne (moteur/sources/decouverte.mjs) : statut de chaque mot-clé sondé.
  const valides = {};
  for (const m of mots) ((valides[m.langue] ??= {})[m.cible] ??= []).push({ requete: m.requete, type: m.type, statut: m.statut, part_cible: Math.round(m.part * 100) / 100, ...(m.cible !== m.cibleVisee ? { cible_visee: m.cibleVisee } : {}) });
  writeFileSync(FICHIERS.valides, `# Statut des mots-clés à l'issue du banc d'essai, point de départ de la découverte quotidienne.\n# Généré par moteur/outils/banc-motscles.mjs rapport : ne pas modifier à la main (changer mots-cles.yaml ou les\n# seuils de veille.yaml, puis relancer rapport).\n${stringify(valides)}`);
  return mots;
}

export async function principal(args = process.argv.slice(2)) {
  const [commande] = args;
  const opt = (nom, defaut) => { const i = args.indexOf(nom); return i >= 0 && args[i + 1] ? args[i + 1] : defaut; };
  const dataDir = resolve(opt("--donnees", cheminsBanc(COMPTE).dataDir));
  if (commande === "extraire") {
    const extraits = candidatsDepuisGagnants(gagnantsCollectes(dataDir));
    writeFileSync(FICHIERS.extraite, `# Candidats tirés des gagnants déjà collectés (hashtags et expressions de légende portés par au moins 3 créateurs\n# gagnants d'une cible). Généré par moteur/outils/banc-motscles.mjs extraire : ne pas modifier à la main.\n${stringify({ fr: extraits })}`);
    for (const [c, ms] of Object.entries(extraits)) console.log(`${c} : ${ms.map((m) => `${m.type === "hashtag" ? "#" : ""}${m.requete} (${m.createurs})`).join(", ")}`);
  } else if (commande === "liste") {
    const l = liste();
    ecrireListeMd(l);
    console.log(`${l.length} candidats → ${FICHIERS.listeMd}`);
  } else if (commande === "sonder") {
    await sonder({ lancer: args.includes("--lancer"), plafond: Number(opt("--plafond", "6")), resultats: Number(opt("--resultats", "20")) });
  } else if (commande === "trier") {
    await trier();
  } else if (commande === "echantillon") {
    const sortie = join(DOSSIER, opt("--sortie", "echantillon.json"));
    const dejaVus = new Set(readdirSync(DOSSIER).filter((f) => /^echantillon.*\.json$/.test(f) && join(DOSSIER, f) !== sortie).flatMap((f) => lireJson(join(DOSSIER, f)).map((e) => e.id)));
    const resultats = lireJson(FICHIERS.resultats, []).filter((r) => !dejaVus.has(r.id));
    const ech = echantillonStratifie(resultats, lireJson(FICHIERS.tri, {}), Number(opt("--n", "60")), aleatoire(Number(opt("--graine", "2026"))));
    ecrireJson(sortie, ech.map((r) => ({ id: r.id, lien: r.lien, createur: r.annonceur, legende: r.texte, motcle: r.motcle })));
    const cibles = [...Object.keys(lireCompte(COMPTE).cibles), AUCUNE].join(",");
    console.log(`${ech.length} résultats (${dejaVus.size} déjà jugés exclus) → ${sortie}\ntableur : python outils/tableur-banc.py ecrire ${sortie} <xlsx> ${cibles}`);
  } else if (commande === "comparer") {
    const avis = lireJson(args[1]);
    const tri = Object.fromEntries(Object.entries(lireJson(FICHIERS.tri, {})).map(([id, t]) => [id, t.cible]));
    const a = accord(avis, tri);
    ecrireJson(FICHIERS.accord, a);
    console.log(JSON.stringify(a, null, 1));
  } else if (commande === "rapport") {
    const mots = ecrireRapport(dataDir);
    const n = (s) => mots.filter((m) => m.statut === s).length;
    console.log(`Rapport → ${FICHIERS.rapportMd}\n${n("actif")} actifs, ${n("surveille")} surveillés, ${n("retire")} retirés → ${FICHIERS.valides}`);
  } else {
    console.log("commandes : extraire, liste, sonder [--lancer], trier, echantillon, comparer <avis.json>, rapport");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal();
