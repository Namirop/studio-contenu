// moteur/lib/verrou.mjs
// Un seul passage de la commande quotidienne à la fois : un second, lancé à la main pendant la tâche planifiée, paierait
// les mêmes sondes. Le verrou porte le numéro du processus ; celui d'un processus mort est repris, et signalé, car il
// veut dire que le passage précédent ne s'est pas terminé.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { RACINE_STUDIO } from "./chemins.mjs";

export const FICHIER_VERROU = join(RACINE_STUDIO, "donnees", "journaux", "quotidien.verrou");

const vivant = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };

/** Prend le verrou. Lève si un autre passage tourne. Rend { interrompu, rendre } : `interrompu` = début d'un passage jamais terminé. */
export function prendreVerrou(fichier = FICHIER_VERROU, estVivant = vivant) {
  let interrompu = null;
  if (existsSync(fichier)) {
    const v = JSON.parse(readFileSync(fichier, "utf8"));
    if (estVivant(v.pid)) throw new Error(`un passage tourne déjà depuis ${v.le} (processus ${v.pid})`);
    interrompu = v.le;
    rmSync(fichier, { force: true });
  }
  mkdirSync(dirname(fichier), { recursive: true });
  // « wx » : si deux passages démarrent ensemble, un seul crée le fichier.
  writeFileSync(fichier, JSON.stringify({ pid: process.pid, le: new Date().toISOString() }), { flag: "wx" });
  return { interrompu, rendre: () => rmSync(fichier, { force: true }) };
}
