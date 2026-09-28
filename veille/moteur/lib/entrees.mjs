// moteur/lib/entrees.mjs
// Construction des entrées multimodales pour les modèles (format OpenRouter) : images et vidéo en
// base64 (data URL), découpe d'un extrait vidéo, et assemblage des messages [système, utilisateur].
// La vidéo base64 passe par Vertex côté Gemini (AI Studio n'accepte que YouTube) : voir le routage
// provider dans le runner.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

export function partImage(chemin) {
  const b64 = readFileSync(chemin).toString("base64");
  const mime = MIME[extname(chemin).toLowerCase()] ?? "image/jpeg";
  return { type: "image_url", image_url: { url: `data:${mime};base64,${b64}` } };
}

export function partVideo(chemin) {
  const b64 = readFileSync(chemin).toString("base64");
  return { type: "video_url", video_url: { url: `data:video/mp4;base64,${b64}` } };
}

export const partTexte = (t) => ({ type: "text", text: t });

/**
 * Assemble les messages OpenRouter. `medias` : liste { type: "image"|"video", chemin }.
 * `prompt` = consigne (system) ; `texteEntree` = contexte texte (légende, transcription, commentaires).
 */
export function construireMessages(prompt, texteEntree, medias = []) {
  const parts = [partTexte(texteEntree)];
  for (const m of medias) parts.push(m.type === "video" ? partVideo(m.chemin) : partImage(m.chemin));
  return [
    { role: "system", content: prompt },
    { role: "user", content: parts },
  ];
}

/** Découpe un extrait [debut, debut+duree] d'une vidéo (ré-encodage pour une coupe nette). */
export function decouperVideo(entree, sortie, debut = 0, duree = 3) {
  execFileSync(
    "ffmpeg",
    ["-y", "-ss", String(debut), "-t", String(duree), "-i", entree, "-c:v", "libx264", "-c:a", "aac", "-movflags", "+faststart", "-loglevel", "error", sortie],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return sortie;
}

/** Taille approximative (en tokens grossiers) d'un payload base64, pour info de débogage. */
export const tailleMo = (chemin) => Math.round((readFileSync(chemin).length / 1048576) * 10) / 10;
