// lib/video.mjs
// Téléchargement direct du fichier vidéo (URL média fbcdn rendue par Apify ; les URL de snapshot
// de la Ad Library ne sont pas lisibles par yt-dlp) puis mesures par video/analyser_video.py.

import { execFile } from "node:child_process";
import { copyFileSync, createWriteStream, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";

import { codeLangue } from "./langue-parlee.mjs";
import { segmentsFins } from "./segments.mjs";

const executer = promisify(execFile);

async function telecharger(url, chemin, tailleMaxMo, entetes) {
  const reponse = await fetch(url, { headers: entetes });
  if (!reponse.ok) throw new Error(`vidéo inaccessible (HTTP ${reponse.status}) — URL expirée ?`);
  const taille = Number(reponse.headers.get("content-length") ?? 0);
  if (taille > tailleMaxMo * 1024 * 1024) {
    throw new Error(`vidéo trop lourde (${Math.round(taille / 1048576)} Mo)`);
  }
  await pipeline(Readable.fromWeb(reponse.body), createWriteStream(chemin));
}

/**
 * Mesures de la vidéo et images encodées en base64. Le dossier de travail (vidéo, images,
 * audio) est supprimé avant de rendre la main, succès ou échec ; `conserverVers` y soustrait le
 * seul fichier vidéo, copié à cet emplacement avant le ménage.
 * `chronologieImagesMax` ajoute une image par seconde sur toute la vidéo (au plus ce nombre).
 * `transcriptionMaxS` : au-delà de cette durée, la vidéo n'est pas transcrite (Whisper se paie à la durée) ; 0 = jamais.
 */
export async function mesurerVideo({ url, racine, id, reglages, entetes, conserverVers, chronologieImagesMax = 0, transcriptionMaxS = Infinity }) {
  const travail = join(racine, "tmp", id);
  mkdirSync(travail, { recursive: true });
  try {
    const video = join(travail, "video.mp4");
    await telecharger(url, video, reglages.tailleMaxMo, entetes);
    const { stdout } = await executer(
      reglages.python,
      [
        join(racine, "video", "analyser_video.py"),
        video,
        travail,
        "--hook-secondes", String(reglages.hookSecondes),
        "--hook-fps", String(reglages.hookImagesParSeconde),
        "--hook-resolution", String(reglages.hookResolution),
        "--plan-resolution", String(reglages.planResolution),
        "--plan-images-max", String(reglages.planImagesMax),
        "--chronologie-images-max", String(chronologieImagesMax),
        ...(Number.isFinite(transcriptionMaxS) ? ["--transcription-max-s", String(Math.max(0, transcriptionMaxS))] : []),
      ],
      { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60_000, env: { ...process.env, PYTHONIOENCODING: "utf-8" } },
    ).catch((erreur) => {
      const detail = (erreur.stderr ?? "").trim().split("\n").slice(-2).join(" ");
      throw new Error(`analyse vidéo en échec : ${detail || erreur.message}`);
    });
    const mesures = JSON.parse(stdout);
    if (conserverVers) {
      mkdirSync(dirname(conserverVers), { recursive: true });
      copyFileSync(video, conserverVers);
    }
    const lire = (images) =>
      images.map((i) => ({ t: i.t, base64: readFileSync(i.chemin).toString("base64") }));
    return {
      ...mesures,
      transcription: segmentsFins(mesures.transcription, mesures.transcription_mots),
      langue_parlee: codeLangue(mesures.transcription_langue),
      hook_images: lire(mesures.hook_images),
      plan_images: lire(mesures.plan_images),
      chrono_images: lire(mesures.chrono_images ?? []),
    };
  } finally {
    rmSync(travail, { recursive: true, force: true });
  }
}

/** Image d'une pub statique, en base64, pour lire le texte incrusté. */
export async function telechargerImage(url, { entetes, conserverVers } = {}) {
  const reponse = await fetch(url, { headers: entetes });
  if (!reponse.ok) throw new Error(`image inaccessible (HTTP ${reponse.status})`);
  const octets = Buffer.from(await reponse.arrayBuffer());
  if (conserverVers) {
    mkdirSync(dirname(conserverVers), { recursive: true });
    writeFileSync(conserverVers, octets);
  }
  // Le CDN de Meta annonce parfois image/jpeg pour un PNG, et l'API Claude refuse l'écart :
  // on lit le type dans la signature du fichier.
  const media = typeImage(octets);
  if (!media) throw new Error(`type d'image non pris en charge (${reponse.headers.get("content-type")})`);
  return { media, base64: octets.toString("base64") };
}

export function typeImage(octets) {
  const hex = octets.subarray(0, 12).toString("hex");
  if (hex.startsWith("ffd8ff")) return "image/jpeg";
  if (hex.startsWith("89504e47")) return "image/png";
  if (hex.startsWith("47494638")) return "image/gif";
  if (hex.startsWith("52494646") && octets.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}
