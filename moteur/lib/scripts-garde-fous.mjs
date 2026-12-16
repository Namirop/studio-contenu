// moteur/lib/scripts-garde-fous.mjs
// Ce qu'un script face caméra n'a pas le droit de faire, contrôlé par le code avant toute relecture : reprendre 8 mots de
// suite d'un créateur ou d'un de nos scripts, donner un chiffre que ses références n'autorisent pas, promettre autre chose
// que produit.yaml, nommer l'app ailleurs que dans sa phrase, dépasser la fourchette de longueur de compte.yaml.
// Tout est pur, sauf `construireIndexPlagiat`, qui lit les transcriptions de la veille.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { DOSSIER_MATIERES } from "../savoir/depuis-veille.mjs";
import { nombresEnLettres } from "./nombres.mjs";

/** Au-delà, la phrase ne se lit plus dans le champ de l'app (le montage en accepte 90). */
export const EXEMPLE_MAX = 80;
export const ACCROCHE_MOTS_MAX = 24; // « t'as » compte pour deux : environ 20 mots à l'œil
export const LIGNE_MOTS_MAX = 32;
export const LIGNES = [5, 10];
/** Sous cette part de ses mots pleins, l'exemple montré à l'écran n'est pas nommé par la voix. */
export const EXEMPLE_DIT_MIN = 0.6;
const NGRAMME_PLAGIAT = 8;
const NGRAMME_VARIETE = 10; // mots communs à partir desquels deux phrases sur l'app sont « la même »

// --- Mots, plagiat ------------------------------------------------------------------------------

const normaliser = (t) => String(t).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/œ/g, "oe").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
const motsDe = (t) => normaliser(t).split(" ").filter(Boolean);
export const compterMots = (t) => motsDe(t).length;
export const ngrammes = (t, n = NGRAMME_PLAGIAT) => { const m = motsDe(t); return Array.from({ length: Math.max(0, m.length - n + 1) }, (_, i) => m.slice(i, i + n).join(" ")); };

/**
 * Suites de 8 mots déjà dites : par les créateurs de la veille (grosse passe et matières des fiches) et par nous
 * (`nosTextes`). Map suite → « veille » ou « nous ».
 */
export function construireIndexPlagiat({ dataDir, dossierMatieres = DOSSIER_MATIERES, nosTextes = [] }) {
  const index = new Map();
  const ajouter = (texte, source) => { for (const g of ngrammes(texte)) if (!index.has(g)) index.set(g, source); };
  const chaque = (dossier, texte) => { if (existsSync(dossier)) for (const f of readdirSync(dossier).filter((x) => x.endsWith(".json"))) ajouter(texte(JSON.parse(readFileSync(join(dossier, f), "utf8"))) ?? "", "veille"); };
  chaque(join(dataDir, "analyse"), (a) => a?.texte_complet);
  chaque(dossierMatieres, (m) => (m.transcription ?? []).map((s) => s.text).join(" "));
  for (const t of nosTextes) ajouter(t, "nous");
  return index;
}

// --- Chiffres -----------------------------------------------------------------------------------

const MOT_NOMBRE = "(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille)";
const SUITE_NOMBRE = new RegExp(`\\b${MOT_NOMBRE}\\b(?:\\s(?:et\\s(?:un|une|onze)\\b|${MOT_NOMBRE}\\b))*`, "g");
/** Texte normalisé où les nombres en lettres sont en chiffres : « cinquante ans » et « 50 ans » s'y valent. */
const enChiffres = (t) => normaliser(String(t).replace(/%/g, " pourcent ")).replace(SUITE_NOMBRE, (s) => nombresEnLettres(s).join(" "));

/**
 * Nombres d'un texte que les `autorises` (champ `chiffres` des références) ne couvrent pas, avec le mot qui suit. « les
 * deux », « tous les deux » ne comptent rien.
 */
