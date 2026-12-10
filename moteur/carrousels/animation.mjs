// lib/animation.mjs
// Couverture animée (type science) : la slide 1 reste la même, seule son image change, en fondus,
// pendant ~3,5 s, puis revient à l'image de départ (boucle propre). Le MP4 produit se convertit en
// Live Photo sur l'iPhone (app du type intoLive) : TikTok joue la Live Photo à l'affichage de la
// couverture, s'arrête, et la rejoue quand on y revient (constaté sur @veydra.cs, testé le 13/10/2026).
// Instagram ne joue pas les Live Photos : la couverture y reste le PNG fixe.

import { mkdirSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { htmlSlideScience } from "./rendu-science.mjs";
import { policesCss } from "./rendu.mjs";
import { lireLangue } from "./langue.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");
const FPS = 30;

const dataUrl = (chemin) =>
  `data:image/${chemin.toLowerCase().endsWith(".png") ? "png" : "jpeg"};base64,${readFileSync(chemin).toString("base64")}`;

/**
 * Temps de chaque image et des fondus : `images` = séquence complète, première et dernière
 * identiques (la boucle). Rend { offsets, duree } pour la chaîne xfade de ffmpeg.
 */
export function planDuFondu(nbImages, { tenue, fondu }) {
  const offsets = [];
  for (let i = 1; i < nbImages; i++) offsets.push(Number((i * tenue + (i - 1) * fondu).toFixed(3)));
  const duree = Number(((nbImages - 1) * (tenue + fondu) + tenue).toFixed(3));
  return { offsets, duree };
}

/**
 * Rend la couverture animée d'un carrousel science, au format TikTok.
 * @param images  chemins des images successives (la première = la couverture fixe ; elle est
 *                rajoutée à la fin pour boucler)
 * @param tours   nombre de passages de l'animation avant l'arrêt sur la couverture fixe
 * @returns chemin du MP4 (tiktok/01-anime.mp4)
 */
export async function rendreCouvertureAnimee(carrousel, { dossier, images, tenue = 0.4, fondu = 0.3, tours = 2 }) {
  if (carrousel.gabarit !== "science") throw new Error("couverture animée : réservée au type science.");
  if (!images || images.length < 2) throw new Error("couverture animée : au moins deux images.");
  // La séquence part de la couverture fixe et y revient ; jouée `tours` fois d'affilée.
  const sequence = [...Array.from({ length: tours }, () => images).flat(), images[0]];
  const langue = lireLangue(RACINE, carrousel.langue || "fr");
  const couverture = carrousel.slides[0];
  const travail = join(dossier, "tiktok", ".animation");
  rmSync(travail, { recursive: true, force: true });
  mkdirSync(travail, { recursive: true });

  // 1. Une image fixe de la slide par image de la séquence (même mise en page, seule l'image change).
  const navigateur = await chromium.launch();
  try {
    const page = await navigateur.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1 });
    for (const [i, img] of sequence.entries()) {
      if (!existsSync(img)) throw new Error(`image introuvable : ${img}`);
      await page.setContent(htmlSlideScience(couverture, "tiktok", { plateUrl: dataUrl(img), langue, polices: policesCss() }), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      await page.locator(".slide").screenshot({ path: join(travail, `${String(i).padStart(2, "0")}.png`), type: "png" });
    }
  } finally {
    await navigateur.close();
  }

  // 2. Fondus enchaînés (xfade) → MP4 H.264, compatible iPhone.
  const { offsets, duree } = planDuFondu(sequence.length, { tenue, fondu });
  const entrees = sequence.flatMap((_, i) => ["-loop", "1", "-framerate", String(FPS), "-t", String(duree), "-i", join(travail, `${String(i).padStart(2, "0")}.png`)]);
  let filtre = "";
  let precedent = "[0:v]";
  offsets.forEach((offset, k) => {
    const sortie = k === offsets.length - 1 ? "[v]" : `[x${k}]`;
    filtre += `${precedent}[${k + 1}:v]xfade=transition=fade:duration=${fondu}:offset=${offset}${sortie};`;
    precedent = sortie;
  });
  const mp4 = join(dossier, "tiktok", "01-anime.mp4");
  execFileSync("ffmpeg", [
    "-v", "error", "-y", ...entrees,
    "-filter_complex", filtre.replace(/;$/, ""),
    "-map", "[v]", "-t", String(duree), "-r", String(FPS),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-profile:v", "high", "-crf", "18", "-movflags", "+faststart",
    mp4,
  ]);
  rmSync(travail, { recursive: true, force: true });
  return { mp4, duree };
}
