// moteur/sources/comptes-suivis.mjs
// Promotion automatique des comptes (PLAN-2026-12 §6.6, tâche 2.7) et passage des comptes suivis.
//   inconnu → candidat   : un premier gagnant pertinent (découverte ou compte suivi) ;
//   candidat → proposé   : au moins `gagnants_min` gagnants distincts publiés depuis `fenetre_jours`, au moins
//                          `part_domaine_min` de ses derniers contenus dans une cible (tri claude -p de sa base), et un
//                          contenu depuis moins de `sans_contenu_jours` ;
//   proposé → candidat   : une de ces conditions ne tient plus et Romain n'a pas répondu ;
//   proposé → suivi      : Romain l'ajoute à tiktok.comptes de veille.yaml (ou à tiktok.comptes_refuses) ;
//   suivi → en veille    : aucun contenu depuis `sans_contenu_jours`, part dans le domaine sous le seuil, ou aucun
//                          gagnant publié depuis `sans_gagnant_jours` ; au-delà de `max_par_case` suivis par case
//                          langue × cible, le moins rentable passe en veille.
// L'âge d'un gagnant est celui de sa publication, jamais celui de sa découverte : la première base d'un créateur ramène
// d'un coup des vidéos de plusieurs années.
// Fréquence : `jours` de veille.yaml (mardi et vendredi) ; un compte sans nouveau gagnant sur `passages_lents`
// passages ne passe plus que les `jours_lents`, et revient dès qu'il en produit un.
// État dans donnees/brut/tiktok/comptes.json ; la liste des proposés, générée, dans
// comptes/<compte>/banc/rapports/comptes-proposes.md. Décisions pures ; executerComptesSuivis seule appelle Apify
// et claude -p, et seulement hors dry-run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BRUT_TIKTOK, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { depenseDuJour, noterDepense } from "../lib/depenses.mjs";
import { ajouterReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { INCERTAINE, trierParCible } from "../lib/tri-cibles.mjs";
import { estExclu, horsCollecte, lireVeilleCompte } from "../lib/veille-compte.mjs";
import { ecrireVus, enregistrerCollecte, lireVus, nombreACollecter, surveiller } from "../lib/vus.mjs";
import { FICHIER_ETAT, lireEtat } from "./decouverte.mjs";
import { lireCriteres, plancherDe } from "./gagnants.mjs";
import { DOSSIER_BASES, accueillirGagnants, completerFile, lireBase, partDomaineBase, prixMatiere, resumeGagnant, runClockworks, traiterCreateur } from "./gagnants-trouves.mjs";
import { estimer, gestionnaire, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_COMPTES = join(BRUT_TIKTOK, "comptes.json");
const JOUR = 86_400_000;

// ---------------------------------------------------------------------------------------------
// Décisions (pures)
// ---------------------------------------------------------------------------------------------

const plusFrequente = (valeurs) => [...Map.groupBy(valeurs, (v) => v)].sort((a, b) => b[1].length - a[1].length)[0]?.[0] ?? null;

/**
 * État après de nouveaux gagnants ({ id, createur, langue, cible, statut, le, lien }) : un créateur inconnu devient
 * candidat ; un gagnant déjà noté ne compte qu'une fois. Langue et cible du compte : les plus fréquentes de ses
 * gagnants. Pur.
 */
export function enregistrerGagnants(etat, gagnants) {
  const comptes = structuredClone(etat?.comptes ?? {});
  for (const g of gagnants) {
    if (g.cible === INCERTAINE) continue; // il comptera si le second tri lui donne une cible
    const c = (comptes[g.createur] ??= { statut: "candidat", gagnants: [] });
    if (c.gagnants.some((x) => x.id === g.id)) continue;
    c.gagnants.push({ id: g.id, le: g.le, ...(g.publie_le ? { publie_le: g.publie_le } : {}), statut: g.statut, cible: g.cible, lien: g.lien ?? null });
    c.langue ??= g.langue;
    c.cible = plusFrequente(c.gagnants.map((x) => x.cible).filter(Boolean)) ?? c.cible ?? null;
  }
  return { ...(etat ?? {}), comptes };
}

/**
 * Date de publication d'un gagnant, en ms. Ceux notés avant que l'état ne la garde la portent dans leur id : ses 32
 * premiers bits sont une date TikTok (celle du dépôt, quelques heures avant la mise en ligne). Pur.
 */
export const publicationDe = (g) => (g.publie_le ? Date.parse(g.publie_le) : Number(BigInt(g.id) >> 32n) * 1000);

const gagnantsDepuis = (c, depuisMs) => c.gagnants.filter((g) => publicationDe(g) >= depuisMs);

/** Le compte n'a-t-il rien publié depuis `jours` jours ? Non tant que son dernier contenu est inconnu. Pur. */
const estMuet = (c, maintenant, jours) => Boolean(c.dernier_contenu) && maintenant - Date.parse(c.dernier_contenu) > jours * JOUR;

/** Le compte remplit-il les conditions pour être proposé au suivi ? Pur. */
const proposable = (c, maintenant, { proposition: p, mise_en_veille: v }) => gagnantsDepuis(c, maintenant - p.fenetre_jours * JOUR).length >= p.gagnants_min && (c.part_domaine ?? 0) >= p.part_domaine_min && !estMuet(c, maintenant, v.sans_contenu_jours);

/**
 * Statuts après les décisions de Romain et les règles de passage. `suivis`, `refuses` : listes de veille.yaml ;
 * `langueDefaut` : première langue du compte (un compte suivi ajouté à la main n'a pas d'autre indice). Pur.
 */
export function promouvoir(etat, { suivis, refuses, maintenant, reglages, langueDefaut }) {
  const comptes = structuredClone(etat?.comptes ?? {});
  const { mise_en_veille: v } = reglages;
  for (const nom of suivis) comptes[nom] ??= { statut: "suivi", gagnants: [], langue: langueDefaut, cible: null };
  for (const [nom, c] of Object.entries(comptes)) {
    c.langue ??= langueDefaut;
    if (refuses.includes(nom)) { c.statut = "refuse"; continue; }
    if (suivis.includes(nom)) {
      if (c.statut !== "suivi" && c.statut !== "en_veille") { c.statut = "suivi"; c.suivi_depuis = new Date(maintenant).toISOString(); }
      c.suivi_depuis ??= new Date(maintenant).toISOString();
      const sansContenu = estMuet(c, maintenant, v.sans_contenu_jours);
      const horsDomaine = c.part_domaine != null && c.part_domaine < v.part_domaine_min;
      const suiviAssezLongtemps = maintenant - Date.parse(c.suivi_depuis) >= v.sans_gagnant_jours * JOUR;
      const sansGagnant = suiviAssezLongtemps && !gagnantsDepuis(c, maintenant - v.sans_gagnant_jours * JOUR).length;
      c.statut = sansContenu || horsDomaine || sansGagnant ? "en_veille" : "suivi";
      c.raison_veille = c.statut === "en_veille" ? (sansContenu ? "aucun contenu récent" : horsDomaine ? "hors du domaine" : "aucun gagnant récent") : undefined;
      continue;
    }
    if (c.statut === "suivi" || c.statut === "en_veille") c.statut = "candidat"; // retiré de la liste par Romain
    const convient = proposable(c, maintenant, reglages);
    if (c.statut === "candidat" && convient) {
      c.statut = "propose";
      c.propose_le = new Date(maintenant).toISOString();
    } else if (c.statut === "propose" && !convient) c.statut = "candidat";
  }
  return { ...(etat ?? {}), comptes };
}

/** Au-delà de `max` suivis par case langue × cible, les moins rentables (moins de gagnants publiés en 90 j) passent en veille. Pur. */
export function plafonnerParCase(etat, max, maintenant) {
  const comptes = structuredClone(etat.comptes);
  const suivis = Object.entries(comptes).filter(([, c]) => c.statut === "suivi");
  for (const [, liste] of Map.groupBy(suivis, ([, c]) => `${c.langue}|${c.cible}`)) {
    const tries = liste.sort((a, b) => gagnantsDepuis(b[1], maintenant - 90 * JOUR).length - gagnantsDepuis(a[1], maintenant - 90 * JOUR).length);
    for (const [, c] of tries.slice(max)) { c.statut = "en_veille"; c.raison_veille = `plus de ${max} suivis dans la case`; }
  }
  return { ...etat, comptes };
}

/** Le compte est-il lent ? Aucun nouveau gagnant sur ses `n` derniers passages. Pur. */
export const estLent = (c, n) => (c.passages ?? []).length >= n && c.passages.slice(-n).every((p) => !p.nouveauxGagnants);

/** Comptes suivis dus ce jour (jour de la semaine de `maintenant`), pas encore passés aujourd'hui. Pur. */
export function comptesDus(etat, maintenant, reglages) {
  const d = new Date(maintenant);
  const jour = d.getDay();
  const aujourdhui = d.toISOString().slice(0, 10);
  return Object.entries(etat.comptes)
    .filter(([, c]) => c.statut === "suivi")
    .filter(([, c]) => (estLent(c, reglages.passages_lents) ? reglages.jours_lents : reglages.jours).includes(jour))
    .filter(([, c]) => c.passages?.at(-1)?.le?.slice(0, 10) !== aujourdhui)
    .map(([nom]) => nom);
}

/** Liste des proposés en Markdown (générée), avec les gagnants et la façon de répondre. Pur. */
export function listeProposes(etat, compte) {
  const proposes = Object.entries(etat.comptes).filter(([, c]) => c.statut === "propose");
  const L = ["---", "role: Comptes TikTok proposés au suivi (régénéré par moteur/sources/comptes-suivis.mjs ; ne pas modifier à la main).", "---", "", "# Comptes proposés", "",
    `Pour suivre un compte, ajoute-le à \`tiktok.comptes\` de \`comptes/${compte}/veille.yaml\` ; pour le refuser, à \`tiktok.comptes_refuses\`. Sans réponse, il n'est pas suivi, et reste proposé tant qu'il publie et que ses gagnants sont assez récents.`, ""];
  if (!proposes.length) L.push("Aucun compte proposé pour l'instant.");
  for (const [nom, c] of proposes.sort((a, b) => b[1].gagnants.length - a[1].gagnants.length)) {
    L.push(`## @${nom} — ${c.langue} / ${c.cible ?? "?"}`, "", `${c.gagnants.length} gagnants, ${c.part_domaine != null ? Math.round(c.part_domaine * 100) : "?"} % de ses derniers contenus dans le domaine, dernier contenu le ${c.dernier_contenu?.slice(0, 10) ?? "?"}, proposé le ${c.propose_le?.slice(0, 10)}.`, "");
    for (const g of [...c.gagnants].sort((a, b) => publicationDe(b) - publicationDe(a))) L.push(`- publié le ${new Date(publicationDe(g)).toISOString().slice(0, 10)} · ${g.statut} · ${g.cible ?? "?"} · ${g.lien ?? g.id}`);
    L.push("");
  }
  return L.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Lecture, écriture, appels (impur)
// ---------------------------------------------------------------------------------------------

const lireJson = (f, defaut) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : defaut);
const ecrireJson = (f, x) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(x, null, 1)); };
export const lireComptes = () => lireJson(FICHIER_COMPTES, { comptes: {} });

