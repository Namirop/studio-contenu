// moteur/sources/comptes-suivis.mjs
// Promotion automatique des comptes (PLAN-2026-12 §6.6, tâche 2.7) et passage des comptes suivis.
//   inconnu → candidat   : un premier gagnant pertinent (découverte ou compte suivi) ;
//   candidat → proposé   : au moins `gagnants_min` gagnants distincts en `fenetre_jours`, et au moins
//                          `part_domaine_min` de ses derniers contenus dans une cible (tri claude -p de sa base) ;
//   proposé → suivi      : Romain l'ajoute à tiktok.comptes de veille.yaml (ou à tiktok.comptes_refuses) ;
//   suivi → en veille    : aucun contenu depuis `sans_contenu_jours`, part dans le domaine sous le seuil, ou aucun
//                          gagnant depuis `sans_gagnant_jours` ; au-delà de `max_par_case` suivis par case langue ×
//                          cible, le moins rentable passe en veille.
// Fréquence : `jours` de veille.yaml (mardi et vendredi) ; un compte sans nouveau gagnant sur `passages_lents`
// passages ne passe plus que les `jours_lents`, et revient dès qu'il en produit un.
// État dans donnees/brut/tiktok/comptes.json ; la liste des proposés, générée, dans
// comptes/<compte>/banc/rapports/comptes-proposes.md. Décisions pures ; executerComptesSuivis seule appelle Apify
// et claude -p, et seulement hors dry-run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BRUT_TIKTOK, cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { ajouterReleves, observationDepuisContenu } from "../lib/releves-contenus.mjs";
import { depuisTiktok } from "../lib/sources/tiktok.mjs";
import { AUCUNE, trierParCible } from "../lib/tri-cibles.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { ecrireVus, enregistrerCollecte, lireVus, nombreACollecter, surveiller } from "../lib/vus.mjs";
import { DOSSIER_BASES, FICHIER_ETAT, PAYS, estGagnant, lireBase, lireEtat, versCriteres } from "./decouverte.mjs";
import { STATUTS, lireCriteres, statutsCreateur } from "./gagnants.mjs";
import { accueillirGagnants, jugementDe, resumeGagnant, runClockworks } from "./gagnants-trouves.mjs";
import { estimer, gestionnaire, prixClockworks } from "./nos-posts.mjs";

export const FICHIER_COMPTES = join(BRUT_TIKTOK, "comptes.json");
const JOUR = 86_400_000;
const BASE_MAX = 60; // contenus gardés par créateur dans sa base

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
    const c = (comptes[g.createur] ??= { statut: "candidat", gagnants: [] });
    if (c.gagnants.some((x) => x.id === g.id)) continue;
    c.gagnants.push({ id: g.id, le: g.le, statut: g.statut, cible: g.cible, lien: g.lien ?? null });
    c.langue ??= g.langue;
    c.cible = plusFrequente(c.gagnants.map((x) => x.cible).filter(Boolean)) ?? c.cible ?? null;
  }
  return { ...(etat ?? {}), comptes };
}

/** Part des contenus rangés dans une cible (pas « aucune ») par le tri. Pur. */
export const partDomaine = (contenus, tri) => {
  const tries = contenus.filter((c) => tri[c.id]);
  return tries.length ? tries.filter((c) => tri[c.id] !== AUCUNE).length / tries.length : null;
};

const gagnantsDepuis = (c, depuisMs) => c.gagnants.filter((g) => Date.parse(g.le) >= depuisMs);

/**
 * Statuts après les décisions de Romain et les règles de passage. `suivis`, `refuses` : listes de veille.yaml ;
 * `langueDefaut` : première langue du compte (un compte suivi ajouté à la main n'a pas d'autre indice). Pur.
 */
