// Rendu ffmpeg : clips zoomés, assemblage (coupe / fondu), sous-titres ASS, mixage, planche de contrôle.
// Les mouvements reprennent la caméra de VoixOffBD (zoom 1,00 ↔ 1,08, panoramiques à 1,06, courbe
// sinus), ici en zoompan sur une image sur-échantillonnée.

import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, renameSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);
export const ffmpeg = (args, opts = {}) =>
  exec("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { maxBuffer: 1 << 26, ...opts });

/**
 * Écrit `sortie` via un fichier temporaire (`x.part.mp4`), renommé seulement si `ecrire` réussit : un rendu
 * interrompu (plantage, manque de mémoire) ne laisse ni clip tronqué que le cache reprendrait, ni sortie
 * valide écrasée par un fichier vide.
 */
export async function ecrireAtomique(sortie, ecrire) {
  const temp = sortie.replace(/(\.[^./\\]+)?$/, ".part$1");
  try {
    await ecrire(temp);
    renameSync(temp, sortie);
  } finally {
    rmSync(temp, { force: true });
  }
}

export async function sonder(fichier) {
  const { stdout } = await exec("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate", "-of", "json", fichier]);
  return JSON.parse(stdout);
}

// --- Clips ---

const n4 = (v) => Number(v).toFixed(4);

/**
 * Un clip par image : recadrage 9:16, sur-échantillonnage ×3 avant le mouvement (pas d'à-coups),
 * mouvement (lib/mouvements.mjs) sur une courbe sinus entrée/sortie, comme la caméra de VoixOffBD.
 */
export async function rendreClip({ image, frames, mouvement: mv, sortie, fps, largeur, hauteur }) {
  const sur = 3;
  const W = largeur * sur;
  const H = hauteur * sur;
  const e = `((1-cos(PI*(on/${Math.max(frames - 1, 1)})))/2)`;
  const lerp = (a, b) => `(${n4(a)}${b < a ? "-" : "+"}${n4(Math.abs(b - a))}*${e})`;
  const vf = [
    `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${W}:${H}`,
    `zoompan=z='${lerp(mv.z0, mv.z1)}':x='(iw-iw/zoom)*${lerp(mv.fx0, mv.fx1)}':y='(ih-ih/zoom)*${lerp(mv.fy0, mv.fy1)}':d=${frames}:s=${largeur}x${hauteur}:fps=${fps}`,
    "setsar=1",
    "format=yuv420p",
  ].join(",");
  await ecrireAtomique(sortie, (f) =>
    ffmpeg(["-i", image, "-vf", vf, "-frames:v", String(frames), "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-r", String(fps), f]));
}

export const empreinteClip = (o) => {
  const s = statSync(o.image);
  return createHash("sha1").update(JSON.stringify([o.image, s.size, s.mtimeMs, o.frames, o.mouvement, o.fps])).digest("hex").slice(0, 10);
};

/** Carte de contours (Sobel) en petit format, pour estimer le point d'intérêt de l'image. */
export async function contours(image, largeur = 36, hauteur = 64) {
  const { stdout } = await exec("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", image, "-vf", `scale=${largeur * 4}:${hauteur * 4}:force_original_aspect_ratio=increase,crop=${largeur * 4}:${hauteur * 4},format=gray,sobel,scale=${largeur}:${hauteur}:flags=area`, "-f", "rawvideo", "-"], { encoding: "buffer", maxBuffer: 1 << 24 });
  return { pixels: stdout, largeur, hauteur };
}

/** Exécute des tâches avec au plus `n` en parallèle. */
export async function enParallele(taches, n) {
  const file = [...taches];
  await Promise.all(Array.from({ length: n }, async () => {
    while (file.length) await file.shift()();
  }));
}

// --- Sous-titres ASS ---

