// moteur/sources/quotidien.mjs
// Commande quotidienne de la veille (PLAN-2026-12 §6.6, tâche 2.8), lancée par `node veille.mjs quotidien`. Elle
// décide ce qui est dû ce jour et le lance, chaque poste sous son plafond :
//   - découverte par mots-clés : chaque jour (sources/decouverte.mjs) ;
//   - comptes suivis : leurs jours de passage, mardi et vendredi par défaut (sources/comptes-suivis.mjs) ;
//   - promotion des comptes : après les deux précédents, gratuite (liste des proposés régénérée) ;
//   - fiches : chaque nouveau gagnant devient une fiche de savoir/, gratuite (savoir/depuis-veille.mjs) ;
//   - pubs Meta : un lundi sur deux (veille.yaml quotidien.pubs_meta), par la veille complète `veille.mjs
//     --sources meta_ads`, sous le plafond du passage ;
//   - nos posts : chaque jour, les relevés dus par URL (sources/nos-posts.mjs) ;
//   - hebdo : au premier passage de la semaine, bilan et propositions de mots-clés (sources/hebdo.mjs).
// À la fin, le crédit Apify total est relu : sous `alerte_credit_usd`, ou si un poste a échoué, une alerte est posée
// sur le Bureau (lib/alerte.mjs).
// Les fréquences s'ajustent dans les postes : rotation des mots-clés selon leur rendement, comptes lents.
// `--dry-run` imprime le plan du jour et son coût sans rien dépenser. Hors dry-run, chaque poste lancé écrit une
// ligne dans donnees/journaux/passages.jsonl (coût, nouveaux gagnants, erreur éventuelle).

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { motifsAlerte, poserAlerte } from "../lib/alerte.mjs";
import { RACINE_STUDIO, dossierVeille } from "../lib/chemins.mjs";
import { appelCli } from "../lib/claude-cli.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { PROJET_DEFAUT } from "../lib/projet.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { ecrireFichesEnAttente, lireFile } from "../savoir/depuis-veille.mjs";
import { executerComptesSuivis, promouvoirComptes } from "./comptes-suivis.mjs";
import { executerDecouverte } from "./decouverte.mjs";
import { executerHebdo, hebdoDu } from "./hebdo.mjs";
import { credits, releverPostsDus } from "./nos-posts.mjs";

export const FICHIER_PASSAGES = join(RACINE_STUDIO, "donnees", "journaux", "passages.jsonl");
const JOUR = 86_400_000;

/**
 * Les pubs Meta sont-elles dues ? Le bon jour de la semaine, et aucun passage Meta réussi depuis
 * `intervalle_jours` − 1 jours. `passages` : lignes du journal. Pur.
 */
export function pubsMetaDues(maintenant, reglages, passages) {
  const d = new Date(maintenant);
  if (d.getDay() !== reglages.jour) return false;
  const dernier = passages.filter((p) => p.poste === "pubs_meta" && !p.erreur).map((p) => Date.parse(p.le)).sort((a, b) => a - b).at(-1);
  return dernier == null || maintenant - dernier >= (reglages.intervalle_jours - 1) * JOUR;
}

/** Ligne du journal d'un poste lancé. Pur. */
export const lignePassage = (le, poste, { cout = 0, nouveauxGagnants = [], erreur = null, details = null } = {}) => ({
  le, poste, cout: Math.round(cout * 1000) / 1000, nouveauxGagnants, ...(erreur ? { erreur } : {}), ...(details ? { details } : {}),
});

