// Choix de Romain sur la planche : retenir un essai antérieur d'une scène (souvent refusé par la vérif) à la place de
// l'image courante, sans régénérer.
//
//   node projets/images-ia/production/retenir-essai.mjs --video <dossier> --essais 03:2,17:1,21:1
//        [--raison "refus vérif trop sévère"] [--decision trop_severe|juste|defaut_rate] [--valider-reste]
//
// Chaque essai repris devient une nouvelle version de la scène (lib/reprise.mjs : l'image courante est archivée dans
// images/refusees/) ; validation.json : l'image passe à « retenue par Romain » (statut ok, raison, décision de la vérif)
// et l'essai d'origine est marqué retenueParRomain. --valider-reste : les autres images courantes passent en ok.
// La planche est reconstruite.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ecrirePlanche, DECISIONS_VERIF } from "./lib/page-validation.mjs";
import { reprendreEssai } from "./lib/reprise.mjs";
import { lireScenes } from "./lib/scenes.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i < 0 ? undefined : argv[i + 1];
};
const video = arg("video");
if (!video || !arg("essais")) throw new Error('Usage : --video <dossier> --essais 03:2,17:1 [--raison "…"] [--decision trop_severe] [--valider-reste]');
const raison = arg("raison") ?? "refus vérif trop sévère";
const decision = arg("decision") ?? "trop_severe";
if (!DECISIONS_VERIF[decision]) throw new Error(`--decision ${decision} : ${Object.keys(DECISIONS_VERIF).join(", ")}`);
const choix = arg("essais").split(",").map((x) => x.split(":").map(Number));

const dossier = join(ICI, video);
const scenes = lireScenes(readFileSync(join(dossier, "script.md"), "utf8"));
const journal = JSON.parse(readFileSync(join(dossier, "generation.json"), "utf8"));
const fValidation = join(dossier, "validation.json");
const validation = existsSync(fValidation) ? JSON.parse(readFileSync(fValidation, "utf8")) : { video, modele: journal.modele, images: [], historique: [], essais: [] };
validation.images ??= [];
const n2 = (n) => String(n).padStart(2, "0");

/** Verdict de Romain sur la version courante d'une scène (l'ancien verdict d'une autre version part dans l'historique). */
function juger(s, champs) {
  const im = journal.images[n2(s.numero)];
  const i = validation.images.findIndex((v) => v.numero === s.numero);
  const ancien = i >= 0 ? validation.images[i] : null;
  if (ancien?.statut && ancien.version !== im.version) (validation.historique ??= []).push(ancien);
  const entree = { numero: s.numero, type: im.type ?? s.type, version: im.version, statut: "ok", raison: "", decisionVerif: null, noteVerif: "", ocr: im.ocr?.suspects ?? [], ...(ancien?.version === im.version ? ancien : {}), ...champs };
  if (i >= 0) validation.images[i] = entree;
  else validation.images.push(entree);
}

for (const [numero, version] of choix) {
  const s = scenes.find((x) => x.numero === numero);
  if (!s) throw new Error(`scène ${numero} inconnue`);
  const v = reprendreEssai({ dossier, journal, validation, s, version, source: "romain", motif: raison, modele: journal.modele });
  const origine = validation.essais.find((e) => e.numero === numero && e.version === version);
  Object.assign(origine, { retenueParRomain: true, decisionVerif: decision });
  juger(s, { statut: "ok", raison, retenue: "retenue par Romain", repriseDe: version, decisionVerif: decision, noteVerif: raison });
  console.log(`${n2(numero)} : essai v${version} retenu par Romain → v${v} (${raison})`);
}
if (argv.includes("--valider-reste")) {
  const repris = new Set(choix.map(([n]) => n));
  for (const s of scenes.filter((x) => !repris.has(x.numero) && journal.images[n2(x.numero)])) juger(s, { statut: "ok" });
  console.log(`${scenes.length - repris.size} autres images validées telles quelles`);
}
writeFileSync(join(dossier, "generation.json"), JSON.stringify(journal, null, 2) + "\n");
writeFileSync(fValidation, JSON.stringify(validation, null, 2) + "\n");
ecrirePlanche(dossier, scenes, journal);
console.log(`→ ${join(dossier, "planche.html")}`);
