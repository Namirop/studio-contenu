// lib/collecte.mjs
// Collecte d'une source, recherche par recherche, avec cache : une recherche payée se réutilise
// pendant 3 jours (au-delà, les URL de vidéo signées expirent). Le cache par recherche permet de
// mélanger dans une même exécution des recherches déjà faites et de nouvelles sondes.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { joursDeDiffusion } from "./pubs.mjs";

export const JOURS_VALIDITE_COLLECTE = 3;

const fichierCache = (racine, source, pays, cle, limite) => {
  const empreinte = createHash("sha1").update(`${source.id}|${cle}|${limite}`).digest("hex").slice(0, 16);
  return join(racine, "donnees", "recherches", pays, `${empreinte}.json`);
};

function lireFructueuses(racine) {
  const chemin = join(racine, "donnees", "recherches-fructueuses.json");
  return existsSync(chemin) ? JSON.parse(readFileSync(chemin, "utf8")) : {};
}

/**
 * Rend `{ recherches, cout, payees, journal, inconnues }` : chaque recherche porte ses `contenus`
 * (null si elle n'a pas été lancée : dry-run ou plafond), `depuisCache` et `dateCollecte`.
 */
export async function collecter({ source, pays, recherches, config, cles, budget, dryRun, recollecter, racine, aujourdhui, date }) {
  const limite = new Date(aujourdhui.getTime() - JOURS_VALIDITE_COLLECTE * 86_400_000).toISOString().slice(0, 10);
  const resultat = recherches.map((r) => ({ ...r, cle: source.cleRecherche(r), contenus: null, depuisCache: false }));

  for (const r of resultat) {
    const chemin = fichierCache(racine, source, pays, r.cle, r.limite);
    if (recollecter || !existsSync(chemin)) continue;
    const cache = JSON.parse(readFileSync(chemin, "utf8"));
    if (cache.date < limite) continue;
    // Les jours d'une pub encore active ont avancé depuis la collecte.
    r.contenus = cache.contenus.map((p) => ({ ...p, jours: joursDeDiffusion(p.debut, p.fin, aujourdhui) }));
    r.depuisCache = true;
    r.dateCollecte = cache.date;
  }

  const aLancer = resultat.filter((r) => !r.contenus);
  const estimation = aLancer.reduce((s, r) => s + source.coutMax(r, config, cles), 0);
  if (!aLancer.length) return { recherches: resultat, cout: 0, payees: 0, journal: [], estimation: 0 };
  if (dryRun) return { recherches: resultat, cout: 0, payees: 0, journal: [], estimation };

  const fructueuses = lireFructueuses(racine);
  const { parRecherche, cout, journal, collecteur, payees: payeesSource } = await source.chercher({
    pays,
    recherches: aLancer,
    config,
    cles,
    plafondUsd: budget.reste(),
    dejaFructueuses: new Set(Object.keys(fructueuses).filter((k) => fructueuses[k] > 0)),
    aujourdhui,
  });
  budget.ajouter("apify", cout);

  let payees = 0;
  for (const r of aLancer) {
    const origine = r.origine ?? (r.type === "annonceur" ? "annonceur" : "motcle");
    const contenus = (parRecherche.get(r.cle) ?? []).map((p) => ({ ...p, origine }));
    // Une recherche arrêtée par le plafond reste « non lancée » : on ne la met pas en cache vide.
    if (journal.some((j) => j.url === r.cle && j.raison === "plafond atteint" && !j.secours)) continue;
    r.contenus = contenus;
    r.dateCollecte = date;
    payees += contenus.length;
    const chemin = fichierCache(racine, source, pays, r.cle, r.limite);
    mkdirSync(join(racine, "donnees", "recherches", pays), { recursive: true });
    writeFileSync(chemin, JSON.stringify({ date, cle: r.cle, limite: r.limite, collecteur, contenus }));
    fructueuses[r.cle] = Math.max(fructueuses[r.cle] ?? 0, contenus.length);
  }
  writeFileSync(join(racine, "donnees", "recherches-fructueuses.json"), JSON.stringify(fructueuses, null, 1));
  // Une source qui filtre après coup (dates, publicités) paie plus de résultats qu'elle n'en garde.
  return { recherches: resultat, cout, payees: payeesSource ?? payees, journal, estimation };
}
