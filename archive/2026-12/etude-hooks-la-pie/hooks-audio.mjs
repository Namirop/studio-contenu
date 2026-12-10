// moteur/lib/hooks-audio.mjs
// Hook audio (étude « hooks ») : mots horodatés des premières secondes (Groq whisper-large-v3-turbo, option
// `word`), puis mesures pures : temps avant le premier mot, premiers mots exacts, longueur de la 1re phrase,
// chiffre ou somme dit. Les segments déjà stockés (analyse/<id>.json) sont trop grossiers (blocs de ~30 s) pour
// donner le temps avant le premier mot. Sortie : sorties/hook-audio/<id>.json ; idempotent.
// Coût : whisper-large-v3-turbo ≈ 0,04 $ / h d'audio, soit ~0,0001 $ pour 12 s.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const FENETRE_AUDIO_S = 12;
export const PRIX_GROQ_PAR_S = 0.04 / 3600;

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mots horodatés des `FENETRE_AUDIO_S` premières secondes de `audio` (mp3). Rend { mots: [{mot,debut,fin}], texte }. */
export async function transcrireMots({ audio, cleGroq, tmpDir, id }) {
  mkdirSync(tmpDir, { recursive: true });
  const extrait = join(tmpDir, `${id}.mp3`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", audio, "-t", String(FENETRE_AUDIO_S), "-ac", "1", "-ar", "16000", "-b:a", "64k", extrait]);
  const octets = readFileSync(extrait);
  for (let essai = 0; essai < 6; essai++) {
    const fd = new FormData();
    fd.append("file", new Blob([octets]), "extrait.mp3");
    fd.append("model", "whisper-large-v3-turbo");
    fd.append("response_format", "verbose_json");
    fd.append("timestamp_granularities[]", "word");
    fd.append("language", "fr");
    fd.append("temperature", "0");
    const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${cleGroq}` }, body: fd });
    if (r.status === 429 || r.status >= 500) {
      const attente = Number(r.headers.get("retry-after")) || 15 * (essai + 1);
      await attendre(Math.min(attente, 120) * 1000);
      continue;
    }
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) throw new Error(`Groq HTTP ${r.status} : ${JSON.stringify(j).slice(0, 200)}`);
    return { mots: (j.words ?? []).map((w) => ({ mot: w.word.trim(), debut: w.start, fin: w.end })), texte: (j.text ?? "").trim() };
  }
  throw new Error("Groq : quota ou erreur persistante après 6 essais");
}

const NOMBRES = /\b(deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille|millions?|milliards?|centaines?|dizaines?)\b/i;

/** Un chiffre, un prix ou une somme est-il dit/écrit dans `texte` ? (chiffres, devises, %, nombres en lettres ≥ 2 ; « un/une » exclus : articles). */
export function contientChiffre(texte) {
  const t = texte ?? "";
  return /\d/.test(t) || /[€$%]/.test(t) || /\b(euros?|centimes?|pour ?cent|dollars?)\b/i.test(t) || NOMBRES.test(t);
}

/** Découpe à la première ponctuation forte (. ? ! …) ; rend { phrase, complete } (complete=false si la fenêtre se termine avant). */
export function premierePhrase(texte) {
  const m = (texte ?? "").trim().match(/^(.+?[.?!…]+)(\s|$)/s);
  return m ? { phrase: m[1].trim(), complete: true } : { phrase: (texte ?? "").trim(), complete: false };
}

const compterMots = (s) => (s.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;

/**
 * Mesures du hook audio. `mots` : mots horodatés (fenêtre FENETRE_AUDIO_S) ; `texteComplet` : transcription entière
 * (pour la 1re phrase quand elle dépasse la fenêtre) ; `dureeS` : durée de la vidéo.
 */
export function mesuresHookAudio({ mots, texteComplet = "" }) {
  if (!mots.length) return { premier_mot_s: null, premiers_mots: "", phrase1: "", phrase1_mots: 0, phrase1_duree_s: null, phrase1_complete: false, chiffre_verbal_3s: false, chiffre_verbal_phrase1: false, mots_3s: 0, texte_3s: "" };
  const texteFenetre = mots.map((w) => w.mot).join(" ");
  let { phrase, complete } = premierePhrase(texteFenetre);
  // Fenêtre trop courte pour finir la phrase : on la prend dans la transcription entière (même ponctuation Whisper).
  if (!complete && texteComplet) {
    const tc = premierePhrase(texteComplet);
    if (tc.complete && tc.phrase.length >= phrase.length) { phrase = tc.phrase; complete = true; }
  }
  const nMotsPhrase = compterMots(phrase);
  // Durée de la phrase : fin du mot qui clôt la phrase dans la fenêtre (ponctuation portée par le mot), sinon inconnue.
  let fin = null;
  if (complete) {
    const i = mots.findIndex((w) => /[.?!…]$/.test(w.mot));
    if (i >= 0) fin = mots[i].fin;
  }
  const mots3 = mots.filter((w) => w.debut < 3);
  const texte3 = mots3.map((w) => w.mot).join(" ");
  return {
    premier_mot_s: Math.round(mots[0].debut * 100) / 100,
    premiers_mots: mots.slice(0, 7).map((w) => w.mot).join(" "),
    phrase1: phrase,
    phrase1_mots: nMotsPhrase,
    phrase1_duree_s: fin == null ? null : Math.round((fin - mots[0].debut) * 100) / 100,
    phrase1_complete: complete,
    mots_3s: mots3.length,
    texte_3s: texte3,
    chiffre_verbal_3s: contientChiffre(texte3),
    chiffre_verbal_phrase1: contientChiffre(phrase),
    question_phrase1: /\?\s*$/.test(phrase),
  };
}

export const cheminHookAudio = (dataDir, id) => join(dataDir, "sorties", "hook-audio", `${id}.json`);

/** Calcule et écrit sorties/hook-audio/<id>.json (rien si déjà fait). Rend { cout, statut }. */
export async function produireHookAudio({ dataDir, id, cleGroq, analyse }) {
  const f = cheminHookAudio(dataDir, id);
  if (existsSync(f)) return { cout: 0, statut: "deja" };
  const audio = join(dataDir, "extraction", id, "audio.mp3");
  if (!existsSync(audio)) return { cout: 0, statut: "audio-manquant" };
  const { mots, texte } = await transcrireMots({ audio, cleGroq, tmpDir: join(dataDir, "extraction", "_tmp-hook-audio"), id });
  const m = mesuresHookAudio({ mots, texteComplet: analyse?.texte_complet ?? "" });
  mkdirSync(join(f, ".."), { recursive: true });
  writeFileSync(f, JSON.stringify({ id, fenetre_s: FENETRE_AUDIO_S, mots, texte_fenetre: texte, ...m }, null, 1));
  return { cout: FENETRE_AUDIO_S * PRIX_GROQ_PAR_S, statut: "ok" };
}
