// Contrôle OCR des images générées (texte parasite). Repris de tests-modeles/planche.mjs : tesseract.js eng+fra,
// mots d'au moins 3 caractères alphanumériques consécutifs, lus avec une confiance ≥ 75 (en dessous, Tesseract
// « lit » des motifs sur les dessins : vérifié à l'œil lors du test des modèles). Tesseract et ses données de
// langue : tesseract.js est une dépendance de lapiedetective/, les données de langue restent dans tests-modeles/.

import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const TESTS = join(dirname(fileURLToPath(import.meta.url)), "..", "tests-modeles");
export const CONFIANCE_MIN = 75;
const ALNUM3 = /[\p{L}\p{N}]{3,}/u;

/** Mots suspects : ≥ 3 caractères alphanumériques consécutifs, lus avec une confiance ≥ seuil. Pur. */
export const texteSuspect = (mots, seuil = CONFIANCE_MIN) => [...new Set(mots.filter((m) => m.confidence >= seuil && ALNUM3.test(m.text)).map((m) => m.text))];

// Promesse partagée : des images traitées en parallèle (mode auto) n'ouvrent qu'un seul worker
let travailleur = null;
function worker() {
  if (!travailleur) {
    const { createWorker } = createRequire(import.meta.url)("tesseract.js");
    travailleur = createWorker("eng+fra", 1, { cachePath: TESTS, logger: () => {} });
  }
  return travailleur;
}

/** OCR d'une image : mots suspects (alerte) et lectures floues (pour info). */
export async function analyserTexte(fichier) {
  const w = await worker();
  const { data } = await w.recognize(fichier, {}, { blocks: true });
  const mots = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).map((m) => ({ text: m.text, confidence: Math.round(m.confidence) }));
  return { suspects: texteSuspect(mots), flous: mots.filter((m) => ALNUM3.test(m.text) && m.confidence < CONFIANCE_MIN).length };
}

export async function fermerOcr() {
  await (await travailleur)?.terminate();
  travailleur = null;
}
