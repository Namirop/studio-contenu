// lib/pertinence.mjs
// Tri de tous les messages collectés, en un appel par lot de 50 : pertinent ou non pour la
// veille, et langue du texte. Texte seul, modèle léger (Haiku).
//
// Le critère de pertinence est une donnée du compte (comptes/<compte>/veille.yaml, section pertinence) : le code
// n'en porte que l'enveloppe (numérotation, langue). Sa `version` change à chaque révision : les verdicts rendus
// sous une version précédente sont ignorés et les messages retriés.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { optionsRepli } from "./analyse.mjs";

const TAILLE_LOT = 50;

const Tri = z.object({
  resultats: z.array(
    z.object({
      n: z.number().int(),
      langue: z.string().describe("Code ISO 639-1 de la langue du texte (fr, en, es…), « xx » si indéterminable"),
      pertinent: z.boolean(),
    }),
  ),
});

const ENVELOPPE = "Pour chaque message numéroté, donne aussi la langue de son texte.";

/**
 * `messages` : [{ annonceur, texte }]. Rend `{ decisions: [{ pertinent, langue }], usages }` dans
 * le même ordre. Un message oublié par le modèle est gardé, langue inconnue : mieux vaut une ligne
 * de trop qu'un angle manqué.
 */
export async function trierPertinence({ messages, modele, cleApi, consigne }) {
  if (!consigne?.trim()) throw new Error("tri de pertinence sans consigne : section pertinence de veille.yaml absente");
  const client = new Anthropic({ apiKey: cleApi, maxRetries: 4 });
  const decisions = [];
  const usages = [];
  for (let debut = 0; debut < messages.length; debut += TAILLE_LOT) {
    const lot = messages.slice(debut, debut + TAILLE_LOT);
    const liste = lot
      // Coupe par caractère, pas par unité UTF-16 : un emoji coupé en deux rend le JSON invalide.
      .map((m, n) => `${n}. [${m.annonceur}] ${Array.from((m.texte || "(sans texte)").replace(/\s+/g, " ")).slice(0, 300).join("")}`)
      .join("\n");
    const repli = optionsRepli(modele);
    const reponse = await client.messages.parse(
      {
        model: modele,
        max_tokens: 8000,
        output_config: { format: zodOutputFormat(Tri) },
        messages: [{ role: "user", content: `${consigne.trim()}\n\n${ENVELOPPE}\n\n${liste}` }],
        ...repli.corps,
      },
      repli.requete,
    );
    if (!reponse.parsed_output) throw new Error(`tri de pertinence invalide (${reponse.stop_reason})`);
    usages.push({ modele, usage: reponse.usage });
    const parN = new Map(reponse.parsed_output.resultats.map((r) => [r.n, r]));
    lot.forEach((_, n) => {
      const r = parN.get(n);
      decisions.push({ pertinent: r?.pertinent ?? true, langue: r?.langue?.toLowerCase() ?? "xx" });
    });
  }
  return { decisions, usages };
}
