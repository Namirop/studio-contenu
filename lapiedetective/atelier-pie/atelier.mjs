// Atelier pie (fiche.md) : redéfinir le design de la pie, refaire ses références, tester les blocs de prompt.
//
//   node projets/images-ia/production/atelier-pie/atelier.mjs design [--dry-run]   étape 1 : 3 variantes × 3 poses (seedream-4.5)
//   node projets/images-ia/production/atelier-pie/atelier.mjs refs [--dry-run]     étape 2 : 3 références de V2 (≤ 3 essais chacune)
//   node projets/images-ia/production/atelier-pie/atelier.mjs ref-profil           étape 2 bis : ref-profil depuis ref-34 + ref-34-gauche
//   node projets/images-ia/production/atelier-pie/atelier.mjs test [--dry-run]     étape 4 : 8 scènes types × seedream-4.5 / 4.0 / flash
//
// Journal : atelier-pie/generation.json (même format que les vidéos : compté dans le quota gratuit local).

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODELES, REFS, chargerCle, depenseUsd, ecrirePng, genererImage, quota } from "../lib/generation.mjs";
import { analyserScene, lireBlocs, prompt } from "../lib/scenes.mjs";
import { DEFAUTS, appelVision, niveauDe, verifierImage } from "../lib/verification.mjs";

const ICI = import.meta.dirname;
const JOURNAL = join(ICI, "generation.json");
const journal = existsSync(JOURNAL) ? JSON.parse(readFileSync(JOURNAL, "utf8")) : { images: {}, essais: [] };
const ecrireJournal = () => writeFileSync(JOURNAL, JSON.stringify(journal, null, 2) + "\n");
// Robustesse : tout échec (génération ou vérif) est collecté et fait sortir le script en erreur, jamais en silence
const echecs = [];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ─── Bible de la pie (fiche §3), par variante ──────────────────────────────────────────────────────────────
const BRAS = {
  frange: "- Arms: her wings ARE her arms. They are fully inside the coat sleeves; only a small fringe of teal-blue feathers shows at each cuff, above teal-blue gloves. She has exactly two arms and two gloved hands.",
  gants: "- Arms: her wings ARE her arms. They are fully inside the coat sleeves and no feather shows anywhere: the sleeves end directly in teal-blue gloves. She has exactly two arms and two gloved hands.",
};
// V2 retenue par Romain (étape 1, 06/10) avec un renfort sur le plastron, invisible à l'étape 1 (col resté noir).
// Ligne Coat corrigée après l'étape 2 : le « coat open at the collar » faisait ouvrir tout le manteau (ventre visible).
const COAT_V2 = "- Coat: beige double-breasted trench coat, knee length, CLOSED and buttoned, belt tied at the waist. The white chest shows only in the V between the lapels, above the belt; below the belt the coat is closed and covers the body. Slim silhouette.";
const ARMS_V2 = "- Arms: two arms fully inside the coat sleeves, ending in teal-blue gloves. Exactly two arms and two gloved hands. No feathers at the cuffs. NO wings anywhere: nothing sticks out of her back, sides or shoulders.";
/** Bloc personnage retenu (V2 renforcée) : celui des références et des blocs de prompt v2. */
export function personnageV2() {
  return `Character (keep exactly identical to the reference images): a magpie detective, cartoon bird head on a slim upright cartoon body.
- Head: glossy black head, strong dark grey beak (never yellow), yellow eyes with black pupils, sharp knowing look.
- Hat: black fedora with a beige band and one small grey feather tucked in the band.
${COAT_V2}
${ARMS_V2}
- Tail: long black-and-white tail feathers coming out under the back of the coat.
- Legs: thin dark grey bird legs with three-toed feet.
2D cartoon, clean thick black outlines, flat colors with simple shading, no texture, no glossy or rainbow effects.`;
}
/** Bloc personnage des variantes de l'étape 1 (historique). */
export function personnage(variante) {
  const epaules = variante === "V3" ? "\n- Shoulders: one white magpie patch on top of each shoulder of the coat, symmetrical (one on the left shoulder, one on the right shoulder)." : "";
  return `Character (keep exactly identical to the reference images): a magpie detective, cartoon bird head on a slim upright cartoon body.
- Head: glossy black head, strong dark grey beak (never yellow), yellow eyes with black pupils, sharp knowing look.
- Hat: black fedora with a beige band and one small grey feather tucked in the band.
- Coat: beige double-breasted trench coat, knee length, collar up, belt tied at the waist. A white chest is visible in the V of the collar.${epaules}
${variante === "V2" ? BRAS.gants : BRAS.frange}
- NO other wings: nothing sticks out of her back, sides or shoulders.${variante === "V3" ? "" : " No feathers on the shoulders."}
- Tail: long black-and-white tail feathers coming out under the back of the coat.
- Legs: thin dark grey bird legs with three-toed feet.
2D cartoon, clean thick black outlines, flat colors with simple shading, no texture, no glossy or rainbow effects.`;
}
const FOND_UNI = "Plain deep night-blue background with a few subtle gold sparkles, a soft floor shadow under the subject.";
const CADRAGE_LARGE = "Framing: wide shot. Characters are seen in full, from head to feet, and are small in the frame: each character takes at most half of the image height. Lots of breathing room around them, especially above the heads and in the middle of the image. Nothing important is cut by the edges.";
const SUFFIXE = "Simple composition, few objects, realistic proportions between characters and objects. Vertical 9:16. No text, no letters, no numbers, no symbols of any alphabet anywhere: documents, screens, signs, calendars and cards are blank or show plain shapes and wavy lines only. No border, no frame, no vignette.";
// Les références actuelles montrent l'ancien design (ailes visibles, taches d'épaules) : elles ne servent qu'au style et à la tête
const ENTETE = (variante) =>
  `Create ONE single illustration: one magpie, one pose, full frame. The reference images only show the art style and the character's head, hat and coat: IGNORE the wings${variante === "V3" ? "" : " and the white shoulder patches"} visible in the references, this design has no visible wings. Do NOT make a character sheet: no multiple poses, no expression panels, no turnaround, no grid.`;

