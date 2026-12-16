// moteur/lib/compte.mjs
// Seul module qui lit comptes/<compte>/compte.yaml : marque, canaux, cibles, listes fermées du registre des posts,
// plafonds. Le schéma refuse une config incohérente (canal dans une langue que la marque n'a pas, liste vide…).
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { RACINE_STUDIO, cheminsCompte } from "./chemins.mjs";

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
  hashtags: z.object({ nombre: z.number().int().min(1).max(8) }), // leur choix vient de la cible
});

const Hashtag = z.string().regex(/^#[\p{Ll}\p{N}_]+$/u, "hashtag en minuscules, sans espace");
const Hashtags = z.object({
  toujours: z.array(Hashtag),
  suggestions: z.array(Hashtag).min(1),
  reserves: z.array(Hashtag).default([]), // aucune autre cible ne peut les prendre (ex. #studytok pour le témoin)
});
const Voix = z.object({
  lecteur: z.string().min(1),
  scenes: z.array(z.string().min(1)).default([]),
  mots: z.array(z.string().min(1)).default([]),
  eviter: z.array(z.string().min(1)).default([]),
  ton: z.string().min(1).optional(),
  question: z.string().min(1).optional(), // question de la légende, et l'exemple de réponse qui la suit
  reponse: z.string().min(1).optional(),
});

// Stricte : une clé mal orthographiée (ex. `image_a_eviter`) est refusée au lieu d'être ignorée en silence.
const Cible = z
  .object({
    // observation : la cible sert à la veille et à la base de savoir, jamais au calendrier ni au registre des posts.
    statut: z.enum(["test", "historique", "observation"]),
    // La découverte la traite au rang des cibles en test, quel que soit son statut de publication.
    priorite_veille: z.boolean().default(false),
    geste: ParLangue,
    public: ParLangue,
    promesse: ParLangue,
    voix: z.object({ fr: Voix, en: Voix }),
    hashtags: z.object({ fr: Hashtags, en: Hashtags }),
    images_a_eviter: z.array(z.string().min(1)).default([]), // donnée au classement et aux requêtes d'images
  })
  .strict();

/** Scripts face caméra (lib/generateur.mjs) : répartition par cible, longueur, emprunts entre cibles. */
const Scripts = z
  .object({
    langue: Langue,
    repartition: z.record(Identifiant, z.number().int().positive()),
    duree_s: z.tuple([z.number().positive(), z.number().positive()]).refine(([a, b]) => a < b, "fourchette croissante attendue"),
    mots_par_seconde: z.number().positive(),
    accroches: z.number().int().min(1).max(6),
    emprunteuses: z.array(Identifiant).default([]),
    fiches_max: z.number().int().min(1).max(10),
    mentions_acces: z.array(Identifiant).default([]),
    formules: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const SchemaCompte = z
  .object({
    marque: z.object({ nom: z.string().min(1), domaine: z.string().min(1), domaine_savoir: Identifiant, langues: z.array(Langue).min(1) }),
    canaux: z.record(Identifiant, Canal),
    cibles: z.record(Identifiant, Cible),
    formats: z.array(Identifiant).min(1),
    cadres: z.record(Identifiant, z.string().min(1)),
    familles_hook: z.array(Identifiant).min(1),
    variantes: z.array(Identifiant),
    scripts: Scripts.optional(),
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
    for (const cible of [...Object.keys(c.scripts?.repartition ?? {}), ...(c.scripts?.emprunteuses ?? [])]) if (!c.cibles[cible]) ctx.addIssue({ code: "custom", path: ["scripts"], message: `cible inconnue : ${cible}` });
    // Une légende par carrousel et par langue : tous les canaux d'une langue demandent le même nombre de hashtags.
    for (const l of c.marque.langues) {
      const n = new Set(Object.values(c.canaux).filter((x) => x.langue === l).map((x) => x.hashtags.nombre));
      if (n.size > 1) ctx.addIssue({ code: "custom", path: ["canaux"], message: `canaux ${l} : nombres de hashtags différents` });
    }
    for (const [id, cible] of Object.entries(c.cibles)) {
      for (const l of ["fr", "en"]) {
        const h = cible.hashtags[l];
        for (const r of h.reserves) if (![...h.toujours, ...h.suggestions].includes(r)) ctx.addIssue({ code: "custom", path: ["cibles", id, "hashtags", l, "reserves"], message: `${r} réservé mais absent de ses hashtags` });
        for (const [autre, c2] of Object.entries(c.cibles)) {
          if (autre === id) continue;
          for (const t of [...h.toujours, ...h.suggestions]) {
            if (c2.hashtags[l].reserves.includes(t)) ctx.addIssue({ code: "custom", path: ["cibles", id, "hashtags", l], message: `${t} est réservé à la cible ${autre}` });
          }
        }
      }
    }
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

/**
 * Nos propres comptes de plateforme, tous comptes du studio confondus : Map nom (sans @, en minuscules) → { compte,
 * canaux: { <plateforme>: <canal> } }, un même nom pouvant servir sur plusieurs plateformes. Leurs stats n'entrent jamais dans la base de savoir partagée. Un canal sans nom (`compte: null`) n'y est pas.
 */
export function nosComptes(racine = RACINE_STUDIO) {
  const out = new Map();
  for (const d of readdirSync(join(racine, "comptes"), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith("_"))) {
    const f = join(racine, "comptes", d.name, "compte.yaml");
    if (!existsSync(f)) continue;
    for (const [canal, c] of Object.entries(parse(readFileSync(f, "utf8"))?.canaux ?? {})) {
      if (!c.compte) continue;
      const nom = c.compte.replace(/^@/, "").toLowerCase();
      out.set(nom, { compte: d.name, canaux: { ...out.get(nom)?.canaux, [c.plateforme]: canal } });
    }
  }
  return out;
}

/** Lien court du canal d'une plateforme dans une langue (ex. instagram + en → kairn.me/en/ig). */
export function lienCourt(compte, plateforme, langue) {
  const canal = Object.values(lireCompte(compte).canaux).find((c) => c.plateforme === plateforme && c.langue === langue);
  if (!canal) throw new Error(`aucun canal ${plateforme} en ${langue} dans comptes/${compte}/compte.yaml`);
  return canal.lien_court;
}

/** Cible connue du compte, sinon erreur qui liste les cibles possibles. */
export function cibleDuCompte(compte, cible) {
  const c = lireCompte(compte).cibles;
  if (!cible || !c[cible]) throw new Error(`cible inconnue : ${cible || "(aucune)"} (attendu : ${Object.keys(c).join(" | ")}, dans comptes/${compte}/compte.yaml)`);
  return c[cible];
}

/** Cibles que la veille sert d'abord : celles en test, et celles que le compte marque `priorite_veille`. */
export const ciblesPrioritaires = (compte) => new Set(Object.entries(compte.cibles).filter(([, c]) => c.statut === "test" || c.priorite_veille).map(([id]) => id));

/** Photos à écarter pour une cible (classement, requêtes d'images). Cible absente ou inconnue : liste vide. */
export function imagesAEviter(compte, cible) {
  return (cible && lireCompte(compte).cibles[cible]?.images_a_eviter) || [];
}

/** Hashtags de la légende d'une cible dans une langue : { nombre (celui des canaux de la langue), toujours, suggestions }. */
export function hashtagsCible(compte, cible, langue) {
  const canal = Object.values(lireCompte(compte).canaux).find((x) => x.langue === langue);
  if (!canal) throw new Error(`aucun canal en ${langue} dans comptes/${compte}/compte.yaml`);
  const { toujours, suggestions } = cibleDuCompte(compte, cible).hashtags[langue];
  return { nombre: canal.hashtags.nombre, toujours, suggestions };
}

/** Listes fermées du registre : une valeur hors liste fait échouer l'écriture d'un post. */
export function listesFermees(c) {
  return {
    canaux: Object.keys(c.canaux),
    // Une cible en observation ne se publie pas : elle n'entre pas dans les listes du registre des posts.
    cibles: Object.entries(c.cibles).filter(([, x]) => x.statut !== "observation").map(([id]) => id),
    formats: c.formats,
    cadres: Object.keys(c.cadres),
    familles_hook: c.familles_hook,
    variantes: c.variantes,
  };
}
