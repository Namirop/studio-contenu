// Post-traitement local des voix (aucun crédit) : pauses raccourcies, niveau homogène.
// Décodage / encodage par le ffmpeg fourni avec Remotion, traitement en JS sur du PCM.

import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT } from "./lib.mjs";

const SR = 44100;
const ffmpeg = (args) =>
  execSync(`npx remotion ffmpeg -hide_banner -loglevel error -y ${args}`, { cwd: ROOT });

export const decode = (file) => {
  const wav = path.join(os.tmpdir(), `voix-${process.pid}-dec.wav`);
  ffmpeg(`-i "${file}" -ac 1 -ar ${SR} -c:a pcm_s16le "${wav}"`);
  const buf = fs.readFileSync(wav);
  fs.rmSync(wav);
  // Cherche le bloc « data » (en-tête WAV de taille variable)
  let off = 12;
  while (off < buf.length && buf.toString("ascii", off, off + 4) !== "data") {
    off += 8 + buf.readUInt32LE(off + 4);
  }
  const len = buf.readUInt32LE(off + 4) / 2;
  const samples = new Float32Array(len);
  for (let i = 0; i < len; i++) samples[i] = buf.readInt16LE(off + 8 + i * 2) / 32768;
  return samples;
};

export const encode = (samples, file) => {
  const wav = path.join(os.tmpdir(), `voix-${process.pid}-enc.wav`);
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(SR, 24);
  head.writeUInt32LE(SR * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(data.length, 40);
  fs.writeFileSync(wav, Buffer.concat([head, data]));
  ffmpeg(`-i "${wav}" -codec:a libmp3lame -b:a 128k "${file}"`);
  fs.rmSync(wav);
};

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

// Silences internes plus longs que maxPauseSec ramenés à maxPauseSec (on coupe le
// milieu, avec un court fondu) ; silence de tête réduit à leadSec, de queue à tailSec.
// « Silence » = belowVoiceDb (24 dB) sous le niveau de la voix : s'adapte au volume et au
// fond d'ambiance de chaque enregistrement (une voix enregistrée faiblement n'est pas coupée).
// Renvoie l'audio et la fonction de correspondance temps d'origine → nouveau temps.
export const tighten = (
  samples,
  { maxPauseSec, leadSec = 0.03, tailSec = 0.12, belowVoiceDb = 24, tailNoiseMaxSec = 0 },
) => {
  const win = Math.round(SR * 0.01); // fenêtres de 10 ms
  const n = Math.floor(samples.length / win);
  const levels = [];
  for (let w = 0; w < n; w++) {
    let sum = 0;
    for (let i = w * win; i < (w + 1) * win; i++) sum += samples[i] * samples[i];
    levels.push(db(Math.sqrt(sum / win)));
  }
  const sorted = [...levels].sort((a, b) => a - b);
  const voiceDb = sorted[Math.floor(sorted.length * 0.9)] ?? -20;
  const thresholdDb = voiceDb - belowVoiceDb;
  const silent = levels.map((l) => l < thresholdDb);
  const firstLoud = silent.indexOf(false);
  let lastLoud = silent.lastIndexOf(false);
  if (firstLoud < 0) return { samples, map: (t) => t, tailNoiseSec: 0 };

  // Bruit de queue : court son isolé après la dernière syllabe (inspiration, début de mot
  // avorté que le modèle ajoute parfois) → coupé avec le silence qui le précède
  let tailNoiseSec = 0;
  let tailLimit = samples.length;
  if (tailNoiseMaxSec > 0) {
    let start = lastLoud;
    while (start > firstLoud && !silent[start - 1]) start--;
    let gapStart = start;
    while (gapStart > firstLoud && silent[gapStart - 1]) gapStart--;
    const blobSec = ((lastLoud - start + 1) * win) / SR;
    const gapSec = ((start - gapStart) * win) / SR;
    if (start > firstLoud && blobSec <= tailNoiseMaxSec && gapSec >= 0.1) {
      tailNoiseSec = blobSec;
      tailLimit = start * win - Math.round(0.02 * SR);
      lastLoud = gapStart - 1;
    }
  }

  // Segments à supprimer [début, fin) en échantillons
  const cuts = [];
  const lead = Math.round(leadSec * SR);
  if (firstLoud * win > lead) cuts.push([0, firstLoud * win - lead]);
  const keep = Math.round(maxPauseSec * SR);
  for (let w = firstLoud; w <= lastLoud; ) {
    if (!silent[w]) {
      w++;
      continue;
    }
    let e = w;
    while (e <= lastLoud && silent[e]) e++;
    const len = (e - w) * win;
    if (len > keep) {
      const mid = w * win + keep / 2;
      cuts.push([Math.round(mid), Math.round(mid + len - keep)]);
    }
    w = e;
  }
  const tailEnd = Math.min(tailLimit, (lastLoud + 1) * win + Math.round(tailSec * SR));
  if (tailEnd < samples.length) cuts.push([tailEnd, samples.length]);

  // Assemblage avec fondus de 5 ms aux raccords
  const fade = Math.round(0.005 * SR);
  const parts = [];
  let pos = 0;
  for (const [a, b] of cuts) {
    if (a > pos) parts.push([pos, a]);
    pos = b;
  }
  if (pos < samples.length) parts.push([pos, samples.length]);
  const out = new Float32Array(parts.reduce((s, [a, b]) => s + (b - a), 0));
  let o = 0;
  for (const [a, b] of parts) {
    for (let i = a; i < b; i++) {
      const k = i - a;
      const g = Math.min(1, k / fade, (b - 1 - i) / fade);
      out[o + k] = samples[i] * (parts.length > 1 ? Math.max(0, g) : 1);
    }
    o += b - a;
  }

  // Correspondance des temps (courbe d'écriture)
  const map = (t) => {
    const s = t * SR;
    let removed = 0;
    for (const [a, b] of cuts) {
      if (s >= b) removed += b - a;
      else if (s > a) removed += s - a;
    }
    return Math.max(0, (s - removed) / SR);
  };
  return { samples: out, map, tailNoiseSec };
};

// Niveau homogène : RMS des passages parlés ramené à targetDb, + gain du rôle,
// crêtes limitées à -1 dBFS
export const normalize = (samples, { targetDb = -20, gainDb = 0 } = {}) => {
  const win = Math.round(SR * 0.02);
  let sum = 0;
  let count = 0;
  for (let w = 0; (w + 1) * win <= samples.length; w++) {
    let e = 0;
    for (let i = w * win; i < (w + 1) * win; i++) e += samples[i] * samples[i];
    if (db(Math.sqrt(e / win)) > -45) {
      sum += e;
      count += win;
    }
  }
  if (!count) return samples;
  const rmsDb = db(Math.sqrt(sum / count));
  let gain = 10 ** ((targetDb + gainDb - rmsDb) / 20);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  gain = Math.min(gain, 10 ** (-1 / 20) / Math.max(peak, 1e-9));
  return samples.map((s) => s * gain);
};

export const SAMPLE_RATE = SR;