const assTemps = (s) => {
  const cs = Math.max(0, Math.round(s * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const sec = Math.floor((cs % 6000) / 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};
const assCouleur = (hex) => {
  const [r, g, b] = hex.replace("#", "").match(/../g);
  return `&H${b}${g}${r}&`.toUpperCase();
};
const plier = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Fichier ASS : majuscules, blanc à contour noir, au plus un mot clé en or par écran, apparition « pop ».
 * `st.largeurs` (hook v2, facultatif) : { em: chasse de chaque caractère en em, emParTaille } — la taille d'un écran est
 * réduite (balise \fs) si son texte dépasse la largeur disponible (largeur − marges), pour garder la grande taille sur les
 * mots courts. Rend aussi `reduits` : les écrans dont la taille a été réduite.
 */
export function sousTitresAss(ecrans, st, { largeur, hauteur }) {
  const cles = st.motsCles.map(plier);
  const estCle = (mot) => {
    const m = plier(mot).replace(/^[a-z]['’]/, ""); // « l'argent » → argent
    return cles.some((k) => m === k || m === `${k}s` || m === `${k}e` || m === `${k}es`);
  };
  const dispo = largeur - st.margeG - st.margeD;
  const reduits = [];
  const tailleReduite = (haut) => {
    if (!st.largeurs) return null;
    const px = [...haut].reduce((acc, c) => acc + (st.largeurs.em[c] ?? 0.75), 0) * st.largeurs.emParTaille * st.taille + 2 * st.contour;
    if (px <= dispo) return null;
    const fs = Math.floor(st.taille * (dispo / px));
    reduits.push({ mot: haut, taille: fs });
    return fs;
  };
  const lignes = ecrans.map((e) => {
    let orUtilise = false;
    const texte = e.mots
      .map((m) => {
        const haut = m.toLocaleUpperCase("fr-FR");
        if (!orUtilise && estCle(m)) {
          orUtilise = true;
          return `{\\c${assCouleur(st.or)}}${haut}{\\c&HFFFFFF&}`;
        }
        return haut;
      })
      .join(" ");
    const fs = tailleReduite(e.mots.join(" ").toLocaleUpperCase("fr-FR"));
    const pop = st.pop ? "{\\fscx72\\fscy72\\t(0,90,\\fscx106\\fscy106)\\t(90,160,\\fscx100\\fscy100)}" : "";
    return { ...e, orUtilise, ligne: `Dialogue: 0,${assTemps(e.debut)},${assTemps(e.fin)},Pie,,0,0,0,,{\\pos(${largeur / 2},${Math.round(hauteur * st.hauteurRelative)})}${fs ? `{\\fs${fs}}` : ""}${pop}${texte}` };
  });
  const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: ${largeur}
PlayResY: ${hauteur}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Pie,${st.police},${st.taille},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,${st.contour},${st.ombre},5,${st.margeG},${st.margeD},0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lignes.map((l) => l.ligne).join("\n")}
`;
  return { ass, lignes, reduits };
}

// --- Assemblage ---

/**
 * Vidéo finale. `clips` : [{ fichier, frames }] (frames = durée à l'écran ; le fichier en contient
 * `fondu` de plus, sauf le dernier). Transition « coupe » ou « fondu ».
 */
export async function assembler({ clips, transition, fondu, fps, totalFrames, voix, declics, musique, mix, ass, polices, sortie, cwd, lufs, titrePng = null, titreFin = null }) {
  const entrees = [];
  for (const c of clips) entrees.push("-i", c.fichier);
  const iVoix = clips.length;
  entrees.push("-i", voix);
  let iSuivant = iVoix + 1;
  const iDeclic = declics?.fichier ? iSuivant++ : null;
  if (iDeclic !== null) entrees.push("-i", declics.fichier);
  const iMusique = musique ? iSuivant++ : null;
  if (iMusique !== null) entrees.push("-stream_loop", "-1", "-i", musique);
  const iTitre = titrePng ? iSuivant++ : null;
  if (iTitre !== null) entrees.push("-loop", "1", "-i", titrePng);

  const duree = totalFrames / fps;
  const f = [];
  clips.forEach((c, i) => {
    const garde = transition === "coupe" ? c.frames : c.frames + (i < clips.length - 1 ? fondu : 0);
    f.push(`[${i}:v]trim=end_frame=${garde},setpts=PTS-STARTPTS,fps=${fps},settb=AVTB,setsar=1,format=yuv420p[c${i}]`);
  });
  if (transition === "coupe") {
    f.push(`${clips.map((_, i) => `[c${i}]`).join("")}concat=n=${clips.length}:v=1:a=0[img]`);
  } else {
    let prec = "[c0]";
    let t = 0;
    clips.slice(0, -1).forEach((c, i) => {
      t += c.frames;
      const out = i === clips.length - 2 ? "[img]" : `[x${i}]`;
      f.push(`${prec}[c${i + 1}]xfade=transition=fade:duration=${(fondu / fps).toFixed(4)}:offset=${(t / fps).toFixed(4)}${out}`);
      prec = out;
    });
  }
  // Titre fixe du hook v2 : image transparente superposée à toute la vidéo, sous les sous-titres
  if (iTitre !== null) f.push(`[img][${iTitre}:v]overlay=0:0:format=auto:shortest=1${titreFin != null ? `:enable='lt(t,${titreFin.toFixed(3)})'` : ""}[imgt]`);
  f.push(`[${iTitre !== null ? "imgt" : "img"}]ass=${ass}:fontsdir=${polices},trim=end_frame=${totalFrames}[v]`);

  // Audio : voix (+ déclics) (+ musique baissée sous la voix), complété en silence jusqu'à la fin
  f.push(`[${iVoix}:a]aresample=48000,aformat=channel_layouts=stereo,apad=whole_dur=${duree.toFixed(3)}[voixp]`);
  let voixMix = "[voixp]";
  if (iDeclic !== null) {
    const branches = declics.temps.map((_, k) => `[d${k}]`).join("");
    f.push(`[${iDeclic}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${declics.volumeDb}dB,asplit=${declics.temps.length}${branches}`);
    declics.temps.forEach((t, k) => f.push(`[d${k}]adelay=${Math.round(t * 1000)}:all=1[dd${k}]`));
    f.push(`[voixp]${declics.temps.map((_, k) => `[dd${k}]`).join("")}amix=inputs=${declics.temps.length + 1}:normalize=0:duration=first[voixd]`);
    voixMix = "[voixd]";
  }
  if (iMusique !== null) {
    f.push(`${voixMix}asplit=2[voixa][voixsc]`);
    f.push(
      `[${iMusique}:a]aresample=48000,aformat=channel_layouts=stereo,atrim=0:${duree.toFixed(3)},loudnorm=I=-16:TP=-2,volume=${mix.volumeDb}dB,` +
        `afade=t=in:d=${mix.fonduEntree},afade=t=out:st=${(duree - mix.fonduSortie).toFixed(3)}:d=${mix.fonduSortie}[mus]`,
    );
    f.push(`[mus][voixsc]sidechaincompress=threshold=${mix.seuil}:ratio=${mix.ratio}:attack=${mix.attaque}:release=${mix.relache}[musb]`);
    f.push(`[voixa][musb]amix=inputs=2:normalize=0:duration=first[mixe]`);
  } else {
    f.push(`${voixMix}anull[mixe]`);
  }
  // Niveau TikTok : loudnorm (crêtes vraies limitées) puis retour à 48 kHz
  f.push(`[mixe]loudnorm=I=${lufs}:TP=-1.5:LRA=11,aresample=48000[a]`);

  // sortie résolue depuis cwd (celui de ffmpeg) pour que le renommage vise le même fichier
  await ecrireAtomique(resolve(cwd ?? ".", sortie), (s) => ffmpeg(
    [...entrees, "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[a]", "-t", duree.toFixed(3),
      "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", String(fps),
      "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", s],
    { cwd },
  ));
}

/** Planche de contrôle : une image toutes les `pas` s, avec le temps incrusté. */
export async function planche({ video, sortie, pas, duree, police, cwd }) {
  const n = Math.floor(duree / pas) + 1;
  const colonnes = 6;
  const lignes = Math.ceil(n / colonnes);
  const vf = [
    `select='isnan(prev_selected_t)+gte(t-prev_selected_t,${pas - 0.001})'`, // vrai temps de chaque vignette
    "scale=270:480",
    `drawtext=fontfile=${police}:text='%{pts\\:hms}':x=8:y=8:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=6`,
    `tile=${colonnes}x${lignes}:padding=6:margin=6:color=0x111111`,
  ].join(",");
  await ffmpeg(["-i", video, "-vf", vf, "-frames:v", "1", "-q:v", "3", sortie], { cwd });
}

export const existe = existsSync;
