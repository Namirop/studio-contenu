// lib/historique.mjs
// Mémoire locale d'une exécution à l'autre :
//   - groupes : verdict du tri (pertinence, langue), date du premier passage en gagnant, analyse,
//     pour ne jamais repayer ce qui a déjà été fait ;
//   - vues : identifiants de pubs déjà collectées, par pays, pour mesurer ce qu'un mot-clé
//     apporte de neuf ;
//   - rapports : dates des rapports écrits ;
//   - collectes : date de la dernière collecte de chaque source, pour sa fréquence ;
//   - donnees/gagnants/<source>.json : les gagnants de la dernière collecte de chaque source,
//     repris tels quels dans le rapport d'une semaine où la source n'est pas collectée.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

// Les chemins de fiche et d'archive sont stockés relatifs à la racine du projet : l'historique
// reste portable si le dossier est déplacé. On les rend absolus à la lecture. Les deux helpers
// sont idempotents (un chemin déjà dans la bonne forme est laissé tel quel).
const relativiser = (racine, p) => (p && isAbsolute(p) ? relative(racine, p).replace(/\\/g, "/") : p);
export const absoudre = (racine, p) => (p && !isAbsolute(p) ? join(racine, p) : p);

export function ouvrirHistorique(racine) {
  const chemin = join(racine, "donnees", "historique.json");
  const donnees = existsSync(chemin)
    ? JSON.parse(readFileSync(chemin, "utf8"))
    : { rapports: [], groupes: {}, vues: {} };
  donnees.vues ??= {};
  donnees.collectes ??= {};

  const trouver = (groupe) =>
    groupe.cles.map((c) => donnees.groupes[c]).find(Boolean) ??
    Object.values(donnees.groupes).find((g) => g.pubIds?.some((id) => groupe.pubIds.includes(id))) ??
    null;

  const entree = (groupe) => {
    const cle = groupe.cle;
    donnees.groupes[cle] ??= { annonceur: groupe.annonceur, pays: groupe.pays, pubIds: [] };
    const g = donnees.groupes[cle];
    g.pubIds = [...new Set([...g.pubIds, ...groupe.pubIds])];
    return g;
  };

  return {
    donnees,
    /** Ce qu'on sait déjà d'un groupe : par l'une de ses clés, ou par une pub en commun. */
    connu: trouver,
    /**
     * Verdict du tri déjà rendu pour ce groupe sous le critère `version`, ou null : un verdict
     * rendu sous un autre critère est ignoré et le groupe retrié.
     */
    tri(groupe, version) {
      const tri = trouver(groupe)?.tri;
      return tri && tri.critere === version ? tri : null;
    },
    noterTri(groupe, tri) {
      entree(groupe).tri = tri;
    },
    /** `extras` : ce que la source ajoute à une gagnante analysée (paroles, fiche…). */
    noterGagnant(groupe, { analyse, mesures, extras, date }) {
      const g = entree(groupe);
      const avant = trouver(groupe);
      g.premiereFoisGagnante ??= avant?.premiereFoisGagnante ?? date;
      g.derniereVue = date;
      if (analyse) g.analyse = analyse;
      else g.analyse ??= avant?.analyse ?? null;
      if (mesures) g.mesures = mesures;
      else g.mesures ??= avant?.mesures ?? null;
      if (extras) {
        const relatifs = { ...extras };
        if ("fiche" in relatifs) relatifs.fiche = relativiser(racine, relatifs.fiche);
        if ("archive" in relatifs) relatifs.archive = relativiser(racine, relatifs.archive);
        g.extras = { ...(avant?.extras ?? {}), ...relatifs };
      } else g.extras ??= avant?.extras ?? null;
    },
    vues: (pays) => new Set(donnees.vues[pays] ?? []),
    noterVues(pays, ids) {
      donnees.vues[pays] = [...new Set([...(donnees.vues[pays] ?? []), ...ids])];
    },
    derniereCollecte: (source) => donnees.collectes[source] ?? null,
    noterCollecte(source, date) {
      donnees.collectes[source] = date;
    },
    sauverGagnants(source, date, lignes) {
      const dossier = join(racine, "donnees", "gagnants");
      mkdirSync(dossier, { recursive: true });
      // Les URL de média signées expirent et n'ont rien à faire dans un instantané.
      const propres = lignes.map(({ membres, representante, ...l }) => ({
        ...l,
        fiche: relativiser(racine, l.fiche),
        archive: relativiser(racine, l.archive),
        representante: { ...representante, videoUrl: null, mediaApify: undefined },
      }));
      writeFileSync(join(dossier, `${source}.json`), JSON.stringify({ date, lignes: propres }));
    },
    lireGagnants(source) {
      const chemin = join(racine, "donnees", "gagnants", `${source}.json`);
      if (!existsSync(chemin)) return null;
      const instantane = JSON.parse(readFileSync(chemin, "utf8"));
      for (const l of instantane.lignes ?? []) {
        if (l.fiche) l.fiche = absoudre(racine, l.fiche);
        if (l.archive) l.archive = absoudre(racine, l.archive);
      }
      return instantane;
    },
    /** Dernier rapport écrit avant `date` (un second passage le même jour ne compte pas). */
    rapportPrecedent: (date) => donnees.rapports.filter((d) => d < date).at(-1) ?? null,
    noterRapport(date) {
      if (!donnees.rapports.includes(date)) donnees.rapports.push(date);
    },
    // Écriture atomique : un arrêt brutal ne corrompt pas l'historique.
    sauver() {
      writeFileSync(`${chemin}.tmp`, JSON.stringify(donnees, null, 1));
      renameSync(`${chemin}.tmp`, chemin);
    },
  };
}

/**
 * Une source est à collecter si elle ne l'a jamais été, ou si sa dernière collecte date d'au
 * moins `frequenceJours` jours. Un jour de tolérance : une tâche hebdomadaire qui part à 9 h 05
 * au lieu de 9 h ne doit pas sauter une semaine.
 */
export function estDue(derniere, frequenceJours, date) {
  if (!derniere) return true;
  const ecart = Math.round((Date.parse(date) - Date.parse(derniere)) / 86_400_000);
  return ecart >= frequenceJours - 1;
}
