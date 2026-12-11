// lib/paroles.mjs
// Paroles de spectateurs : dans les commentaires les plus likés d'une gagnante, les formulations
// de douleur, les solutions essayées puis abandonnées, et les questions. Des citations exactes,
// jamais de résumé : toute citation introuvable mot pour mot dans les commentaires est rejetée.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { optionsRepli } from "./analyse.mjs";

const Paroles = z.object({
  douleurs: z.array(z.object({ citation: z.string() })),
  abandons: z.array(z.object({ citation: z.string(), solution: z.string(), raison: z.string() })),
  questions: z.array(z.object({ citation: z.string() })),
});

/** Consigne de lecture des commentaires ; le sujet et les exemples de difficultés viennent de la niche du compte. */
export const consigneParoles = ({ sujet_commentaires, exemples_douleurs }) => `Voici les commentaires les plus likés d'une vidéo TikTok sur ${sujet_commentaires}.
Relève, en recopiant mot pour mot un passage d'un commentaire (orthographe, fautes et emojis compris, sans reformuler ni corriger) :
- douleurs : les passages où quelqu'un décrit une difficulté vécue (${exemples_douleurs}…) ;
- abandons : les passages où quelqu'un dit avoir essayé une solution puis l'avoir laissée tomber ; indique la solution et la raison, en quelques mots ;
- questions : les questions posées par les spectateurs.
Une citation peut être une partie d'un commentaire. Si rien ne correspond, laisse la liste vide.`;

const normaliser = (t) => t.replace(/\s+/g, " ").trim().toLowerCase();

/** Garde les citations présentes telles quelles dans au moins un commentaire. */
export function verifierCitations(extraits, commentaires) {
  const corpus = commentaires.map((c) => normaliser(c.text ?? c));
  const exacte = (citation) => {
    const n = normaliser(citation);
    return n.length >= 4 && corpus.some((c) => c.includes(n));
  };
  return {
    douleurs: extraits.douleurs.filter((d) => exacte(d.citation)),
    abandons: extraits.abandons.filter((a) => exacte(a.citation)),
    questions: extraits.questions.filter((q) => exacte(q.citation)),
  };
}

/** Un appel par vidéo. Rend `{ paroles, rejetees, usage }`. */
export async function extraireParoles({ commentaires, modele, cleApi, niche }) {
  if (!commentaires.length) return { paroles: { douleurs: [], abandons: [], questions: [] }, rejetees: 0, usage: null };
  const client = new Anthropic({ apiKey: cleApi, maxRetries: 4 });
  const liste = commentaires
    .map((c, n) => `${n + 1}. (${c.diggCount ?? 0} likes) ${String(c.text).replace(/\s+/g, " ")}`)
    .join("\n");
  const repli = optionsRepli(modele);
  const reponse = await client.messages.parse(
    {
      model: modele,
      max_tokens: 4000,
      output_config: { format: zodOutputFormat(Paroles) },
      messages: [{ role: "user", content: `${consigneParoles(niche)}\n\n${liste}` }],
      ...repli.corps,
    },
    repli.requete,
  );
  if (!reponse.parsed_output) throw new Error(`extraction des commentaires invalide (${reponse.stop_reason})`);
  const brut = reponse.parsed_output;
  const paroles = verifierCitations(brut, commentaires);
  const total = (p) => p.douleurs.length + p.abandons.length + p.questions.length;
  return { paroles, rejetees: total(brut) - total(paroles), usage: reponse.usage };
}
