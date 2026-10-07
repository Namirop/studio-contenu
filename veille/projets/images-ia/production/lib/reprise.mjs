// Reprise d'un essai antérieur d'une scène comme image retenue : repli de l'escalade (meilleur essai refusé, marche 5),
// nouvelle idée écartée (moins compréhensible que l'idée d'origine) ou choix de Romain (retenir-essai.mjs). Toujours
// un essai de la MÊME scène : une vidéo ne contient jamais deux fois la même image.
//
// L'essai repris devient une nouvelle version de la scène (copie de son fichier) ; l'image courante est archivée dans
// images/refusees/NN-vK.png comme toute version remplacée, sauf une ancienne réutilisation d'une autre scène (simple
// copie, supprimée). La reprise ne consomme pas de quota (journal : reprise, coutUsd 0).

import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const n2 = (n) => String(n).padStart(2, "0");

/** Fichier d'une version d'une scène : l'image courante ou son archive. */
export function fichierVersion(dossier, journal, numero, version) {
  return journal.images[n2(numero)]?.version === version ? join(dossier, "images", `${n2(numero)}.png`) : join(dossier, "images", "refusees", `${n2(numero)}-v${version}.png`);
}

/**
 * Reprend la version `version` de la scène `s` ({ numero, scene }) : fichiers, journal (generation.json) et essais
 * (validation.json) mis à jour en place. `source` : « verif » (automatique) ou « romain » ; `motif` : texte affiché sur la
 * planche. Renvoie la nouvelle version.
 */
export function reprendreEssai({ dossier, journal, validation, s, version, source, motif, modele }) {
  const n = n2(s.numero);
  const courant = join(dossier, "images", `${n}.png`);
  const origine = fichierVersion(dossier, journal, s.numero, version);
  if (!existsSync(origine)) throw new Error(`${n} v${version} : fichier absent (${origine})`);
  const essai = (validation.essais ?? []).find((e) => e.numero === s.numero && e.version === version);
  if (!essai) throw new Error(`${n} v${version} : essai non consigné dans validation.json`);
  const im = journal.images[n];
  const nouvelle = (im?.version ?? 0) + 1;
  const tmp = join(dossier, "images", `${n}.reprise.png`);
  copyFileSync(origine, tmp);
  if (existsSync(courant)) {
    if (im?.reutilisee) rmSync(courant);
    else {
      mkdirSync(join(dossier, "images", "refusees"), { recursive: true });
      renameSync(courant, join(dossier, "images", "refusees", `${n}-v${im.version}.png`));
    }
  }
  renameSync(tmp, courant);
  // Données de l'essai repris : taille et OCR dans le journal (essais réussis de la scène, dans l'ordre des versions)
  const jEssai = journal.essais.filter((e) => e.numero === s.numero && e.ok && !e.reutilisee && e.reprise === undefined)[essaisGeneres(validation, s.numero).indexOf(version)];
  const date = new Date().toISOString();
  const reecrite = essai.scene && essai.scene !== s.scene;
  const marche = source === "romain" ? null : 5;
  journal.images[n] = {
    fichier: `images/${n}.png`, type: essai.type ?? s.type, taille: jEssai?.taille ?? null, coutUsd: 0, ocr: { suspects: jEssai?.texteDetecte ?? [] }, version: nouvelle, date, marche,
    repriseDe: version, retenue: source, motif,
    ...(reecrite ? { scene: essai.scene, cadrage: essai.cadrage ?? null, idee: essai.idee ?? null } : {}),
    ...(essai.verif && !essai.verif.erreur ? { verification: { ...essai.verif, version: nouvelle, date } } : {}),
  };
  journal.essais.push({ numero: s.numero, modele, ok: true, date, reprise: version, coutUsd: 0, note: `essai v${version} repris (${source})`, marche });
  validation.essais.push({ numero: s.numero, version: nouvelle, marche, type: essai.type ?? s.type, scene: essai.scene ?? null, cadrage: essai.cadrage ?? null, idee: essai.idee ?? null, repriseDe: version, prompt: null, date, verif: essai.verif ?? null, verdict: "ok", raison: motif, source });
  return nouvelle;
}

/** Versions générées (hors replis et reprises) d'une scène, dans l'ordre. Pur. */
export const essaisGeneres = (validation, numero) =>
  (validation.essais ?? []).filter((e) => e.numero === numero && e.marche !== 5 && e.repriseDe === undefined && !e.reutilisee).map((e) => e.version).sort((a, b) => a - b);