export function promouvoir(etat, { suivis, refuses, maintenant, reglages, langueDefaut }) {
  const comptes = structuredClone(etat?.comptes ?? {});
  const { proposition: p, mise_en_veille: v } = reglages;
  for (const nom of suivis) comptes[nom] ??= { statut: "suivi", gagnants: [], langue: langueDefaut, cible: null };
  for (const [nom, c] of Object.entries(comptes)) {
    c.langue ??= langueDefaut;
    if (refuses.includes(nom)) { c.statut = "refuse"; continue; }
    if (suivis.includes(nom)) {
      if (c.statut !== "suivi" && c.statut !== "en_veille") { c.statut = "suivi"; c.suivi_depuis = new Date(maintenant).toISOString(); }
      c.suivi_depuis ??= new Date(maintenant).toISOString();
      const sansContenu = c.dernier_contenu && maintenant - Date.parse(c.dernier_contenu) > v.sans_contenu_jours * JOUR;
      const horsDomaine = c.part_domaine != null && c.part_domaine < v.part_domaine_min;
      const suiviAssezLongtemps = maintenant - Date.parse(c.suivi_depuis) >= v.sans_gagnant_jours * JOUR;
      const sansGagnant = suiviAssezLongtemps && !gagnantsDepuis(c, maintenant - v.sans_gagnant_jours * JOUR).length;
      c.statut = sansContenu || horsDomaine || sansGagnant ? "en_veille" : "suivi";
      c.raison_veille = c.statut === "en_veille" ? (sansContenu ? "aucun contenu récent" : horsDomaine ? "hors du domaine" : "aucun gagnant récent") : undefined;
      continue;
    }
    if (c.statut === "suivi" || c.statut === "en_veille") c.statut = "candidat"; // retiré de la liste par Romain
    if (c.statut === "candidat" && gagnantsDepuis(c, maintenant - p.fenetre_jours * JOUR).length >= p.gagnants_min && (c.part_domaine ?? 0) >= p.part_domaine_min) {
      c.statut = "propose";
      c.propose_le = new Date(maintenant).toISOString();
    }
  }
  return { ...(etat ?? {}), comptes };
}

/** Au-delà de `max` suivis par case langue × cible, les moins rentables (moins de gagnants en 90 j) passent en veille. Pur. */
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

/**
 * Base d'un créateur après une collecte : contenus fusionnés par id (la dernière mesure gagne, la cible déjà triée
 * reste), les plus récents. Pur.
 */
export function fusionnerBase(base, contenus, { createur, langue, le }) {
  const parId = new Map((base?.contenus ?? []).map((c) => [c.id, c]));
  for (const c of contenus) parId.set(c.id, { ...c, ...(c.cible ?? parId.get(c.id)?.cible ? { cible: c.cible ?? parId.get(c.id).cible } : {}) });
  return { createur, langue, le, contenus: [...parId.values()].sort((a, b) => (b.debut ?? "").localeCompare(a.debut ?? "")).slice(0, BASE_MAX) };
}

