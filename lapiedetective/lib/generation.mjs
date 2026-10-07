// Appels aux modèles d'image (Seedream via BytePlus ou OpenRouter), partagés par generer-images.mjs et l'atelier
// pie. Une image par appel, références passées en data URL. Le quota gratuit BytePlus est tenu localement à partir
// de tous les generation.json des sous-dossiers de lapiedetective/ (l'API ne renvoie pas le solde).

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

export const PRODUCTION = resolve(import.meta.dirname, "..");
const RACINE = PRODUCTION; // lapiedetective/ : .env local, puis ../commun/.env
export const REFS = join(PRODUCTION, "tests-modeles", "refs");

// Paramètres vérifiés dans la doc BytePlus (image generation API + model pricing, 05/10/2026) :
// seedream-4-5-251128, 14 références max, taille en pixels dans [2560×1440, 4096×4096] → 1440×2560 en 9:16
// (≥ 1152×2048) ; watermark=false sinon mention « AI generated » ; une image par appel (séquence désactivée).
export const MODELES = {
  "seedream-4.5": {
    fournisseur: "byteplus",
    id: "seedream-4-5-251128",
    taille: "1440x2560",
    refsMax: 14,
    quotaGratuit: 200, // images gratuites du compte (console ModelArk, 05/10/2026)
    prixUsd: 0, // sur le quota gratuit (mode Free Credits Only : aucune facturation possible)
  },
  // seedream-4-0-250828 (doc BytePlus + page des tarifs, 05/10/2026) : 14 références max, taille en pixels dans
  // [1280×720, 4096×4096] ; la table « 2K » de la doc donne 1584×2816 pour le 9:16. 200 images gratuites.
  "seedream-4.0": {
    fournisseur: "byteplus",
    id: "seedream-4-0-250828",
    taille: "1584x2816",
    refsMax: 14,
    quotaGratuit: 200,
    prixUsd: 0,
  },
  "seedream-flash": {
    fournisseur: "openrouter",
    id: "bytedance-seed/seedream-5-0-flash",
    resolution: "2K",
    refsMax: 14,
    prixUsd: 0.018,
  },
};

/** Clé API du fournisseur du modèle (../commun/.env, .env local de lapiedetective/ en priorité). */
export function chargerCle(modele) {
  for (const f of [join(RACINE, ".env"), join(RACINE, "..", "commun", ".env")]) if (existsSync(f)) process.loadEnvFile(f);
  const nom = modele.fournisseur === "byteplus" ? "BYTEPLUS_ARK_API_KEY" : "MOTEUR_OPENROUTER_API_KEY";
  const cle = process.env[nom]?.trim() || (modele.fournisseur === "openrouter" ? process.env.OPENROUTER_API_KEY?.trim() : null);
  if (!cle) throw new Error(`${nom} absente de ../commun/.env`);
  return cle;
}

/** Quota gratuit d'un modèle : essais réussis (hors images réutilisées) de tous les generation.json des sous-dossiers de lapiedetective/ (vidéos, atelier). */
export function quota(nomModele) {
  const m = MODELES[nomModele];
  if (!m.quotaGratuit) return null;
  let utilises = 0;
  for (const v of readdirSync(PRODUCTION, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const j = join(PRODUCTION, v.name, "generation.json");
    if (existsSync(j)) utilises += JSON.parse(readFileSync(j, "utf8")).essais.filter((e) => e.modele === nomModele && e.ok && !e.reutilisee && e.reprise === undefined).length;
  }
  return { utilises, restants: m.quotaGratuit - utilises };
}

/** Dépense OpenRouter cumulée d'un modèle payant dans tous les generation.json des sous-dossiers de lapiedetective/ (vidéos, atelier). */
export function depenseUsd(nomModele) {
  let total = 0;
  for (const v of readdirSync(PRODUCTION, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const j = join(PRODUCTION, v.name, "generation.json");
    if (existsSync(j)) for (const e of JSON.parse(readFileSync(j, "utf8")).essais) if (e.modele === nomModele && e.ok) total += e.coutUsd ?? 0;
  }
  return total;
}

/** Référence en data URL : chemin absolu, ou nom de fichier dans tests-modeles/refs/. */
function dataUrl(f) {
  const chemin = existsSync(f) ? f : join(REFS, f);
  const mime = extname(chemin).toLowerCase() === ".png" ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${readFileSync(chemin).toString("base64")}`;
}

/** Une génération. Renvoie { ok, image (Buffer), usage, cout } ou { ok: false, erreur }. */
export async function genererImage({ modele, cle, prompt, refs }) {
  try {
    return modele.fournisseur === "byteplus" ? await byteplus(modele, cle, prompt, refs) : await openrouter(modele, cle, prompt, refs);
  } catch (e) {
    return { ok: false, erreur: e.message.slice(0, 400) };
  }
}

/** Écrit l'image renvoyée en PNG (Seedream 4.5 renvoie du JPEG, converti sans retouche) ; renvoie « L×H ». */
export function ecrirePng(image, fichier) {
  const brut = `${fichier}.brut`;
  writeFileSync(brut, image);
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", brut, "-frames:v", "1", "-update", "1", "-c:v", "png", fichier]);
  rmSync(brut);
  return execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", fichier], { encoding: "utf8" }).trim().replace(",", "×");
}

async function byteplus(modele, cle, p, refs) {
  const corps = {
    model: modele.id,
    prompt: p,
    image: refs.map(dataUrl),
    size: modele.taille,
    sequential_image_generation: "disabled",
    response_format: "b64_json",
    watermark: false,
  };
  const r = await fetch("https://ark.ap-southeast.bytepluses.com/api/v3/images/generations", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(300_000),
  });
  const texte = await r.text();
  let j = null;
  try {
    j = JSON.parse(texte);
  } catch {
    /* corps non JSON */
  }
  const b64 = j?.data?.[0]?.b64_json;
  if (!r.ok || !b64) return { ok: false, erreur: `HTTP ${r.status} ${(j?.error?.message ?? j?.data?.[0]?.error?.message ?? texte).slice(0, 300)}` };
  return { ok: true, image: Buffer.from(b64, "base64"), usage: j.usage ?? null, cout: 0 };
}

async function openrouter(modele, cle, p, refs) {
  const corps = { model: modele.id, prompt: p, n: 1, aspect_ratio: "9:16", resolution: modele.resolution, input_references: refs.map((f) => ({ type: "image_url", image_url: { url: dataUrl(f) } })) };
  const r = await fetch("https://openrouter.ai/api/v1/images", {
    method: "POST",
    headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(600_000),
  });
  const texte = await r.text();
  let j = null;
  try {
    j = JSON.parse(texte);
  } catch {
    /* corps non JSON */
  }
  if (!r.ok || !j?.data?.[0]?.b64_json) return { ok: false, erreur: `HTTP ${r.status} ${(j?.error?.message ?? texte).slice(0, 300)}` };
  return { ok: true, image: Buffer.from(j.data[0].b64_json, "base64"), usage: j.usage ?? null, cout: j.usage?.cost ?? null };
}
