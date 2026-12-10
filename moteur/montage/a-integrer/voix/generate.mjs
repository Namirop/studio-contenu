// Génération des voix d'un épisode avec timings (ElevenLabs, PAYANT) + post-traitement local.
//
//   npm run voices -- --episode ep01            → génère les voix manquantes (avec confirmation)
//   npm run voices -- --episode ep01 --dry      → affiche seulement ce qui serait généré et le coût
//   npm run voices -- --episode ep01 --yes      → sans demander confirmation
//   npm run voices -- --episode ep01 --redo C3-1,C10-0   → force ces répliques
//   --max 2000                                  → plafond de caractères par lancement
//
// Fichiers : public/audio/<episode>/<case>-<n>.src.mp3 (sortie ElevenLabs, cache),
// <case>-<n>.json (timings bruts), <case>-<n>.mp3 (post-traité, lu au rendu), manifest.json.
// Cache : une réplique n'est regénérée que si son texte parlé, sa voix, son modèle ou ses
// réglages changent. Le post-traitement (pauses, niveau) est refait en local, sans crédit,
// quand ses réglages (`post` du rôle dans voices.json) changent.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { decode, encode, normalize, SAMPLE_RATE, tighten } from "./audio.mjs";
import { DIR, ROOT, api, loadKey, parseArgs, readJson, writeJson } from "./lib.mjs";
import { spokenText } from "./spoken.mjs";

// Post-traitement par défaut (surchargé par `post` dans voices.json)
const POST_DEFAULTS = { maxPauseSec: 0.3, gainDb: 0, targetDb: -20, tailNoiseMaxSec: 0.3 };

const args = parseArgs(process.argv.slice(2));
const episodeId = args.episode;
if (!episodeId || episodeId === true) {
  console.error("Usage : npm run voices -- --episode <id> [--dry] [--yes] [--redo C3-1] [--max 2000]");
  process.exit(1);
}
const MAX = Number(args.max ?? 2000);
const redo = new Set(String(args.redo ?? "").split(",").filter(Boolean));

const episodeFile = path.join(ROOT, "public", "episodes", episodeId, "episode.json");
const episode = readJson(episodeFile, null);
if (!episode) {
  console.error(`Épisode introuvable : ${episodeFile}`);
  process.exit(1);
}
const voices = readJson(path.join(DIR, "voices.json"), null);
if (!voices) {
  console.error("tools/voices/voices.json absent : faire le casting d'abord (npm run voices:pick).");
  process.exit(1);
}

const outDir = path.join(ROOT, "public", "audio", episodeId);
const manifestFile = path.join(outDir, "manifest.json");
const manifest = readJson(manifestFile, { episode: episodeId, lines: {} });

// Répliques dans l'ordre de la case : cartouche (narrateur) puis bulles
const lines = [];
let lastOfPreviousCase = null;
for (const c of episode.cases) {
  const items = [];
  if (c.cartouche) items.push({ kind: "cartouche", role: "narrateur", text: c.cartouche, tts: c.cartoucheTts });
  for (const b of c.bubbles ?? []) {
    items.push({
      kind: "bulle",
      role: b.speaker,
      text: b.text,
      tts: b.tts,
      overrides: b.ttsSettings,
      direction: b.ttsContext,
    });
  }
  const spokenAll = items.map((it) => spokenText(it.text, it.tts));
  items.forEach((it, index) => {
    const voice = voices[it.role];
    if (!voice) {
      console.error(`[${c.id}] pas de voix pour « ${it.role} » dans tools/voices/voices.json`);
      process.exit(1);
    }
    const spoken = spokenAll[index];
    const settings = { ...voice.settings, ...(it.overrides ?? {}) };
    // Contexte de la scène (non prononcé) : ce qui vient d'être dit et ce qui suit, pour
    // que la réplique sonne comme une réponse et non comme une phrase isolée
    const before = spokenAll.slice(Math.max(0, index - 2), index);
    if (!before.length && lastOfPreviousCase) before.push(lastOfPreviousCase);
    const context = {
      // Didascalie explicite (ttsContext) prioritaire sur le contexte automatique
      previous_text: it.direction ?? (before.join(" ") || undefined),
      next_text: spokenAll[index + 1],
    };
    const hash = crypto
      .createHash("sha1")
      .update(JSON.stringify([spoken, voice.voiceId, voice.model, settings, context]))
      .digest("hex")
      .slice(0, 12);
    const post = { ...POST_DEFAULTS, ...(voice.post ?? {}) };
    lines.push({
      key: `${c.id}-${index}`,
      caseId: c.id,
      index,
      ...it,
      spoken,
      voice: { ...voice, settings },
      context,
      hash,
      post,
    });
  });
  if (spokenAll.length) lastOfPreviousCase = spokenAll[spokenAll.length - 1];
}

