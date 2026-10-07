// projets/images-ia/tests-modeles/planche.mjs — contrôle automatique (§6) et planche comparative (§7) du test
// des modèles d'image. Gratuit, local : OCR (tesseract.js, eng+fra) sur chaque image générée, test
// Real-ESRGAN (§5) si refs/gemini-572.png existe, puis planche.html (aucune dépendance externe).
// Lancer depuis la racine de la veille : node projets/images-ia/tests-modeles/planche.mjs
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { createWorker } from "tesseract.js";

import { MODELES, SCENES } from "./test-modeles.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const lireJson = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const usd = (x) => (x == null ? "—" : `${x.toFixed(3).replace(".", ",")} $`);
const IMAGES_PAR_VIDEO = 42;
const VIDEOS_PAR_MOIS = 2 * 30;

// Sur des dessins, Tesseract « lit » des motifs (étagères, toiles, hachures) avec une confiance < 70 : vérifié à
// l'œil sur 5 images signalées sans aucun texte visible. On ne compte donc que les mots lus avec confiance ≥ 75.
export const CONFIANCE_MIN = 75;
const ALNUM3 = /[\p{L}\p{N}]{3,}/u;
/** Mots suspects : au moins 3 caractères alphanumériques consécutifs (fiche §6), lus avec confiance ≥ seuil. Pur. */
export const texteSuspect = (mots, seuil = CONFIANCE_MIN) => [...new Set(mots.filter((m) => m.confidence >= seuil && ALNUM3.test(m.text)).map((m) => m.text))];

async function ocr(resultats) {
  const fichier = join(ICI, "ocr.json");
  const cache = lireJson(fichier, {});
  const aFaire = [];
  for (const m of MODELES) for (const s of SCENES) { const r = resultats[m.id]?.[s.id]; if (r?.ok && !cache[r.fichier]) aFaire.push(r.fichier); }
  if (aFaire.length) {
    const worker = await createWorker("eng+fra");
    for (const f of aFaire) {
      const { data } = await worker.recognize(join(ICI, f), {}, { blocks: true });
      const mots = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).map((w) => ({ text: w.text, confidence: Math.round(w.confidence) }));
      cache[f] = { suspects: texteSuspect(mots), bruts: mots.filter((m) => ALNUM3.test(m.text)).map((m) => `${m.text}:${m.confidence}`) };
      writeFileSync(fichier, JSON.stringify(cache, null, 1));
    }
    await worker.terminate();
  }
  return cache;
}

/** Real-ESRGAN (§5) : original, lanczos, anime ×2, anime ×4, tous ramenés à 1152×2048. Rend null si l'entrée manque. */
function realEsrgan() {
  const entree = ["gemini-572.png", "gemini-572.jpg"].map((f) => join(ICI, "refs", f)).find(existsSync);
  const exe = join(ICI, "outils", "realesrgan", "realesrgan-ncnn-vulkan.exe");
  if (!entree) return { absent: true, outil: existsSync(exe) };
  const dir = join(ICI, "sorties", "real-esrgan");
  mkdirSync(dir, { recursive: true });
  const fichier = join(dir, "temps.json");
  const temps = lireJson(fichier, {});
  const chrono = (cle, f) => { if (temps[cle] == null) { const t0 = Date.now(); f(); temps[cle] = (Date.now() - t0) / 1000; } };
  const redim = (src, dst) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", src, "-vf", "scale=1152:2048:flags=lanczos", dst]);
  chrono("lanczos", () => redim(entree, join(dir, "lanczos.png")));
  chrono("anime-x2", () => { execFileSync(exe, ["-i", entree, "-o", join(dir, "brut-x2.png"), "-n", "realesr-animevideov3", "-s", "2"], { cwd: dirname(exe), stdio: "ignore" }); redim(join(dir, "brut-x2.png"), join(dir, "anime-x2.png")); });
  chrono("anime-x4", () => { execFileSync(exe, ["-i", entree, "-o", join(dir, "brut-x4.png"), "-n", "realesrgan-x4plus-anime", "-s", "4"], { cwd: dirname(exe), stdio: "ignore" }); redim(join(dir, "brut-x4.png"), join(dir, "anime-x4.png")); });
  writeFileSync(fichier, JSON.stringify(temps, null, 1));
  return { absent: false, entree: `refs/${entree.split(/[\\/]/).pop()}`, temps };
}

function temoin(s) {
  for (const ext of ["png", "jpg", "jpeg", "webp"]) if (existsSync(join(ICI, "refs", "temoins", `${s.id}.${ext}`))) return `refs/temoins/${s.id}.${ext}`;
  return null;
}

