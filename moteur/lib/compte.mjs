// moteur/lib/compte.mjs
// Seul module qui lit comptes/<compte>/compte.yaml : marque, canaux, cibles, listes fermées du registre des posts,
// plafonds. Le schéma refuse une config incohérente (canal dans une langue que la marque n'a pas, liste vide…).
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import { cheminsCompte } from "./chemins.mjs";

const Langue = z.enum(["fr", "en"]);
const ParLangue = z.object({ fr: z.string().min(1), en: z.string().min(1) });
const Identifiant = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "minuscules, chiffres et tirets");

const Canal = z.object({
  plateforme: z.enum(["tiktok", "instagram"]),
  langue: Langue,
  compte: z.string().regex(/^@/).nullable(),
  lien_court: z.string().min(1),
  arrivee: Identifiant,
  heures: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1),
  hashtags: z.object({ nombre: z.number().int().min(1).max(8), toujours: z.array(z.string()), suggestions: z.array(z.string()) }),
});

const Cible = z.object({
  statut: z.enum(["test", "historique"]),
  geste: ParLangue,
  public: ParLangue,
  promesse: ParLangue,
});

export const SchemaCompte = z
  .object({
    marque: z.object({ nom: z.string().min(1), domaine: z.string().min(1), domaine_savoir: Identifiant, langues: z.array(Langue).min(1) }),
    canaux: z.record(Identifiant, Canal),
    cibles: z.record(Identifiant, Cible),
    formats: z.array(Identifiant).min(1),
    cadres: z.record(Identifiant, z.string().min(1)),
    familles_hook: z.array(Identifiant).min(1),
    variantes: z.array(Identifiant),
    apify: z.object({ ordre_cles: z.array(z.string().regex(/^[A-Z][A-Z0-9_]*$/)).min(1) }),
    plafonds: z.record(z.string(), z.number().positive()),
  })
  .superRefine((c, ctx) => {
    for (const [id, canal] of Object.entries(c.canaux)) {
      if (!c.marque.langues.includes(canal.langue)) ctx.addIssue({ code: "custom", path: ["canaux", id, "langue"], message: `langue ${canal.langue} absente de marque.langues` });
    }
    const arrivees = Object.values(c.canaux).map((x) => x.arrivee);
    if (new Set(arrivees).size !== arrivees.length) ctx.addIssue({ code: "custom", path: ["canaux"], message: "deux canaux ont la même arrivée" });
    if (!Object.values(c.cibles).some((x) => x.statut === "test")) ctx.addIssue({ code: "custom", path: ["cibles"], message: "aucune cible en test" });
  });

/** Valide un objet compte (déjà parsé) ; lève avec la liste des écarts. */
export function validerCompte(brut, nom = "compte") {
  const r = SchemaCompte.safeParse(brut);
  if (!r.success) throw new Error(`${nom} invalide :\n${r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n")}`);
  return r.data;
}

const cache = new Map();

/** Lit et valide comptes/<compte>/compte.yaml (mis en cache pour la durée du processus). */
export function lireCompte(compte = "kairn") {
  if (!cache.has(compte)) {
    const chemin = cheminsCompte(compte).compte;
    cache.set(compte, validerCompte(parse(readFileSync(chemin, "utf8")), `comptes/${compte}/compte.yaml`));
  }
  return cache.get(compte);
}

/** Lien court du canal d'une plateforme dans une langue (ex. instagram + en → kairn.me/en/ig). */
export function lienCourt(compte, plateforme, langue) {
  const canal = Object.values(lireCompte(compte).canaux).find((c) => c.plateforme === plateforme && c.langue === langue);
  if (!canal) throw new Error(`aucun canal ${plateforme} en ${langue} dans comptes/${compte}/compte.yaml`);
  return canal.lien_court;
}

/** Listes fermées du registre : une valeur hors liste fait échouer l'écriture d'un post. */
export function listesFermees(c) {
  return {
    canaux: Object.keys(c.canaux),
    cibles: Object.keys(c.cibles),
    formats: c.formats,
    cadres: Object.keys(c.cadres),
    familles_hook: c.familles_hook,
    variantes: c.variantes,
  };
}
