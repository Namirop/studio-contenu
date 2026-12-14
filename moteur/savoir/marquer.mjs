#!/usr/bin/env node
// moteur/savoir/marquer.mjs
// Cherche les transcriptions inventées ou illisibles (lib/matiere-douteuse.mjs, claude -p, 0 $) dans les fiches déjà
// écrites et dans les exemples dont le générateur de scripts se sert, et les marque :
//   - la fiche reçoit `matiere_douteuse` (le motif) dans son frontmatter ; son corps ne change pas, l'index la met à part ;
//   - la matière sur le disque (donnees/banc/<compte>/analyse/ ou donnees/brut/tiktok/matieres/) reçoit le même champ :
//     c'est lui que lit le générateur (lib/generateur.mjs, chargerBibliotheque).
// Rien n'est supprimé. Une marque ne s'enlève pas toute seule : un contenu déjà marqué n'est pas rejugé.
//
//   node savoir/marquer.mjs [--dry-run] [--compte kairn]

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { cheminsBanc } from "../lib/chemins.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { motifLangue } from "../lib/langue-parlee.mjs";
import { jugerMatiere } from "../lib/matiere-douteuse.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { DOSSIER_MATIERES, cheminMatiere } from "./depuis-veille.mjs";
import { ecrireAtomique, marquerDouteuse } from "./ecrire.mjs";
import { contenuGrossePasse } from "./importer.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { contenuMatiere, lireMatiere } from "./refaire.mjs";

const court = (id) => id.replace(/^tiktok-/, "");

/** Exemples réussis de la bibliothèque de patterns, une fois chacun, au format d'un frontmatter de fiche. */
function exemplesGenerateur(dataDir) {
  const f = join(dataDir, "bibliotheque", "patterns.json");
  if (!existsSync(f)) return [];
  const tous = JSON.parse(readFileSync(f, "utf8")).flatMap((p) => p.exemples_reussis ?? []);
  return [...new Map(tous.map((e) => [e.id, { id: `tiktok-${e.id}`, createur: e.createur, langue: "fr", format: "video" }])).values()];
}

/** Rend { juges, marquees: [{ id, createur, motif, fiche }] }. */
export async function marquerBase({ compte = "kairn", dryRun = false, log = console.log, appel = null } = {}) {
  const { dataDir } = cheminsBanc(compte);
  const fiches = listerFiches().filter((f) => f.donnees.type === "contenu");
  const parId = new Map(fiches.map((f) => [f.donnees.id, f]));
  const exemples = exemplesGenerateur(dataDir).filter((e) => !parId.has(e.id));
  const analyse = (id) => join(dataDir, "analyse", `${court(id)}.json`);
  const langueParlee = (id) => [cheminMatiere(court(id)), analyse(id)].filter(existsSync).map((f) => JSON.parse(readFileSync(f, "utf8")).langue_parlee).find(Boolean) ?? null;
  const deja = (d) => Boolean(d.matiere_douteuse) || (existsSync(analyse(d.id)) && Boolean(JSON.parse(readFileSync(analyse(d.id), "utf8")).matiere_douteuse));
  const contenus = [...fiches.map((f) => f.donnees), ...exemples].filter((d) => !deja(d))
    .map((d) => ({ ...(existsSync(cheminMatiere(court(d.id))) ? contenuMatiere(d, lireMatiere(d, DOSSIER_MATIERES)) : contenuGrossePasse(d, dataDir)), createur: d.createur, cible: d.cible, langue_parlee: langueParlee(d.id) }));
  log(`${contenus.length} contenu(s) à juger : ${fiches.length} fiches et ${exemples.length} exemples du générateur sans fiche, moins ceux déjà marqués. Coût : 0 $.`);
  // La langue que Whisper a entendue suffit quand elle est étrangère au compte ; les autres sont jugées sur leurs paroles.
  const cpt = lireCompte(compte);
  const regle = { langues: cpt.marque.langues, exemptees: lireVeilleCompte(compte).parole.cibles_autre_langue };
  const parLangue = Object.fromEntries(contenus.map((c) => [c.id, motifLangue(c.langue_parlee, { ...regle, cible: c.cible })]).filter(([, m]) => m));
  const verdicts = { ...(await jugerMatiere(contenus.filter((c) => !parLangue[c.id]), { appel })), ...parLangue };
  const marquees = contenus.filter((c) => verdicts[c.id]).map((c) => ({ id: c.id, createur: c.createur, motif: verdicts[c.id], fiche: parId.get(c.id)?.chemin ?? null }));
  log(`${Object.keys(verdicts).length} transcription(s) jugée(s), ${marquees.length} douteuse(s), dont ${marquees.filter((m) => m.fiche).length} fiche(s).`);
  for (const m of marquees) {
    log(`  ${m.id} (@${m.createur}${m.fiche ? `, ${parId.get(m.id).donnees.cible}` : ", exemple du générateur"}) : ${m.motif}`);
    if (dryRun) continue;
    if (m.fiche) marquerDouteuse(m.fiche, m.motif);
    for (const f of [analyse(m.id), cheminMatiere(court(m.id))].filter(existsSync)) ecrireAtomique(f, JSON.stringify({ ...JSON.parse(readFileSync(f, "utf8")), matiere_douteuse: m.motif }, null, 1));
  }
  if (!dryRun && marquees.some((m) => m.fiche)) ecrireIndex();
  return { juges: Object.keys(verdicts).length, marquees };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const i = args.indexOf("--compte");
  const verrou = dryRun ? null : prendreVerrou();
  try { await marquerBase({ compte: i >= 0 ? args[i + 1] : "kairn", dryRun }); } catch (e) { console.error(e.message); process.exitCode = 1; } finally { verrou?.rendre(); }
}
