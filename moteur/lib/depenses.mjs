// moteur/lib/depenses.mjs
// Ce que la commande quotidienne a dépensé, noté après chaque appel payant dans donnees/journaux/depenses.jsonl. Un
// plafond « par jour » se lit ici : un second passage le même jour, ou un passage repris après une coupure, ne dispose
// que de ce qui reste.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { RACINE_STUDIO } from "./chemins.mjs";

export const FICHIER_DEPENSES = join(RACINE_STUDIO, "donnees", "journaux", "depenses.jsonl");

/** Jour local d'une date : « 2026-12-14 ». Pur. */
export const jourDe = (date) => { const d = new Date(date); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** Note une dépense. `poste` : decouverte, comptes_suivis… ; `quoi` : sonde, photo, base, rereleve, profil, fiche. */
export function noterDepense({ le, poste, quoi, detail = null, cout }, fichier = FICHIER_DEPENSES) {
  if (!(cout > 0)) return;
  mkdirSync(dirname(fichier), { recursive: true });
  appendFileSync(fichier, `${JSON.stringify({ le, poste, quoi, detail, cout: Math.round(cout * 1e5) / 1e5 })}\n`);
}

/** Dépenses d'un poste le jour de `date`, par nature, avec leur `total`. */
export function depenseDuJour(poste, date, fichier = FICHIER_DEPENSES) {
  const out = { total: 0 };
  if (!existsSync(fichier)) return out;
  for (const l of readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((x) => JSON.parse(x))) {
    if (l.poste !== poste || jourDe(l.le) !== jourDe(date)) continue;
    out[l.quoi] = (out[l.quoi] ?? 0) + l.cout;
    out.total += l.cout;
  }
  return out;
}
