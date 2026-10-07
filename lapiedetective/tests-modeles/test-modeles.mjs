// projets/images-ia/tests-modeles/test-modeles.mjs — test des modèles d'image moins chers que Nano Banana 2
// (fiche.md). Script indépendant du moteur : dry-run par défaut (aucun appel), `--emettre` pour générer.
// Garde-fous : plafond dur 3 $ (vérifié AVANT chaque appel avec le prix maximal), une seule génération par
// scène et par modèle (aucune relance), journal des coûts réels (couts.json) et des résultats (resultats.json).
// Lancer depuis la racine de la veille : node projets/images-ia/tests-modeles/test-modeles.mjs [--emettre]
//
// Fournisseur : OpenRouter seulement (route POST /api/v1/images). Paramètres vérifiés le 04/10/2026 via
// GET /api/v1/images/models/<id>/endpoints : résolution, ratio, nombre de références et prix par modèle.
// fal.ai : FAL_KEY absente de ../commun/.env → les modèles fal-only sont remplacés par l'équivalent
// OpenRouter le plus proche (signalé sur la planche).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ICI = dirname(fileURLToPath(import.meta.url));
const VEILLE = join(ICI, "..", "..", "..");
const REFS = join(ICI, "refs");
const PLAFOND_USD = 3;
const API = "https://openrouter.ai/api/v1";

// Prix et capacités relevés sur /api/v1/images/models/<id>/endpoints (04/10/2026). `prixMax` = estimation
// HAUTE d'une image 2K avec ses références (sert au plafond) ; le coût réel vient de usage.cost.
export const MODELES = [
  { id: "seedream-5-flash", slug: "bytedance-seed/seedream-5-0-flash", nom: "Seedream 5.0 Flash", resolution: "2K", refsMax: 14, prix: (nRefs) => 0.018 },
  { id: "seedream-5-pro", slug: "bytedance-seed/seedream-5-0-pro", nom: "Seedream 5.0 Pro", resolution: "2K", refsMax: 14, prix: (nRefs) => 0.09 + 0.003 * nRefs, note: "0,045 $/image, 0,09 $ en variante « haute résolution » (comptée au plafond), + 0,003 $ par référence" },
  { id: "seedream-4.5", slug: "bytedance-seed/seedream-4.5", nom: "Seedream 4.5", resolution: "2K", refsMax: 14, prix: () => 0.04 },
  { id: "qwen-image-3", slug: "qwen/qwen-image-3", nom: "Qwen-Image 3", resolution: "2K", refsMax: 4, prix: (nRefs) => 0.03 + 0.003 * nRefs, substitue: "Qwen-Image-Edit-2511 (fal.ai) : absent d'OpenRouter, FAL_KEY absente → Qwen-Image 3, son équivalent sur OpenRouter" },
  { id: "flux2-klein-4b", slug: "black-forest-labs/flux.2-klein-4b", nom: "FLUX.2 [klein] 4B", resolution: null, refsMax: 4, prix: () => 0.014 * 2.5, note: "0,014 $/MP ; pas de paramètre de résolution sur OpenRouter (taille par défaut du fournisseur)" },
  { id: "flux2-pro", slug: "black-forest-labs/flux.2-pro", nom: "FLUX.2 [pro]", resolution: null, refsMax: 8, prix: () => 0.03 * 2.5, substitue: "FLUX.2 [klein] 9B (fal.ai, API seulement) : absent d'OpenRouter → FLUX.2 [pro], l'autre variante FLUX.2 la moins chère", note: "0,03 $/MP ; pas de paramètre de résolution sur OpenRouter" },
];

