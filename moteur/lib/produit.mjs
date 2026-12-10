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

export const SchemaProduit = z.object({
  domaine: Texte,
  depots: z.object({ fr: z.record(z.string(), Texte), en: z.record(z.string(), Texte) }),
  fr: ParLangue,
  en: ParLangue,
}).passthrough(); // la slide produit (1.12) ajoute sa propre section, validée par son module

/** Valide un produit (déjà parsé) contre les cibles du compte ; lève avec la liste des écarts. */
export function validerProduit(brut, cibles, nom = "produit") {
  const r = SchemaProduit.safeParse(brut);
  const ecarts = r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`);
  if (r.success) {
    for (const langue of ["fr", "en"]) {
      for (const cible of Object.keys(r.data.depots[langue])) if (!cibles.includes(cible)) ecarts.push(`depots.${langue}.${cible} : cible inconnue de compte.yaml`);
      for (const cible of cibles) if (!r.data.depots[langue][cible]) ecarts.push(`depots.${langue} : la cible ${cible} manque`);
    }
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