/** État des comptes après les décisions de Romain et les règles, sans rien collecter. */
export function etatComptes(compte, maintenant = new Date(), etat = lireComptes()) {
  const veille = lireVeilleCompte(compte);
  const reglages = veille.quotidien?.comptes_suivis;
  if (!reglages) throw new Error("section quotidien.comptes_suivis absente de veille.yaml");
  const promu = promouvoir(etat, { suivis: veille.tiktok.comptes, refuses: [...veille.tiktok.comptes_refuses, ...Object.keys(etat?.comptes ?? {}).concat(veille.tiktok.comptes).filter((c) => estExclu(horsCollecte(veille), c))], maintenant: maintenant.getTime(), reglages, langueDefaut: lireCompte(compte).marque.langues[0] });
  return { etat: plafonnerParCase(promu, reglages.max_par_case, maintenant.getTime()), reglages, veille };
}

/**
 * Plan d'un passage : comptes dus et coût maximal (30 contenus à la première collecte, 10 ensuite), sous ce qui reste
 * du plafond aujourd'hui. `seulement` : comptes à passer même s'ils ne sont pas dus (passage réduit).
 */
export function planComptes({ compte, maintenant = new Date(), seulement = null }) {
  const { etat, reglages, veille } = etatComptes(compte, maintenant);
  const vus = lireVus();
  const prix = prixClockworks();
  const plafond = Math.max(0, reglages.plafond_passage_usd - depenseDuJour("comptes_suivis", maintenant).total);
  const dus = (seulement ?? comptesDus(etat, maintenant.getTime(), reglages)).filter((nom) => !estExclu(horsCollecte(veille), nom)).map((nom) => ({ nom, nombre: nombreACollecter(nom, vus, { premiere: 30, suivantes: reglages.contenus }) }));
  const gardes = [];
  let cout = 0;
  for (const d of dus) {
    const c = estimer(d.nombre, 1, prix);
    if (cout + c + reglages.fiches_usd > plafond + 1e-9) break;
    gardes.push({ ...d, cout: c });
    cout += c;
  }
  const fichesUsd = gardes.length ? Math.min(reglages.fiches_usd, plafond - cout) : 0;
  return { etat, reglages, dus: gardes, reportes: dus.slice(gardes.length).map((d) => d.nom), cout, fichesUsd, coutMax: cout + fichesUsd };
}

