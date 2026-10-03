// moteur/lib/media.mjs
// Télécharge les fichiers du jeu : vidéos (URL résolue par la source via apidojo, secours
// clockworks — appel Apify DANS lib/sources) et images de carrousels (store Apify, jeton requis).
// Les fichiers vidéo sont conservés pour toute la phase (§3) sous projets/<nom>/donnees/{videos,images}/.

import { createWriteStream, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { tiktok } from "../../lib/sources/tiktok.mjs";

/** Contenus collectés (format commun) indexés par id, tous fichiers de collecte confondus. */
export function chargerContenusParId(dataDir) {
  const dossier = join(dataDir, "collecte");
  const map = new Map();
  for (const f of readdirSync(dossier).filter((x) => x.endsWith(".json"))) {
    for (const c of JSON.parse(readFileSync(join(dossier, f), "utf8")).contenus) map.set(c.id, c);
  }
  return map;
}

async function telechargerFichier(url, chemin, entetes = {}) {
  const r = await fetch(url, { headers: entetes });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  await pipeline(Readable.fromWeb(r.body), createWriteStream(chemin));
}

export async function telechargerMedias({ contenus, cles, veilleConfig, budget, dataDir, gestionnaire, forcerSecours = false }) {
  const videos = contenus.filter((c) => c.format === "video");
  const carrousels = contenus.filter((c) => c.format === "carrousel");
  const journal = { videosOk: 0, videosEchec: 0, apidojo: 0, secours: 0, carrouselsOk: 0, carrouselsEchec: 0, images: 0 };
  // Jeton pour lire un fichier rangé dans le stockage d'un run Apify (secours/carrousels) : la clé du
  // gestionnaire (ordre multi-clés) si présent, sinon la clé unique. Doit être la clé qui a fait le run.
  const tokenApify = gestionnaire ? gestionnaire.courante()?.token : cles.apify;

  if (videos.length) {
    // Résout videoUrl (apidojo puis secours clockworks) — l'appel Apify reste dans la source.
    await tiktok.completer({ gagnants: videos.map((c) => ({ representante: c })), config: veilleConfig, cles, budget, gestionnaire, forcerSecours });
    const dv = join(dataDir, "videos");
    mkdirSync(dv, { recursive: true });
    for (const c of videos) {
      if (!c.videoUrl) {
        journal.videosEchec++;
        continue;
      }
      const entetes = c.mediaApify ? { Authorization: `Bearer ${tokenApify}` } : {};
      try {
        await telechargerFichier(c.videoUrl, join(dv, `${c.id}.mp4`), entetes);
        journal.videosOk++;
        c.mediaApify ? journal.secours++ : journal.apidojo++;
      } catch {
        journal.videosEchec++;
      }
    }
  }

  const di = join(dataDir, "images");
  for (const c of carrousels) {
    const d = join(di, c.id);
    mkdirSync(d, { recursive: true });
    let n = 0;
    for (const [i, url] of (c.images ?? []).entries()) {
      const entetes = String(url).includes("api.apify.com") ? { Authorization: `Bearer ${tokenApify}` } : {};
      try {
        await telechargerFichier(url, join(d, `${String(i).padStart(2, "0")}.jpg`), entetes);
        n++;
      } catch {
        /* image manquante : comptée via le total ci-dessous */
      }
    }
    journal.images += n;
    n ? journal.carrouselsOk++ : journal.carrouselsEchec++;
  }
  return journal;
}
