// Transcription mot par mot (Groq whisper-large-v3, horodatage par mot) d'un fichier audio.
//   node montage/transcrire.mjs <audio.mp3> <sortie.json> [--langue fr]
// Clé : GROQ_API_KEY dans ../commun/.env. Le fichier doit faire moins de 25 Mo (mp3 16 kHz mono : ~50 min).

import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const env = Object.fromEntries(
  readFileSync(join(ICI, "..", "..", "commun", ".env"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const [audio, sortie] = process.argv.slice(2);
const langue = process.argv.includes("--langue") ? process.argv[process.argv.indexOf("--langue") + 1] : "fr";
if (!audio || !sortie) throw new Error("Usage : node montage/transcrire.mjs <audio.mp3> <sortie.json> [--langue fr]");

const fd = new FormData();
fd.append("file", new Blob([readFileSync(audio)]), basename(audio));
fd.append("model", "whisper-large-v3");
fd.append("response_format", "verbose_json");
fd.append("timestamp_granularities[]", "word");
fd.append("timestamp_granularities[]", "segment");
fd.append("language", langue);
fd.append("temperature", "0");
const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, body: fd });
const j = await r.json();
if (!r.ok) throw new Error(`Groq HTTP ${r.status} : ${JSON.stringify(j).slice(0, 300)}`);
writeFileSync(sortie, JSON.stringify({ modele: "whisper-large-v3", duree: j.duration, texte: j.text, mots: (j.words ?? []).map((w) => ({ mot: w.word.trim(), debut: w.start, fin: w.end })), segments: (j.segments ?? []).map((s) => ({ debut: s.start, fin: s.end, texte: s.text.trim() })) }, null, 1));
console.log(`${(j.words ?? []).length} mots, ${j.duration} s → ${sortie}`);
