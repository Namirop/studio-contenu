// moteur/savoir/fiche.mjs
// Format d'une fiche de la base de savoir (PLAN-2026-12 §6.7), PUR : schéma du frontmatter, sections
// obligatoires, rendu et lecture du texte, empreinte du corps. La fiche est l'enregistrement : son frontmatter
// porte les données, son corps le texte ; il n'existe pas de base cachée ailleurs.

import { createHash } from "node:crypto";
import { parse, stringify } from "yaml";
import { z } from "zod";

/** Première ligne du frontmatter de toute fiche : savoir:check refuse un fichier qui ne la porte pas. */
export const EN_TETE = "# Généré par moteur/savoir — ne pas modifier à la main";

export const SECTIONS_CONTENU = ["Pourquoi il gagne", "Déroulé", "Ce qu'on en tire", "Paroles de spectateurs"];
/** Section ajoutée après coup, quand la matière a des commentaires (savoir/commentaires.mjs) : facultative. */
export const SECTION_RELEVE = "Ce que les gens relèvent";
export const SECTIONS_SERIE = ["La recette", "Relevés"];

/** Champs qui n'entrent jamais dans savoir/ : stats de nos posts, coûts, champs du registre des posts. */
export const CHAMPS_INTERDITS = ["vues_nous", "cout", "cout_usd", "canal", "cadre", "position_produit", "entonnoir", "inscriptions", "essais"];

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const releve = z.strictObject({
  le: date, vues: z.number().int().min(0), likes: z.number().int().min(0), partages: z.number().int().min(0),
  enregistrements: z.number().int().min(0), abonnes: z.number().int().min(0).nullable(),
});

const gagnant = z.strictObject({
  type: z.enum(["portee", "utilite"]),
  statut: z.enum(["confirme", "en_train_de_percer"]),
  ratio: z.number().positive(),
  base: z.number().int().positive(),
  critere: z.literal(3),
});
const idContenu = z.string().regex(/^[a-z]+-\d+$/);

export const SchemaContenu = z.strictObject({
  type: z.literal("contenu"),
  id: idContenu,
  plateforme: z.enum(["tiktok", "instagram"]),
  format: z.enum(["video", "carrousel"]),
  url: z.url(),
  createur: z.string().min(1),
  langue: z.string().regex(/^[a-z]{2}$/),
  domaine: z.string().min(1),
  cible: z.string().min(1),
  publie_le: date,
  vu_le: date,
  gagnant,
  releves: z.array(releve).min(1),
  patterns: z.strictObject({
    hook: z.string().nullable(),
    structure: z.string().nullable(),
    format: z.string().nullable(),
    traits: z.array(z.string()),
    public: z.string().nullable(),
    promesse: z.string().nullable(),
    ouverture: z.string().nullable(),
  }),
  etiquettes: z.strictObject({ hook: z.string(), structure: z.string(), format: z.string() }),
  hook: z.string().nullable(),
  texte_ecran: z.string().nullable(),
  duree_s: z.number().positive().nullable().optional(),
  slides: z.number().int().positive().nullable().optional(),
  couverture: z.string().nullable().optional(),
  legende: z.string().nullable().optional(),
  decouvert_par: z.enum(["grosse-passe", "mot-cle", "hashtag", "compte-suivi", "carrousels"]),
  /** Langue que Whisper entend dans la vidéo, en code ISO ; absente si la transcription vient des sous-titres. */
  langue_parlee: z.string().regex(/^[a-z]{2,3}$/).optional(),
  /** Motif, quand la transcription est inventée ou illisible (lib/matiere-douteuse.mjs) : la fiche ne sert pas de source. */
  matiere_douteuse: z.string().min(1).optional(),
  /** Pourquoi cette cible, en une phrase, et qui l'a donnée ; absents des fiches écrites avant que le tri ne rende sa raison. */
  raison_cible: z.string().min(1).optional(),
  cible_par: z.enum(["tri", "relecteur", "romain"]).optional(),
  /** Le relecteur et le tri ne s'accordent pas : la cible attend Romain (savoir/relire.mjs). */
  a_verifier: z.string().min(1).optional(),
  /** Raison, quand le contenu ne sert aucune cible : la fiche reste sur le disque mais ne compte plus nulle part. */
  hors_sujet: z.string().min(1).optional(),
  empreinte: z.string().regex(/^[0-9a-f]{16}$/),
});

/** Un gagnant réduit à une ligne dans une fiche qui en regroupe plusieurs. */
const regroupe = {
  id: idContenu, url: z.url(), format: z.enum(["video", "carrousel"]), publie_le: date, vu_le: date, gagnant,
  releves: z.array(releve).min(1), hook: z.string().nullable(), couverture: z.string().nullable(),
};