export function lirePassages(fichier = FICHIER_PASSAGES) {
  if (!existsSync(fichier)) return [];
  return readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

function journaliser(ligne, fichier = FICHIER_PASSAGES) {
  mkdirSync(join(fichier, ".."), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(ligne)}\n`);
}

/** Arguments de la veille complète lancée pour les pubs Meta : une seule source, sous le plafond du passage. Pur. */
export const argumentsPubsMeta = ({ compte, plafond, dryRun }) => ["--sources", "meta_ads", "--plafond", String(plafond), "--compte", compte, ...(dryRun ? ["--dry-run"] : [])];

/** Ce que les exécutions de la veille complète ont inscrit au journal des coûts (donnees/couts.json). */
function lignesCouts(compte) {
  const f = join(dossierVeille(compte, PROJET_DEFAUT), "donnees", "couts.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
}

/** Crédit total restant, somme des clés lisibles ; null si aucune ne l'est. Pur. */
export const creditTotal = (lus) => { const r = lus.filter((c) => c.reste != null); return r.length ? r.reduce((s, c) => s + c.reste, 0) : null; };

/**
 * Essai de la chaîne, gratuit : le dry-run du jour, puis un appel `claude -p` minimal. La tâche planifiée tourne sans
 * session ouverte : c'est là que la CLI pourrait perdre sa connexion (scripts/installer-tache.ps1 lance cet essai).
 */
export async function essayerQuotidien(options) {
  const r = await executerQuotidien({ ...options, dryRun: true });
  try {
    await appelCli({ systeme: "Tu réponds en un mot.", consigne: "Réponds : prêt", modele: "claude-haiku-4-5", delaiMs: 90_000 });
    console.log("claude -p : répond.");
  } catch (e) {
    r.erreurs.push(`claude -p : ${e.message}`);
    console.log(`claude -p : échec (${e.message})`);
  }
  return r;
}

/**
 * Passage du jour. Rend { cout, nouveauxGagnants, erreurs }. Une erreur d'un poste n'arrête pas les suivants ;
 * l'appelant en fait le code de retour.
 */
export async function executerQuotidien({ compte = "kairn", dryRun = true, maintenant = new Date(), log = console.log } = {}) {
  const veille = lireVeilleCompte(compte);
  if (!veille.quotidien) throw new Error("section quotidien absente de veille.yaml");
  const le = maintenant.toISOString();
  const passages = lirePassages();
  const metaDues = pubsMetaDues(maintenant.getTime(), veille.quotidien.pubs_meta, passages);
  const semaineDue = hebdoDu(maintenant, passages);
  log(`Quotidien ${compte} du ${le.slice(0, 10)}${dryRun ? " (dry-run : rien n'est dépensé)" : ""}`);
  const erreurs = [];
  let cout = 0;
  let coutMax = 0;
  const nouveauxGagnants = [];

  // `postes` ne s'exécutent jamais en silence : une erreur partielle (r.erreurs) compte comme une erreur du poste.
  const poste = async (nom, fn) => {
    log(`\n— ${nom}`);
    try {
      const r = (await fn()) ?? {};
      cout += r.cout ?? 0;
      coutMax += r.plan?.coutMax ?? r.plan?.cout ?? 0;
      nouveauxGagnants.push(...(r.nouveauxGagnants ?? []));
      const erreur = r.erreurs?.length ? r.erreurs.join(" ; ").slice(0, 400) : null;
      if (erreur) erreurs.push(`${nom} : ${erreur}`);
      if (!dryRun && r.lance !== false) journaliser(lignePassage(le, nom, { ...r, erreur }));
      return r;
    } catch (e) {
      erreurs.push(`${nom} : ${e.message}`);
      log(`  échec : ${e.message}`);
      if (!dryRun) journaliser(lignePassage(le, nom, { erreur: String(e.message).slice(0, 200) }));
      return null;
    }
  };

  await poste("decouverte", () => executerDecouverte({ compte, dryRun, maintenant, log }));
  await poste("comptes_suivis", () => executerComptesSuivis({ compte, dryRun, maintenant, log }));
  await poste("promotion", async () => {
    if (dryRun) { log("  liste des proposés régénérée hors dry-run, 0 $."); return {}; }
    await promouvoirComptes({ compte, gagnants: nouveauxGagnants, maintenant, log });
    return { cout: 0 };
  });
  await poste("fiches", async () => {
    if (dryRun) { log(`  ${Object.keys(lireFile()).length} gagnant(s) en file ; une fiche par nouveau gagnant hors dry-run, 0 $.`); return {}; }
    const r = await ecrireFichesEnAttente({ compte, log });
    return { cout: 0, details: { ecrites: r.ecrites.length, en_attente: r.enAttente }, erreurs: r.echecs.map((e) => `fiche ${e.id} : ${e.erreur}`) };
  });
  await poste("pubs_meta", async () => {
    const r = veille.quotidien.pubs_meta;
    if (!metaDues) { log(`  pas dues aujourd'hui (jour ${r.jour}, tous les ${r.intervalle_jours} jours).`); return { lance: false }; }
    log(`  dues : veille des pubs Meta, plafond ${r.plafond_passage_usd} $ tous services confondus.`);
    const avant = lignesCouts(compte).length;
    const p = spawnSync(process.execPath, [join(RACINE_STUDIO, "moteur", "veille.mjs"), ...argumentsPubsMeta({ compte, plafond: r.plafond_passage_usd, dryRun })], { stdio: "inherit" });
    const depense = lignesCouts(compte).slice(avant).reduce((s, l) => s + (l.apify ?? 0) + (l.claude ?? 0) + (l.groq ?? 0), 0);
    return { cout: depense, erreurs: p.status === 0 ? [] : [`veille.mjs --sources meta_ads a rendu ${p.status ?? p.error?.message}`] };
  });
  await poste("nos_posts", async () => {
    const plafond = lireCompte(compte).plafonds.releve_quotidien_usd;
    const r = await releverPostsDus({ compte, dryRun, maintenant });
    return { cout: r?.cout ?? 0, details: { plafond, releves: r?.releves?.length ?? 0 } };
  });

  const credit = creditTotal(await credits(compte).catch(() => []));
  await poste("hebdo", async () => {
    if (!semaineDue) { log("  déjà fait cette semaine."); return { lance: false }; }
    if (dryRun) { log("  dû : bilan de la veille et propositions de mots-clés, 0 $."); return {}; }
    return executerHebdo({ compte, maintenant, passages: lirePassages(), credit, log });
  });

  const seuil = veille.quotidien.alerte_credit_usd;
  log(`\nCrédit Apify restant, toutes clés : ${credit == null ? "illisible" : `${credit.toFixed(2)} $`} (alerte sous ${seuil} $).`);
  const motifs = motifsAlerte({ credit, seuil, erreurs });
  for (const m of motifs) log(`ALERTE : ${m}`);
  if (!dryRun) poserAlerte(motifs, { le, journal: join(RACINE_STUDIO, "donnees", "journaux") });

  log(`\nQuotidien : ${dryRun ? `rien dépensé (dry-run), coût maximal du plan ${coutMax.toFixed(3)} $ hors pubs Meta et nos posts` : `${cout.toFixed(3)} $ dépensés`}, ${nouveauxGagnants.length} nouveaux gagnants, ${erreurs.length} erreur(s).`);
  return { cout, nouveauxGagnants, erreurs };
}
