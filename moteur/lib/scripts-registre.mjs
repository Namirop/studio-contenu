// moteur/lib/scripts-registre.mjs
// Registre des scripts face caméra : comptes/<compte>/plans/scripts.jsonl, un script par ligne, suivi par git. Il garde ce
// qui a été écrit, les fiches de la base utilisées et celles jugées sans intérêt (elles décident des comptes à sortir,
// savoir/sorties-comptes.mjs), le choix de Romain et le lien du post. Les 10 scripts d'octobre y sont aussi, sous leur
// ancien identifiant : ils servent à ne pas se répéter.
// Quel modèle a écrit quelle version n'est pas dans le registre, mais dans scripts-cle.json.

import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";

import { cheminsCompte } from "./chemins.mjs";
import { ecrireAtomique } from "../savoir/ecrire.mjs";

const Id = z.string().min(1);
const Version = z.strictObject({
  lignes: z.array(z.string().min(1)), mots: z.number().int(), duree_s: z.tuple([z.number(), z.number()]),
  /** Fiches dont la version dit se servir, et pour quoi. */
  fiches: z.array(z.strictObject({ id: Id, pour: z.string() })),
  statut: z.enum(["ok", "a_verifier"]), alertes: z.array(z.string()), essais: z.number().int(),
});
/** « de_cote » : écrit, gardé, mais ni à lire ni à tourner. */
export const STATUTS = ["en_cours", "a_choisir", "a_tourner", "tourne", "publie", "de_cote", "abandonne"];
const Script = z.strictObject({
  numero: z.number().int().min(1), lot: z.string(), cree_le: z.iso.date(), langue: z.string(), cible: Id, sujet: Id, points: z.array(z.number().int()), idee: z.string(), raconter: z.string(), a_eviter: z.string().optional(), piste_exemple: z.string().optional(), exemple_impose: z.string().optional(), a_l_ecran: z.string().optional(), accroches_gardees: z.array(z.strictObject({ texte: z.string(), famille: z.string() })).optional(),
  refs: z.array(Id), statut: z.enum(STATUTS),
  matiere: z.strictObject({
    choisies: z.array(z.strictObject({ id: Id, createur: z.string().nullable(), cible: z.string(), langue: z.string(), quoi: z.string(), phrase: z.string(), force: z.number(), /** La phrase vient-elle des commentaires de la vidéo ? */ reaction: z.boolean().default(false), gabarit: z.string().nullable() })),
    autres_utiles: z.array(Id), sans_interet: z.array(Id), sans_reponse: z.number().int(),
  }).optional(),
  exemple: z.string().optional(),
  /** Ce que fait la ligne qui suit l'accroche, la même pour toutes. */
  suite: z.string().optional(),
  accroches: z.array(z.strictObject({ cle: z.string(), texte: z.string(), famille: z.string(), fiche: Id.nullable(), comment: z.string().nullable(), gardee: z.boolean().optional() })).optional(),
  versions: z.record(z.string(), Version).optional(),
  choix: z.strictObject({ le: z.iso.date(), accroche: z.string(), version: z.string() }).optional(),
  url: z.url().optional(), publie_le: z.iso.date().optional(),
});
const Ancien = z.strictObject({ id: Id, lot: z.string(), sujet: z.string(), statut: z.enum(STATUTS), texte: z.string(), url: z.url().optional() });
const Ligne = z.union([Script, Ancien]);

export const estAncien = (s) => s.numero === undefined;

export const lireScripts = (compte = "kairn", fichier = cheminsCompte(compte).scripts) => (existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => Ligne.parse(JSON.parse(l))) : []);
export const ecrireScripts = (scripts, compte = "kairn", fichier = cheminsCompte(compte).scripts) => ecrireAtomique(fichier, scripts.map((s) => `${JSON.stringify(Ligne.parse(s))}\n`).join(""));

/** Ajoute ou remplace un script (par son numéro). Pur. */
export const poserScript = (scripts, s) => (scripts.some((x) => x.numero === s.numero) ? scripts.map((x) => (x.numero === s.numero ? s : x)) : [...scripts, s]);

/** Script n° `numero`, ou une erreur qui liste les numéros connus. Pur. */
export function scriptNumero(scripts, numero) {
  const s = scripts.find((x) => x.numero === Number(numero));
  if (!s) throw new Error(`script ${numero} introuvable (${scripts.filter((x) => !estAncien(x)).map((x) => x.numero).join(", ") || "aucun script"})`);
  return s;
}

/** Textes parlés d'un script : l'ancien d'un bloc, sinon chaque accroche et chaque version. Pur. */
export const textesDe = (s) => (estAncien(s) ? [s.texte] : [...(s.accroches ?? []).map((a) => a.texte), ...Object.values(s.versions ?? {}).map((v) => v.lignes.join(" "))]);

/**
 * Fiches de la base dont un script se sert vraiment, celles que citent ses accroches et ses versions : [{ id, ou, pour }].
 * `pour` : ce qui en vient, dans les mots les plus courts donnés à l'écriture. Pur.
 */
export function fichesUtilisees(s) {
  const usages = [
    ...(s.accroches ?? []).filter((a) => a.fiche).map((a) => ({ id: a.fiche, ou: `accroche ${a.cle}`, pour: a.comment })),
    ...Object.entries(s.versions ?? {}).flatMap(([nom, v]) => v.fiches.map((f) => ({ id: f.id, ou: `version ${nom}`, pour: f.pour }))),
  ];
  return [...Map.groupBy(usages, (u) => u.id)].map(([id, us]) => ({ id, ou: [...new Set(us.map((u) => u.ou))], pour: us.map((u) => u.pour).filter(Boolean).sort((a, b) => a.length - b.length)[0] ?? null }));
}

/** Clé des versions : { "<numero>": { "<version>": modèle } }. */
export const lireCle = (compte = "kairn", fichier = cheminsCompte(compte).scriptsCle) => (existsSync(fichier) ? JSON.parse(readFileSync(fichier, "utf8")) : { _lire: "Quel modèle a écrit quelle version. Romain : ne pas ouvrir avant d'avoir noté les scripts." });
export const ecrireCle = (cle, compte = "kairn", fichier = cheminsCompte(compte).scriptsCle) => ecrireAtomique(fichier, `${JSON.stringify(cle, null, 2)}\n`);
