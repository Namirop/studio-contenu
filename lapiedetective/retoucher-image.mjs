// Retouche d'une image existante par Seedream (édition guidée par une consigne), sans régénérer la scène : l'image
// source est la seule référence, la consigne dit ce qui change et que tout le reste reste identique. Sert par exemple à
// retirer une bande de ciel d'une version qui plaisait par ailleurs.
//
//   node retoucher-image.mjs --video <dossier> --image 01 --source images/refusees/01-v2.png --consigne "<texte>" [--modele seedream-4.5]
//
// Écrit images/retouches/<NN>-r<k>.png (l'image courante n'est pas touchée : on choisit ensuite à l'œil) et ajoute
// l'essai à generation.json (champ `retouche`), pour que le décompte local du quota gratuit reste juste.
// Le modèle par défaut est celui de la vidéo (règle : un seul modèle par vidéo).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { MODELES, chargerCle, ecrirePng, genererImage, quota } from "./lib/generation.mjs";

const { values: o } = parseArgs({
  options: { video: { type: "string" }, image: { type: "string" }, source: { type: "string" }, consigne: { type: "string" }, modele: { type: "string" } },
});
if (!o.video || !o.image || !o.source || !o.consigne) {
  console.error('Usage : node retoucher-image.mjs --video <dossier> --image 01 --source <png> --consigne "<texte>" [--modele …]');
  process.exit(1);
}

const dossier = resolve(o.video);
const fichierJournal = join(dossier, "generation.json");
const journal = JSON.parse(readFileSync(fichierJournal, "utf8"));
const nomModele = o.modele ?? journal.modele;
if (nomModele !== journal.modele) throw new Error(`Un seul modèle par vidéo : la vidéo utilise ${journal.modele}, pas ${nomModele}.`);
const modele = MODELES[nomModele];
const source = resolve(dossier, o.source);
if (!existsSync(source)) throw new Error(`Source introuvable : ${source}`);

const q = quota(nomModele);
if (q) {
  console.log(`Quota gratuit ${nomModele} : ${q.restants} / ${modele.quotaGratuit} restants (décompte local)`);
  if (q.restants < 1) throw new Error("Quota gratuit épuisé (décompte local).");
}

const numero = Number(o.image);
const nn = String(numero).padStart(2, "0");
const sortieDir = join(dossier, "images", "retouches");
mkdirSync(sortieDir, { recursive: true });
const k = journal.essais.filter((e) => e.numero === numero && e.retouche).length + 1;
const sortie = join(sortieDir, `${nn}-r${k}.png`);

const debut = Date.now();
const r = await genererImage({ modele, cle: chargerCle(modele), prompt: o.consigne, refs: [source] });
const essai = {
  numero,
  modele: nomModele,
  ok: r.ok,
  duree: Math.round((Date.now() - debut) / 100) / 10,
  date: new Date().toISOString(),
  refs: [o.source],
  promptSha: createHash("sha256").update(o.consigne).digest("hex").slice(0, 10),
  retouche: { source: o.source, consigne: o.consigne, fichier: r.ok ? `images/retouches/${nn}-r${k}.png` : null },
  coutUsd: r.cout ?? 0,
  usage: r.usage ?? null,
  ...(r.ok ? {} : { erreur: r.erreur }),
};
if (r.ok) essai.taille = ecrirePng(r.image, sortie);
journal.essais.push(essai);
writeFileSync(fichierJournal, JSON.stringify(journal, null, 2) + "\n");
console.log(r.ok ? `Retouche : ${sortie} (${essai.taille}, ${essai.duree} s)` : `Échec : ${r.erreur}`);
if (!r.ok) process.exitCode = 1;