/**
 * Enregistre les gagnants de la découverte, calcule la part dans le domaine des candidats qui en ont besoin (tri de
 * leur base, claude -p, 0 $), applique les règles et écrit l'état et la liste des proposés. Gratuit.
 */
export async function promouvoirComptes({ compte = "kairn", gagnants = [], maintenant = new Date(), log = console.log } = {}) {
  const avant = enregistrerGagnants(lireComptes(), gagnants);
  const { reglages, veille } = etatComptes(compte, maintenant, avant);
  const cpt = lireCompte(compte);
  const criteres = lireCriteres(compte);
  for (const [nom, c] of Object.entries(avant.comptes)) {
    const dernier = lireBase(nom)?.contenus[0]?.debut; // base triée du plus récent au plus ancien
    if (dernier && dernier > (c.dernier_contenu ?? "")) c.dernier_contenu = dernier;
    const assez = gagnantsDepuis(c, maintenant.getTime() - reglages.proposition.fenetre_jours * JOUR).length >= reglages.proposition.gagnants_min;
    const base = lireBase(nom);
    if (c.statut !== "candidat" || !assez || !base || c.part_domaine_le === base.le) continue;
    // La base a été triée à sa collecte ; seuls des contenus d'avant ce tri peuvent encore manquer de cible.
    const aTrier = base.contenus.slice(0, 30).filter((x) => !x.cible).map((x) => ({ ...x, transcription: null }));
    if (aTrier.length) {
      const tri = await trierParCible({ contenus: aTrier, compte: cpt, veille, secondAvis: (l) => plancherDe(l, criteres), origine: `promotion:${nom}` });
      for (const x of base.contenus) if (tri[x.id]) Object.assign(x, { cible: tri[x.id].cible, public: tri[x.id].langue });
      ecrireJson(join(DOSSIER_BASES, `${nom}.json`), base);
    }
    c.part_domaine = partDomaineBase(base);
    c.part_domaine_le = base.le;
  }
  const { etat } = etatComptes(compte, maintenant, avant);
  ecrireJson(FICHIER_COMPTES, etat);
  writeFileSync(join(cheminsBanc(compte).rapportsDir, "comptes-proposes.md"), listeProposes(etat, compte));
  const n = (s) => Object.values(etat.comptes).filter((c) => c.statut === s).length;
  log(`Comptes : ${n("suivi")} suivis, ${n("propose")} proposés, ${n("candidat")} candidats, ${n("en_veille")} en veille.`);
  return etat;
}

