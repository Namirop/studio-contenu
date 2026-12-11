// moteur/savoir/enrichir.mjs
// Déroulé d'une fiche de contenu écrit par `claude -p` (abonnement, 0 $), UNIQUEMENT à partir des données déjà
// collectées : transcription horodatée (Whisper, donnees/banc/<nom>/analyse/) et décomposition plan par plan quand
// elle existe (sorties/niveau3/). Garde-fous en code : chaque étape tombe dans la durée de la vidéo, et aucun chiffre
// absent des sources n'est accepté (relance une fois, sinon erreur). La fiche garde un déroulé paraphrasé, jamais la
// transcription entière (PLAN-2026-12 §6.7). Les réponses sont gardées en cache hors git : relancer ne rappelle pas.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { appelCli } from "../lib/claude-cli.mjs";

export const MODELE = "claude-sonnet-5";
const VERSION = "deroule-1";

export const SCHEMA_DEROULE = {
  type: "object",
  additionalProperties: false,
  required: ["etapes"],
  properties: {
    etapes: {
      type: "array", minItems: 2, maxItems: 10,
      items: {
        type: "object", additionalProperties: false, required: ["debut_s", "description"],
        properties: { debut_s: { type: "number", minimum: 0 }, description: { type: "string", minLength: 10, maxLength: 260 } },
      },
    },
  },
};

const SYSTEME = [
  "Tu décris le déroulé d'une vidéo TikTok pour une base de savoir de créateurs de contenu.",
  "Tu n'utilises QUE les données fournies : la transcription horodatée et, si elle est là, la décomposition plan par plan.",
  "Tu n'inventes rien : aucun fait, aucun chiffre, aucun plan qui n'y figure pas. Si une partie est floue, tu la décris de façon générale.",
  "Pour chaque étape : la seconde où elle commence, puis ce qui se passe en une phrase (ce qui est dit, montré, ou écrit à l'écran).",
  "Tu paraphrases ; une citation exacte reste sous dix mots, entre guillemets français. Tu écris en français, au présent.",
].join(" ");

/** Sources textuelles d'un contenu : transcription horodatée et décomposition, en lignes lisibles. Pur. */
export function sources({ analyse, niveau3 }) {
  const transcription = (analyse?.transcription ?? []).map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)} s] ${s.text.trim()}`);
  const plans = (niveau3?.chronologie ?? []).map((s) => `[${s.debut_s}-${s.fin_s} s] voit : ${s.voit ?? ""}${s.texte_ecran ? ` · écran : ${s.texte_ecran}` : ""}`);
  return { transcription, plans, duree: analyse?.duree_s ?? null };
}

/** Consigne envoyée au modèle. Pur. */
export function consigneDeroule({ etiquettes, src }) {
  return [
    `Vidéo de ${src.duree ? Math.round(src.duree) : "?"} s. Structure repérée : « ${etiquettes.structure} ». Hook : « ${etiquettes.hook} ».`,
    "", "TRANSCRIPTION HORODATÉE :", ...src.transcription,
    ...(src.plans.length ? ["", "DÉCOMPOSITION PLAN PAR PLAN :", ...src.plans] : ["", "(Pas de décomposition plan par plan : décris d'après la transcription seule.)"]),
    "", "Rends 3 à 8 étapes, dans l'ordre, qui couvrent toute la vidéo.",
  ].join("\n");
}

const nombres = (t) => (t.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(",", "."));

/**
 * Écarts d'un déroulé face à ses sources : étape hors de la durée, ordre non croissant, chiffre absent des sources
 * (les nombres écrits en lettres dans la transcription ne valent pas pour des chiffres). Pur ; [] si tout va bien.
 */
export function ecartsDeroule(sortie, src) {
  const ecarts = [];
  const texteSources = [...src.transcription.map((l) => l.replace(/^\[[^\]]*\]\s*/, "")), ...src.plans.map((l) => l.replace(/^\[[^\]]*\]\s*/, ""))].join(" ");
  const permis = new Set(nombres(texteSources));
  let avant = -1;
  for (const e of sortie.etapes) {
    if (src.duree && e.debut_s > src.duree + 1) ecarts.push(`étape à ${e.debut_s} s après la fin (${Math.round(src.duree)} s)`);
    if (e.debut_s < avant) ecarts.push(`étape à ${e.debut_s} s avant la précédente`);
    avant = e.debut_s;
    for (const n of nombres(e.description)) if (!permis.has(n)) ecarts.push(`chiffre « ${n} » absent des sources`);
  }
  return ecarts;
}

/** Déroulé Markdown depuis les étapes validées. Pur. */
export const derouleMarkdown = (etapes) => etapes.map((e) => `- ${String(Math.round(e.debut_s * 10) / 10).replace(".", ",")} s : ${e.description.trim()}`).join("\n");

/**
 * Déroulé d'un contenu, par cache ou par `claude -p`. Rend le Markdown, ou null si aucune transcription n'existe
 * (la fiche porte alors « non collecté »). `appeler` est remplaçable pour les tests.
 */
export async function enrichirDeroule({ id, etiquettes, analyse, niveau3, dossierCache, appeler = appelCli }) {
  const src = sources({ analyse, niveau3 });
  if (!src.transcription.length && !src.plans.length) return null;
  const consigne = consigneDeroule({ etiquettes, src });
  const cle = createHash("sha256").update([VERSION, MODELE, SYSTEME, consigne].join("\n")).digest("hex").slice(0, 16);
  const fichier = join(dossierCache, `${id}-${cle}.json`);
  if (existsSync(fichier)) return derouleMarkdown(JSON.parse(readFileSync(fichier, "utf8")).etapes);

  let sortie = null;
  let ecarts = [];
  for (let essai = 0; essai < 2; essai++) {
    const relance = ecarts.length ? `\n\nTa réponse précédente a été refusée : ${ecarts.join(" ; ")}. Corrige sans rien inventer.` : "";
    // Un délai dépassé arrive sur une CLI chargée : un second appel suffit en général.
    const appel = () => appeler({ systeme: SYSTEME, consigne: consigne + relance, modele: MODELE, schema: SCHEMA_DEROULE });
    ({ resultat: sortie } = await appel().catch((e) => (/délai/.test(e.message) ? appel() : Promise.reject(e))));
    ecarts = ecartsDeroule(sortie, src);
    if (!ecarts.length) break;
  }
  if (ecarts.length) throw new Error(`déroulé de ${id} refusé deux fois : ${ecarts.join(" ; ")}`);
  mkdirSync(dossierCache, { recursive: true });
  writeFileSync(fichier, JSON.stringify(sortie, null, 1));
  return derouleMarkdown(sortie.etapes);
}