// ─── Étape 1 : choix du design ─────────────────────────────────────────────────────────────────────────────
const VARIANTES = {
  V1: "plastron blanc + frange de plumes aux poignets (recommandée)",
  V2: "plastron blanc, gants seulement (pas de plumes aux poignets)",
  V3: "V1 + taches blanches sur les épaules du trench",
};
const POSES = {
  face: { libelle: "de face", scene: "The magpie stands facing the viewer, full body, both gloved hands holding the lapels of her coat." },
  "trois-quarts": { libelle: "trois-quarts, en marchant", scene: "The magpie walks toward the right, three-quarter view, full body, one gloved hand holding a magnifying glass, the other arm swinging naturally." },
  profil: { libelle: "de profil, pointe du doigt", scene: "The magpie stands in profile view facing right, full body, pointing forward with one gloved finger, the other gloved hand holding the belt of her coat." },
};
const REFS_ANCIENNES = ["archive/pie-ref-face.jpg", "archive/pie-ref-livret.jpg", "archive/pie-ref-loupe.jpg"]; // ancien design

const promptDesign = (v, pose) => `${ENTETE(v)}

${personnage(v)}

Scene: ${POSES[pose].scene}

${FOND_UNI}

${CADRAGE_LARGE}

${SUFFIXE}`;

async function design(dryRun) {
  const nomModele = "seedream-4.5";
  const modele = MODELES[nomModele];
  const dossier = join(ICI, "etape1");
  mkdirSync(dossier, { recursive: true });
  const taches = Object.keys(VARIANTES).flatMap((v) => Object.keys(POSES).map((pose) => ({ v, pose, cle: `${v}-${pose}` }))).filter((t) => !journal.images[t.cle]);
  const q = quota(nomModele);
  console.log(`Étape 1 · ${nomModele} · ${taches.length} images à générer · quota ${q.restants} / ${modele.quotaGratuit}`);
  if (taches.length > q.restants) throw new Error("quota insuffisant");
  if (dryRun) {
    console.log(promptDesign("V1", "face"));
    return;
  }
  const cle = chargerCle(modele);
  for (const t of taches) {
    const p = promptDesign(t.v, t.pose);
    const t0 = Date.now();
    const r = await genererImage({ modele, cle, prompt: p, refs: REFS_ANCIENNES });
    const essai = { cle: t.cle, modele: nomModele, ok: r.ok, duree: Math.round((Date.now() - t0) / 100) / 10, date: new Date().toISOString(), promptSha: createHash("sha1").update(p).digest("hex").slice(0, 10), coutUsd: r.cout ?? 0 };
    if (r.ok) {
      const fichier = join(dossier, `${t.cle}.png`);
      essai.taille = ecrirePng(r.image, fichier);
      journal.images[t.cle] = { fichier: `etape1/${t.cle}.png`, variante: t.v, pose: t.pose, prompt: p, date: essai.date };
      console.log(`  ${t.cle} ${essai.taille} ${essai.duree} s`);
    } else {
      essai.erreur = r.erreur;
      console.log(`  ${t.cle} ÉCHEC ${r.erreur}`);
    }
    journal.essais.push(essai);
    ecrireJournal();
  }
  plancheDesign();
  console.log(`Quota restant : ${quota(nomModele).restants} / ${modele.quotaGratuit}\n→ ${join(ICI, "planche-design.html")}`);
}

