// Post-traitement local de la voix (aucun crédit) : pauses raccourcies, niveau homogène.
// Repris tel quel de voix-off-bd/tools/voices/audio.mjs ; seul le ffmpeg change (celui du
// système au lieu de celui de Remotion).

import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SR = 44100;
const ffmpeg = (args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);

export function decoder(fichier) {
  const wav = join(tmpdir(), `pie-${process.pid}-dec.wav`);
  ffmpeg(["-i", fichier, "-ac", "1", "-ar", String(SR), "-c:a", "pcm_s16le", wav]);
  const buf = readFileSync(wav);
  rmSync(wav);
  // Cherche le bloc « data » (en-tête WAV de taille variable)
  let off = 12;
  while (off < buf.length && buf.toString("ascii", off, off + 4) !== "data") off += 8 + buf.readUInt32LE(off + 4);
  const n = buf.readUInt32LE(off + 4) / 2;
  const echantillons = new Float32Array(n);
  for (let i = 0; i < n; i++) echantillons[i] = buf.readInt16LE(off + 8 + i * 2) / 32768;
  return echantillons;
}

export function encoder(echantillons, fichier) {
  const wav = join(tmpdir(), `pie-${process.pid}-enc.wav`);
  const data = Buffer.alloc(echantillons.length * 2);
  echantillons.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2));
  const tete = Buffer.alloc(44);
  tete.write("RIFF", 0);
  tete.writeUInt32LE(36 + data.length, 4);
  tete.write("WAVEfmt ", 8);
  tete.writeUInt32LE(16, 16);
  tete.writeUInt16LE(1, 20);
  tete.writeUInt16LE(1, 22);
  tete.writeUInt32LE(SR, 24);
  tete.writeUInt32LE(SR * 2, 28);
  tete.writeUInt16LE(2, 32);
  tete.writeUInt16LE(16, 34);
  tete.write("data", 36);
  tete.writeUInt32LE(data.length, 40);
  writeFileSync(wav, Buffer.concat([tete, data]));
  ffmpeg(["-i", wav, "-codec:a", "libmp3lame", "-b:a", "192k", fichier]);
  rmSync(wav);
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

// Silences internes plus longs que pauseMax ramenés à pauseMax (on coupe le milieu, avec un
// court fondu) ; silence de tête réduit à tete, de queue à queue. « Silence » = sousVoixDb sous
// le niveau de la voix. Renvoie l'audio et la correspondance temps d'origine → nouveau temps.
export function resserrer(echantillons, { pauseMax, tete = 0.03, queue = 0.12, sousVoixDb = 24 }) {
  const fen = Math.round(SR * 0.01); // fenêtres de 10 ms
  const n = Math.floor(echantillons.length / fen);
  const niveaux = [];
  for (let w = 0; w < n; w++) {
    let somme = 0;
    for (let i = w * fen; i < (w + 1) * fen; i++) somme += echantillons[i] * echantillons[i];
    niveaux.push(db(Math.sqrt(somme / fen)));
  }
  const tries = [...niveaux].sort((a, b) => a - b);
  const voixDb = tries[Math.floor(tries.length * 0.9)] ?? -20;
  const silence = niveaux.map((l) => l < voixDb - sousVoixDb);
  const premier = silence.indexOf(false);
  const dernier = silence.lastIndexOf(false);
  if (premier < 0) return { echantillons, temps: (t) => t, coupes: [] };

  const coupes = []; // [début, fin) en échantillons
  const t0 = Math.round(tete * SR);
  if (premier * fen > t0) coupes.push([0, premier * fen - t0]);
  const garde = Math.round(pauseMax * SR);
  for (let w = premier; w <= dernier; ) {
    if (!silence[w]) {
      w++;
      continue;
    }
    let e = w;
    while (e <= dernier && silence[e]) e++;
    const long = (e - w) * fen;
    if (long > garde) {
      const milieu = w * fen + garde / 2;
      coupes.push([Math.round(milieu), Math.round(milieu + long - garde)]);
    }
    w = e;
  }
  const fin = (dernier + 1) * fen + Math.round(queue * SR);
  if (fin < echantillons.length) coupes.push([fin, echantillons.length]);

  // Assemblage avec fondus de 5 ms aux raccords
  const fondu = Math.round(0.005 * SR);
  const parts = [];
  let pos = 0;
  for (const [a, b] of coupes) {
    if (a > pos) parts.push([pos, a]);
    pos = b;
  }
  if (pos < echantillons.length) parts.push([pos, echantillons.length]);
  const sortie = new Float32Array(parts.reduce((s, [a, b]) => s + (b - a), 0));
  let o = 0;
  for (const [a, b] of parts) {
    for (let i = a; i < b; i++) {
      const g = Math.min(1, (i - a) / fondu, (b - 1 - i) / fondu);
      sortie[o + i - a] = echantillons[i] * (parts.length > 1 ? Math.max(0, g) : 1);
    }
    o += b - a;
  }
  const temps = (t) => {
    const s = t * SR;
    let retire = 0;
    for (const [a, b] of coupes) {
      if (s >= b) retire += b - a;
      else if (s > a) retire += s - a;
    }
    return Math.max(0, (s - retire) / SR);
  };
  return { echantillons: sortie, temps, coupes: coupes.map(([a, b]) => [a / SR, b / SR]) };
}

// Niveau homogène : RMS des passages parlés ramené à cibleDb, crêtes limitées à -1 dBFS
export function normaliser(echantillons, { cibleDb = -16 } = {}) {
  const fen = Math.round(SR * 0.02);
  let somme = 0;
  let compte = 0;
  for (let w = 0; (w + 1) * fen <= echantillons.length; w++) {
    let e = 0;
    for (let i = w * fen; i < (w + 1) * fen; i++) e += echantillons[i] * echantillons[i];
    if (db(Math.sqrt(e / fen)) > -45) {
      somme += e;
      compte += fen;
    }
  }
  if (!compte) return echantillons;
  let gain = 10 ** ((cibleDb - db(Math.sqrt(somme / compte))) / 20);
  let crete = 0;
  for (const s of echantillons) crete = Math.max(crete, Math.abs(s));
  gain = Math.min(gain, 10 ** (-1 / 20) / Math.max(crete, 1e-9));
  return echantillons.map((s) => s * gain);
}

export const duree = (echantillons) => echantillons.length / SR;
