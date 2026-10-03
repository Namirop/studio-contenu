// projets/images-ia/etalonnage-rythme.mjs — étalonnage de la détection des changements d'image (fiche §6)
// sur 5 vidéos (fenêtre 0–20 s) contre un comptage MANUEL (planches à 4 images/s, zooms et fonds fixes
// tolérés), 04/10/2026. Règle de Romain : appliquer un réglage seulement si l'écart est < 20 % sur les 5.
// Résultat dans rapports/etalonnage-rythme.md. Lancer depuis la racine de la veille (gratuit, local).
import { execFileSync, spawnSync } from "node:child_process";

const MANUEL = { "7688609797343612193": 12, "7687188233620426017": 13, "7669476992525339937": 6, "7691983418027937056": 16, "7685087901914238241": 19 };
const ech = [
 {
  "compte": "loeil.du.hibou4",
  "id": "7688609797343612193",
  "duree": 67.62,
  "coupes": 32
 },
 {
  "compte": "cacestle",
  "id": "7687188233620426017",
  "duree": 178.65,
  "coupes": 112
 },
 {
  "compte": "tincelle.mentale",
  "id": "7669476992525339937",
  "duree": 68.6,
  "coupes": 15
 },
 {
  "compte": "poorclean",
  "id": "7691983418027937056",
  "duree": 77.27,
  "coupes": 6
 },
 {
  "compte": "monsieur_pourquoi",
  "id": "7685087901914238241",
  "duree": 67.73,
  "coupes": 87
 }
];
const video = (id) => `projets/images-ia/donnees/videos/${id}.mp4`;

/** Scores de scène ffmpeg entre images consécutives, après ré-échantillonnage à `fps`. */
function scores(id, fps, fenetre = 20) {
  const out = execFileSync("ffmpeg", ["-hide_banner", "-nostats", "-t", String(fenetre), "-i", video(id), "-an", "-vf", `fps=${fps},scale=160:-2,select='gte(scene\\,0)',metadata=print:file=-`, "-f", "null", "-"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 16e6 });
  return [...out.matchAll(/lavfi\.scene_score=([0-9.]+)/g)].map((m) => Number(m[1]));
}
/** Changements = suites d'images au-dessus du seuil (une suite = un changement : un fondu ne compte qu'une fois). */
function compter(sc, seuil) {
  let n = 0, dans = false;
  for (const s of sc) { if (s > seuil) { if (!dans) n++; dans = true; } else dans = false; }
  return n;
}
/** Détection ACTUELLE (analyser_video.py) : scène > 0,20 à la cadence native, coupes fusionnées à 0,3 s. */
function actuelle(id, fenetre = 20) {
  const err = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-t", String(fenetre), "-i", video(id), "-an", "-vf", "select='gt(scene,0.20)',showinfo", "-vsync", "vfr", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 16e6 }).stderr;
  const t = [...err.matchAll(/pts_time:([0-9.]+)/g)].map((m) => Number(m[1])).sort((a, b) => a - b);
  const g = []; for (const x of t) if (!g.length || x - g.at(-1) >= 0.3) g.push(x);
  return g.filter((x) => x > 0).length;
}

const parId = Object.fromEntries(ech.map((e) => [e.id, { ...e, sc4: scores(e.id, 4) }]));
const ecart = (n, m) => (n - m) / m;
console.log("Détection actuelle (scène > 0,20, cadence native) :");
for (const e of ech) { const n = actuelle(e.id); console.log(`  ${e.compte.padEnd(18)} manuel ${MANUEL[e.id]}  détecté ${n}  écart ${(ecart(n, MANUEL[e.id]) * 100).toFixed(0)} %`); }
console.log("\nÉchantillonnage 4 images/s, seuil variable :");
const lignes = [];
for (let seuil = 0.02; seuil <= 0.3001; seuil += 0.01) {
  const ec = ech.map((e) => ecart(compter(parId[e.id].sc4, seuil), MANUEL[e.id]));
  lignes.push({ seuil: Number(seuil.toFixed(2)), max: Math.max(...ec.map(Math.abs)), ec, n: ech.map((e) => compter(parId[e.id].sc4, seuil)) });
}
for (const l of lignes) console.log(`  seuil ${l.seuil.toFixed(2)}  détectés ${l.n.join("/")}  écarts ${l.ec.map((x) => `${(x * 100).toFixed(0)}%`).join(" ")}  pire ${(l.max * 100).toFixed(0)} %`);
const meilleur = lignes.reduce((a, b) => (b.max < a.max ? b : a));
console.log(`\nMeilleur seuil : ${meilleur.seuil} — pire écart ${(meilleur.max * 100).toFixed(0)} % (manuel ${ech.map((e) => MANUEL[e.id]).join("/")}, détecté ${meilleur.n.join("/")})`);

// Variante « pics » : un changement = score > seuil ET > k × médiane du voisinage (±4 images, hors ±1).
const med = (a) => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : 0; };
function compterPics(sc, seuil, k) {
  let n = 0, dans = false;
  for (let i = 0; i < sc.length; i++) {
    const voisins = sc.slice(Math.max(0, i - 4), Math.max(0, i - 1)).concat(sc.slice(i + 2, i + 5));
    const pic = sc[i] > seuil && sc[i] > k * med(voisins);
    if (pic) { if (!dans) n++; dans = true; } else dans = false;
  }
  return n;
}
console.log("\nVariante pics (seuil, k) — les 5 meilleures :");
const essais = [];
for (let seuil = 0.01; seuil <= 0.1501; seuil += 0.01) for (const k of [1.5, 2, 3, 4, 6]) {
  const n = ech.map((e) => compterPics(parId[e.id].sc4, seuil, k));
  const ec = ech.map((e, i) => ecart(n[i], MANUEL[e.id]));
  essais.push({ seuil: Number(seuil.toFixed(2)), k, n, ec, max: Math.max(...ec.map(Math.abs)) });
}
for (const l of essais.sort((a, b) => a.max - b.max).slice(0, 5)) console.log(`  seuil ${l.seuil.toFixed(2)} k ${l.k}  détectés ${l.n.join("/")}  écarts ${l.ec.map((x) => `${(x * 100).toFixed(0)}%`).join(" ")}  pire ${(l.max * 100).toFixed(0)} %`);