function plancheDesign() {
  const lignes = Object.entries(VARIANTES)
    .map(([v, desc]) => {
      const cases = Object.entries(POSES)
        .map(([pose, { libelle }]) => {
          const im = journal.images[`${v}-${pose}`];
          return `<figure>${im ? `<a href="${im.fichier}" target="_blank"><img src="${im.fichier}" alt="${v} ${libelle}"></a>` : `<div class="manque">pas d'image</div>`}<figcaption>${esc(libelle)}</figcaption></figure>`;
        })
        .join("");
      const p = journal.images[`${v}-face`]?.prompt;
      return `<section><h2>${v} <span>${esc(desc)}</span></h2><div class="poses">${cases}</div>${p ? `<details><summary>Prompt (pose de face)</summary><pre>${esc(p)}</pre></details>` : ""}</section>`;
    })
    .join("");
  writeFileSync(
    join(ICI, "planche-design.html"),
    `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Choix du design</title>
<style>
  :root { --fond: #0f1424; --carte: #182037; --encre: #e9e4d8; --doux: #9aa0b4; --trait: #2a3352; --or: #e8b84a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { margin: 0 0 4px; font-size: 24px; } .intro { color: var(--doux); margin: 0 0 20px; }
  section { background: var(--carte); border: 1px solid var(--trait); border-radius: 10px; padding: 12px; margin-bottom: 14px; }
  h2 { margin: 0 0 10px; font-size: 18px; color: var(--or); } h2 span { color: var(--encre); font-weight: 400; font-size: 15px; }
  .poses { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  figure { margin: 0; } img, .manque { width: 100%; aspect-ratio: 9 / 16; object-fit: cover; border-radius: 6px; display: block; }
  .manque { display: grid; place-items: center; border: 1px dashed var(--trait); color: var(--doux); }
  figcaption { font-size: 13px; color: var(--doux); margin-top: 4px; text-align: center; }
  details { margin-top: 8px; color: var(--doux); font-size: 13px; } pre { white-space: pre-wrap; font-size: 12px; }
  @media (max-width: 520px) { .poses { gap: 6px; } }
</style></head>
<body><main>
<h1>Atelier pie — choix du design</h1>
<p class="intro">Seedream 4.5, références actuelles pour le style et la tête. Trois variantes, trois poses chacune, en plan large sur fond uni. Clic sur une image pour l'ouvrir en grand.</p>
${lignes}
</main></body></html>
`,
  );
}

// ─── Étape 4 : 8 scènes types × 3 modèles, avec les blocs v2 et la vérif grille v2 ────────────────────────
// T7 reçoit « [FOND UNI] » (règle §4.6 : chaque scène porte son mode de fond ; la fiche ne l'indiquait pas).
const SCENES_TEST = [
  { id: "T1", cas: "En pied, pointe", scene: "[DÉCOR] in a small shop, the magpie points at a shelf." },
  { id: "T2", cas: "Tient un objet", scene: "[FOND UNI] the magpie holds a blank envelope in both hands." },
  { id: "T3", cas: "Assise", scene: "[DÉCOR] the magpie sits on a chair at a desk, writing in a notebook (seen from the side)." },
  { id: "T4", cas: "Écran", scene: "[DÉCOR] the magpie seen from behind her shoulder, looking at a laptop on a desk; the screen only glows." },
  { id: "T5", cas: "Deux personnages", scene: "[DÉCOR] on a sidewalk, the magpie on the left talks to a young man with short brown hair, a mustard-yellow hoodie and jeans on the right, same ground, two steps apart." },
  { id: "T6", cas: "Marche", scene: "[DÉCOR] the magpie walks down a dim street at night, three-quarter view." },
  { id: "T7", cas: "Plan taille", scene: "waist-up [FOND UNI] the magpie lifts the brim of her fedora with one hand and holds her lapel with the other." },
  { id: "T8", cas: "Action vive", scene: "[DÉCOR] the magpie cuts a red ribbon with golden scissors held in both hands." },
];
const MODELES_TEST = ["seedream-4.5", "seedream-4.0", "seedream-flash"];
const REFS_PIE_V2 = ["ref-34.png", "ref-34-gauche.png", "ref-profil.png"];
const PLAFOND_FLASH_USD = 0.5;

