// lib/pertinence.mjs
// Tri de tous les messages collectés, en un appel par lot de 50 : pertinent ou non pour la
// veille, et langue du texte. Texte seul, tâche « pertinence » de modeles.json.
//
// Le critère de pertinence est une donnée du compte (comptes/<compte>/veille.yaml, section pertinence) : le code
// n'en porte que l'enveloppe (numérotation, langue). Sa `version` change à chaque révision : les verdicts rendus
// sous une version précédente sont ignorés et les messages retriés.

import { z } from "zod";

import { appelerTache } from "./modeles.mjs";

const TAILLE_LOT = 50;
const LEGENDE_MAX = 2000;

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
 * `messages` : [{ annonceur, texte }]. Rend `{ decisions: [{ pertinent, langue }], coutUsd }` dans
 * le même ordre. Un message oublié par le modèle est gardé, langue inconnue : mieux vaut une ligne
 * de trop qu'un angle manqué.
 */
export async function trierPertinence({ messages, consigne }) {
  if (!consigne?.trim()) throw new Error("tri de pertinence sans consigne : section pertinence de veille.yaml absente");
  const decisions = [];
  const couts = [];
  for (let debut = 0; debut < messages.length; debut += TAILLE_LOT) {
    const lot = messages.slice(debut, debut + TAILLE_LOT);
    const liste = lot
      // Coupe par caractère, pas par unité UTF-16 : un emoji coupé en deux rend le JSON invalide.
      .map((m, n) => `${n}. [${m.annonceur}] ${Array.from((m.texte || "(sans texte)").replace(/\s+/g, " ")).slice(0, LEGENDE_MAX).join("")}`)
      .join("\n");
    const r = await appelerTache("pertinence", { consigne: `${consigne.trim()}\n\n${ENVELOPPE}\n\n${liste}`, schema: Tri, schemaNom: "tri", maxSortie: 8000 });
    couts.push(r.coutUsd);
    const parN = new Map(r.resultat.resultats.map((r) => [r.n, r]));
    lot.forEach((_, n) => {
      const d = parN.get(n);
      decisions.push({ pertinent: d?.pertinent ?? true, langue: d?.langue?.toLowerCase() ?? "xx" });
    });
  }
  return { decisions, coutUsd: couts.reduce((s, c) => s + c, 0) };
}
