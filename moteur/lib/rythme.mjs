// moteur/lib/rythme.mjs
// Rythme des images (projets « format », fiche lapiedetective §6) : nombre de NOUVELLES images par seconde.
// Méthode « hash perceptuel » (décision Romain, 04/10) : vidéo ré-échantillonnée à 4 images/s, recadrage
// central (hors bords et filigranes), pHash 64 bits par image, puis détection des PLATEAUX : une suite
// d'images quasi identiques (zoom lent, sous-titre qui change) forme un plateau ; un fondu enchaîné ne
// produit que des images de transition isolées entre deux plateaux. Un changement = deux plateaux
// successifs nettement différents. Fonctions pures sauf `hashesVideo` (ffmpeg, local, gratuit).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

// Paramètres FIXÉS avant l'étalonnage (un seul essai, pas de réglage sur les 5 vidéos de référence).
export const REGLAGES_PHASH = { fps: 4, recadrage: 0.7, cote: 32, plateauMax: 8, plateauMin: 2, changementMin: 12 };

/** DCT-II 1D naïve (n = 32 : négligeable). */
function dct1(v) {
  const n = v.length;
  const out = new Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += v[i] * Math.cos((Math.PI * (2 * i + 1) * k) / (2 * n));
    out[k] = s;
  }
  return out;
}

/**
 * pHash d'une image en niveaux de gris `cote`×`cote` (tableau d'octets) : DCT 2D, bloc 8×8 des basses
 * fréquences, bit = coefficient > médiane du bloc (DC exclu du calcul de la médiane). Rend un BigInt 64 bits.
 */
export function phash(gris, cote = 32) {
  const lignes = [];
  for (let y = 0; y < cote; y++) lignes.push(dct1(Array.from(gris.subarray ? gris.subarray(y * cote, (y + 1) * cote) : gris.slice(y * cote, (y + 1) * cote))));
  const bloc = [];
  for (let x = 0; x < 8; x++) {
    const col = dct1(lignes.map((l) => l[x]));
    for (let y = 0; y < 8; y++) bloc[y * 8 + x] = col[y];
  }
  const tri = bloc.slice(1).sort((a, b) => a - b);
  const med = (tri[31] + tri[32]) / 2;
  let h = 0n;
  for (let i = 0; i < 64; i++) if (bloc[i] > med) h |= 1n << BigInt(i);
  return h;
}