async function test(dryRun) {
  const blocs = lireBlocs(readFileSync(join(ICI, "..", "blocs-communs.md"), "utf8"));
  journal.test ??= {};
  for (const m of MODELES_TEST.filter((m) => MODELES[m].quotaGratuit)) console.log(`${m} : quota ${quota(m).restants} / ${MODELES[m].quotaGratuit}`);
  console.log(`seedream-flash : ${depenseUsd("seedream-flash").toFixed(3)} $ dépensés (plafond ${PLAFOND_FLASH_USD} $)`);
  if (dryRun) return console.log(prompt({ type: "P", scene: SCENES_TEST[6].scene }, blocs));
  // Un fil par modèle (fournisseurs et quotas distincts), les 8 scènes dans l'ordre
  await Promise.all(
    MODELES_TEST.map(async (nomModele) => {
      const modele = MODELES[nomModele];
      const cle = chargerCle(modele);
      const dossier = join(ICI, "etape4", nomModele);
      mkdirSync(dossier, { recursive: true });
      for (const t of SCENES_TEST) {
        const k = `${nomModele}/${t.id}`;
        if (journal.test[k]?.fichier) continue;
        if (modele.quotaGratuit && quota(nomModele).restants <= 0) return console.log(`  ${k} : quota épuisé, arrêt de ${nomModele}`);
        if (!modele.quotaGratuit && depenseUsd(nomModele) + modele.prixUsd * 1.5 > PLAFOND_FLASH_USD) return console.log(`  ${k} : plafond de ${PLAFOND_FLASH_USD} $ atteint, arrêt`);
        const p = prompt({ type: "P", scene: t.scene }, blocs);
        const t0 = Date.now();
        const r = await genererImage({ modele, cle, prompt: p, refs: REFS_PIE_V2 });
        const essai = { cle: k, modele: nomModele, ok: r.ok, duree: Math.round((Date.now() - t0) / 100) / 10, date: new Date().toISOString(), promptSha: createHash("sha1").update(p).digest("hex").slice(0, 10), coutUsd: r.cout ?? modele.prixUsd };
        journal.essais.push(essai);
        if (!r.ok) {
          essai.erreur = r.erreur;
          echecs.push(`${k} : génération ${r.erreur}`);
          console.log(`  ${k} ÉCHEC ${r.erreur}`);
          ecrireJournal();
          continue;
        }
        const fichier = join(dossier, `${t.id}.png`);
        essai.taille = ecrirePng(r.image, fichier);
        journal.test[k] = { fichier: `etape4/${nomModele}/${t.id}.png`, prompt: p, coutUsd: essai.coutUsd };
        ecrireJournal();
        const v = await verifierImage({ fichier, numero: Number(t.id.slice(1)), type: "P", phrase: `(scène de test « ${t.cas} ») ${analyserScene(t.scene).texte}`, scene: t.scene, design: "v2" });
        journal.test[k].verif = v;
        if (v.erreur) echecs.push(`${k} : vérif ${v.erreur}`);
        ecrireJournal();
        console.log(`  ${k} ${essai.taille} ${(essai.coutUsd ?? 0).toFixed(3)} $ · vérif ${v.erreur ? "ERREUR" : v.verdict}${v.defauts?.length ? " · " + v.defauts.map((d) => `${d.code}${d.niveau === "mineur" ? " (mineur)" : ""}`).join(", ") : ""}`);
      }
    }),
  );
  plancheTest();
  for (const m of MODELES_TEST.filter((m) => MODELES[m].quotaGratuit)) console.log(`${m} : quota restant ${quota(m).restants} / ${MODELES[m].quotaGratuit}`);
  console.log(`seedream-flash : ${depenseUsd("seedream-flash").toFixed(3)} $ dépensés\n→ ${join(ICI, "planche-test.html")}`);
}

