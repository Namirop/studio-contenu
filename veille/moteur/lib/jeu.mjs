// moteur/lib/jeu.mjs
// Compose le jeu figé du banc (§5.2) depuis les contenus déjà collectés (format commun) : pour
// chaque créateur principal, sa médiane de vues sépare 4 réussites (au-dessus) et 4 flops
// (en dessous, assez vieux) ; s'ajoutent les vidéos de contrôle de Romain et un contenu d'un autre
// créateur. Aucun appel réseau ici : pur, testable, relançable sans repayer la collecte.

import { readFileSync } from "node:fs";
import { join } from "node:path";

export const mediane = (valeurs) => {
  const v = [...valeurs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

const pseudo = (c) => c.annonceur.replace(/^@/, "");
const ratio = (vues, med) => (med ? Math.round((vues / med) * 10) / 10 : null);

/** Fiche d'un contenu dans le jeu : identité, perf, format, et couverture (à remplir par extraction). */
function entree(c, role, med, raison) {
  return {
    id: c.id,
    creContenu: pseudo(c),
    source: c.source,
    format: c.format,
    role,
    vues: c.metriques.vues,
    likes: c.metriques.likes,
    enregistrements: c.metriques.enregistrements,
    commentaires: c.metriques.commentaires,
    jours: c.jours,
    medianeCreateur: med,
    ratioMediane: ratio(c.metriques.vues, med),
    lien: c.lien,
    texte: (c.texte || "").replace(/\s+/g, " ").trim(),
    raison,
    // Couverture (§5.2), remplie ensuite par l'extraction / l'inspection visuelle :
    couverture: { carrousel: c.format === "carrousel", visage: null, texteIncruste: null, sansParole: null, plansHook: null },
  };
}

/**
 * Compose le jeu. `profils` : { créateur → contenus[] }. `romain` : contenus[] (contrôle).
 * Rend { jeu, notes } ; `notes` explique les manques éventuels (créateur trop mince, etc.).
 */
export function composerJeu({ config, profils, romain }) {
  const j = config.jeu;
  const jeu = [];
  const notes = [];

  for (const compte of config.collecte.principaux) {
    const contenus = profils[compte] ?? [];
    const med = mediane(contenus.map((c) => c.metriques.vues));
    const reussites = contenus
      .filter((c) => c.metriques.vues > med)
      .sort((a, b) => b.metriques.vues - a.metriques.vues)
      .slice(0, j.reussitesParPrincipal);
    const flops = contenus
      .filter((c) => c.metriques.vues < med && c.jours >= j.flopAgeMinJours)
      .sort((a, b) => a.metriques.vues - b.metriques.vues)
      .slice(0, j.flopsParPrincipal);
    if (reussites.length < j.reussitesParPrincipal) notes.push(`${compte} : ${reussites.length}/${j.reussitesParPrincipal} réussites disponibles`);
    if (flops.length < j.flopsParPrincipal) notes.push(`${compte} : ${flops.length}/${j.flopsParPrincipal} flops (âge ≥ ${j.flopAgeMinJours} j) disponibles`);
    for (const c of reussites) jeu.push(entree(c, "reussite", med, `réussite @${compte} : ${c.metriques.vues} vues, ×${ratio(c.metriques.vues, med)} sa médiane (${med})`));
    for (const c of flops) jeu.push(entree(c, "flop", med, `flop @${compte} : ${c.metriques.vues} vues, ×${ratio(c.metriques.vues, med)} sa médiane, ${c.jours} j`));
  }

  // Contrôle : les vidéos fournies par Romain (créateurs hors comptes suivis).
  for (const c of romain) jeu.push(entree(c, "controle-romain", null, `vidéo de contrôle fournie par Romain (@${pseudo(c)})`));

  // Autre créateur : le contenu le plus vu (variété de taille de compte).
  const autres = profils[config.collecte.autreCreateur] ?? [];
  const medAutre = mediane(autres.map((c) => c.metriques.vues));
  const top = [...autres].sort((a, b) => b.metriques.vues - a.metriques.vues)[0];
  if (top) jeu.push(entree(top, "autre", medAutre, `autre créateur @${config.collecte.autreCreateur} : ${top.metriques.vues} vues (grand compte, variété)`));

  const carr = jeu.filter((e) => e.couverture.carrousel).length;
  notes.push(`total ${jeu.length}/${j.tailleTotale}, dont ${carr} carrousels et ${jeu.length - carr} vidéos`);
  return { jeu, notes };
}

/** Charge les contenus collectés (fichiers sauvés par la collecte) par créateur + Romain. */
export function chargerCollectes(dataDir, config) {
  const dossier = join(dataDir, "collecte");
  const lire = (nom) => JSON.parse(readFileSync(join(dossier, nom), "utf8")).contenus;
  const profils = {};
  for (const compte of [...config.collecte.principaux, config.collecte.autreCreateur]) {
    profils[compte] = lire(`profil_${compte}.json`);
  }
  return { profils, romain: lire("posts_romain.json") };
}