/** Distance de Hamming entre deux hash 64 bits. */
export function hamming(a, b) {
  let x = a ^ b, n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/**
 * Plateaux d'une suite de hash : suites d'images consécutives dont chaque pas est ≤ `plateauMax` bits,
 * d'au moins `plateauMin` images (les images isolées = transitions, fondus). Rend [{ debut, fin, hash }]
 * (hash = celui de l'image du milieu du plateau).
 */
export function plateaux(hashes, { plateauMax = 8, plateauMin = 2 } = {}) {
  const suites = [];
  let debut = 0;
  for (let i = 1; i <= hashes.length; i++) {
    if (i === hashes.length || hamming(hashes[i], hashes[i - 1]) > plateauMax) {
      if (i - debut >= plateauMin) suites.push({ debut, fin: i - 1, hash: hashes[Math.floor((debut + i - 1) / 2)] });
      debut = i;
    }
  }
  return suites;
}

/**
 * Changements d'image : plateaux successifs dont les hash diffèrent de plus de `changementMin` bits.
 * Deux plateaux proches (un même plan coupé par un fondu partiel ou une animation) ne comptent qu'une
 * fois. Rend { n, instants: [index d'image du début du nouveau plateau] }.
 */
export function compterChangements(hashes, reglages = REGLAGES_PHASH) {
  const p = plateaux(hashes, reglages);
  const instants = [];
  for (let k = 1; k < p.length; k++) if (hamming(p[k].hash, p[k - 1].hash) > reglages.changementMin) instants.push(p[k].debut);
  return { n: instants.length, instants, nPlateaux: p.length };
}

/** Hash de chaque image d'une vidéo (fenêtre [debut, debut+duree] si donnée), via ffmpeg. */
export function hashesVideo(chemin, { fps = 4, recadrage = 0.7, cote = 32, debut = 0, duree = null } = {}) {
  const args = ["-hide_banner", "-loglevel", "error"];
  if (debut) args.push("-ss", String(debut));
  if (duree) args.push("-t", String(duree));
  args.push("-i", chemin, "-an", "-vf", `fps=${fps},crop=iw*${recadrage}:ih*${recadrage},scale=${cote}:${cote}:flags=area,format=gray`, "-f", "rawvideo", "-");
  const buf = execFileSync("ffmpeg", args, { maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  const t = cote * cote;
  const out = [];
  for (let i = 0; i + t <= buf.length; i += t) out.push(phash(buf.subarray(i, i + t), cote));
  return out;
}

/** Rythme d'une vidéo entière : changements, changements par seconde, intervalle médian entre deux images (s). */
export function rythmeVideo(chemin, dureeS, reglages = REGLAGES_PHASH) {
  const h = hashesVideo(chemin, reglages);
  const { n, instants } = compterChangements(h, reglages);
  const t = [0, ...instants.map((i) => i / reglages.fps)];
  const ecarts = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  const med = ecarts.length ? (ecarts.length % 2 ? ecarts[(ecarts.length - 1) / 2] : (ecarts[ecarts.length / 2 - 1] + ecarts[ecarts.length / 2]) / 2) : null;
  const duree = dureeS || h.length / reglages.fps;
  return { changements: n, parSeconde: duree ? n / duree : null, intervalleMedianS: med, duree };
}

// ---------------------------------------------------------------------------------------------
// Méthode HYBRIDE (repli si le pHash échoue à l'étalonnage) : ffmpeg extrait 4 images/s, assemblées en
// planches numérotées de 24 ; un modèle vision marque chaque image « nouvelle » ou « même » que la
// précédente. La 1re vignette d'une planche (sauf la 1re planche) REPREND la dernière de la planche
// précédente : la comparaison reste continue d'une planche à l'autre, son verdict n'est pas compté.
// ---------------------------------------------------------------------------------------------


export const TAILLE_PLANCHE = 24;

/**
 * Découpe `n` images (indices 0..n-1) en planches de `taille` avec recouvrement d'une image. Rend
 * [{ debut, fin, aJuger: [indices dont le verdict compte] }]. L'image 0 n'est jamais jugée (la 1re
 * image de la vidéo n'est pas un changement). Pur.
 */
export function decouperPlanches(n, taille = TAILLE_PLANCHE) {
  const out = [];
  if (n < 2) return out;
  let debut = 0;
  while (debut < n - 1) {
    const fin = Math.min(n - 1, debut + taille - 1);
    out.push({ debut, fin, aJuger: Array.from({ length: fin - debut }, (_, k) => debut + 1 + k) });
    debut = fin;
  }
  return out;
}

/** Nombre de changements : verdicts « nouvelle » sur les images à juger (map index → verdict). Pur. */
export function compterVerdicts(planches, verdicts) {
  let n = 0;
  const instants = [];
  for (const p of planches) for (const i of p.aJuger) if (verdicts[i] === "nouvelle") { n++; instants.push(i); }
  return { n, instants };
}

export const schemaRythme = z.object({ images: z.array(z.object({ numero: z.number().int(), verdict: z.enum(["nouvelle", "meme"]) })) });

export const promptRythme = (premier, dernier) =>
  `Cette planche montre des images extraites d'une vidéo TikTok à 4 images par seconde, dans l'ordre, de gauche à ` +
  `droite puis de haut en bas. Chaque image porte son NUMÉRO en jaune (de ${premier} à ${dernier}). La vidéo est un ` +
  `diaporama d'illustrations (générées par IA) avec une voix off et des sous-titres.\n\n` +
  `Pour CHAQUE image de ${premier + 1} à ${dernier}, compare-la à l'image JUSTE AVANT et réponds :\n` +
  `- "nouvelle" : une AUTRE illustration apparaît (autre scène, autre plan, autre dessin, même si le personnage ou le ` +
  `décor reviennent) ;\n- "meme" : c'est la MÊME illustration que l'image précédente, même zoomée, recadrée, déplacée, ` +
  `légèrement animée, ou en plein fondu enchaîné vers la suivante. Un changement de sous-titre seul = "meme".\n` +
  `Dans un fondu, ne marque "nouvelle" qu'UNE fois, sur la première image où la nouvelle illustration domine.\n` +
  `Rends images = [{numero, verdict}] pour les numéros ${premier + 1} à ${dernier}.\n` +
  "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";

/** Extrait les images à `fps` (fenêtre optionnelle) dans `dossier` (en cache disque). Rend les chemins triés. */
export function extraireImages(chemin, dossier, { fps = 4, debut = 0, duree = null, largeur = 160 } = {}) {
  const lister = () => readdirSync(dossier).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(dossier, f));
  if (existsSync(dossier) && lister().length) return lister();
  mkdirSync(dossier, { recursive: true });
  const args = ["-hide_banner", "-loglevel", "error", "-y"];
  if (debut) args.push("-ss", String(debut));
  if (duree) args.push("-t", String(duree));
  args.push("-i", chemin, "-an", "-vf", `fps=${fps},scale=${largeur}:-2`, "-q:v", "4", join(dossier, "i_%05d.jpg"));
  execFileSync("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
  return lister();
}

/**
 * Compte les changements d'image d'une vidéo avec un modèle vision. `appeler(messages) → { valeur, coutUsd }`
 * est injecté (OpenRouter + cache côté appelant). `planche(sortie, images, debutNumero)` construit la
 * planche. Rend { n, instants, nImages, cout, planches, manquants }.
 */
export async function rythmeVision({ images, dossierPlanches, planche, appeler, fps = 4 }) {
  mkdirSync(dossierPlanches, { recursive: true });
  const planches = decouperPlanches(images.length);
  const verdicts = {};
  let cout = 0, manquants = 0;
  for (const [k, p] of planches.entries()) {
    const sortie = join(dossierPlanches, `p_${String(k).padStart(3, "0")}.jpg`);
    if (!existsSync(sortie)) planche(sortie, images.slice(p.debut, p.fin + 1), p.debut + 1);
    // Numéros affichés = index + 1 (l'image 0 porte le numéro 1).
    const r = await appeler({ chemin: sortie, premier: p.debut + 1, dernier: p.fin + 1 });
    cout += r.coutUsd ?? 0;
    const parNumero = new Map(r.valeur.images.map((x) => [x.numero, x.verdict]));
    for (const i of p.aJuger) {
      const v = parNumero.get(i + 1);
      if (!v) manquants++;
      verdicts[i] = v ?? "meme";
    }
  }
  const { n, instants } = compterVerdicts(planches, verdicts);
  return { n, instants: instants.map((i) => i / fps), nImages: images.length, cout, planches: planches.length, manquants };
}