function plancheTest() {
  const score = (m) => SCENES_TEST.filter((t) => journal.test?.[`${m}/${t.id}`]?.verif?.verdict === "ok").length;
  const entete = MODELES_TEST.map((m) => `<th>${m}<br><span>vérif : ${score(m)} / 8 ok</span></th>`).join("");
  const lignes = SCENES_TEST.map((t) => {
    const cases = MODELES_TEST.map((m) => {
      const e = journal.test?.[`${m}/${t.id}`];
      if (!e) return `<td><div class="manque">pas d'image</div></td>`;
      const v = e.verif ?? {};
      const defauts = v.defauts?.length ? `<ul>${v.defauts.map((d) => `<li class="${niveauDe(d)}"><b>${niveauDe(d) === "mineur" ? "mineur · " : ""}${esc(DEFAUTS[d.code]?.libelle ?? d.code)}</b> : ${esc(d.detail)}</li>`).join("")}</ul>` : "";
      const romain = e.romain ? `<p class="romain">Romain : ${esc(e.romain.statut)}${e.romain.raison ? ` (${esc(e.romain.raison)})` : ""}</p>` : "";
      return `<td><a href="${e.fichier}" target="_blank"><img src="${e.fichier}" alt="${t.id} ${m}" loading="lazy"></a><p class="v ${v.verdict ?? "erreur"}">${v.erreur ? "vérif en erreur" : v.verdict === "ok" ? "vérif OK" : "vérif refus"}${v.comprehensible ? ` · compréhensible : ${v.comprehensible}` : ""}</p>${defauts}${romain}</td>`;
    }).join("");
    return `<tr><th class="cas">${t.id}<br><span>${esc(t.cas)}</span><details><summary>scène</summary><p>${esc(t.scene)}</p></details></th>${cases}</tr>`;
  }).join("");
  writeFileSync(
    join(ICI, "planche-test.html"),
    `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Test des scènes types</title>
<style>
  :root { --fond: #0f1424; --carte: #182037; --encre: #e9e4d8; --doux: #9aa0b4; --trait: #2a3352; --or: #e8b84a; --ok: #5fc48a; --non: #e07a5f; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1200px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { margin: 0 0 4px; font-size: 24px; } .intro { color: var(--doux); margin: 0 0 16px; }
  .defile { overflow-x: auto; }
  table { border-collapse: separate; border-spacing: 8px; min-width: 760px; width: 100%; }
  th { text-align: left; vertical-align: top; color: var(--or); font-size: 15px; } th span { color: var(--doux); font-weight: 400; font-size: 13px; }
  th.cas { width: 130px; } th.cas details { font-weight: 400; color: var(--doux); font-size: 12px; margin-top: 6px; }
  td { vertical-align: top; background: var(--carte); border: 1px solid var(--trait); border-radius: 8px; padding: 6px; width: 30%; }
  img, .manque { width: 100%; aspect-ratio: 9 / 16; object-fit: cover; border-radius: 6px; display: block; }
  .manque { display: grid; place-items: center; border: 1px dashed var(--trait); color: var(--doux); }
  .v { margin: 6px 0 0; font-weight: 600; } .v.ok { color: var(--ok); } .v.refus, .v.erreur { color: var(--non); }
  ul { margin: 4px 0 0; padding-left: 16px; font-size: 12px; color: var(--doux); } li b { color: var(--encre); } li.mineur b { color: var(--doux); }
  .romain { margin: 4px 0 0; font-size: 12px; color: var(--or); }
</style></head>
<body><main>
<h1>Atelier pie — test des 8 scènes types</h1>
<p class="intro">Blocs de prompt v2 (blocs-communs.md), références ref-34, ref-34-gauche et ref-profil, vérif grille v2 à deux niveaux (bloquant = refus ; mineur, en gris = noté seulement). Objectif : au moins 7 sur 8 par modèle. Clic sur une image pour l'ouvrir en grand.</p>
<div class="defile"><table><thead><tr><th></th>${entete}</tr></thead><tbody>${lignes}</tbody></table></div>
</main></body></html>
`,
  );
}

// ─── Étape 2 : références de la variante V2 ────────────────────────────────────────────────────────────────
const REFS_V2 = ["etape1/V2-face.png", "etape1/V2-trois-quarts.png", "etape1/V2-profil.png"].map((f) => join(ICI, f));
const REFS_A_FAIRE = {
  "ref-face": { libelle: "de face, mains le long du corps", scene: "The magpie stands facing the viewer, full body, both arms relaxed along her body, gloved hands at her sides, calm confident look." },
  "ref-34": { libelle: "trois-quarts, tient la loupe", scene: "The magpie stands in three-quarter view turned toward the right, full body, one gloved hand holding a magnifying glass near her chest, the other arm relaxed along her body." },
  "ref-profil": { libelle: "de profil, pointe du doigt", scene: "The magpie stands in profile view facing right, full body, one arm extended forward pointing with one gloved finger, the other arm relaxed along her body." },
};
const promptRef = (nom) => `Create ONE single illustration: one magpie, one pose, full frame. This image is a clean character reference. The reference images show the character design (head, hat, coat, gloves, tail, legs, art style): keep it identical, but the white chest is not clear in them; draw it exactly as described below. Do NOT make a character sheet: no multiple poses, no expression panels, no turnaround, no grid.

${personnageV2()}

Scene: ${REFS_A_FAIRE[nom].scene}

${FOND_UNI}

Framing: full body from the top of the hat to the feet, centered, the character takes about two-thirds of the image height, with empty background around her. Nothing is cut by the edges.

${SUFFIXE}`;

