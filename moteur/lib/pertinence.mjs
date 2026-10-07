// lib/pertinence.mjs
// Tri de tous les messages collectés, en un appel par lot de 50 : pertinent ou non pour la
// veille, et langue du texte. Texte seul, modèle léger (Haiku).
//
// Critère : un contenu est pertinent si la personne visée apprend ou veut retenir des
// connaissances : lecture, études, examens, langues. Sont exclus les enfants et leurs parents,
// le B2B, les savoir-faire (instrument, cuisine, formation manuelle), la vente de livres,
// l'orientation professionnelle et les webinaires carrière.
//
// CRITERE_VERSION change à chaque révision du critère : les verdicts rendus sous une version
// précédente sont ignorés et les messages retriés.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { optionsRepli } from "./analyse.mjs";

const TAILLE_LOT = 50;
export const CRITERE_VERSION = 2;

const Tri = z.object({
  resultats: z.array(
    z.object({
      n: z.number().int(),
      langue: z.string().describe("Code ISO 639-1 de la langue du texte (fr, en, es…), « xx » si indéterminable"),
      pertinent: z.boolean(),
    }),
  ),
});

const CONSIGNE = `Tu tries des publicités pour une veille concurrentielle.

Une pub est pertinente si la personne qu'elle vise apprend ou veut retenir des connaissances : lecture et résumés de livres, études, révisions, préparation d'examens et de concours, apprentissage des langues. Le produit peut être une app, un livre, une formation, un cours ou un outil de révision. Les langues en font pleinement partie.

Elle n'est pas pertinente :
- si elle vise des enfants ou leurs parents (soutien scolaire du primaire, tables de multiplication, apprentissage de la lecture pour enfants…) ;
- si elle vise des entreprises, ou des enseignants dans leur métier (outils de préparation de cours, logiciels professionnels) ;
- si elle enseigne un savoir-faire plutôt que des connaissances (instrument de musique, cuisine, pâtisserie, formation manuelle ou artisanale, sport…) ;
- si elle vend des livres (librairie, livres d'occasion) plutôt qu'une façon d'apprendre ou de retenir ;
- si elle porte sur l'orientation professionnelle, la recherche d'emploi ou d'alternance, ou si c'est un webinaire carrière ;
- si le produit n'a rien à voir avec apprendre ou retenir, même quand le texte emploie « oublier », « retenir » ou « réviser » (voyage, alimentation, banque, bricolage, entretien auto, mode, outil bureautique généraliste…).

Pour chaque pub numérotée, donne aussi la langue de son texte.`;

/**
 * `messages` : [{ annonceur, texte }]. Rend `{ decisions: [{ pertinent, langue }], usages }` dans
 * le même ordre. Un message oublié par le modèle est gardé, langue inconnue : mieux vaut une ligne
 * de trop qu'un angle manqué.
 */
export async function trierPertinence({ messages, modele, cleApi }) {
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
        messages: [{ role: "user", content: `${CONSIGNE}\n\n${liste}` }],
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