/** Fiche « série » : les gagnants d'une recette déjà décrite par assez de fiches détaillées (savoir/serie.mjs). */
export const SchemaSerie = z.strictObject({
  type: z.literal("serie"),
  id: z.string().regex(/^serie-[a-z0-9-]+$/),
  plateforme: z.enum(["tiktok", "instagram"]),
  createur: z.string().min(1),
  langue: z.string().regex(/^[a-z]{2}$/),
  domaine: z.string().min(1),
  cible: z.string().min(1),
  publie_le: date,
  vu_le: date,
  patterns: z.strictObject({ hook: z.string().nullable(), structure: z.string().nullable() }),
  etiquettes: z.strictObject({ hook: z.string(), structure: z.string() }),
  fiches: z.array(idContenu).min(1),
  contenus: z.array(z.strictObject(regroupe)).min(1),
  empreinte: z.string().regex(/^[0-9a-f]{16}$/),
});

/** Fiche « recette » : les gagnants, tous créateurs confondus, d'une recette très reprise (savoir/recette.mjs). */
export const SchemaRecette = z.strictObject({
  type: z.literal("recette"),
  id: z.string().regex(/^recette-[a-z0-9-]+$/),
  plateforme: z.enum(["tiktok", "instagram"]),
  langue: z.string().regex(/^[a-z]{2}$/),
  domaine: z.string().min(1),
  cible: z.string().min(1),
  publie_le: date,
  vu_le: date,
  patterns: z.strictObject({ hook: z.string().nullable(), structure: z.string().nullable() }),
  etiquettes: z.strictObject({ hook: z.string(), structure: z.string() }),
  fiches: z.array(idContenu).min(1),
  contenus: z.array(z.strictObject({ ...regroupe, createur: z.string().min(1) })).min(1),
  empreinte: z.string().regex(/^[0-9a-f]{16}$/),
});

/** La fiche est-elle gardée mais écartée de tout usage (matière douteuse, hors sujet) ? */
export const estEcartee = (donnees) => Boolean(donnees.matiere_douteuse || donnees.hors_sujet);

/** Schéma et sections obligatoires d'une fiche, selon son type. */
export const schemaDe = (donnees) => ({ serie: SchemaSerie, recette: SchemaRecette })[donnees?.type] ?? SchemaContenu;
/** La fiche regroupe-t-elle plusieurs gagnants (série d'un créateur, recette commune) ? */
export const regroupePlusieurs = (donnees) => ["serie", "recette"].includes(donnees?.type);
export const sectionsDe = (donnees) => (regroupePlusieurs(donnees) ? SECTIONS_SERIE : SECTIONS_CONTENU);

/** Empreinte du corps (16 premiers caractères du SHA-256, fins de ligne normalisées). */
export const empreinte = (corps) => createHash("sha256").update(corps.replace(/\r\n/g, "\n").trim()).digest("hex").slice(0, 16);

/** Corps Markdown depuis les sections, dans l'ordre donné ; la section facultative vient à la fin, si elle est là. */
export function rendreCorps(sections, ordre = SECTIONS_CONTENU) {
  return [...ordre, ...(sections[SECTION_RELEVE] ? [SECTION_RELEVE] : [])].map((titre) => `## ${titre}\n\n${(sections[titre] ?? "").trim()}\n`).join("\n");
}

/** Texte complet d'une fiche : en-tête, frontmatter (empreinte recalculée), corps. */
export function rendreFiche(donnees, corps) {
  const { empreinte: _ignoree, ...reste } = donnees;
  const fm = stringify({ ...reste, empreinte: empreinte(corps) }, { lineWidth: 0 }).trimEnd();
  return `---\n${EN_TETE}\n${fm}\n---\n\n${corps.trim()}\n`;
}

/** Lit une fiche : { enTete, donnees, corps, sections }. Une fiche sans frontmatter est une erreur. */
export function lireFiche(texte) {
  const m = texte.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) throw new Error("frontmatter absent");
  const enTete = m[1].split(/\r?\n/)[0].trim() === EN_TETE;
  const corps = m[2].trim();
  const sections = {};
  for (const bloc of corps.split(/^## /m).slice(1)) {
    const [titre, ...lignes] = bloc.split(/\r?\n/);
    sections[titre.trim()] = lignes.join("\n").trim();
  }
  return { enTete, donnees: parse(m[1]) ?? {}, corps, sections };
}

/**
 * Fusion d'une fiche existante avec une nouvelle version : les relevés s'ajoutent (un par date, le plus récent
 * gagne), les autres données sont remplacées. Le corps neuf remplace l'ancien seulement s'il est fourni ; il garde la
 * section facultative de l'ancien s'il n'en a pas : une réécriture du déroulé ne la perd pas. Pur.
 */
export function fusionner(existante, nouvelle) {
  if (!existante) return nouvelle;
  const parDate = new Map([...existante.donnees.releves, ...nouvelle.donnees.releves].map((r) => [r.le, r]));
  const releves = [...parDate.values()].sort((a, b) => a.le.localeCompare(b.le));
  const releve = existante.sections?.[SECTION_RELEVE];
  const corps = nouvelle.corps && releve && !nouvelle.corps.includes(`## ${SECTION_RELEVE}`) ? `${nouvelle.corps.trim()}\n\n## ${SECTION_RELEVE}\n\n${releve}\n` : nouvelle.corps ?? existante.corps;
  return { donnees: { ...existante.donnees, ...nouvelle.donnees, releves }, corps };
}
