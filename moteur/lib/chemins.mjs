// moteur/lib/chemins.mjs
// Seul module qui connaît la disposition du dépôt studio-contenu. Tout chemin qui traverse les dossiers
// de premier niveau (comptes/, donnees/, kairn/, moteur/) passe par ici : un déplacement ne change que ce fichier.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Racine du dépôt studio-contenu. */
export const RACINE_STUDIO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Fichier .env partagé par tout le studio (clés API), hors git. */
export const ENV_PARTAGE = join(RACINE_STUDIO, ".env");

/** Banque de captures de l'app Kairn, générée depuis le dépôt de l'app, hors git (manifest.json compris). */
export const ASSETS_KAIRN = join(RACINE_STUDIO, "donnees", "assets", "kairn");

/** Collectes brutes TikTok de la veille (relevés dans le temps, registre des vus), hors git. */
export const BRUT_TIKTOK = join(RACINE_STUDIO, "donnees", "brut", "tiktok");

/** Cache des recherches d'images (résultats des banques, par requête), hors git. */
export const CACHE_IMAGES = join(RACINE_STUDIO, "donnees", "cache-images");

/** Base de savoir partagée entre comptes (fiches, index), suivie par git, écrite par moteur/savoir seulement. */
export const SAVOIR = join(RACINE_STUDIO, "savoir");

/** Polices des gabarits (téléchargées par un script, hors git), partagées par les carrousels et le montage. */
export const POLICES = join(RACINE_STUDIO, "kairn", "polices");

/**
 * Données d'un compte, par rôle. Le suivi par git ou non dépend du dossier (docs/regles/donnees.md) :
 * langues, voix, règles, DA, plans et historique sont suivis ; sorties, médias et photos perso ne le sont pas.
 */
export function cheminsCompte(compte = "kairn") {
  const c = join(RACINE_STUDIO, "comptes", compte);
  return {
    /** compte.yaml : marque, canaux, cibles, listes fermées, plafonds (lu par lib/compte.mjs). */
    compte: join(c, "compte.yaml"),
    /** veille.yaml : comptes suivis et réglages des sources de veille (section carrousels au lot 1). */
    veille: join(c, "veille.yaml"),
    /** consignes-tri.yaml : définition de chaque cible pour le tri et la relecture des fiches. */
    consignesTri: join(c, "consignes-tri.yaml"),
    /** langues/<code>.json : lien, étiquettes fixes du gabarit, hashtags, slide produit. */
    langues: join(c, "langues"),
    /** règles de rédaction par langue et règles du type science (Markdown). */
    voix: join(c, "voix"),
    /** façon de parler de Romain : ses prises retranscrites, une par fichier. */
    exemplesOral: join(c, "voix", "exemples", "oral"),
    /** exemples validés du type memo (slides.json + images d'origine). */
    exemplesMemo: join(c, "voix", "exemples", "memo"),
    /** exemples validés du type science : index.json (au_modele, tous) et <langue>/<dossier>.json. */
    exemplesScience: join(c, "voix", "exemples", "science"),
    /** bibliographie fermée du type science. */
    references: join(c, "regles", "references.json"),
    /** contours vectoriels des illustrations (couverture animée). */
    contours: join(c, "da", "contours"),
    /** charte décrite pour un humain (DA.md). */
    da: join(c, "da"),
    /** plans des carrousels : cycle-NN.yaml (calendrier) et le fichier de sujets validés qu'il cite. */
    plans: join(c, "plans"),
    /** lots de scripts d'octobre (Markdown), gardés pour leurs textes. */
    lots: join(c, "plans", "lots"),
    /** registre des scripts face caméra, un par ligne (lib/scripts-registre.mjs). */
    scripts: join(c, "plans", "scripts.jsonl"),
    /** quel modèle a écrit quelle version : à part, pour que Romain lise sans le savoir. */
    scriptsCle: join(c, "plans", "scripts-cle.json"),
    /** scripts retenus, un fichier par vidéo, au format que lit le montage (kairn/videos/<n>/script.md). */
    scriptsRetenus: join(c, "plans", "scripts"),
    /** registre des posts : registre.jsonl, releves.jsonl, entonnoir.jsonl (écrits par stats/registre.mjs). */
    posts: join(c, "posts"),
    /** relecture des fiches : journal des décisions, idées à reprendre, règles proposées, contrôles, avis sur les comptes. */
    relecture: join(c, "relecture"),
    /** registre des cas jugés, avec le contenu des vidéos, hors git (savoir/cas-juges.mjs). */
    casJuges: join(RACINE_STUDIO, "donnees", "relecture", compte, "cas-juges.jsonl"),
    /** historique par langue : <langue>/images-utilisees.json, <langue>/sujets.json. */
    historique: join(c, "historique"),
    /** banque de couvertures préparées (ex. irm/), hors git. */
    couvertures: join(RACINE_STUDIO, "donnees", "medias", compte, "couvertures"),
    /** photos personnelles taguées (index.json + images), hors git sauf le mode d'emploi. */
    photosPerso: join(c, "photos-perso"),
    /** carrousels rendus, par langue : <langue>/<date>-<sujet>/, hors git. */
    sorties: join(RACINE_STUDIO, "donnees", "sorties", compte),
    /** carrousels prêts à programmer, copiés des sorties : cycle-NN/<date>/<canal>-<heure>/, hors git (outils/livrer.mjs). */
    aPublier: join(RACINE_STUDIO, "donnees", "a-publier"),
    /** ce qu'on a le droit d'affirmer sur l'app, par langue (lu par lib/produit.mjs). */
    produit: join(c, "regles", "produit.yaml"),
  };
}

