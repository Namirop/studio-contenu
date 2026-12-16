// moteur/savoir/journal-relectures.mjs
// Journal des relectures de fiches, comptes/<compte>/relecture/relectures.jsonl, suivi par git et jamais réécrit : ce que
// le relecteur a lu, ce qui a changé (avant, après, raison), et les décisions de Romain. `annuler` (savoir/corriger.mjs)
// s'appuie sur lui, et le registre des cas jugés se reconstruit depuis lui.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

import { cheminsCompte } from "../lib/chemins.mjs";

/** Ce qu'une lecture rend, sans les idées à reprendre (rangées à part). */
const Lecture = z.strictObject({ cible: z.string(), certitude: z.enum(["sur", "limite"]), raison: z.string() });

export const SchemaLigne = z.strictObject({
  le: z.iso.datetime(), id: z.string().regex(/^\d+$/), par: z.enum(["relecteur", "romain"]), origine: z.string().min(1),
  /**
   * accord : le relecteur confirme la cible ; corrigee : sa cible l'emporte ; a-verifier : la fiche attend Romain ;
   * jugee : Romain a tranché ; annulee : Romain a défait un changement.
   */
  issue: z.enum(["accord", "corrigee", "a-verifier", "jugee", "annulee"]),
  de: z.string(), vers: z.string(), raison: z.string().nullable(),
  /** Raison que la fiche portait avant : ce qui a trompé le tri, pour l'apprentissage. */
  raison_avant: z.string().optional(),
  lectures: z.array(Lecture).optional(),
  jugement: z.strictObject({ cible: z.string().nullable(), aussi: z.array(z.string()).default([]), exclues: z.array(z.string()).default([]), incertain: z.boolean().default(false) }).optional(),
});

const fichierDe = (compte) => join(cheminsCompte(compte).relecture, "relectures.jsonl");

export const lireJournal = (compte = "kairn", fichier = fichierDe(compte)) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => SchemaLigne.parse(JSON.parse(l))) : []);

export function noterRelecture(ligne, compte = "kairn", fichier = fichierDe(compte)) {
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify(SchemaLigne.parse(ligne))}\n`);
}

/** Dernière ligne de chaque contenu. Pur. */
export const dernieres = (journal) => new Map(journal.map((l) => [l.id, l]));

/** Contenus que Romain a tranchés : aucun modèle n'y touche plus. Pur. */
export const tranchesParRomain = (journal) => new Set(journal.filter((l) => l.par === "romain" && l.jugement).map((l) => l.id));