const CODES_REF = ["plastron_absent", "ailes_plumes", "nombre_mains", "bec", "chapeau", "trench", "gants", "queue", "pattes", "planche_personnage", "texte", "cadre_bordure", "sujet_coupe", "autre"];
const SCHEMA_REF = {
  type: "object",
  properties: {
    observations: { type: "string" },
    verdict: { type: "string", enum: ["ok", "refus"] },
    defauts: { type: "array", items: { type: "object", properties: { code: { type: "string", enum: CODES_REF }, detail: { type: "string" } }, required: ["code", "detail"] } },
    commentaire: { type: "string" },
  },
  required: ["observations", "verdict", "defauts", "commentaire"],
};
const consigneRef = (nom) => `Ouvre image.jpg avec l'outil Read : c'est une image de RÉFÉRENCE du personnage d'une série (une pie détective), qui servira à générer toutes les images suivantes. Elle doit être irréprochable.

Pose attendue : ${REFS_A_FAIRE[nom].libelle}, en pied, sur fond bleu nuit uni avec quelques petites étincelles dorées (attendues : ce n'est pas un défaut).

Fiche du personnage (code du défaut entre crochets) :
- [bec] tête noire brillante, bec gris foncé (jamais jaune), yeux jaunes.
- [chapeau] fedora noir à bande beige avec une petite plume grise.
- [trench] trench beige croisé, jusqu'aux genoux, col relevé, fermé à la taille par sa ceinture (boucle ou nœud, les deux conviennent), silhouette mince. Défaut si le trench est grand ouvert sur toute sa hauteur, sans ceinture, et laisse voir le ventre ou les jambes comme un manteau ouvert, ou si la silhouette est obèse, trop large.
- [plastron_absent] le trench est ouvert au col en V profond et laisse voir un GRAND plastron BLANC nettement visible. Défaut si le V du col est noir, ou si le blanc est minuscule ou douteux.
- [ailes_plumes] AUCUNE aile ni plume ailleurs que la queue : rien ne sort du dos, des côtés, des épaules ; aucune plume aux poignets ; pas de tache blanche sur les épaules.
- [gants] et [nombre_mains] : deux bras dans les manches, terminés par des gants bleu canard ; exactement deux mains.
- [queue] longue queue noir et blanc sous le manteau. [pattes] pattes fines gris foncé, pieds à trois doigts.
- La pose n'est PAS un critère de refus pour une référence (décris-la seulement dans observations) : seul le design compte. [planche_personnage] une seule pie, une seule pose.
- [texte] aucun texte. [cadre_bordure] aucun cadre ni bande sur les bords. [sujet_coupe] rien n'est coupé par les bords.

observations : décris d'abord le col (couleur visible dans le V), les poignets, le dos et les épaules, et les mains comptées. verdict « refus » dès qu'il y a un défaut. commentaire : une phrase en français.`;

// ref-profil refaite après la correction de la ligne Coat : entrées = les deux références retenues seulement
const POSE_PROFIL = "The magpie, full body, side view facing right, pointing forward with the right hand; the left arm hangs relaxed along the body. Exactly two arms and two gloved hands.";
const promptProfil = () => promptRef("ref-profil").replace(`Scene: ${REFS_A_FAIRE["ref-profil"].scene}`, `Scene: ${POSE_PROFIL}`).replace(", but the white chest is not clear in them; draw it exactly as described below", "");

async function refProfil() {
  const nomModele = "seedream-4.5";
  const modele = MODELES[nomModele];
  const ref = journal.refs["ref-profil"];
  ref.essaisAvant ??= ref.essais.map((e) => e.version); // essais 1 à 3 : ancienne ligne Coat, entrées V2 de l'étape 1
  const debut = ref.essais.length;
  const cle = chargerCle(modele);
  const entrees = ["ref-34.png", "ref-34-gauche.png"];
  console.log(`ref-profil · ${nomModele} · entrées ${entrees.join(", ")} · quota ${quota(nomModele).restants}`);
  while (!ref.retenue && ref.essais.length < debut + 3) {
    const n = ref.essais.length + 1;
    const p = promptProfil();
    const t0 = Date.now();
    const r = await genererImage({ modele, cle, prompt: p, refs: entrees });
    const essai = { cle: `ref-profil-v${n}`, modele: nomModele, ok: r.ok, duree: Math.round((Date.now() - t0) / 100) / 10, date: new Date().toISOString(), promptSha: createHash("sha1").update(p).digest("hex").slice(0, 10), coutUsd: 0 };
    journal.essais.push(essai);
    if (!r.ok) {
      console.log(`  v${n} ÉCHEC ${r.erreur}`);
      ref.essais.push({ version: n, erreur: r.erreur });
      ecrireJournal();
      continue;
    }
    const fichier = join(ICI, "etape2", `ref-profil-v${n}.png`);
    essai.taille = ecrirePng(r.image, fichier);
    let verif;
    try {
      verif = await appelVision({ fichier, consigne: consigneRef("ref-profil"), schema: SCHEMA_REF });
    } catch (e) {
      verif = { erreur: e.message.slice(0, 200) };
    }
    ref.essais.push({ version: n, fichier: `etape2/ref-profil-v${n}.png`, prompt: p, entrees, verif });
    if (verif.verdict === "ok") {
      ref.retenue = n;
      copyFileSync(fichier, join(REFS, "ref-profil.png"));
    }
    console.log(`  v${n} · vérif ${verif.erreur ? "ERREUR" : verif.verdict}${verif.defauts?.length ? " · " + verif.defauts.map((d) => `${d.code} (${d.detail})`).join(" ; ") : ""}`);
    ecrireJournal();
  }
  plancheRefs();
  console.log(`Quota restant : ${quota(nomModele).restants} / ${modele.quotaGratuit}`);
}

