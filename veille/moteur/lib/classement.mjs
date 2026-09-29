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

/** Contenus numérotés (légende + hashtags) pour le message texte du pré-filtre. */
export function texteContenus(contenus) {
  return contenus
    .map((c, i) => {
      const legende = (c.texte || "(sans légende)").replace(/\s+/g, " ").trim().slice(0, 300);
      return `${i}. ${legende}`;
    })
    .join("\n");
}
