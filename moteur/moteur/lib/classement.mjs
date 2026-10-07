// moteur/lib/classement.mjs
// Classement des contenus dans la taxonomie de la niche (fiche §4.1/§4.2), partie MODÈLE.
// Deux usages, tous deux bon marché et pilotés par la taxonomie de la config :
//   - pré-filtre (§4.2 étape 2) : classer 50 légendes d'un compte en un seul appel texte (Luna) ;
//   - deuxième regard (§4.2) : reclasser les indéterminés à partir du texte de l'image de couverture
//     (qwen-vl), quand un compte a trop d'indéterminés.
// Le schéma (enum des catégories) est construit depuis la config : rien de propre à la niche en dur.

import { z } from "zod";

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";

/** Schéma de sortie : une classification par index (catégorie de la taxonomie + confiance 0–1). */
export function schemaClassement(categories) {
  const noms = Object.keys(categories);
  return z.object({
    classements: z.array(
      z.object({
        index: z.number().int(),
        categorie: z.enum(noms),
        confiance: z.number().min(0).max(1),
      }),
    ),
  });
}

/** Lignes « catégorie : description » de la taxonomie, pour le prompt. */
function listerCategories(categories) {
  return Object.entries(categories)
    .map(([nom, c]) => `- ${nom} : ${c.desc}`)
    .join("\n");
}

/** Prompt du pré-filtre : classer chaque légende/hashtags dans une catégorie. */
export function promptClassement(niche) {
  return (
    `Tu classes des contenus TikTok d'après leur LÉGENDE et leurs HASHTAGS seuls (pas de vidéo). ` +
    `Niche visée : « ${niche.description} »\n\nCatégories possibles :\n${listerCategories(niche.categories)}\n\n` +
    `Pour CHAQUE contenu (repéré par son index), donne { index, categorie, confiance }. ` +
    `Choisis "indetermine" (confiance basse) dès que la légende ne permet pas de trancher : ` +
    `vide, « part 2 », emojis seuls, hashtags génériques (#fyp, #pourtoi). N'invente pas une catégorie ` +
    `pour un contenu illisible.\n${RENDU}`
  );
}

/** Prompt du deuxième regard : reclasser à partir du texte lu sur l'image de couverture. */
export function promptDeuxiemeRegard(niche) {
  return (
    `On te donne l'image de couverture de contenus TikTok dont la légende ne suffisait pas à classer. ` +
    `Lis le texte affiché sur chaque couverture pour trancher. Niche : « ${niche.description} »\n\n` +
    `Catégories :\n${listerCategories(niche.categories)}\n\n` +
    `Pour CHAQUE image (dans l'ordre, index fourni), donne { index, categorie, confiance }. ` +
    `Reste "indetermine" si la couverture ne dit toujours rien d'exploitable.\n${RENDU}`
  );
}

/**
 * Schéma Niveau 1 (fiche §5) : sortie T1 (hook/sujet/structure) + jugement de niche dans la
 * taxonomie complète (§4.1), avec `dans_niche` et un indice de confiance. `sous_niche` est l'enum
 * des catégories de la config (indéterminé compris), au lieu de l'énumération figée du banc.
 */
export function schemaNiveau1(categories) {
  return z.object({
    premiers_mots: z.string(),
    promesse: z.string(),
    hook: z.string(),
    sujet: z.string(),
    structure: z.array(z.string()),
    dans_niche: z.enum(["oui", "non", "partiel"]),
    sous_niche: z.enum(Object.keys(categories)),
    confiance: z.number().min(0).max(1),
  });
}

/** Prompt Niveau 1 : T1 (hook/sujet/structure séparés) + niche jugée sur la transcription. */
export function promptNiveau1(niche) {
  return (
    `Tu analyses un contenu court (TikTok) de la niche : « ${niche.description} »\n\n` +
    `À partir de la transcription horodatée, de la légende et de l'image de couverture (ou, pour un ` +
    `carrousel, du texte des slides + légende), renseigne :\n` +
    `- premiers_mots : les tout premiers mots prononcés (verbatim), "" si aucun ;\n` +
    `- promesse : la promesse en une phrase (ce que le spectateur va gagner) ;\n` +
    `- hook : l'accroche décrite en une phrase (sa FORME, indépendante du sujet) ;\n` +
    `- sujet : le sujet en quelques mots, SÉPARÉ du hook (« N techniques illégales pour X » a un hook ET un sujet X) ;\n` +
    `- structure : la structure du script en étapes (liste courte) ;\n` +
    `- dans_niche : "oui" / "non" / "partiel" ;\n` +
    `- sous_niche : une catégorie parmi :\n${listerCategories(niche.categories)}\n` +
    `- confiance : 0 à 1 sur ton jugement de niche (bas si le contenu est ambigu).\n${RENDU}`
  );
}

// Retire les demi-surrogates orphelins (emojis coupés par slice) : un JSON les contenant est rejeté
// par le fournisseur (« Invalid body: failed to parse JSON value »).
const sansSurrogats = (s) => (s ?? "").replace(/[\uD800-\uDFFF]/g, "");

/** Contenus numérotés (légende + hashtags) pour le message texte du pré-filtre. */
export function texteContenus(contenus) {
  return contenus
    .map((c, i) => {
      const legende = sansSurrogats((c.texte || "(sans légende)").replace(/\s+/g, " ").trim().slice(0, 300));
      return `${i}. ${legende}`;
    })
    .join("\n");
}
