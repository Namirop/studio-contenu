// moteur/lib/alerte.mjs
// Alerte visible de la tâche planifiée. Elle tourne sans session ouverte, donc sans notification Windows possible :
// l'alerte est un fichier texte posé sur le Bureau, remplacé à chaque passage et retiré quand tout va bien.

import { existsSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const bureau = () => [process.env.OneDrive && join(process.env.OneDrive, "Desktop"), join(homedir(), "Desktop")].filter(Boolean).find(existsSync) ?? homedir();
export const fichierAlerte = () => join(bureau(), "ALERTE studio-quotidien.txt");

/** Ce qui mérite une alerte : crédit total sous le seuil ou illisible, postes en échec. Pur. */
export function motifsAlerte({ credit, seuil, erreurs }) {
  return [
    ...(credit == null ? ["Crédit Apify illisible : vérifier les clés du .env."] : credit < seuil ? [`Crédit Apify restant : ${credit.toFixed(2)} $, sous le seuil de ${seuil} $.`] : []),
    ...erreurs.map((e) => `Échec : ${e}`),
  ];
}

/** Pose, remplace ou retire le fichier d'alerte. Rend vrai s'il y a une alerte. */
export function poserAlerte(motifs, { le, journal, fichier = fichierAlerte() }) {
  if (!motifs.length) { rmSync(fichier, { force: true }); return false; }
  writeFileSync(fichier, `﻿Veille studio-quotidien, passage du ${le.slice(0, 10)}\r\n\r\n${motifs.map((m) => `- ${m}`).join("\r\n")}\r\n\r\nJournaux : ${journal}\r\nCe fichier disparaît au prochain passage sans problème.\r\n`);
  return true;
}