async function refs(dryRun) {
  const nomModele = "seedream-4.5";
  const modele = MODELES[nomModele];
  const dossier = join(ICI, "etape2");
  mkdirSync(dossier, { recursive: true });
  journal.refs ??= {};
  const q = quota(nomModele);
  console.log(`Étape 2 · ${nomModele} · 3 références, ≤ 3 essais chacune · quota ${q.restants} / ${modele.quotaGratuit}`);
  if (q.restants < 9) throw new Error("quota insuffisant pour 9 essais");
  if (dryRun) return console.log(promptRef("ref-face"));
  const cle = chargerCle(modele);
  for (const nom of Object.keys(REFS_A_FAIRE)) {
    const ref = (journal.refs[nom] ??= { essais: [] });
    while (!ref.retenue && ref.essais.length < 3) {
      const n = ref.essais.length + 1;
      const p = promptRef(nom);
      const t0 = Date.now();
      const r = await genererImage({ modele, cle, prompt: p, refs: REFS_V2 });
      const essai = { cle: `${nom}-v${n}`, modele: nomModele, ok: r.ok, duree: Math.round((Date.now() - t0) / 100) / 10, date: new Date().toISOString(), promptSha: createHash("sha1").update(p).digest("hex").slice(0, 10), coutUsd: 0 };
      journal.essais.push(essai);
      if (!r.ok) {
        console.log(`  ${nom} v${n} ÉCHEC ${r.erreur}`);
        ref.essais.push({ version: n, erreur: r.erreur });
        ecrireJournal();
        continue;
      }
      const fichier = join(dossier, `${nom}-v${n}.png`);
      essai.taille = ecrirePng(r.image, fichier);
      let verif;
      try {
        verif = await appelVision({ fichier, consigne: consigneRef(nom), schema: SCHEMA_REF });
      } catch (e) {
        verif = { erreur: e.message.slice(0, 200) };
      }
      ref.essais.push({ version: n, fichier: `etape2/${nom}-v${n}.png`, prompt: p, verif });
      if (verif.verdict === "ok") ref.retenue = n;
      console.log(`  ${nom} v${n} ${essai.taille} · vérif ${verif.erreur ? "ERREUR" : verif.verdict}${verif.defauts?.length ? " · " + verif.defauts.map((d) => d.code).join(", ") : ""}`);
      ecrireJournal();
    }
    if (!ref.retenue) console.log(`  ${nom} : aucun essai validé par la vérif en 3 essais, à choisir sur la planche`);
  }
  plancheRefs();
  console.log(`Quota restant : ${quota(nomModele).restants} / ${modele.quotaGratuit}\n→ ${join(ICI, "planche-references.html")}`);
}

function plancheRefs() {
  const lignes = Object.entries(REFS_A_FAIRE)
    .map(([nom, { libelle }]) => {
      const ref = journal.refs?.[nom] ?? { essais: [] };
      const cases = ref.essais
        .filter((e) => e.fichier)
        .map((e) => {
          const v = e.verif ?? {};
          const etat = v.erreur ? "vérif en erreur" : v.verdict === "ok" ? "vérif OK" : "vérif refus";
          const defauts = v.defauts?.length ? `<ul>${v.defauts.map((d) => `<li><b>${esc(d.code)}</b> : ${esc(d.detail)}</li>`).join("")}</ul>` : "";
          return `<figure class="${ref.retenue === e.version ? "retenue" : ""}"><a href="${e.fichier}" target="_blank"><img src="${e.fichier}" alt="${nom} essai ${e.version}"></a><figcaption><b>essai ${e.version}${ref.retenue === e.version ? " · retenu" : ""}</b> · <span class="${v.verdict ?? "erreur"}">${etat}</span>${defauts}<details><summary>Observations</summary><p>${esc(v.observations ?? v.erreur ?? "")}</p></details></figcaption></figure>`;
        })
        .join("");
      return `<section><h2>${ref.renommee ? `${ref.renommee} (ex-${nom})` : nom} <span>${esc(nom === "ref-profil" ? "de profil, pointe du doigt (essais 4+ : entrées ref-34 et ref-34-gauche)" : libelle)}</span></h2><div class="essais">${cases || `<p class="vide">pas d'image</p>`}</div></section>`;
    })
    .join("");
  writeFileSync(
    join(ICI, "planche-references.html"),
    `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Références de la pie</title>
<style>
  :root { --fond: #0f1424; --carte: #182037; --encre: #e9e4d8; --doux: #9aa0b4; --trait: #2a3352; --or: #e8b84a; --ok: #5fc48a; --non: #e07a5f; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--fond); color: var(--encre); font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { margin: 0 0 4px; font-size: 24px; } .intro { color: var(--doux); margin: 0 0 20px; }
  section { background: var(--carte); border: 1px solid var(--trait); border-radius: 10px; padding: 12px; margin-bottom: 14px; }
  h2 { margin: 0 0 10px; font-size: 18px; color: var(--or); } h2 span { color: var(--encre); font-weight: 400; font-size: 15px; }
  .essais { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  figure { margin: 0; border: 2px solid transparent; border-radius: 8px; padding: 4px; } figure.retenue { border-color: var(--or); }
  img { width: 100%; aspect-ratio: 9 / 16; object-fit: cover; border-radius: 6px; display: block; }
  figcaption { font-size: 13px; color: var(--doux); margin-top: 6px; } figcaption b { color: var(--encre); }
  .ok { color: var(--ok); } .refus, .erreur { color: var(--non); }
  ul { margin: 4px 0 0; padding-left: 18px; } details p { margin: 4px 0 0; }
  @media (max-width: 620px) { .essais { grid-template-columns: 1fr 1fr; } }
</style></head>
<body><main>
<h1>Atelier pie — références (V2)</h1>
<p class="intro">Seedream 4.5, références d'entrée : les trois images V2 de l'étape 1. Jusqu'à trois essais par référence ; on s'arrête au premier essai validé par la vérif (plastron blanc nettement visible, aucune aile ni plume, deux mains, bonne pose). L'essai retenu est encadré en or.</p>
${lignes}
</main></body></html>
`,
  );
}

