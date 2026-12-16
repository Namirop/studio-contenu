// Découpe du rush en prise montée : chaque segment gardé devient des images entières à 30 i/s en 1080 × 1920, et la
// durée de son exactement correspondante. Fonctions pures ; ffmpeg est lancé par monter.mjs.

import { FPS, HAUTEUR, LARGEUR } from "./plan.mjs";

const ECHANTILLONS = 48000;
const PAR_IMAGE = ECHANTILLONS / FPS;

/** Ce que le rush impose au montage : filtre d'image (cadre vertical, HDR ramené en couleurs normales) et réserves. */
export function natureDuRush(sonde) {
  const v = sonde.streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if (!v) throw new Error("le rush n'a pas d'image");
  const tourne = Math.abs(Number((v.side_data_list ?? []).find((d) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  const [largeur, hauteur] = tourne ? [v.height, v.width] : [v.width, v.height];
  const hdr = ["arib-std-b67", "smpte2084"].includes(v.color_transfer);
  const reserves = [];
  if (largeur >= hauteur) reserves.push(`rush horizontal (${largeur} × ${hauteur}) : recadré au centre, filme en vertical`);
  else if (hauteur < HAUTEUR) reserves.push(`rush en ${largeur} × ${hauteur}, agrandi : règle le téléphone sur 1080p ou 4K`);
  if (hdr) reserves.push("rush en HDR, converti : coupe le HDR du téléphone pour garder tes vraies couleurs");
  const filtre = [
    hdr ? "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv" : null,
    `fps=${FPS}:start_time=0`, `scale=${LARGEUR}:${HAUTEUR}:force_original_aspect_ratio=increase:flags=lanczos`, `crop=${LARGEUR}:${HAUTEUR}`, "setsar=1", "format=yuv420p",
  ].filter(Boolean).join(",");
  return { largeur, hauteur, hdr, son: sonde.streams.some((s) => s.codec_type === "audio"), filtre, reserves };
}

/** Commandes ffmpeg d'un segment : l'image dans `video`, le son en PCM brut sur la sortie standard. */
export function commandeSegment(rush, { premiere, images }, { filtre }, video) {
  const debut = (premiere / FPS).toFixed(4);
  return {
    image: ["-v", "error", "-y", "-ss", debut, "-i", rush, "-vf", filtre, "-frames:v", String(images), "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "15", "-g", "10", "-bf", "0", "-video_track_timescale", "15360", video],
    son: ["-v", "error", "-ss", debut, "-i", rush, "-t", (images / FPS + 0.1).toFixed(4), "-vn", "-ac", "1", "-ar", String(ECHANTILLONS), "-f", "s16le", "-"],
  };
}

/** Segments PCM bout à bout, chacun à la durée exacte de ses images, avec 4 ms de fondu aux coupes. Rend un fichier WAV. */
export function assemblerVoix(segments, images) {
  const total = images.reduce((a, n) => a + n, 0) * PAR_IMAGE;
  const pcm = Buffer.alloc(total * 2);
  const fondu = ECHANTILLONS * 0.004;
  let depart = 0;
  segments.forEach((s, k) => {
    const n = images[k] * PAR_IMAGE;
    const dispo = Math.min(n, Math.floor(s.length / 2));
    for (let i = 0; i < dispo; i += 1) {
      const gain = Math.min(1, i / fondu, (dispo - 1 - i) / fondu);
      pcm.writeInt16LE(Math.round(s.readInt16LE(i * 2) * gain), (depart + i) * 2);
    }
    depart += n;
  });
  const tete = Buffer.alloc(44);
  tete.write("RIFF", 0); tete.writeUInt32LE(36 + pcm.length, 4); tete.write("WAVEfmt ", 8);
  tete.writeUInt32LE(16, 16); tete.writeUInt16LE(1, 20); tete.writeUInt16LE(1, 22);
  tete.writeUInt32LE(ECHANTILLONS, 24); tete.writeUInt32LE(ECHANTILLONS * 2, 28); tete.writeUInt16LE(2, 32); tete.writeUInt16LE(16, 34);
  tete.write("data", 36); tete.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([tete, pcm]);
}
