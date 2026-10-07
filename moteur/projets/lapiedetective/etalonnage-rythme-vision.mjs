// projets/images-ia/etalonnage-rythme-vision.mjs — rythme des images (fiche §6), 2e étalonnage (décision
// Romain, 04/10) sur les 5 vidéos comptées à la main (fenêtre 0–20 s) :
//   1. UN essai du hash perceptuel (recadrage central, 4 images/s, plateaux) — moteur/lib/rythme.mjs ;
//   2. s'il échoue (écart ≥ 20 % sur une vidéo) : méthode hybride, planches numérotées de 24 images à
//      4 images/s, un modèle vision marque chaque image « nouvelle » / « même ». Modèles essayés du MOINS
//      CHER au plus cher ; le premier qui passe (< 20 % sur les 5) est retenu.
// Écrit donnees/rythme/etalonnage.json (relu par l'étape « rythme » du pipeline) et journalise le coût.
// Lancer depuis la racine de la veille : node projets/images-ia/etalonnage-rythme-vision.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { REGLAGES_PHASH, hashesVideo, compterChangements, extraireImages, rythmeVision, schemaRythme, promptRythme } from "../../moteur/lib/rythme.mjs";
import { appelerModele } from "../../moteur/lib/openrouter.mjs";
import { partImage } from "../../moteur/lib/entrees.mjs";
import { creerCache } from "../../moteur/lib/cache.mjs";
import { chargerCles } from "../../moteur/lib/config.mjs";
import { journaliserCouts } from "../../moteur/lib/budget.mjs";

const DATA = "projets/images-ia/donnees";
const MANUEL = { "7688609797343612193": 12, "7687188233620426017": 13, "7669476992525339937": 6, "7691983418027937056": 16, "7685087901914238241": 19 };
const COMPTE = { "7688609797343612193": "loeil.du.hibou4", "7687188233620426017": "cacestle", "7669476992525339937": "tincelle.mentale", "7691983418027937056": "poorclean", "7685087901914238241": "monsieur_pourquoi" };
const FENETRE = 20;
const SEUIL = 0.2;
const PLAFOND_USD = 1; // plafond du point « rythme » (étalonnage + application)
// Du moins cher au plus cher (prix OpenRouter du 04/10, entrée / sortie par million de tokens).
export const CANDIDATS = [
  { id: "gemma-26b", modele: "google/gemma-4-26b-a4b-it", prix: "0,07 / 0,23" },
  { id: "gemma-31b", modele: "google/gemma-4-31b-it", prix: "0,09 / 0,34" },
  { id: "flash-lite-2.5", modele: "google/gemini-2.5-flash-lite", prix: "0,10 / 0,40" },
  { id: "qwen-vl", modele: "qwen/qwen3-vl-32b-instruct", prix: "0,10 / 0,42" },
  { id: "luna", modele: "openai/gpt-5.6-luna", prix: "0,20 / 1,20" },
  { id: "gemini-flash", modele: "google/gemini-3.7-flash", prix: "0,75 / 3,75", flex: true, reasoning: true },
];

const ecart = (n, m) => (n - m) / m;
const pct = (x) => `${x > 0 ? "+" : ""}${(x * 100).toFixed(0)} %`;
const cles = chargerCles(join(process.cwd(), "moteur"));
const cache = creerCache(DATA);
const planche = (sortie, images, debut) => execFileSync("python", ["video/planche_numerotee.py", sortie, ...images, "--debut", String(debut), "--colonnes", "6", "--largeur", "160"], { stdio: ["ignore", "ignore", "pipe"] });

/** Appel vision en cache (clé = planche + modèle + version du prompt). */
export function appelerVision(c) {
  return async ({ chemin, premier, dernier }) => {
    const cle = { contenu: `rythme:${chemin.replace(/\\/g, "/")}`, modele: c.modele, mode: "rythme-vision", versionPrompt: "1" };
    const v = cache.lire(cle);
    if (v) return { valeur: v, coutUsd: 0 };
    try {
      const r = await appelerModele({ cle: cles.openrouter, modele: c.modele, flex: c.flex, reasoning: c.reasoning ?? false, messages: [{ role: "user", content: [{ type: "text", text: promptRythme(premier, dernier) }, partImage(chemin)] }], schema: schemaRythme, schemaNom: "rythme", maxSortie: c.reasoning ? 6000 : 2500, essaisMax: 2, retryFormat: 1 });
      cache.ecrire(cle, r.valeur, r.coutUsd ?? 0);
      return r;
    } catch (e) {
      e.coutPaye = e.coutUsd ?? 0;
      throw e;
    }
  };
}

