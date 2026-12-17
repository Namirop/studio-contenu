// moteur/lib/produit.mjs
// Seul module qui lit comptes/<compte>/regles/produit.yaml : ce qu'on a le droit d'affirmer sur l'app, par langue.
// Les clés de `depots` doivent être des cibles de compte.yaml.
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";
import { cheminsCompte } from "./chemins.mjs";
import { lireCompte } from "./compte.mjs";

const Texte = z.string().min(1);
const ParLangue = z.object({
  fait: Texte,
  acces: z.record(z.string(), Texte),
  nest_pas: z.array(Texte).min(1),
  interdits: z.array(Texte).min(1),
  voix: z.object({ adresse: Texte, phrases_simples: z.boolean(), pas_emoji: z.boolean(), pas_exclamation_texte_ecran: z.boolean() }),
  mots_interdits: z.array(Texte).min(1),
});

// `questions` : 2 ou 3 questions cadrées qui tournent d'un post à l'autre ; `question` sert de repli.
const Captures = z.object({ question: Texte.nullable(), questions: z.array(Texte).min(1).optional() });
// DA b : `titres` tournent d'un post à l'autre ; corps = « <colle> <suite> ».
const SlideLangue = z.object({ etiquette: Texte, appel: Texte, captures: Captures, colle: Texte, suite: Texte, titres: z.array(Texte).min(2) });
const Position = z.number().int().min(3).max(6);
const SlideProduit = z.object({
  position: Position,
  fr: SlideLangue,
  en: SlideLangue,
  // Remplacements par cible : position, et par langue n'importe quel champ (captures champ par champ).
  cibles: z.record(z.string(), z.object({
    position: Position.optional(),
    fr: SlideLangue.partial().extend({ captures: Captures.partial().optional() }).optional(),
    en: SlideLangue.partial().extend({ captures: Captures.partial().optional() }).optional(),
  }).strict()),
});

export const SchemaProduit = z.object({
  domaine: Texte,
  depots: z.object({ fr: z.record(z.string(), Texte), en: z.record(z.string(), Texte) }),
  fr: ParLangue,
  en: ParLangue,
  slide_produit: SlideProduit,
}).strict();

/** Valide un produit (déjà parsé) contre les cibles du compte ; lève avec la liste des écarts. */
export function validerProduit(brut, cibles, nom = "produit") {
  const r = SchemaProduit.safeParse(brut);
  const ecarts = r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`);
  if (r.success) {
    for (const langue of ["fr", "en"]) {
      for (const cible of Object.keys(r.data.depots[langue])) if (!cibles.includes(cible)) ecarts.push(`depots.${langue}.${cible} : cible inconnue de compte.yaml`);
      for (const cible of cibles) if (!r.data.depots[langue][cible]) ecarts.push(`depots.${langue} : la cible ${cible} manque`);
    }
    for (const cible of Object.keys(r.data.slide_produit.cibles)) if (!cibles.includes(cible)) ecarts.push(`slide_produit.cibles.${cible} : cible inconnue de compte.yaml`);
  }
  if (ecarts.length) throw new Error(`${nom} invalide :\n${ecarts.map((e) => `  - ${e}`).join("\n")}`);
  return r.data;
}

const cache = new Map();

/** Produit entier du compte, validé. */
export function lireProduit(compte = "kairn") {
  if (!cache.has(compte)) {
    const brut = parse(readFileSync(cheminsCompte(compte).produit, "utf8"));
    cache.set(compte, validerProduit(brut, Object.keys(lireCompte(compte).cibles), `comptes/${compte}/regles/produit.yaml`));
  }
  return cache.get(compte);
}

/** Vue d'une langue, à plat : { domaine, depots, fait, acces, nest_pas, interdits, voix, mots_interdits }. */
export function produitPourLangue(compte = "kairn", langue = "fr") {
  const p = lireProduit(compte);
  if (!p[langue]) throw new Error(`produit : langue ${langue} absente`);
  return { domaine: p.domaine, depots: p.depots[langue], ...p[langue] };
}

/**
 * Réglages de la slide produit pour une langue et une cible : { position, renvoi, etiquette, appel, titres, colle,
 * suite, captures, depot, promesse }. Le lien court de la dernière slide dépend du canal : lienCourt() de compte.mjs. `cible` absente ou inconnue du compte : réglages par défaut de la langue, sans
 * promesse ni dépôt propres. `renvoi` = numéro du mécanisme qui précède la slide (position − 2).
 */
export function slideProduit(compte = "kairn", langue = "fr", cible = null) {
  const p = lireProduit(compte);
  const s = p.slide_produit;
  const cibles = lireCompte(compte).cibles;
  const connue = cible && cibles[cible] ? cible : null;
  const r = connue ? s.cibles[connue] ?? {} : {};
  const base = s[langue];
  if (!base) throw new Error(`slide produit : langue ${langue} absente`);
  const propre = r[langue] ?? {};
  const position = r.position ?? s.position;
  return {
    position, renvoi: position - 2, cible: connue,
    etiquette: propre.etiquette ?? base.etiquette, appel: propre.appel ?? base.appel,
    titres: propre.titres ?? base.titres, colle: propre.colle ?? base.colle, suite: propre.suite ?? base.suite,
    captures: { ...base.captures, ...(propre.captures ?? {}) },
    depot: connue ? p.depots[langue][connue] : null,
    promesse: connue ? cibles[connue].promesse[langue] : null,
  };
}