const srcFile = (l) => path.join(outDir, `${l.key}.src.mp3`);

// Anciennes générations (avant le post-traitement) : le mp3 d'origine sert de source
for (const l of lines) {
  const m = manifest.lines[l.key];
  const legacy = path.join(outDir, `${l.key}.mp3`);
  if (m && !fs.existsSync(srcFile(l)) && fs.existsSync(legacy) && !m.post) {
    fs.copyFileSync(legacy, srcFile(l));
  }
}

const needsApi = (l) =>
  redo.has(l.key) || manifest.lines[l.key]?.hash !== l.hash || !fs.existsSync(srcFile(l));
const todo = lines.filter(needsApi);
const needsPost = (l) => {
  const m = manifest.lines[l.key];
  return (
    needsApi(l) ||
    JSON.stringify(m?.post) !== JSON.stringify(l.post) ||
    !fs.existsSync(path.join(outDir, `${l.key}.mp3`))
  );
};
const chars = todo.reduce((n, l) => n + Array.from(l.spoken).length, 0);

console.log(`\nÉpisode ${episodeId} : ${lines.length} répliques, ${todo.length} à générer\n`);
for (const l of lines) {
  const mark = todo.includes(l) ? "→" : needsPost(l) ? "~" : "✓";
  const shown = l.spoken === l.text ? "" : `  (affiché : « ${l.text} »)`;
  console.log(`  ${mark} ${l.key.padEnd(6)} ${l.role.padEnd(9)} ${l.voice.model.padEnd(22)} « ${l.spoken} »${shown}`);
}
console.log("  (→ à générer, payant · ~ post-traitement local seulement · ✓ à jour)");

let go = true;
let key = null;
if (todo.length) {
  key = loadKey();
  const sub = await api(key, "/v1/user/subscription");
  const remaining = sub.character_limit - sub.character_count;
  console.log(`\nCaractères à générer : ${chars} (plafond : ${MAX})`);
  console.log(`Solde du compte : ${remaining} / ${sub.character_limit}`);

  // Pas de process.exit() après un appel réseau (plantage de Node 24 sous Windows)
  if (chars > MAX) {
    console.error(`Refusé : ${chars} caractères > plafond ${MAX} (--max pour l'ajuster).`);
    process.exitCode = 1;
    go = false;
  } else if (chars > remaining) {
    console.error("Refusé : solde insuffisant.");
    process.exitCode = 1;
    go = false;
  } else if (args.dry) {
    go = false;
  } else if (!args.yes) {
    if (process.stdin.isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question(`Générer ${todo.length} répliques (${chars} caractères) ? [o/N] `);
      rl.close();
      go = /^o(ui)?$/i.test(answer.trim());
    } else {
      console.log("Relancer avec --yes pour générer.");
      go = false;
    }
  }
} else {
  console.log("\nAucun appel payant nécessaire.");
}
if (args.dry) {
  console.log("--dry : rien n'est généré ni traité.");
  go = false;
}
if (go) await run();

// Courbe d'écriture : [temps (s), part du texte dite] à la fin de chaque caractère parlé.
// Les indications entre crochets ([shouting]…) et les espaces ne comptent pas.
function curveFrom(alignment) {
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } =
    alignment;
  let inTag = false;
  const spoken = characters.map((ch) => {
    if (ch === "[") inTag = true;
    const counts = !inTag && /\S/.test(ch);
    if (ch === "]") inTag = false;
    return counts;
  });
  const total = spoken.filter(Boolean).length || 1;
  const first = characters.findIndex((_, i) => spoken[i]);
  const curve = [[starts[Math.max(0, first)] ?? 0, 0]];
  let n = 0;
  characters.forEach((_, i) => {
    if (!spoken[i]) return;
    n++;
    curve.push([ends[i], n / total]);
  });
  return curve;
}

