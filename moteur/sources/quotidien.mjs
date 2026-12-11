// moteur/sources/quotidien.mjs
// Commande quotidienne de la veille (PLAN-2026-12 §6.6, tâche 2.8), lancée par `node veille.mjs quotidien`. Elle
// décide ce qui est dû ce jour et le lance, chaque poste sous son plafond :
//   - découverte par mots-clés : chaque jour (sources/decouverte.mjs) ;
//   - comptes suivis : leurs jours de passage, mardi et vendredi par défaut (sources/comptes-suivis.mjs) ;
//   - promotion des comptes : après les deux précédents, gratuite (liste des proposés régénérée) ;
//   - pubs Meta : un lundi sur deux (veille.yaml quotidien.pubs_meta), par la veille complète `veille.mjs
//     --sources meta_ads` ;
//   - nos posts : chaque jour, les relevés dus par URL (sources/nos-posts.mjs).
// Les fréquences s'ajustent dans les postes : rotation des mots-clés selon leur rendement, comptes lents.
// `--dry-run` imprime le plan du jour et son coût sans rien dépenser. Hors dry-run, chaque poste lancé écrit une
// ligne dans donnees/journaux/passages.jsonl (coût, nouveaux gagnants, erreur éventuelle).

import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { executerComptesSuivis, promouvoirComptes } from "./comptes-suivis.mjs";
import { executerDecouverte } from "./decouverte.mjs";
import { releverPostsDus } from "./nos-posts.mjs";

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
  log(`Quotidien ${compte} du ${le.slice(0, 10)}${dryRun ? " (dry-run : rien n'est dépensé)" : ""}`);
  const erreurs = [];
  let cout = 0;
  let coutMax = 0;
  const nouveauxGagnants = [];

  const poste = async (nom, fn) => {
    log(`\n— ${nom}`);
    try {
      const r = (await fn()) ?? {};
      cout += r.cout ?? 0;
      coutMax += r.plan?.coutMax ?? r.plan?.cout ?? 0;
      nouveauxGagnants.push(...(r.nouveauxGagnants ?? []));
      if (!dryRun && r.lance !== false) journaliser(lignePassage(le, nom, r));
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
    if (dryRun) { log(`  ${nouveauxGagnants.length} nouveaux gagnants à enregistrer (aucun en dry-run) ; liste des proposés régénérée hors dry-run, 0 $.`); return {}; }
    await promouvoirComptes({ compte, gagnants: nouveauxGagnants, maintenant, log });
    return { cout: 0 };
  });
  await poste("pubs_meta", async () => {
    const r = veille.quotidien.pubs_meta;
    if (!metaDues) { log(`  pas dues aujourd'hui (jour ${r.jour}, tous les ${r.intervalle_jours} jours).`); return { lance: false }; }
    log(`  dues : veille complète des pubs Meta (plafond ${r.plafond_passage_usd} $), par veille.mjs --sources meta_ads.`);
    if (dryRun) return {};
    const p = spawnSync(process.execPath, [join(RACINE_STUDIO, "moteur", "veille.mjs"), "--sources", "meta_ads", "--forcer", "--compte", compte], { stdio: "inherit" });
    if (p.status !== 0) throw new Error(`veille.mjs --sources meta_ads a rendu ${p.status}`);
    return {};
  });
  await poste("nos_posts", async () => {
    const plafond = lireCompte(compte).plafonds.releve_quotidien_usd;
    const r = await releverPostsDus({ compte, dryRun, maintenant });
    return { cout: r?.cout ?? 0, details: { plafond, releves: r?.releves?.length ?? 0 } };
  });

  log(`\nQuotidien : ${dryRun ? `rien dépensé (dry-run), coût maximal du plan ${coutMax.toFixed(3)} $ hors pubs Meta et nos posts` : `${cout.toFixed(3)} $ dépensés`}, ${nouveauxGagnants.length} nouveaux gagnants, ${erreurs.length} erreur(s).`);
  return { cout, nouveauxGagnants, erreurs };
}
