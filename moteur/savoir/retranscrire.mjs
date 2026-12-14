#!/usr/bin/env node
// moteur/savoir/retranscrire.mjs
// Rend des horodatages fins aux fiches dont la transcription est en blocs d'environ trente secondes : l'accroche, la
// relance et la bascule y tombent toutes à 0 s. Les mots horodatés et les vidéos d'origine n'ont pas été gardés : il faut
// retrouver le fichier (Apify) et le retranscrire (Whisper), qui rend maintenant des segments d'une phrase
// (lib/segments.mjs). PAYANT : sans --lancer, la commande chiffre et n'appelle rien.
//
//   node savoir/retranscrire.mjs [--ids <id,id>]                                chiffre
//   node savoir/retranscrire.mjs [--ids <id,id>] --lancer [--plafond 0.60]      paie, par lots de dix, sous le plafond
//
// Seule la matière sur le disque change (donnees/banc/<compte>/analyse/ ou donnees/brut/tiktok/matieres/) ; l'ancienne
// transcription y reste sous `transcription_avant`. Une transcription vide, encore grossière ou nettement plus courte que
// l'ancienne est refusée. Relancer reprend là où la commande s'est arrêtée. Les fiches se réécrivent ensuite par
// savoir/refaire.mjs (0 $) : la commande à lancer est affichée à la fin. Sont laissées : les fiches « matiere_douteuse »
// et les lignes des séries, qui n'ont pas de déroulé.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { RACINE_STUDIO, cheminsBanc } from "../lib/chemins.mjs";
import { noterDepense } from "../lib/depenses.mjs";
import { estGrossiere } from "../lib/segments.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { cheminMatiere } from "./depuis-veille.mjs";
import { ecrireAtomique } from "./ecrire.mjs";
import { listerFiches } from "./index.mjs";

const PLAFOND_USD = 0.6;
const LOT = 10;
/** Part des lettres de l'ancienne transcription sous laquelle la nouvelle est jugée trouée. */
const LONGUEUR_MIN = 0.7;

const court = (id) => id.replace(/^tiktok-/, "");
const lire = (f) => JSON.parse(readFileSync(f, "utf8"));
const lettres = (segments) => segments.reduce((n, s) => n + (s.text.match(/\p{L}/gu) ?? []).length, 0);

/** Fiches détaillées à refaire : [{ id, d, fichier, matiere, duree }]. `fichierDe` : id → fichier de matière ou null. */
export function aRetranscrire(fiches, fichierDe, ids = null) {
  return fiches.map((f) => f.donnees)
    .filter((d) => d.type === "contenu" && d.format === "video" && !d.matiere_douteuse && (!ids || ids.includes(court(d.id))))
    .map((d) => ({ id: court(d.id), d, fichier: fichierDe(court(d.id)) }))
    .filter((x) => x.fichier)
    .map((x) => ({ ...x, matiere: lire(x.fichier), duree: x.d.duree_s ?? 60 }))
    .filter((x) => estGrossiere(x.matiere.transcription));
}

/** Coût de `n` vidéos de `secondes` au total : au mieux (apidojo, Whisper par OpenRouter), au pire (secours pour tout). Pur. */
export function chiffrer(n, secondes, couts) {
  const t = couts.apifyTiktok;
  const heures = secondes / 3600;
  const runs = Math.ceil(n / LOT);
  const mini = n * t.apidojo.parVideo + heures * couts.openrouterSttUsdParHeure;
  return { mini, maxi: n * (t.apidojo.parVideo + t.clockworks.parVideo + t.telechargement) + runs * t.clockworks.parRun + heures * couts.groqUsdParHeure };
}

/** Matière avec sa nouvelle transcription, ou le motif de refus. Pur. */
export function remplacer(matiere, transcription, langue = null) {
  if (!transcription?.length) return { refus: "pas de transcription rendue (vidéo introuvable ou muette)" };
  if (estGrossiere(transcription)) return { refus: "segments toujours en blocs de trente secondes" };
  if (lettres(transcription) < lettres(matiere.transcription) * LONGUEUR_MIN) return { refus: "nettement plus courte que l'ancienne" };
  return { matiere: { ...matiere, transcription, transcription_avant: matiere.transcription, ...(langue ? { langue_parlee: langue } : {}), ...(matiere.texte_complet !== undefined ? { texte_complet: transcription.map((s) => s.text).join(" ") } : {}) } };
}

