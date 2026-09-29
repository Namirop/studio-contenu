// moteur/lib/extraction.mjs
// Extraction d'images pour le banc, en réutilisant le vendor Python (video/analyser_video.py et
// video/planche.py, même ffmpeg) : on n'ajoute que des paramètres, on ne réécrit rien en JS.
//   - hook : 9 images à 3/s sur 0–3 s, 512 px (mode « images séparées » de T2) ;
//   - mosaïque 3×3 de ces 9 images (mode « mosaïque » de T2, moins de tokens) ;
//   - nombre de plans sur 0–3 s et coupes/minute : par la détection de plans, jamais par le modèle ;
//   - débit de parole : calculé en JS depuis les horodatages Groq.
// La transcription (Groq) est une dépense : coupée par défaut au banc tant qu'on n'émet pas.

import { execFile } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const executer = promisify(execFile);

export const REGLAGES_DEFAUT = {
  python: "python",
  hookSecondes: 3,
  hookFps: 3,
  hookResolution: 512,
  planResolution: 512,
  plansHookSecondes: 3,
  // Seuil de détection de plan (null = défaut du vendor, 0.20). À caler sur la grille or.
  sceneThreshold: null,
  // Cellule de la mosaïque (format vertical réduit : 3×256 = 768 px de large, peu de tokens).
  mosaiqueLargeur: 256,
  mosaiqueHauteur: 455,
  transcrire: false,
};

/** Instants (secondes) des images du hook à `fps` sur `hookSecondes`. Pur. */
export function instantsHook(hookSecondes, fps) {
  const n = Math.max(1, Math.round(hookSecondes * fps));
  return Array.from({ length: n }, (_, i) => Math.round((i / fps) * 100) / 100);
}

/** Grille quasi carrée pour `n` images : 9 → 3×3, 6 → 3×2. Pur. */
export function grilleMosaique(n) {
  const colonnes = Math.ceil(Math.sqrt(n));
  const lignes = Math.ceil(n / colonnes);
  return { colonnes, lignes };
}

/**
 * Débit de parole depuis les segments Groq ([{start, end, text}]) : mots par seconde de parole
 * (dénominateur = somme des durées de segments, pas la fenêtre totale, pour ignorer les silences).
 * Pur.
 */
export function debitParole(segments) {
  if (!Array.isArray(segments) || !segments.length) return { mots: 0, dureeParoleS: 0, motsParSeconde: 0 };
  const compterMots = (t) => (t ?? "").trim().split(/\s+/).filter(Boolean).length;
  const mots = segments.reduce((s, x) => s + compterMots(x.text), 0);
  const dureeParoleS = segments.reduce((s, x) => s + Math.max(0, (x.end ?? 0) - (x.start ?? 0)), 0);
  return {
    mots,
    dureeParoleS: Math.round(dureeParoleS * 100) / 100,
    motsParSeconde: dureeParoleS > 0 ? Math.round((mots / dureeParoleS) * 100) / 100 : 0,
  };
}

/**
 * Analyse une vidéo : mesures (durée, plans, plans du hook, musique, transcription si activée) +
 * images du hook conservées dans `sortieDir`, puis mosaïque 3×3. Rend { mesures, mosaique, debit }.
 * `racineVideo` = racine où vit le dossier `video/` (racine de la veille).
 */
export async function analyser({ video, sortieDir, racineVideo, reglages = {} }) {
  const r = { ...REGLAGES_DEFAUT, ...reglages };
  mkdirSync(sortieDir, { recursive: true });
  const env = { ...process.env, PYTHONIOENCODING: "utf-8" };
  // Coupe la dépense de transcription (OpenRouter principal, Groq secours) tant qu'on n'émet pas.
  if (!r.transcrire) { env.GROQ_API_KEY = ""; env.MOTEUR_OPENROUTER_API_KEY = ""; }

  const { stdout } = await executer(
    r.python,
    [
      join(racineVideo, "video", "analyser_video.py"),
      video,
      sortieDir,
      "--hook-secondes", String(r.hookSecondes),
      "--hook-fps", String(r.hookFps),
      "--hook-resolution", String(r.hookResolution),
      "--plan-resolution", String(r.planResolution),
      "--plans-hook-secondes", String(r.plansHookSecondes),
      ...(r.sceneThreshold != null ? ["--scene-threshold", String(r.sceneThreshold)] : []),
    ],
    { maxBuffer: 32 * 1024 * 1024, timeout: 10 * 60_000, env },
  );
  const mesures = JSON.parse(stdout);

  let mosaique = null;
  const cheminsHook = (mesures.hook_images ?? []).map((f) => f.chemin);
  if (cheminsHook.length) {
    const { colonnes } = grilleMosaique(cheminsHook.length);
    mosaique = join(sortieDir, "mosaique.jpg");
    await executer(
      r.python,
      [
        join(racineVideo, "video", "planche.py"),
        "images",
        mosaique,
        ...cheminsHook,
        "--colonnes", String(colonnes),
        "--largeur", String(r.mosaiqueLargeur),
        "--hauteur", String(r.mosaiqueHauteur),
      ],
      { maxBuffer: 8 * 1024 * 1024, timeout: 2 * 60_000, env },
    );
  }

  return { mesures, mosaique, debit: debitParole(mesures.transcription) };
}
