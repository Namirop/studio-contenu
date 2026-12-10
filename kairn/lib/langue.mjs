// lib/langue.mjs
// La langue est un paramètre (--lang fr | en), pas une copie du projet. Tout ce qui change d'une
// langue à l'autre vit dans langues/<code>.json (lien, étiquettes fixes du gabarit, hashtags…) et
// dans regles-redaction.<code>.md (voix). Historique et sorties sont séparés par langue.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { cheminsCompte } from "../../moteur/lib/chemins.mjs";

const C = cheminsCompte("kairn");

export const LANGUES = ["fr", "en"];
export const TYPES = ["memo", "science"];

const Langue = z.object({
  code: z.enum(LANGUES),
  nom: z.string().min(1),
  public: z.string().min(1),
  regles: z.string().min(1),
  lien: z.string().min(1),
  etiquettes: z.object({ technique: z.string().min(1), reflexe: z.string().min(1) }),
  science: z.object({ mention: z.string().min(1), source: z.string().min(1), sources: z.string().min(1),
    tableau: z.array(z.string().min(1)).length(3) }), // en-tête de la tier list « revue »
  description: z.object({
    hashtags: z.object({
      nombre: z.number().int().min(1).max(8),
      toujours: z.array(z.string()),
      suggestions: z.array(z.string()),
    }),
    etudesCitees: z.string().min(1),
    illustrations: z.string().min(1),
  }),
  // Slide Kairn du type science. Captures : chemins relatifs à la banque d'assets (ASSETS_KAIRN, générée depuis
  // l'app) ; null = pas encore de capture dans cette langue (repli sur le français, signalé).
  kairn: z.object({
    etiquette: z.string().min(1),
    bio: z.string().min(1),
    lienCourt: z.string().min(1), // lien court de la bio TikTok (redirige avec la source UTM)
    captures: z.object({ depot: z.string().nullable(), question: z.string().nullable() }),
  }),
});

const cache = new Map();

/** Lit et valide langues/<code>.json (+ le texte des règles de rédaction de cette langue). */
export function lireLangue(racine, code = "fr") {
  const c = String(code).toLowerCase();
  if (!LANGUES.includes(c)) throw new Error(`langue inconnue : ${code} (attendu : ${LANGUES.join(" | ")})`);
  const cle = `${racine}|${c}`;
  if (cache.has(cle)) return cache.get(cle);
  const r = Langue.safeParse(JSON.parse(readFileSync(join(C.langues, `${c}.json`), "utf8")));
  if (!r.success) {
    const details = r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`langues/${c}.json invalide :\n${details}`);
  }
  const fichierRegles = join(C.voix, r.data.regles);
  const langue = { ...r.data, texteRegles: existsSync(fichierRegles) ? readFileSync(fichierRegles, "utf8") : "" };
  cache.set(cle, langue);
  return langue;
}

/** Valide un type de carrousel (--type memo | science). */
export function verifierType(type = "memo") {
  const t = String(type).toLowerCase();
  if (!TYPES.includes(t)) throw new Error(`type inconnu : ${type} (attendu : ${TYPES.join(" | ")})`);
  return t;
}