/** Liste des proposés en Markdown (générée), avec les gagnants et la façon de répondre. Pur. */
export function listeProposes(etat, compte) {
  const proposes = Object.entries(etat.comptes).filter(([, c]) => c.statut === "propose");
  const L = ["---", "role: Comptes TikTok proposés au suivi (régénéré par moteur/sources/comptes-suivis.mjs ; ne pas modifier à la main).", "---", "", "# Comptes proposés", "",
    `Pour suivre un compte, ajoute-le à \`tiktok.comptes\` de \`comptes/${compte}/veille.yaml\` ; pour le refuser, à \`tiktok.comptes_refuses\`. Sans réponse, il reste proposé, n'est pas suivi et n'est pas reproposé.`, ""];
  if (!proposes.length) L.push("Aucun compte proposé pour l'instant.");
  for (const [nom, c] of proposes.sort((a, b) => b[1].gagnants.length - a[1].gagnants.length)) {
    L.push(`## @${nom} — ${c.langue} / ${c.cible ?? "?"}`, "", `${c.gagnants.length} gagnants, ${c.part_domaine != null ? Math.round(c.part_domaine * 100) : "?"} % de ses derniers contenus dans le domaine, proposé le ${c.propose_le?.slice(0, 10)}.`, "");
    for (const g of c.gagnants) L.push(`- ${g.le.slice(0, 10)} · ${g.statut} · ${g.cible ?? "?"} · ${g.lien ?? g.id}`);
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
  const promu = promouvoir(etat, { suivis: veille.tiktok.comptes, refuses: veille.tiktok.comptes_refuses, maintenant: maintenant.getTime(), reglages, langueDefaut: lireCompte(compte).marque.langues[0] });
  return { etat: plafonnerParCase(promu, reglages.max_par_case, maintenant.getTime()), reglages, veille };
}

/** Plan d'un passage : comptes dus et coût maximal (30 contenus à la première collecte, 10 ensuite). */
export function planComptes({ compte, maintenant = new Date() }) {
  const { etat, reglages } = etatComptes(compte, maintenant);
  const vus = lireVus();
  const prix = prixClockworks();
  const dus = comptesDus(etat, maintenant.getTime(), reglages).map((nom) => ({ nom, nombre: nombreACollecter(nom, vus, { premiere: 30, suivantes: reglages.contenus }) }));
  const gardes = [];
  let cout = 0;
  for (const d of dus) {
    const c = estimer(d.nombre, 1, prix);
    if (cout + c > reglages.plafond_passage_usd + 1e-9) break;
    gardes.push({ ...d, cout: c });
    cout += c;
  }
  return { etat, reglages, dus: gardes, reportes: dus.slice(gardes.length).map((d) => d.nom), cout };
}

/**
 * Enregistre les gagnants de la découverte, calcule la part dans le domaine des candidats qui en ont besoin (tri de
 * leur base, claude -p, 0 $), applique les règles et écrit l'état et la liste des proposés. Gratuit.
 */
export async function promouvoirComptes({ compte = "kairn", gagnants = [], maintenant = new Date(), log = console.log } = {}) {
  const avant = enregistrerGagnants(lireComptes(), gagnants);
  const { reglages, veille } = etatComptes(compte, maintenant, avant);
  const cpt = lireCompte(compte);
  for (const [nom, c] of Object.entries(avant.comptes)) {
    const assez = gagnantsDepuis(c, maintenant.getTime() - reglages.proposition.fenetre_jours * JOUR).length >= reglages.proposition.gagnants_min;
    const base = lireBase(nom);
    if (c.statut !== "candidat" || !assez || !base || c.part_domaine_le === base.le) continue;
    const contenus = base.contenus.slice(0, 30).map((x) => ({ ...x, langue: c.langue }));
    c.part_domaine = partDomaine(contenus, await trierParCible({ contenus, compte: cpt, veille }));
    c.part_domaine_le = base.le;
  }
  const { etat } = etatComptes(compte, maintenant, avant);
  ecrireJson(FICHIER_COMPTES, etat);
  writeFileSync(join(cheminsBanc(compte).rapportsDir, "comptes-proposes.md"), listeProposes(etat, compte));
  const n = (s) => Object.values(etat.comptes).filter((c) => c.statut === s).length;
  log(`Comptes : ${n("suivi")} suivis, ${n("propose")} proposés, ${n("candidat")} candidats, ${n("en_veille")} en veille.`);
  return etat;
}

/** Part dans le domaine des `n` derniers contenus triés d'une base. Pur. */
export const partDomaineBase = (base, n = 30) => {
  const tries = base.contenus.filter((c) => c.cible).slice(0, n);
  return partDomaine(tries, Object.fromEntries(tries.map((c) => [c.id, c.cible])));
};

/** Appels extérieurs du passage, remplaçables en test. */
const servicesReels = { run: runClockworks, gestionnaire, trier: trierParCible, accueillir: accueillirGagnants };

/**
 * Passage des comptes suivis dus. `dryRun` (défaut) : plan et coût. Sinon : collecte des derniers contenus, base
 * du créateur mise à jour, tri des contenus sans cible, statuts v3, part dans le domaine. Tous les contenus relevés
 * sont jugés, pas seulement les nouveaux : un contenu vu trop jeune est rejugé au passage suivant, et un contenu en
 * train de percer est re-relevé à J+2 et J+7 par la découverte. Rend { cout, nouveauxGagnants, erreurs }.
 */
export async function executerComptesSuivis({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log, services = servicesReels } = {}) {
  const p = planComptes({ compte, maintenant });
  log(`Comptes suivis : ${p.dus.length} dus (${p.reportes.length} reportés), coût maximal ${p.cout.toFixed(3)} $ (plafond ${p.reglages.plafond_passage_usd} $).`);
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
  const nouveauxGagnants = [];
  const erreurs = [];
  for (const d of p.dus) {
    if (cout + d.cout > p.reglages.plafond_passage_usd + 1e-9) break;
    try {
      const c = etat.comptes[d.nom];
      const run = await services.run(g, { profiles: [d.nom], resultsPerPage: d.nombre, profileSorting: "latest" }, d.nombre, d.cout);
      cout += run.cout;
      const avant = lireBase(d.nom);
      const cibles = new Map((avant?.contenus ?? []).filter((x) => x.cible).map((x) => [x.id, x.cible]));
      const contenus = run.items.map((i) => ({ ...depuisTiktok(i, PAYS[c.langue], maintenant), isPinned: Boolean(i.isPinned), langue: c.langue }));
      ajouterReleves(contenus.map((x) => observationDepuisContenu(x, { le, origine: `suivi:${d.nom}` })));
      const aTrier = contenus.filter((x) => !cibles.has(x.id));
      const tri = aTrier.length ? await services.trier({ contenus: aTrier, compte: cpt, veille }) : {};
      for (const x of contenus) { const cible = cibles.get(x.id) ?? tri[x.id]; if (cible) x.cible = cible; }
      const base = fusionnerBase(avant, contenus, { createur: d.nom, langue: c.langue, le });
      ecrireJson(join(DOSSIER_BASES, `${d.nom}.json`), base);
      vus = enregistrerCollecte(vus, { contenus, comptesCollectes: [d.nom], le });

      const releves = new Set(contenus.map((x) => x.id));
      const juges = statutsCreateur(base.contenus.map(versCriteres), { langue: c.langue, criteres }).filter((s) => releves.has(s.id) && s.cible && s.cible !== AUCUNE);
      const parId = new Map(contenus.map((x) => [x.id, x]));
      const gagnants = juges.filter((s) => estGagnant(s.statut)).map((s) => ({ id: s.id, createur: d.nom, langue: c.langue, cible: s.cible, decouvert_par: "compte-suivi", le, jugement: jugementDe(s), contenu: parId.get(s.id) }));
      const percees = juges.filter((s) => s.statut === STATUTS.PERCEE).map((s) => parId.get(s.id));
      if (percees.length) {
        const etatDecouverte = lireEtat();
        etatDecouverte.percees = { ...etatDecouverte.percees, ...Object.fromEntries(percees.map((x) => [x.id, { langue: c.langue, cible: x.cible, motcle: null, decouvert_par: "compte-suivi" }])) };
        ecrireJson(FICHIER_ETAT, etatDecouverte);
        vus = surveiller(vus, percees.map((x) => x.id));
      }
      ecrireVus(vus);

      const accueil = await services.accueillir({ gagnants, compte, gestionnaire: g, plafond: Math.max(0, p.reglages.plafond_passage_usd - cout) });
      cout += accueil.cout;
      nouveauxGagnants.push(...accueil.nouveaux.map(resumeGagnant));
      etat = enregistrerGagnants(etat, gagnants.map(resumeGagnant));
      const apres = etat.comptes[d.nom];
      apres.dernier_contenu = base.contenus[0]?.debut ?? apres.dernier_contenu;
      apres.part_domaine = partDomaineBase(base) ?? apres.part_domaine;
      apres.passages = [...(apres.passages ?? []), { le, nouveauxGagnants: accueil.nouveaux.length, cout: run.cout + accueil.cout }].slice(-12);
      ecrireJson(FICHIER_COMPTES, etat);
      log(`  @${d.nom} : ${contenus.length} contenus, ${gagnants.length} gagnants dont ${accueil.nouveaux.length} nouveaux, ${percees.length} en train de percer`);
    } catch (e) {
      erreurs.push(`@${d.nom} : ${String(e.message).slice(0, 160)}`);
      log(`  ${erreurs.at(-1)}`);
    }
  }
  log(`Comptes suivis : ${cout.toFixed(3)} $ dépensés, ${nouveauxGagnants.length} nouveaux gagnants.`);
  return { cout, nouveauxGagnants, erreurs, plan: p };
}
