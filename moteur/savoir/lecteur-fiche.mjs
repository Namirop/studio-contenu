// moteur/savoir/lecteur-fiche.mjs
// Une lecture de fiche par le relecteur (tâche « fiche-relecture ») : le contenu entier d'une vidéo et la définition des
// cibles, jamais la cible choisie par le tri ni sa raison. Il rend :
//   - sa cible, une raison d'une phrase, et s'il est « sur » ou si c'est un cas « limite » ;
//   - à part, ce qu'on peut reprendre : accroche, structure, sujet ou rien. Demandé après la cible, rangé ailleurs
//     (comptes/<compte>/relecture/a-reprendre.jsonl), et jamais rendu au tri.
// `trancher` compare ses lectures à la cible du tri. Utilisé par savoir/relire.mjs et outils/essai-relecteur.mjs.

import { appelerTache } from "../lib/modeles.mjs";
import { produitPourLangue } from "../lib/produit.mjs";
import { AUCUNE, INCERTAINE, RAISON, blocContenu, consigneTri, exclusionsDe } from "../lib/tri-cibles.mjs";

export const TACHE = "fiche-relecture";
export const SUR = "sur";
export const LIMITE = "limite";
export const RIEN = "rien";

/** Consigne système : celle du tri, avec les mêmes définitions, puis ce que la relecture demande en plus. Pur. */
export function consigneRelecture({ compte, veille, produit }) {
  return [
    consigneTri({ cibles: compte.cibles, langues: compte.marque.langues, exclusions: exclusionsDe(veille), consignesCibles: veille.decouverte?.consignes_cibles }),
    "",
    "Tu lis ici une seule vidéo, sur son contenu entier. Pour sa cible, rends aussi :",
    "- raison : en une phrase courte, ce que la vidéo montre ou dit qui décide de sa cible ;",
    `- certitude : « ${SUR} » si ces définitions ne laissent qu'une réponse ; « ${LIMITE} » si deux réponses se défendent, ou si le contenu est trop pauvre pour trancher.`,
    "",
    `Ensuite, à part et sans revenir sur la cible : y a-t-il là quelque chose que ${compte.marque.nom} peut reprendre dans ses propres contenus ? ${compte.marque.nom}, c'est : ${produit}.`,
    "- quoi : accroche (une formulation ou une idée d'ouverture qui servirait telle quelle à un autre sujet), structure (un déroulement qu'on pourrait refaire), sujet (un sujet à traiter), ou rien ;",
    `- phrase : en une phrase au plus, ce qu'on reprend, concrètement ; null si c'est rien.`,
    `« ${RIEN} » est une réponse normale : une liste ou un quiz comme il y en a cent, un contenu qui tient à la personne qui parle, une idée déjà banale. Reste en surface, ne force pas.`,
  ].join("\n");
}

/** Schéma de sortie. Pur. */
export const schemaRelecture = (compte) => ({
  type: "object", additionalProperties: false, required: ["raison", "cible", "certitude", "reprendre"],
  properties: {
    raison: RAISON,
    cible: { type: "string", enum: [...Object.keys(compte.cibles), AUCUNE, INCERTAINE] },
    certitude: { type: "string", enum: [SUR, LIMITE] },
    reprendre: { type: "object", additionalProperties: false, required: ["quoi", "phrase"], properties: { quoi: { type: "string", enum: ["accroche", "structure", "sujet", RIEN] }, phrase: { type: ["string", "null"], maxLength: 300 } } },
  },
});

/** Consigne et schéma prêts pour `lire`, une fois par passage. */
export function reglageRelecture({ compte, veille, nom }) {
  return { systeme: consigneRelecture({ compte, veille, produit: produitPourLangue(nom, compte.marque.langues[0]).fait }), schema: schemaRelecture(compte) };
}

/** Une lecture d'un contenu au format du tri. `appel` : canal simulé en test. */
export async function lire(contenu, { systeme, schema }, { appel = null } = {}) {
  const { resultat: r } = await appelerTache(TACHE, { systeme, schema, consigne: blocContenu(contenu, 1, true) }, { simuler: appel });
  // Un contenu dont on ne voit pas le sujet n'est jamais un cas sûr.
  return { cible: r.cible, certitude: r.cible === INCERTAINE ? LIMITE : r.certitude, raison: r.raison.trim(), reprendre: r.reprendre.quoi === RIEN || !r.reprendre.phrase ? { quoi: RIEN, phrase: null } : { quoi: r.reprendre.quoi, phrase: r.reprendre.phrase.trim() } };
}

/**
 * Issue d'une relecture. `cible` : celle de la fiche (« aucune » pour une fiche hors sujet) ; `lectures` : une ou deux.
 *   - la première lecture dit la même chose : accord, rien ne change ;
 *   - sinon il faut une seconde lecture (`issue` null) : si les deux concordent et sont sûres, la cible du relecteur
 *     l'emporte ; dans tous les autres cas la fiche garde sa cible et attend Romain.
 * Pur.
 */
export function trancher(cible, [premiere, seconde]) {
  if (premiere.cible === cible) return { issue: "accord", cible, raison: premiere.raison };
  if (!seconde) return { issue: null, cible, raison: null };
  const corrige = seconde.cible === premiere.cible && [premiere, seconde].every((l) => l.certitude === SUR);
  return corrige ? { issue: "corrigee", cible: premiere.cible, raison: premiere.raison } : { issue: "a-verifier", cible, raison: premiere.raison };
}
