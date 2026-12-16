// moteur/lib/sorties.mjs
// Réponses de Romain aux comptes proposés à la sortie (savoir/sorties-comptes.mjs), une par ligne dans
// comptes/<compte>/relecture/sorties-comptes.jsonl. Lu par lib/veille-compte.mjs : un « oui » retire le compte des suivis.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { cheminsCompte } from "./chemins.mjs";

const Ligne = z.strictObject({ le: z.iso.date(), compte: z.string().min(1), reponse: z.enum(["oui", "non"]), regardees: z.number().int(), scripts: z.number().int(), raison: z.string() });

export const fichierSorties = (compte) => join(cheminsCompte(compte).relecture, "sorties-comptes.jsonl");
export const lireSorties = (compte = "kairn", fichier = fichierSorties(compte)) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => Ligne.parse(JSON.parse(l))) : []);

/** Comptes sortis : ceux dont la dernière réponse est oui. Pur. */
export const comptesSortis = (reponses) => new Set([...new Map(reponses.map((r) => [r.compte, r.reponse]))].filter(([, r]) => r === "oui").map(([c]) => c));

/** Comptes TikTok de la veille après les sorties : un sorti n'est plus suivi, et n'est plus reproposé au suivi. Pur. */
export function sansSortis(tiktok, sortis) {
  if (!sortis.size) return tiktok;
  return { ...tiktok, comptes: tiktok.comptes.filter((c) => !sortis.has(c)), comptes_refuses: [...new Set([...tiktok.comptes_refuses, ...sortis])] };
}