async function main() {
  const res = { date: "2026-10-04", fenetreS: FENETRE, manuel: MANUEL, phash: null, vision: [], retenu: null };
  // 1. Hash perceptuel (un seul essai, réglages fixés d'avance).
  res.phash = { reglages: REGLAGES_PHASH, parVideo: {} };
  for (const id of Object.keys(MANUEL)) {
    const n = compterChangements(hashesVideo(join(DATA, "videos", `${id}.mp4`), { ...REGLAGES_PHASH, duree: FENETRE })).n;
    res.phash.parVideo[id] = { n, ecart: ecart(n, MANUEL[id]) };
  }
  res.phash.pire = Math.max(...Object.values(res.phash.parVideo).map((x) => Math.abs(x.ecart)));
  res.phash.passe = res.phash.pire < SEUIL;
  console.log(`pHash : ${Object.entries(res.phash.parVideo).map(([id, x]) => `${COMPTE[id]} ${x.n}/${MANUEL[id]} (${pct(x.ecart)})`).join(", ")} — pire ${pct(res.phash.pire)} → ${res.phash.passe ? "PASSE" : "échoue"}`);
  if (res.phash.passe) res.retenu = { methode: "phash" };

  // 2. Hybride : modèles du moins cher au plus cher, arrêt au premier qui passe.
  let depense = 0;
  if (!res.retenu) for (const c of CANDIDATS) {
    const essai = { ...c, parVideo: {}, cout: 0, erreur: null };
    try {
      for (const id of Object.keys(MANUEL)) {
        const images = extraireImages(join(DATA, "videos", `${id}.mp4`), join(DATA, "rythme", "etalonnage", id, "images"), { fps: 4, duree: FENETRE });
        const r = await rythmeVision({ images, dossierPlanches: join(DATA, "rythme", "etalonnage", id, "planches"), planche, appeler: appelerVision(c) });
        essai.cout += r.cout;
        essai.parVideo[id] = { n: r.n, ecart: ecart(r.n, MANUEL[id]), manquants: r.manquants };
      }
    } catch (e) {
      essai.cout += e.coutPaye ?? 0;
      essai.erreur = (e.message ?? "").slice(0, 160);
    }
    depense += essai.cout;
    const v = Object.values(essai.parVideo);
    essai.pire = v.length === 5 ? Math.max(...v.map((x) => Math.abs(x.ecart))) : null;
    essai.passe = essai.pire != null && essai.pire < SEUIL;
    res.vision.push(essai);
    console.log(`${c.id.padEnd(15)} ${essai.erreur ? `ERREUR ${essai.erreur}` : Object.entries(essai.parVideo).map(([id, x]) => `${COMPTE[id]} ${x.n}/${MANUEL[id]} (${pct(x.ecart)})`).join(", ")} — pire ${essai.pire == null ? "—" : pct(essai.pire)}, ${essai.cout.toFixed(4)} $ → ${essai.passe ? "PASSE" : "échoue"}`);
    if (essai.passe) { res.retenu = { methode: "vision", id: c.id, modele: c.modele, flex: c.flex ?? false, reasoning: c.reasoning ?? false }; break; }
    if (depense > PLAFOND_USD / 2) { console.log("Moitié du plafond du point rythme consommée par l'étalonnage : arrêt."); break; }
  }
  res.coutEtalonnage = depense;
  if (!res.retenu) res.retenu = { methode: "manuel", fiable: false };
  mkdirSync(join(DATA, "rythme"), { recursive: true });
  writeFileSync(join(DATA, "rythme", "etalonnage.json"), JSON.stringify(res, null, 1));
  if (depense > 0) journaliserCouts(DATA, { date: res.date, lignes: { modeles: depense }, extra: { etape: "rythme-etalonnage" } });
  console.log(`Retenu : ${JSON.stringify(res.retenu)} ; coût ${depense.toFixed(4)} $.`);
}

if (process.argv[1]?.endsWith("etalonnage-rythme-vision.mjs")) await main();