export async function retranscrire({ compte = "kairn", ids = null, lancer = false, plafond = PLAFOND_USD, log = console.log } = {}) {
  const { dataDir } = cheminsBanc(compte);
  const fichierDe = (id) => [cheminMatiere(id), join(dataDir, "analyse", `${id}.json`)].find(existsSync) ?? null;
  const aFaire = aRetranscrire(listerFiches(), fichierDe, ids);
  const secondes = aFaire.reduce((n, x) => n + x.duree, 0);
  const couts = lire(join(RACINE_STUDIO, "moteur", "config.json")).couts;
  const c = chiffrer(aFaire.length, secondes, couts);
  const parCible = [...Map.groupBy(aFaire, (x) => x.d.cible)].map(([k, l]) => `${k} ${l.length}`).join(", ");
  log(`${aFaire.length} fiche(s) à segments grossiers, ${(secondes / 60).toFixed(1)} minutes de vidéo${parCible ? ` (${parCible})` : ""}.`);
  log(`Retranscription : ${c.mini.toFixed(3)} $ au mieux, ${c.maxi.toFixed(3)} $ au pire ; plafond ${plafond.toFixed(2)} $. Réécriture ensuite : 0 $ (claude -p), environ ${Math.ceil((aFaire.length * 25) / 60)} minutes.`);
  if (!lancer) { log("dry-run : rien n'a été payé ni écrit (--lancer pour payer)."); return { aFaire, ...c, faites: [], refus: [], cout: 0 }; }

  const { regarderVideos } = await import("../sources/gagnants-trouves.mjs");
  const { gestionnaire } = await import("../sources/nos-posts.mjs");
  const g = await gestionnaire(compte);
  const faites = [];
  const refus = [];
  let cout = 0;
  for (let i = 0; i < aFaire.length; i += LOT) {
    const lot = aFaire.slice(i, i + LOT);
    const auPire = chiffrer(lot.length, lot.reduce((n, x) => n + x.duree, 0), couts).maxi;
    if (cout + auPire > plafond) { log(`Plafond : ${aFaire.length - i} fiche(s) laissée(s) ; relancer la commande les reprend.`); break; }
    const r = await regarderVideos({ compte, plafond: plafond - cout, gestionnaire: g, gagnants: lot.map((x) => ({ id: x.id, contenu: { lien: x.d.url, metriques: { duree: x.duree } } })) });
    cout += r.cout;
    noterDepense({ le: new Date().toISOString(), poste: "refaire", quoi: "transcription", detail: `${lot.length} fiches`, cout: r.cout });
    for (const x of lot) {
      const n = remplacer(x.matiere, r.parId[x.id]?.transcription, r.parId[x.id]?.langue_parlee);
      if (n.refus) { refus.push({ id: x.id, motif: n.refus }); continue; }
      ecrireAtomique(x.fichier, JSON.stringify(n.matiere, null, 1));
      faites.push(x.id);
    }
    log(`  lot ${i / LOT + 1} : ${faites.length} faite(s), ${refus.length} refusée(s), ${cout.toFixed(4)} $ dépensés`);
  }
  for (const x of refus) log(`  ${x.id} : inchangée, ${x.motif}`);
  if (faites.length) log(`Puis : npm run savoir:refaire -- --ids ${faites.join(",")}`);
  return { aFaire, ...c, faites, refus, cout };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const option = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : null; };
  const lancer = args.includes("--lancer");
  const verrou = lancer ? prendreVerrou() : null;
  try { await retranscrire({ compte: option("--compte") ?? "kairn", ids: option("--ids")?.split(",").map(court) ?? null, lancer, plafond: Number(option("--plafond") ?? PLAFOND_USD) }); } catch (e) { console.error(e.message); process.exitCode = 1; } finally { verrou?.rendre(); }
}