export function nombresHorsReferences(texte, autorises) {
  let t = ` ${enChiffres(String(texte).replace(/\b(les|des|aux|ces|tes|mes|nos) deux\b/gi, "$1 doubles"))} `;
  for (const a of autorises.map(enChiffres).sort((x, y) => y.length - x.length)) t = t.replaceAll(` ${a} `, " ok ");
  return [...t.matchAll(/(\S*\d\S*)\s(\S+)?|(pourcent)/g)].map((m) => `${m[1] ?? ""} ${m[2] ?? m[3] ?? ""}`.trim());
}

// --- Contrôles ----------------------------------------------------------------------------------

const nomme = (marque, t) => new RegExp(`\\b${marque}\\b`, "i").test(t);
/** La ligne qui parle de l'app. */
export const phraseProduit = (lignes, marque) => lignes.filter((l) => nomme(marque, l)).join(" ");

const MOTS_VIDES = new Set(["veut", "dire", "dans", "avec", "pour", "puis", "cette", "leur", "leurs", "sont", "chez", "elle", "elles", "comme", "deja", "presque", "aux", "les", "des", "une", "est"]);
/** Part des mots pleins de l'exemple que la voix a dits, au plus tard dans la ligne sur l'app. */
export function exempleDit(lignes, exemple, marque) {
  const i = lignes.findIndex((l) => nomme(marque, l));
  const dits = new Set(motsDe(lignes.slice(0, i < 0 ? lignes.length : i + 1).join(" ")));
  const pleins = [...new Set(motsDe(exemple))].filter((m) => m.length > 3 && !MOTS_VIDES.has(m));
  return pleins.length ? pleins.filter((m) => dits.has(m)).length / pleins.length : 1;
}

/** Ce qui vaut pour tout texte dit : plagiat, chiffres, signes. Rend la raison du refus, ou null. */
function refusCommun(texte, { index, chiffres }) {
  for (const g of ngrammes(texte)) if (index.has(g)) return `${index.get(g) === "nous" ? "déjà dit dans un de nos scripts" : "recopie un créateur"} (8 mots de suite) : « ${g} »`;
  const hors = nombresHorsReferences(texte, chiffres);
  if (hors.length) return `chiffre absent des références : « ${hors[0]} »`;
  if (/!/.test(texte)) return "point d'exclamation";
  if (/\p{Extended_Pictographic}/u.test(texte)) return "emoji";
  return null;
}

/** Refus des accroches et de l'exemple. `ctx` : { index, chiffres, marque, familles, nombre }. */
export function verifierAccroches({ accroches, exemple }, ctx) {
  const refus = [];
  if (accroches.length !== ctx.nombre) refus.push(`${ctx.nombre} accroches attendues, ${accroches.length} reçues`);
  if (new Set(accroches.map((a) => a.famille)).size !== accroches.length) refus.push("deux accroches de la même famille");
  for (const [i, a] of accroches.entries()) {
    const refuser = (raison) => refus.push(`accroche ${i + 1} : ${raison}`);
    const r = refusCommun(a.texte, ctx);
    if (r) refuser(r);
    if (!ctx.familles.includes(a.famille)) refuser(`famille inconnue « ${a.famille} »`);
    if (nomme(ctx.marque, a.texte)) refuser(`nomme ${ctx.marque}`);
    if (compterMots(a.texte) > ACCROCHE_MOTS_MAX) refuser(`${compterMots(a.texte)} mots, ${ACCROCHE_MOTS_MAX} au plus`);
    const deja = new Set(accroches.slice(0, i).flatMap((x) => ngrammes(x.texte, 4)));
    const commun = ngrammes(a.texte, 4).find((g) => deja.has(g));
    if (commun) refuser(`ressemble à une autre (« ${commun} »)`);
  }
  if (exemple.length > EXEMPLE_MAX) refus.push(`exemple : ${exemple.length} caractères, ${EXEMPLE_MAX} au plus`);
  if (nomme(ctx.marque, exemple)) refus.push(`exemple : nomme ${ctx.marque}`);
  const r = refusCommun(exemple, ctx);
  if (r) refus.push(`exemple : ${r}`);
  return refus;
}