/**
 * Dossier de travail de la veille d'un compte (données, rapports, fiches, archives, tests.csv). Le compte par
 * défaut garde la disposition historique dans moteur/ ; un autre compte écrit sous donnees/veille/<compte>.
 */
export function dossierVeille(compte, compteParDefaut) {
  return compte === compteParDefaut ? join(RACINE_STUDIO, "moteur") : join(RACINE_STUDIO, "donnees", "veille", compte);
}

/**
 * Banc d'analyse d'un compte. `dir` : config.json du banc ; `rapportsDir` : rapports rédigés par le code ;
 * `livrablesDir` : jeu figé, grille or, commentaires du jeu (suivis par git) ; `dataDir` : le reste, hors git.
 * `racine` ne sert qu'aux tests.
 */
export function cheminsBanc(nom, racine = RACINE_STUDIO) {
  const dir = join(racine, "comptes", nom, "banc");
  return { dir, rapportsDir: join(dir, "rapports"), livrablesDir: join(dir, "livrables"), dataDir: join(racine, "donnees", "banc", nom) };
}

/** Dossier où chercher les bancs : un compte a un banc si cheminsBanc(compte).dir porte un config.json. */
export function dossierBancs(racine = RACINE_STUDIO) {
  return join(racine, "comptes");
}

/**
 * Ce que `npm run sauvegarde` copie hors du disque : donnees/ selon la CLASSE de chaque sous-dossier, et ce
 * qui n'a pas encore rejoint donnees/ (montage au lot 4, veille au lot 2).
 */
export const A_SAUVEGARDER = [
  { dossier: "donnees", classe: "selon CLASSE" },
  { dossier: "kairn/videos", classe: "irremplacable" },
  { dossier: "kairn/montage/inspirations", classe: "irremplacable" },
  { dossier: "moteur/donnees", classe: "regenerable-payant" },
  { dossier: "moteur/fiches", classe: "regenerable-payant" },
  { dossier: "moteur/rapports", classe: "regenerable-payant" },
].map((s) => ({ ...s, chemin: join(RACINE_STUDIO, ...s.dossier.split("/")) }));
