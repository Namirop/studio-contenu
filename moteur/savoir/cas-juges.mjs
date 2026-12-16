// moteur/savoir/cas-juges.mjs
// Registre des cas jugés : un contenu, sa bonne cible, la raison, et qui a tranché (Romain ou le relecteur). Il sert à
// mesurer un tri et à éprouver une règle avant de l'appliquer (savoir/apprendre.mjs). Un seul fichier,
// donnees/relecture/<compte>/cas-juges.jsonl : hors git, parce qu'il porte les paroles de vidéos d'autrui et que le dépôt
// est public. Les décisions elles-mêmes sont suivies par git, sans le contenu, dans le journal des relectures
// (savoir/journal-relectures.mjs) ; `reconstruire` refait le registre depuis ce journal et les avis du banc.
// Une décision de Romain prime toujours : aucun modèle ne la remplace (`poserCas`).
//
//   node savoir/cas-juges.mjs reconstruire [--compte kairn]     (gratuit, n'écrit que le registre)

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

import { BRUT_TIKTOK, cheminsBanc, cheminsCompte } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { AUCUNE } from "../lib/tri-cibles.mjs";
import { DOSSIER_MATIERES } from "./depuis-veille.mjs";
import { ecrireAtomique } from "./ecrire.mjs";
import { listerFiches } from "./index.mjs";
import { lireJournal } from "./journal-relectures.mjs";
import { contenuDeFiche } from "./matiere.mjs";

export const ROMAIN = "romain";
export const RELECTEUR = "relecteur";
const PAROLES_MAX = 6000;

export const SchemaCas = z.strictObject({
  id: z.string().regex(/^\d+$/), lien: z.string().nullable(), createur: z.string().min(1),
  /** Bonne cible ; null quand Romain a seulement dit où le contenu ne va pas (`exclues`). */
  cible: z.string().min(1).nullable(), aussi: z.array(z.string()).default([]), exclues: z.array(z.string()).default([]),
  raison: z.string().nullable(), par: z.enum([ROMAIN, RELECTEUR]), le: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), origine: z.string().min(1),
  /** Romain a hésité : le cas compte, mais se lit à part. */
  incertain: z.boolean().default(false),
  contenu: z.strictObject({ format: z.string().nullable(), texte: z.string(), hashtags: z.array(z.string()), paroles: z.string(), ecrits: z.string() }),
}).refine((c) => c.cible || c.exclues.length, { message: "ni bonne cible, ni cible exclue" });

const fichierDe = (compte) => cheminsCompte(compte).casJuges;

export function lireCas(compte = "kairn", fichier = fichierDe(compte)) {
  return existsSync(fichier) ? readFileSync(fichier, "utf8").split("\n").filter(Boolean).map((l) => SchemaCas.parse(JSON.parse(l))) : [];
}
export function ecrireCas(cas, compte = "kairn", fichier = fichierDe(compte)) {
  ecrireAtomique(fichier, cas.map((c) => `${JSON.stringify(SchemaCas.parse(c))}\n`).join(""));
  // donnees/relecture/ naît ici : sans sa classe, donnees:check le refuse (docs/regles/donnees.md).
  const classe = join(dirname(fichier), "..", "CLASSE");
  if (fichier === fichierDe(compte) && !existsSync(classe)) writeFileSync(classe, "irremplacable\n");
}

/** Registre où `cas` a pris sa place, un par contenu. Un cas tranché par Romain n'est jamais remplacé par un modèle. Pur. */
export function poserCas(liste, cas) {
  const deja = liste.find((c) => c.id === cas.id);
  if (deja?.par === ROMAIN && cas.par !== ROMAIN) return liste;
  return deja ? liste.map((c) => (c.id === cas.id ? cas : c)) : [...liste, cas];
}

/** La cible rendue est-elle acceptable pour ce cas ? Pur. */
export const convient = (cas, cible) => (cas.cible ? cas.cible === cible || cas.aussi.includes(cible) : !cas.exclues.includes(cible));

/** Contenu d'un cas au format que lit le tri (lib/tri-cibles.mjs). Pur. */
export const contenuDeCas = (c) => ({ id: c.id, annonceur: `@${c.createur.replace(/^@/, "")}`, format: c.contenu.format, texte: c.contenu.texte, hashtags: c.contenu.hashtags, transcription: c.contenu.paroles ? [{ text: c.contenu.paroles }] : null, ecrits: c.contenu.ecrits });