const PREFIXE_PIE = `Create ONE single illustration: one magpie, one scene, full frame. The reference images are only for the character's appearance. Do NOT make a character sheet: no multiple poses, no expression panels, no turnaround, no grid.

Character (keep exactly identical to the reference images): a clever magpie detective, black head and body, dark grey-black beak, white magpie patches on the shoulders and belly, iridescent teal-blue folded wings visible on the back, long black-and-white tail, yellow eyes with a sharp knowing look, black fedora with a beige band and a small grey feather, beige double-breasted trench coat with belt, teal-blue gloved hands. 2D cartoon, clean thick black outlines, flat colors with soft shading.

Use a NEW pose, angle and framing that fit the scene. Do not copy the pose of the reference image; only keep the character's design. No hand on hip, not standing in the reference pose.`;
const PREFIXE_SANS_PIE = "Create ONE single illustration, full frame. No character in this image: do NOT draw the magpie or any animal mascot. Same art style as the reference: 2D cartoon, clean thick black outlines, flat colors with soft shading.";
const SUFFIXE = "Simple composition, few objects. Deep night-blue background with subtle gold accents. Vertical 9:16. No text, no letters, no numbers anywhere in the image: documents, screens, signs and cards are blank or show plain shapes only. No border, no frame.";
const REFS_PIE = ["pie-ref-face.jpg", "pie-ref-loupe.jpg", "pie-ref-livret.jpg"];

export const SCENES = [
  { id: "S1", type: "Pie, gros plan, expression", pie: true, texte: "close-up on the magpie's head and shoulders, leaning toward the viewer, one teal-blue gloved hand cupped beside her beak as if whispering a secret, eyes glancing sideways with a mischievous look." },
  { id: "S2", type: "Pie en action avec un décor", pie: true, texte: "the magpie turning the dial of a dusty old safe covered in cobwebs, focused, in a dark corner." },
  { id: "S3", type: "Pie + humain", pie: true, texte: "the magpie pointing a stern finger at a faceless-style banker in a grey suit, who steps back nervously and lets go of a dusty piggy bank." },
  { id: "S4", type: "Sans pie, décor complexe", pie: false, texte: "an immense hall filled with tall shelves of waiting piggy banks, dim light." },
  { id: "S5", type: "Piège à texte", pie: true, texte: "the magpie sitting in front of a large glowing computer screen (blank glowing screen, no interface details), a blank identity card on the desk next to the keyboard." },
];

/** Prompt complet d'une scène (préfixe pie ou sans pie + scène + suffixe commun). Pur. */
export const promptScene = (s) => `${s.pie ? PREFIXE_PIE : PREFIXE_SANS_PIE}\n\nScene: ${s.texte}\n\n${SUFFIXE}`;
/** Références d'une scène, dans l'ordre de la fiche, tronquées au maximum du modèle. Pur. */
export const refsScene = (s, refsMax) => (s.pie ? REFS_PIE : ["style-ref-porte.jpg"]).filter((f) => existsSync(join(REFS, f))).slice(0, refsMax);

const dataUrl = (f) => `data:image/jpeg;base64,${readFileSync(join(REFS, f)).toString("base64")}`;
const lireJson = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : d);
const cle = () => {
  for (const f of [join(VEILLE, ".env"), join(VEILLE, "..", "commun", ".env")]) if (existsSync(f)) process.loadEnvFile(f);
  return { openrouter: process.env.OPENROUTER_API_KEY?.trim() || process.env.MOTEUR_OPENROUTER_API_KEY?.trim() || null, fal: process.env.FAL_KEY?.trim() || null };
};
const taille = (f) => execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f], { encoding: "utf8" }).trim().replace(",", "×");

async function generer(m, s, cleOR) {
  const refs = refsScene(s, m.refsMax);
  const corps = { model: m.slug, prompt: promptScene(s), n: 1, aspect_ratio: "9:16", input_references: refs.map((f) => ({ type: "image_url", image_url: { url: dataUrl(f) } })) };
  if (m.resolution) corps.resolution = m.resolution;
  if (m.slug.startsWith("black-forest-labs/")) corps.output_format = "png";
  const t0 = Date.now();
  const r = await fetch(`${API}/images`, { method: "POST", headers: { Authorization: `Bearer ${cleOR}`, "Content-Type": "application/json" }, body: JSON.stringify(corps), signal: AbortSignal.timeout(600_000) });
  const texte = await r.text();
  const duree = (Date.now() - t0) / 1000;
  let j = null;
  try { j = JSON.parse(texte); } catch { /* corps non JSON */ }
  if (!r.ok || !j?.data?.[0]?.b64_json) return { ok: false, duree, refs, erreur: `HTTP ${r.status} ${(j?.error?.message ?? texte).slice(0, 300)}`, cout: j?.usage?.cost ?? 0 };
  const ext = (j.data[0].media_type ?? "image/png").split("/")[1].replace("jpeg", "jpg");
  const dir = join(ICI, "sorties", m.id);
  mkdirSync(dir, { recursive: true });
  const chemin = join(dir, `${s.id}.${ext}`);
  writeFileSync(chemin, Buffer.from(j.data[0].b64_json, "base64"));
  return { ok: true, duree, refs, fichier: `sorties/${m.id}/${s.id}.${ext}`, taille: taille(chemin), cout: j.usage?.cost ?? null, usage: j.usage ?? null };
}

