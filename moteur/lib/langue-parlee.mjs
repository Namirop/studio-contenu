// moteur/lib/langue-parlee.mjs
// Langue que Whisper entend dans une vidéo (champ `language` de sa réponse), et ce qu'on en fait. Le tri ne lit que la
// légende quand TikTok ne donne pas de sous-titres : un créateur qui parle une autre langue sous des légendes françaises
// passe pour français. Pur.
//   - ni une langue du compte, ni une cible où l'on enseigne une langue (veille.yaml, parole.cibles_autre_langue) : la
//     matière est douteuse ;
//   - son créateur est proposé à l'exclusion dans le bilan hebdomadaire (sources/hebdo.mjs). Rien n'est exclu sans Romain.
// Limite : Whisper ne connaît qu'une centaine de langues et range les autres sous une voisine, parfois sous l'anglais. Le
// contrôle de cohérence (lib/matiere-douteuse.mjs) reste donc nécessaire.

/** Noms anglais de Whisper (« haitian creole ») → code ISO ; la CLDR en donne l'essentiel, le reste est à lui. */
const CODES = new Map([["castilian", "es"], ["flemish", "nl"], ["haitian creole", "ht"], ["haitian", "ht"], ["valencian", "ca"], ["letzeburgesch", "lb"], ["pushto", "ps"], ["panjabi", "pa"], ["moldavian", "ro"], ["sinhalese", "si"], ["mandarin", "zh"], ["cantonese", "yue"], ["nynorsk", "nn"], ["tibetan", "bo"]]);
const enAnglais = new Intl.DisplayNames(["en"], { type: "language", fallback: "none" });
for (const a of "abcdefghijklmnopqrstuvwxyz") for (const b of "abcdefghijklmnopqrstuvwxyz") { const n = enAnglais.of(a + b)?.toLowerCase(); if (n && !CODES.has(n)) CODES.set(n, a + b); }

/** Code ISO d'une langue rendue par Whisper, en nom anglais ou déjà en code ; null si elle manque ou reste inconnue. */
export function codeLangue(brut) {
  const t = String(brut ?? "").trim().toLowerCase();
  return !t ? null : CODES.get(t) ?? (/^[a-z]{2,3}$/.test(t) ? t : null);
}

const enFrancais = new Intl.DisplayNames(["fr"], { type: "language" });
export const nomLangue = (code) => enFrancais.of(code);

/** Cette langue est-elle étrangère au compte pour cette cible ? Sans langue connue, non. */
export const langueEtrangere = (langue, { cible, langues, exemptees = [] }) => Boolean(langue) && !langues.includes(langue) && !exemptees.includes(cible);

/** Motif de matière douteuse dû à la langue parlée, ou null. */
export const motifLangue = (langue, o) => (langueEtrangere(langue, o) ? `langue parlée : ${nomLangue(langue)} d'après Whisper, hors des langues du compte` : null);

/**
 * Créateurs à proposer à l'exclusion : [{ createur, fiches, langues, raison }]. Deux indices : une fiche dans une langue
 * étrangère au compte, ou au moins deux fiches à la matière douteuse (Whisper range parfois une langue inconnue sous
 * l'anglais). `fiches` : frontmatters ; `exclus` : déjà dans la liste.
 */
export function createursAExclure(fiches, { langues, exemptees = [], exclus = new Set() }) {
  const douteuses = fiches.filter((d) => d.type === "contenu" && d.matiere_douteuse && !exclus.has(d.createur.toLowerCase()));
  return [...Map.groupBy(douteuses, (d) => d.createur)].map(([createur, l]) => {
    const etrangeres = [...new Set(l.filter((d) => langueEtrangere(d.langue_parlee, { cible: d.cible, langues, exemptees })).map((d) => d.langue_parlee))];
    return { createur, fiches: l.map((d) => d.id), langues: etrangeres, raison: etrangeres.length ? `parle ${etrangeres.map(nomLangue).join(", ")} d'après Whisper` : l.length >= 2 ? `${l.length} transcriptions inexploitables` : null };
  }).filter((x) => x.raison).sort((a, b) => b.fiches.length - a.fiches.length);
}
