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

/** Polices des gabarits (téléchargées par un script, hors git), partagées par les carrousels et le montage. */
export const POLICES = join(RACINE_STUDIO, "kairn", "polices");

/**
 * Données d'un compte, par rôle. Le suivi par git ou non dépend du dossier (docs/regles/donnees.md) :
 * langues, voix, règles, DA, plans et historique sont suivis ; sorties, médias et photos perso ne le sont pas.
 */
export function cheminsCompte(compte = "kairn") {
  const k = join(RACINE_STUDIO, compte); // anciens emplacements, vidés au fil de l'étape E
  const c = join(RACINE_STUDIO, "comptes", compte);
  return {
    /** langues/<code>.json : lien, étiquettes fixes du gabarit, hashtags, slide produit. */
    langues: join(c, "langues"),
    /** règles de rédaction par langue et règles du type science (Markdown). */
    voix: join(c, "voix"),
    /** exemples validés du type memo (slides.json + images d'origine). */
    exemplesMemo: join(c, "voix", "exemples", "memo"),
    /** bibliographie fermée du type science. */
    references: join(c, "regles", "references.json"),
    /** contours vectoriels des illustrations (couverture animée). */
    contours: join(c, "da", "contours"),
    /** charte décrite pour un humain (DA.md). */
    da: join(c, "da"),
    /** lots de scripts face caméra (Markdown). */
    lots: join(c, "plans", "lots"),
    /** historique par langue : <langue>/images-utilisees.json, <langue>/sujets.json. */
    historique: join(c, "historique"),
    /** banque de couvertures préparées (ex. irm/), hors git. */
    couvertures: join(RACINE_STUDIO, "donnees", "medias", compte, "couvertures"),
    /** photos personnelles taguées (index.json + images), hors git sauf le mode d'emploi. */
    photosPerso: join(c, "photos-perso"),
    /** carrousels rendus, par langue : <langue>/<date>-<sujet>/, hors git. */
    sorties: join(RACINE_STUDIO, "donnees", "sorties", compte),
    /** voix et affirmations autorisées du produit (générateur de scripts). */
    produit: join(RACINE_STUDIO, "moteur", "projets", compte, "kairn.json"),
  };
}

/** Lots de scripts lisibles (markdown) d'un compte. */
export function dossierLots(compte = "kairn") {
  return cheminsCompte(compte).lots;
}

/**
 * Banc d'analyse d'un compte. `dir` : config.json du banc ; `rapportsDir` : rapports rédigés par le code ;
 * `livrablesDir` : jeu figé, grille or, commentaires du jeu (suivis par git) ; `dataDir` : le reste, hors git.
 * `racine` ne sert qu'aux tests.
 */
export function cheminsBanc(nom, racine = RACINE_STUDIO) {
  const dir = join(racine, "moteur", "projets", nom);
  return { dir, rapportsDir: join(dir, "rapports"), livrablesDir: join(dir, "donnees"), dataDir: join(dir, "donnees") };
}

/** Dossier où chercher les bancs (un sous-dossier par compte, qui porte un config.json). */
export function dossierBancs(racine = RACINE_STUDIO) {
  return join(racine, "moteur", "projets");
}

/**
 * Ce que `npm run sauvegarde` copie hors du disque : l'irremplaçable et le régénérable en payant, là où ils vivent
 * aujourd'hui (ils rejoignent donnees/ au lot 1). `exclure` : sous-dossiers jetables ou régénérables gratuitement.
 */
export const A_SAUVEGARDER = [
  { dossier: "donnees", classe: "selon CLASSE" },
  { dossier: "kairn/sorties", classe: "irremplacable" },
  { dossier: "kairn/videos", classe: "irremplacable" },
  { dossier: "kairn/posts", classe: "irremplacable" },
  { dossier: "kairn/montage/inspirations", classe: "irremplacable" },
  { dossier: "kairn/donnees", classe: "irremplacable" },
  { dossier: "moteur/projets/kairn/donnees", classe: "regenerable-payant" },
  { dossier: "moteur/donnees", classe: "regenerable-payant" },
  { dossier: "moteur/fiches", classe: "regenerable-payant" },
  { dossier: "moteur/rapports", classe: "regenerable-payant" },
].map((s) => ({ ...s, chemin: join(RACINE_STUDIO, ...s.dossier.split("/")) }));