function round(x) {
  return Math.round(x * 1000) / 1000;
}

async function run() {
  fs.mkdirSync(outDir, { recursive: true });

  // 1. Génération ElevenLabs (payant)
  for (const l of todo) {
    const body = {
      text: l.spoken,
      model_id: l.voice.model,
      voice_settings: l.voice.settings,
      ...l.context,
      // language_code n'est pas accepté par multilingual_v2 (doc ElevenLabs)
      ...(l.voice.model === "eleven_multilingual_v2" ? {} : { language_code: "fr" }),
    };
    let res;
    try {
      res = await api(
        key,
        `/v1/text-to-speech/${l.voice.voiceId}/with-timestamps?output_format=mp3_44100_128`,
        { method: "POST", body },
      );
    } catch (e) {
      console.log(`  ! ${l.key} : ${e.message}`);
      process.exitCode = 1;
      continue;
    }
    fs.writeFileSync(srcFile(l), Buffer.from(res.audio_base64, "base64"));
    writeJson(path.join(outDir, `${l.key}.json`), {
      text: l.spoken,
      alignment: res.alignment ?? null,
      normalized_alignment: res.normalized_alignment ?? null,
    });
    manifest.lines[l.key] = { ...(manifest.lines[l.key] ?? {}), hash: l.hash, post: null };
    console.log(`  ✓ généré ${l.key} ${l.role}`);
  }

  // 2. Post-traitement local : pauses raccourcies, niveau homogène, courbe recalée
  for (const l of lines.filter(needsPost)) {
    if (!fs.existsSync(srcFile(l))) continue;
    const raw = decode(srcFile(l));
    const { samples, map, tailNoiseSec } = tighten(raw, l.post);
    const out = normalize(samples, l.post);
    const file = `${l.key}.mp3`;
    encode(out, path.join(outDir, file));

    const timings = readJson(path.join(outDir, `${l.key}.json`), {});
    const alignment = timings.alignment ?? timings.normalized_alignment;
    const audioSec = out.length / SAMPLE_RATE;
    const curve = alignment?.characters?.length
      ? curveFrom(alignment).map(([t, part]) => [round(Math.min(map(t), audioSec)), round(part)])
      : [[0, 0], [round(audioSec), 1]]; // sans timings : écriture au prorata
    const spokenEnd = curve[curve.length - 1][0];

    manifest.lines[l.key] = {
      caseId: l.caseId,
      index: l.index,
      kind: l.kind,
      role: l.role,
      text: l.text,
      spoken: l.spoken,
      voiceId: l.voice.voiceId,
      model: l.voice.model,
      hash: l.hash,
      post: l.post,
      file,
      // Fin de la voix : dernière syllabe (+ un souffle de fin)
      durationSec: round(Math.min(audioSec, spokenEnd + 0.12)),
      audioSec: round(audioSec),
      curve,
      timings: alignment?.characters?.length ? "elevenlabs" : "prorata",
    };
    writeJson(manifestFile, manifest);
    const noise = tailNoiseSec ? ` · bruit de fin retiré (${round(tailNoiseSec)}s)` : "";
    console.log(`  ✓ traité ${l.key} ${l.role} · ${round(raw.length / SAMPLE_RATE)}s → ${round(audioSec)}s${noise}`);
  }

  // Répliques disparues du JSON : retirées du manifeste
  const keys = new Set(lines.map((l) => l.key));
  for (const k of Object.keys(manifest.lines)) if (!keys.has(k)) delete manifest.lines[k];
  writeJson(manifestFile, manifest);

  if (key) {
    const after = await api(key, "/v1/user/subscription");
    console.log(`\nSolde restant : ${after.character_limit - after.character_count}.`);
  }
  console.log(`→ public/audio/${episodeId}/`);
}