const [commande] = process.argv.slice(2);
const dryRun = process.argv.includes("--dry-run");
if (commande === "design") await design(dryRun);
else if (commande === "planche-design") plancheDesign();
else if (commande === "refs") await refs(dryRun);
else if (commande === "planche-refs") plancheRefs();
else if (commande === "reverif-refs") await reverifRefs();
else if (commande === "ref-profil") await refProfil();
else if (commande === "test") await test(dryRun);
else if (commande === "planche-test") plancheTest();
else if (commande === "rejuger-test") await rejugerTest();

else throw new Error("Usage : atelier.mjs design|refs|ref-profil|test|rejuger-test [--dry-run]");
if (echecs.length) {
  console.error(`ERREUR : ${echecs.length} échec(s) :\n  ${echecs.join("\n  ")}`);
  process.exitCode = 1;
}

/** Rejuge les images du test avec la grille actuelle (sans régénérer) ; l'ancien verdict est gardé dans verifAvant. */
async function rejugerTest() {
  const taches = Object.entries(journal.test ?? {});
  await Promise.all(
    [0, 1, 2, 3].map(async (fil) => {
      for (const [k, e] of taches.filter((_, i) => i % 4 === fil)) {
        const t = SCENES_TEST.find((x) => x.id === k.split("/")[1]);
        if (e.verif && !e.verifAvant) e.verifAvant = e.verif;
        const v = await verifierImage({ fichier: join(ICI, e.fichier), numero: Number(t.id.slice(1)), type: "P", phrase: `(scène de test « ${t.cas} ») ${analyserScene(t.scene).texte}`, scene: t.scene, design: "v2" });
        e.verif = v;
        if (v.erreur) echecs.push(`${k} : vérif ${v.erreur}`);
        ecrireJournal();
        console.log(`  ${k} · ${v.erreur ? "ERREUR" : v.verdict}${v.defauts?.length ? " · " + v.defauts.map((d) => `${d.code}${d.niveau === "mineur" ? " (mineur)" : ""}`).join(", ") : ""}`);
      }
    }),
  );
  plancheTest();
}

/** Revérifie les essais existants avec la consigne actuelle (correction d'une consigne fautive, sans régénérer). */
async function reverifRefs() {
  for (const [nom, ref] of Object.entries(journal.refs ?? {})) {
    delete ref.retenue;
    for (const e of ref.essais.filter((x) => x.fichier)) {
      if (e.verif && !e.verifAvant) e.verifAvant = e.verif;
      try {
        e.verif = await appelVision({ fichier: join(ICI, e.fichier), consigne: consigneRef(nom), schema: SCHEMA_REF });
      } catch (err) {
        e.verif = { erreur: err.message.slice(0, 200) };
      }
      if (e.verif.verdict === "ok" && !ref.retenue) ref.retenue = e.version;
      console.log(`  ${nom} v${e.version} · vérif ${e.verif.erreur ? "ERREUR" : e.verif.verdict}${e.verif.defauts?.length ? " · " + e.verif.defauts.map((d) => `${d.code} (${d.detail})`).join(" ; ") : ""}`);
      ecrireJournal();
    }
  }
  plancheRefs();
}