function html(resultats, ocrs, esr) {
  const couts = Object.fromEntries(MODELES.map((m) => {
    const rs = SCENES.map((s) => resultats[m.id]?.[s.id]).filter((r) => r?.ok);
    const total = rs.reduce((t, r) => t + (r.cout ?? 0), 0);
    return [m.id, { total, n: rs.length, parImage: rs.length ? total / rs.length : null, echecs: SCENES.filter((s) => resultats[m.id]?.[s.id] && !resultats[m.id][s.id].ok).length }];
  }));
  const totalGeneral = Object.values(couts).reduce((t, c) => t + c.total, 0);
  const cellule = (m, s) => {
    const r = resultats[m.id]?.[s.id];
    if (!r) return `<td class="vide">non généré</td>`;
    if (!r.ok) return `<td class="vide">échec<br><small>${esc(r.erreur)}</small></td>`;
    const o = ocrs[r.fichier];
    const alerte = o?.suspects?.length ? `<div class="ocr">⚠ texte détecté : ${esc(o.suspects.slice(0, 6).join(" "))}</div>` : `<div class="ok" title="${esc((o?.bruts ?? []).join(" "))}">OCR : rien de net${o?.bruts?.length ? ` (${o.bruts.length} lecture(s) floue(s), confiance &lt; ${CONFIANCE_MIN})` : ""}</div>`;
    return `<td><a href="${r.fichier}" target="_blank"><img src="${r.fichier}" loading="lazy" alt="${esc(m.nom)} ${s.id}"></a><div class="meta">${esc(m.nom)}<br>${esc(r.taille)} · ${usd(r.cout)} · ${r.duree?.toFixed(0)} s · ${r.refs?.length ?? 0} réf.</div>${alerte}</td>`;
  };
  const tete = `<tr><th>Scène</th><th>Témoin NB2</th>${MODELES.map((m) => `<th>${esc(m.nom)}${m.substitue ? `<div class="sub">remplace ${esc(m.substitue.split(" (")[0].split(" :")[0])}</div>` : ""}</th>`).join("")}</tr>`;
  const lignes = SCENES.map((s) => {
    const t = temoin(s);
    return `<tr><th class="scene">${s.id}<br><small>${esc(s.type)}</small></th><td>${t ? `<a href="${t}" target="_blank"><img src="${t}" loading="lazy" alt="témoin ${s.id}"></a><div class="meta">Nano Banana 2 (AI Studio)</div>` : `<div class="vide">pas de témoin</div>`}</td>${MODELES.map((m) => cellule(m, s)).join("")}</tr>`;
  }).join("\n");
  const esrBloc = esr.absent
    ? `<p class="vide">Entrée <code>refs/gemini-572.png</code> absente : test non lancé. Outil installé et vérifié : ${esr.outil ? "oui (realesrgan-ncnn-vulkan, GPU Vulkan)" : "non"}. Déposer le fichier puis relancer <code>node projets/images-ia/tests-modeles/planche.mjs</code> (gratuit, local).</p>`
    : `<div class="esr">${[["Original 572", esr.entree, null], ["Lanczos (sans IA)", "sorties/real-esrgan/lanczos.png", esr.temps.lanczos], ["realesr-animevideov3 ×2", "sorties/real-esrgan/anime-x2.png", esr.temps["anime-x2"]], ["realesrgan-x4plus-anime ×4", "sorties/real-esrgan/anime-x4.png", esr.temps["anime-x4"]]].map(([t, f, s]) => `<figure><img src="${f}" alt="${esc(t)}"><figcaption>${esc(t)}${s != null ? ` · ${s.toFixed(1)} s` : ""}</figcaption><div class="zoom" style="background-image:url('${f}')"></div></figure>`).join("")}</div><p class="note">Zoom à 100 % : zone haute et centrale (visage de la pie, à ajuster si besoin).</p>`;
  const coutsLignes = MODELES.map((m) => {
    const c = couts[m.id];
    return `<tr><td>${esc(m.nom)}</td><td>${c.n} / ${SCENES.length}${c.echecs ? ` (${c.echecs} échec)` : ""}</td><td>${usd(c.total)}</td><td>${usd(c.parImage)}</td><td>${c.parImage == null ? "—" : usd(c.parImage * IMAGES_PAR_VIDEO)}</td><td>${c.parImage == null ? "—" : usd(c.parImage * IMAGES_PAR_VIDEO * VIDEOS_PAR_MOIS)}</td></tr>`;
  }).join("");
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Planche modèles d'image</title>
<style>
:root{--fond:#f6f5f2;--texte:#1d1d1b;--doux:#6b6a65;--ligne:#dcdad3;--alerte:#b4361e;--bon:#2f6b3a;--carte:#fff}
@media (prefers-color-scheme:dark){:root{--fond:#161614;--texte:#ecebe6;--doux:#9d9b94;--ligne:#34332f;--alerte:#ff8a6b;--bon:#7fcf8c;--carte:#1f1f1c}}
body{margin:0;padding:24px 16px;background:var(--fond);color:var(--texte);font:14px/1.45 system-ui,sans-serif}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 8px}p{max-width:900px;color:var(--doux)}
.defile{overflow-x:auto;border:1px solid var(--ligne);border-radius:6px;background:var(--carte)}
table{border-collapse:collapse}th,td{border-bottom:1px solid var(--ligne);padding:8px;vertical-align:top;text-align:left}
thead th{position:sticky;top:0;background:var(--carte);font-size:13px;min-width:200px}th.scene{min-width:110px}
td img{width:200px;height:auto;display:block;border-radius:3px}.meta{font-size:12px;color:var(--doux);margin-top:4px}
.ocr{font-size:12px;color:var(--alerte);margin-top:2px}.ok{font-size:12px;color:var(--bon);margin-top:2px}
.vide{color:var(--doux);font-size:12px;max-width:200px}.sub{font-weight:400;font-size:11px;color:var(--doux)}
.esr{display:flex;flex-wrap:wrap;gap:12px}.esr figure{margin:0;width:220px}.esr img{width:220px;display:block}
.esr figcaption{font-size:12px;color:var(--doux);margin:4px 0}.zoom{width:220px;height:220px;background-repeat:no-repeat;background-position:50% 18%;background-size:auto;border:1px solid var(--ligne)}
.couts td,.couts th{padding:6px 10px}.note{font-size:12px}
</style></head><body>
<h1>Test des modèles d'image — la pie détective</h1>
<p>Une génération par scène et par modèle, sans relance. Tous les modèles passent par OpenRouter (route images). Demande : 9:16, 2K quand le modèle l'accepte (les FLUX.2 n'exposent pas de résolution sur OpenRouter : taille par défaut du fournisseur). L'alerte OCR (Tesseract, eng+fra, ≥ 3 caractères alphanumériques lus avec une confiance ≥ ${CONFIANCE_MIN}) est une aide, pas un verdict : sur ces dessins, les lectures moins sûres sont des motifs (étagères, hachures), vérifié à l'œil sur 5 images. Cliquer sur une image pour l'ouvrir en taille réelle.</p>
<div class="defile"><table><thead>${tete}</thead><tbody>
${lignes}
</tbody></table></div>
<h2>Real-ESRGAN (agrandissement de l'image Gemini 572×1024)</h2>
${esrBloc}
<h2>Coûts réels et projections</h2>
<div class="defile"><table class="couts"><thead><tr><th>Modèle</th><th>Images</th><th>Coût réel du test</th><th>Par image</th><th>Vidéo de ${IMAGES_PAR_VIDEO} images</th><th>Mois (2 vidéos/jour, ${VIDEOS_PAR_MOIS} vidéos)</th></tr></thead><tbody>${coutsLignes}
<tr><th>Total du test</th><td></td><th>${usd(totalGeneral)}</th><td></td><td></td><td></td></tr></tbody></table></div>
<p class="note">Projections = coût réel moyen par image du test (références comprises) × nombre d'images. Témoin Nano Banana 2 : images de Romain (AI Studio), non facturées ici.</p>
</body></html>`;
}

async function main() {
  const resultats = lireJson(join(ICI, "resultats.json"), {});
  const ocrs = await ocr(resultats);
  const esr = realEsrgan();
  writeFileSync(join(ICI, "planche.html"), html(resultats, ocrs, esr));
  const n = MODELES.reduce((t, m) => t + SCENES.filter((s) => resultats[m.id]?.[s.id]?.ok).length, 0);
  const alertes = Object.values(ocrs).filter((o) => o.suspects.length).length;
  console.log(`planche.html écrite : ${n} images générées, ${alertes} avec du texte détecté (OCR) ; Real-ESRGAN ${esr.absent ? "non lancé (entrée absente)" : "fait"}.`);
}

if (process.argv[1]?.endsWith("planche.mjs")) await main();