/** Durée parlée, de la plus courte à la plus longue accroche, en secondes. */
export function dureeVersion(lignes, accroches, motsParSeconde) {
  const corps = compterMots(lignes.join(" "));
  const tous = accroches.map((a) => (corps + compterMots(a.texte)) / motsParSeconde);
  return [Math.min(...tous), Math.max(...tous)].map((x) => Math.round(x * 10) / 10);
}

/** Mots du corps qui tiennent dans la fourchette avec toutes les accroches : [min, max]. */
export function motsDuCorps(accroches, { duree_s: [min, max], mots_par_seconde: d }) {
  const n = accroches.map((a) => compterMots(a.texte));
  return [Math.ceil(min * d) - Math.min(...n), Math.floor(max * d) - Math.max(...n)];
}

/**
 * Refus du corps d'un script. `ctx` : { index, chiffres, marque, produit, accroches, exemple, reglages, acces, phrasesAvant }.
 * `acces` : mention d'accès attendue (texte de produit.yaml) ou null ; sans elle, aucune mention n'est admise.
 * `phrasesAvant` : phrases sur l'app des autres scripts.
 */
export function verifierCorps(lignes, ctx) {
  const refus = [];
  const texte = lignes.join(" ");
  const r = refusCommun(texte, ctx);
  if (r) refus.push(r);
  if (lignes.length < LIGNES[0] || lignes.length > LIGNES[1]) refus.push(`${lignes.length} lignes, ${LIGNES.join(" à ")} attendues`);
  for (const l of lignes) if (compterMots(l) > LIGNE_MOTS_MAX) refus.push(`ligne trop longue pour un plan (${compterMots(l)} mots, ${LIGNE_MOTS_MAX} au plus) : « ${l.slice(0, 50)}… »`);

  const citations = lignes.filter((l) => nomme(ctx.marque, l)).length;
  if (citations !== 1) refus.push(`${ctx.marque} doit être nommé dans une ligne et une seule (${citations})`);
  const phrase = phraseProduit(lignes, ctx.marque);
  if (phrase.split(/[.?…]+(?:\s|$)/).filter((x) => x.trim()).length > 1) refus.push(`la ligne sur ${ctx.marque} doit tenir en une phrase`);
  const interdit = ctx.produit.mots_interdits.find((m) => phrase.toLowerCase().includes(m.toLowerCase()));
  if (interdit) refus.push(`promesse hors liste : « ${interdit} »`);

  if (ctx.exemple && exempleDit(lignes, ctx.exemple, ctx.marque) < EXEMPLE_DIT_MIN) refus.push(`la voix ne nomme pas l'exemple montré à l'écran (« ${ctx.exemple} ») : il doit être dit, avec ses mots, au plus tard dans la ligne sur ${ctx.marque}`);

  const mentions = Object.values(ctx.produit.acces);
  const parle = normaliser(texte);
  if (ctx.acces && !parle.includes(normaliser(ctx.acces))) refus.push(`mention « ${ctx.acces} » attendue`);
  if (!ctx.acces && (mentions.some((m) => parle.includes(normaliser(m))) || texte.toLowerCase().includes(ctx.produit.domaine))) refus.push("mention d'accès (lien, adresse, essai) : aucune n'est prévue");

  // Mentions d'accès et formules du compte sont fixes : elles ne comptent pas comme une répétition.
  const sansFixes = (t) => [...mentions, ...(ctx.reglages.formules ?? [])].reduce((x, m) => x.replaceAll(normaliser(m), " "), normaliser(t));
  const avant = new Set(ctx.phrasesAvant.flatMap((p) => ngrammes(sansFixes(p), NGRAMME_VARIETE)));
  const reprise = ngrammes(sansFixes(phrase), NGRAMME_VARIETE).find((g) => avant.has(g));
  if (reprise) refus.push(`phrase sur ${ctx.marque} reprise d'un autre script : « ${reprise} »`);

  const [min, max] = motsDuCorps(ctx.accroches, ctx.reglages);
  const mots = compterMots(texte);
  if (mots < min || mots > max) refus.push(`${mots} mots, entre ${min} et ${max} attendus`);
  return refus;
}
