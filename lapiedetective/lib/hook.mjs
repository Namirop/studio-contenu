// Spécification du hook v2 (à partir de la vidéo 6, décidée après l'étude du 08/10/2026 : moteur/docs/rapport-hooks-images-ia.md).
// C'est un test en bloc, pas une règle démontrée. Fonctions pures (hook.test.mjs).
//   - titre_ecran : champ de l'en-tête de script.md, affiché en haut dès 0:00 (8 mots au plus, question ou promesse, sans chiffre) ;
//   - 1re phrase de la voix : 12 mots au plus (cible 7 à 10), ~3 s ;
//   - scène 1 : la pie EN SITUATION, jamais [FOND UNI] ;
//   - un chiffre peut être DIT dans le hook, jamais ÉCRIT à l'écran dans les 3 premières secondes (ni titre, ni image) ;
//   - la 1re image est tenue (aucune coupe) jusqu'à la fin de la 1re phrase de la voix.

import { analyserScene } from "./scenes.mjs";

export const NB_IMAGES_TITRE = 3; // le titre fixe n'est affiché que sur les 3 premières images
export const MOTS_TITRE_MAX = 8;
export const MOTS_PHRASE_MAX = 12;
export const MOTS_PHRASE_CIBLE = [7, 10];

const NOMBRES = /\b(deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille|millions?|milliards?)\b/i;
const mots = (s) => (s.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;

/** Chiffre, prix ou somme dans `texte` (chiffres, devises, %, nombres en lettres ≥ 2 ; « un/une » exclus : articles). */
export function contientChiffre(texte) {
  return /\d/.test(texte) || /[€$%]/.test(texte) || /\b(euros?|centimes?|pour ?cent|dollars?)\b/i.test(texte) || NOMBRES.test(texte);
}

/** Champ « titre_ecran : … » de l'en-tête de script.md, avant ou sous un « ## En-tête » (gras, puce, guillemets tolérés). */
export function lireTitreEcran(md) {
  const m = md.match(/^\s*(?:[-*]\s*)?\**titre_ecran\**\s*:\s*(.+?)\s*$/im);
  if (!m) return null;
  const t = m[1].replace(/^\**\s*/, "").replace(/\s*\**$/, "").replace(/^[«"“]\s*/, "").replace(/\s*[»"”]$/, "").trim();
  return t || null;
}

/** (Inutilisée par le montage depuis le 08/10 : lib/titre.py choisit une ou deux lignes d'après la largeur réelle.) Titre en majuscules, 2 lignes équilibrées. */
export function decouperTitre(titre) {
  const m = titre.toLocaleUpperCase("fr-FR").replace(/\s+/g, " ").trim().split(" ");
  if (m.length <= 3 || titre.length <= 14) return { lignes: [m.join(" ")], texte: m.join(" ") };
  let meilleur = 1;
  let ecart = Infinity;
  for (let i = 1; i < m.length; i++) {
    const a = m.slice(0, i).join(" ").length;
    const b = m.slice(i).join(" ").length;
    // une ponctuation forte (? ! :) ne finit jamais la première ligne
    if (Math.abs(a - b) < ecart && !/[?!:]$/.test(m[i - 1])) {
      ecart = Math.abs(a - b);
      meilleur = i;
    }
  }
  const lignes = [m.slice(0, meilleur).join(" "), m.slice(meilleur).join(" ")];
  return { lignes, texte: lignes.join(" ") };
}

/** 1re phrase du texte dit (jusqu'à la 1re ponctuation forte . ? ! …). */
export function premierePhrase(texte) {
  const m = texte.trim().match(/^(.+?[.?!…]+)(\s|$)/s);
  return (m ? m[1] : texte.trim().split(/\n/)[0]).trim();
}

/** Fin (s) de la 1re phrase dans l'alignement par caractère ElevenLabs ; null si aucune ponctuation forte. */
export function finPremierePhrase(al) {
  const i = al.characters.findIndex((c) => /[.?!…]/.test(c));
  return i < 0 ? null : al.character_end_times_seconds[i];
}

/** Numéro de la vidéo d'après le nom du dossier (« video-06-… » → 6). */
export const numeroVideo = (dossier) => Number((dossier.match(/video-(\d+)/) ?? [])[1] ?? NaN);

/**
 * Le hook v2 s'applique-t-il ? `force` : « v1 » / « v2 » (options --hook, --variante). Sinon : config `hook_v2` et
 * (titre_ecran présent, ou vidéo ≥ 6). Les vidéos 1 à 5 gardent l'ancien comportement.
 */
export function hookV2Actif({ cfg, dossier, md, force = null }) {
  if (force === "v1") return false;
  if (force === "v2") return true;
  if (cfg.hook_v2 !== true) return false;
  return lireTitreEcran(md) != null || numeroVideo(dossier) >= 6;
}

/**
 * Contrôles automatiques du hook v2. `texte` : texte de la voix ; `scenes` : lireScenes(md).
 * Rend { erreurs: [..], avertissements: [..] }.
 */
export function controlerHook({ md, texte, scenes }) {
  const erreurs = [];
  const avertissements = [];
  const titre = lireTitreEcran(md);
  if (!titre) erreurs.push("titre_ecran absent de l'en-tête de script.md (8 mots au plus, question ou promesse, sans chiffre).");
  else {
    if (mots(titre) > MOTS_TITRE_MAX) erreurs.push(`titre_ecran : ${mots(titre)} mots (> ${MOTS_TITRE_MAX}).`);
    if (contientChiffre(titre)) erreurs.push("titre_ecran : un chiffre ou une somme est écrit (interdit dans les 3 premières secondes, titre compris).");
  }
  const phrase = premierePhrase(texte);
  const n = mots(phrase);
  // Avertissement seulement au-delà du maximum (la cible de 7 à 10 mots est indicative, une phrase plus courte est permise)
  if (n > MOTS_PHRASE_MAX) avertissements.push(`1re phrase de la voix : ${n} mots (> ${MOTS_PHRASE_MAX}) : « ${phrase} »`);
  const s1 = scenes[0];
  if (!s1) erreurs.push("aucune scène.");
  else if (analyserScene(s1.scene).fond === "fond-uni") erreurs.push("scène 1 en [FOND UNI] : la pie doit être EN SITUATION (décor, objet ou action liée au sujet).");
  // Chiffre écrit à l'écran dans les 3 premières secondes : les scènes d'accroche ne doivent pas décrire de nombre visible
  for (const s of scenes.slice(0, 3)) {
    const sans = analyserScene(s.scene).texte.replace(/\b(no|without)\s+(text|numbers?|digits?|letters|lettering|signs?|screens?)\b[^.,;]*/gi, "");
    if (/\d/.test(sans) || /\b(price tag|calendar showing|digits?|numbers? on)\b/i.test(sans)) avertissements.push(`scène ${s.numero} : un chiffre semble écrit dans l'image (interdit dans les 3 premières secondes).`);
  }
  return { erreurs, avertissements };
}