/** Appels extérieurs du passage, remplaçables en test. */
const servicesReels = { run: runClockworks, gestionnaire, traiterCreateur, accueillir: accueillirGagnants, completer: completerFile };

/**
 * Passage des comptes suivis dus. `dryRun` (défaut) : plan et coût. Sinon : collecte des derniers contenus de chaque
 * compte, tri et jugement de tous (sources/gagnants-trouves.mjs, traiterCreateur), puis matière des fiches. Un contenu
 * en train de percer est re-relevé à J+2 et J+7 par la découverte. Rend { cout, nouveauxGagnants, erreurs }.
 */
export async function executerComptesSuivis({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log, seulement = null, services = servicesReels } = {}) {
  const p = planComptes({ compte, maintenant, seulement });
  log(`Comptes suivis : ${p.dus.length} dus (${p.reportes.length} reportés), coût maximal ${p.coutMax.toFixed(3)} $ dont ${p.fichesUsd.toFixed(2)} $ pour la matière des fiches (plafond ${p.reglages.plafond_passage_usd} $).`);
  for (const d of p.dus) log(`  @${d.nom} : ${d.nombre} contenus, ${d.cout.toFixed(3)} $`);
  if (dryRun || !p.dus.length) return { cout: 0, nouveauxGagnants: [], erreurs: [], plan: p };

  const veille = lireVeilleCompte(compte);
  const cpt = lireCompte(compte);
  const criteres = lireCriteres(compte);
  const g = await services.gestionnaire(compte);
  const le = maintenant.toISOString();
  let etat = p.etat;
  let vus = lireVus();
  let cout = 0;
  const payer = (quoi, detail, montant) => { cout += montant; noterDepense({ le, poste: "comptes_suivis", quoi, detail, cout: montant }); };
  const nouveauxGagnants = [];
  const erreurs = [];
  const echec = (quoi, e) => { erreurs.push(`${quoi} : ${String(e.message).slice(0, 160)}`); log(`  ${erreurs.at(-1)}`); };
  for (const d of p.dus) {
    try {
      const langue = etat.comptes[d.nom].langue;
      const run = await services.run(g, { profiles: [d.nom], resultsPerPage: d.nombre, profileSorting: "latest" }, d.nombre, d.cout);
      payer("profil", d.nom, run.cout);
      const r = await services.traiterCreateur({ createur: d.nom, langue, items: run.items, le, maintenant, compte: cpt, veille, criteres, decouvertPar: "compte-suivi", partMin: p.reglages.mise_en_veille.part_domaine_min });
      ajouterReleves(r.contenus.map((x) => observationDepuisContenu(x, { le, origine: `suivi:${d.nom}` })));
      vus = enregistrerCollecte(vus, { contenus: r.contenus, comptesCollectes: [d.nom], le });
      if (r.percees.length) {
        const etatDecouverte = lireEtat();
        etatDecouverte.percees = { ...etatDecouverte.percees, ...Object.fromEntries(r.percees.map((x) => [x.id, { langue: x.public ?? langue, public: x.public ?? langue, cible: x.cible, motcle: null, decouvert_par: "compte-suivi" }])) };
        ecrireJson(FICHIER_ETAT, etatDecouverte);
        vus = surveiller(vus, r.percees.map((x) => x.id));
      }
      ecrireVus(vus);
      const nouveaux = await services.accueillir(r.gagnants);
      nouveauxGagnants.push(...nouveaux.map(resumeGagnant));
      etat = enregistrerGagnants(etat, r.gagnants.map(resumeGagnant));
      const apres = etat.comptes[d.nom];
      apres.dernier_contenu = r.base.contenus[0]?.debut ?? apres.dernier_contenu;
      apres.part_domaine = r.partDomaine ?? apres.part_domaine;
      apres.passages = [...(apres.passages ?? []), { le, nouveauxGagnants: nouveaux.length, cout: run.cout }].slice(-12);
      ecrireJson(FICHIER_COMPTES, etat);
      log(`  @${d.nom} : ${r.contenus.length} contenus, ${r.gagnants.length} gagnants dont ${nouveaux.length} nouveaux, ${r.percees.length} en train de percer`);
    } catch (e) { echec(`@${d.nom}`, e); }
  }
  try {
    const f = await services.completer({ compte, gestionnaire: g, plafond: p.fichesUsd, nombre: veille.quotidien.commentaires_par_fiche, prix: prixMatiere(veille.quotidien.commentaires.ordre) });
    payer("fiche", `${f.completes} gagnants`, f.cout);
    if (f.completes || f.enAttente) log(`  matière des fiches : ${f.completes} gagnants complétés, ${f.enAttente} attendent le passage suivant`);
  } catch (e) { echec("matière des fiches", e); }
  log(`Comptes suivis : ${cout.toFixed(3)} $ dépensés, ${nouveauxGagnants.length} nouveaux gagnants.`);
  return { cout, nouveauxGagnants, erreurs, plan: p };
}