async function main() {
  const emettre = process.argv.includes("--emettre");
  const k = cle();
  const resultats = lireJson(join(ICI, "resultats.json"), {});
  const couts = lireJson(join(ICI, "couts.json"), []);
  let depense = couts.reduce((s, e) => s + (e.usd ?? 0), 0);
  console.log(`Clés : OpenRouter ${k.openrouter ? "présente" : "ABSENTE"}, FAL_KEY ${k.fal ? "présente" : "absente (fal.ai non utilisé)"}. Déjà dépensé : ${depense.toFixed(3)} $ / plafond ${PLAFOND_USD} $.\n`);
  let total = 0;
  console.log("Modèle → fournisseur → prix estimé (5 scènes, références comprises) :");
  for (const m of MODELES) {
    const est = SCENES.reduce((s, sc) => s + m.prix(refsScene(sc, m.refsMax).length), 0);
    const faits = SCENES.filter((sc) => resultats[m.id]?.[sc.id]).length;
    total += est;
    console.log(`  ${m.nom.padEnd(20)} → OpenRouter (${m.slug}) → ≤ ${est.toFixed(3)} $${m.resolution ? `, ${m.resolution} 9:16` : ", taille par défaut 9:16"}${faits ? ` [${faits}/5 déjà faits]` : ""}${m.substitue ? `\n      remplace ${m.substitue}` : ""}${m.note ? `\n      ${m.note}` : ""}`);
  }
  console.log(`  ${"Total (estimation haute)".padEnd(20)}   ≤ ${total.toFixed(2)} $ / plafond ${PLAFOND_USD} $`);
  if (!emettre) { console.log("\nDry-run : aucun appel. --emettre pour générer."); return; }
  if (!k.openrouter) throw new Error("clé OpenRouter absente : arrêt avant toute dépense");
  for (const m of MODELES) {
    resultats[m.id] ??= {};
    for (const s of SCENES) {
      if (resultats[m.id][s.id]) continue; // une seule génération par scène et par modèle, jamais relancée
      const max = m.prix(refsScene(s, m.refsMax).length);
      if (depense + max > PLAFOND_USD) { console.log(`Plafond : ${m.nom} ${s.id} sauté (dépensé ${depense.toFixed(3)} $ + ${max.toFixed(3)} $ > ${PLAFOND_USD} $).`); resultats[m.id][s.id] = { ok: false, erreur: "plafond" }; continue; }
      let r;
      try { r = await generer(m, s, k.openrouter); } catch (e) { r = { ok: false, erreur: e.message.slice(0, 300), cout: 0, duree: null }; }
      resultats[m.id][s.id] = { ...r, horodatage: new Date().toISOString() };
      const cout = r.cout ?? max; // coût non renvoyé : on compte l'estimation haute (prudent)
      depense += cout;
      couts.push({ date: new Date().toISOString().slice(0, 10), modele: m.slug, scene: s.id, usd: cout, coutRenvoye: r.cout != null });
      writeFileSync(join(ICI, "couts.json"), JSON.stringify(couts, null, 1));
      writeFileSync(join(ICI, "resultats.json"), JSON.stringify(resultats, null, 1));
      console.log(`${m.nom.padEnd(20)} ${s.id} ${r.ok ? `${r.taille} ${(r.cout ?? NaN).toFixed(4)} $ ${r.duree.toFixed(0)} s` : `ÉCHEC ${r.erreur}`} — cumul ${depense.toFixed(3)} $`);
    }
  }
}

if (process.argv[1]?.endsWith("test-modeles.mjs")) await main();