/** Ce que le registre garde d'un contenu au format du tri. Pur. */
export const garderContenu = (c) => ({
  format: c.format ?? null, texte: c.texte ?? "", hashtags: c.hashtags ?? [], ecrits: c.ecrits ?? "",
  paroles: (c.transcription ?? []).map((s) => s.text).join(" ").replace(/\s+/g, " ").trim().slice(0, PAROLES_MAX),
});

/** Avis du tableau du banc ({ cibles, incertain }) en { cible, aussi }. Romain ajoute parfois une cible en toutes lettres. Pur. */
export function lireAvis(avis, connues) {
  const vues = avis.cibles.flatMap((t) => (connues.includes(t) ? [t] : connues.filter((c) => c !== AUCUNE && new RegExp(`\\b${c}\\b`, "i").test(t))));
  const [cible, ...aussi] = [...new Set(vues)];
  return { cible: cible ?? null, aussi, incertain: Boolean(avis.incertain) };
}

const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const AVIS = [["avis-romain.json", "banc-60", "2026-12-11"], ["avis-30.json", "banc-30", "2026-12-12"], ["avis-35.json", "banc-35", "2026-12-14"]];

/** Cas jugés par Romain sur le banc des mots-clés, avec ce que le tri avait lu de chaque vidéo. */
export function casDuBanc(compte = "kairn", dossier = join(BRUT_TIKTOK, "banc-motscles")) {
  if (!existsSync(join(dossier, "retris.jsonl"))) return [];
  const lus = new Map(readFileSync(join(dossier, "retris.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).map((x) => [x.id, x]));
  const connues = [...Object.keys(lireCompte(compte).cibles), AUCUNE];
  return AVIS.filter(([f]) => existsSync(join(dossier, f))).flatMap(([f, origine, le]) => Object.entries(lireJson(join(dossier, f))).flatMap(([id, avis]) => {
    const x = lus.get(id);
    const a = lireAvis(avis, connues);
    if (!x || !a.cible) return [];
    return [{ id, lien: x.lien ?? null, createur: x.createur.replace(/^@/, ""), ...a, exclues: [], raison: null, par: ROMAIN, le, origine, contenu: { format: null, texte: x.texte ?? "", hashtags: x.hashtags ?? [], paroles: x.paroles ?? "", ecrits: "" } }];
  }));
}

/**
 * Registre refait de zéro : avis du banc, puis décisions du journal dans l'ordre. Un contenu qui a une fiche prend la
 * matière complète de sa fiche, plus riche que ce que le premier tri avait lu.
 */
export function reconstruire(compte = "kairn", { fiches = listerFiches(), dossierMatieres = DOSSIER_MATIERES, dataDir = cheminsBanc(compte).dataDir, journal = lireJournal(compte), banc = casDuBanc(compte) } = {}) {
  const parId = new Map(fiches.filter((f) => f.donnees.type === "contenu").map((f) => [f.donnees.id.replace(/^tiktok-/, ""), f.donnees]));
  const contenu = (id) => { const d = parId.get(id); const c = d && contenuDeFiche(d, { dossierMatieres, dataDir }); return c ? garderContenu(c) : null; };
  let liste = banc.map((c) => ({ ...c, contenu: contenu(c.id) ?? c.contenu }));
  for (const l of journal.filter((x) => x.jugement)) {
    const d = parId.get(l.id);
    const deja = liste.find((c) => c.id === l.id);
    const garde = contenu(l.id) ?? deja?.contenu;
    if (!garde) continue;
    liste = poserCas(liste, { id: l.id, lien: d?.url ?? deja?.lien ?? null, createur: d?.createur ?? deja.createur, ...l.jugement, raison: l.raison ?? null, par: l.par, le: l.le.slice(0, 10), origine: l.origine, contenu: garde });
  }
  return liste.map((c) => SchemaCas.parse(c));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--compte");
  const compte = i >= 0 ? process.argv[i + 1] : "kairn";
  if (process.argv[2] !== "reconstruire") { console.error("usage : node savoir/cas-juges.mjs reconstruire [--compte kairn]"); process.exit(1); }
  const cas = reconstruire(compte);
  ecrireCas(cas, compte);
  console.log(`${cas.length} cas jugés : ${cas.filter((c) => c.par === ROMAIN).length} par Romain, ${cas.filter((c) => c.par === RELECTEUR).length} par le relecteur.`);
}
