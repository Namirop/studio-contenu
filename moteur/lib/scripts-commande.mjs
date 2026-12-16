// moteur/lib/scripts-commande.mjs
// Sous-commande `node veille.mjs scripts` : écrire un lot, lister les sujets libres, retenir un script, le marquer publié.
// Le document à lire (`<lot>-a-lire.md`) et le script retenu sont rendus ici, depuis le registre, sans appel à un modèle.

import { existsSync, readFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

import { lireSujet } from "../carrousels/plan.mjs";
import { ecrireAtomique } from "../savoir/ecrire.mjs";
import { listerFiches } from "../savoir/index.mjs";
import { RACINE_STUDIO, cheminsCompte } from "./chemins.mjs";
import { lireCompte } from "./compte.mjs";
import { ETAPES, ecrireLot, lireLot, refuserPayant, sujetsLibres } from "./generateur.mjs";
import { candidates, lireBase } from "./scripts-matiere.mjs";
import { STATUTS, ecrireScripts, fichesUtilisees, lireScripts, poserScript, scriptNumero } from "./scripts-registre.mjs";

const USAGE = `node veille.mjs scripts --lot <fichier.yaml> [--numeros 2,3] [--refaire ${ETAPES.join("|")}] [--dry-run]
node veille.mjs scripts sujets                             sujets validés, et les points déjà pris
node veille.mjs scripts lire --lot <fichier.yaml>          refait le document à lire
node veille.mjs scripts retenir <n> --accroche b --version A
node veille.mjs scripts marquer <n> <${STATUTS.slice(2).join("|")}> [url]`;

const relatif = (f) => relative(RACINE_STUDIO, f).replace(/\\/g, "/");

// --- Rendu (pur) --------------------------------------------------------------------------------

/** Script retenu, au format que lit le montage : « ## Exemple », puis une ligne numérotée par plan. */
export function rendreScript(s, { accroche, version }) {
  const a = s.accroches.find((x) => x.cle === accroche);
  const v = s.versions[version];
  if (!a || !v) throw new Error(`script ${s.numero} : accroche ${s.accroches.map((x) => x.cle).join(", ")} et version ${Object.keys(s.versions).join(", ")} seulement`);
  return [
    `# Vidéo ${s.numero} — ${s.idee}`, "",
    `- **Origine** : sujet ${s.sujet}, cible ${s.cible}, accroche ${accroche}, version ${version} (\`comptes/<compte>/plans/scripts.jsonl\`, script ${s.numero}).`,
    `- **Durée visée** : ~${Math.round((v.duree_s[0] + v.duree_s[1]) / 2)} s.`, ...(s.a_l_ecran ? [`- **À l'écran** : ${s.a_l_ecran}`] : []), "",
    "## Exemple", "", s.exemple, "",
    "## Script final (une ligne = un plan)", "",
    ...[a.texte, ...v.lignes].map((l, i) => `${i + 1}. ${l}`), "",
  ].join("\n");
}

const LIGNE_A_REMPLIR = "______";

const VEILLE_MAX = 3;

/** Ce qui vient de la veille, en une ligne : les fiches les plus utilisées. `createurs` : Map id → { createur, url }. */
function veilleDuScript(s, createurs) {
  const releves = new Set(s.matiere.choisies.filter((f) => f.reaction).map((f) => f.id));
  const morceaux = fichesUtilisees(s).sort((a, b) => b.ou.length - a.ou.length).slice(0, VEILLE_MAX).map(({ id, pour }) => {
    const c = createurs.get(id);
    const texte = pour.trim().replace(/\.$/, "");
    return `${texte[0].toLowerCase()}${texte.slice(1)} (${releves.has(id) ? "relevé par les spectateurs de " : ""}[@${c.createur ?? "plusieurs créateurs"}](${c.url}))`;
  });
  return `**Ce qui vient de la veille** : ${morceaux.join(" ; ") || "rien, le script tient sur le sujet et ses études"}.`;
}

/** Romain a-t-il déjà écrit dans ce document ? Une réponse ne finit plus par le blanc à remplir. Pur. */
export const estAnnote = (md) => md.split("### Tes réponses").slice(1).some((bloc) => bloc.split("\n").some((l) => /^- .* : /.test(l) && !l.trimEnd().endsWith(LIGNE_A_REMPLIR)));

/** Document que Romain lit et annote. `titres` : Map sujet → couverture du carrousel déjà validé. */
export function rendreLecture(scripts, { titres, createurs, marque }) {
  const L = [
    "---", "role: Scripts à relire et à noter par Romain ; généré par moteur/lib/scripts-commande.mjs, les notes s'écrivent dedans.", "---", "",
    `# ${scripts.length} scripts à lire`, "",
    "Pour chaque vidéo : choisis **une accroche**, puis **une version**. Les versions A et B disent la même chose, écrites par deux auteurs différents, dans un ordre tiré au hasard à chaque fois.", "",
    "Lis-les à voix haute. L'accroche est la ligne 1 ; la version commence à la ligne 2 et marche après chacune des trois.", "",
    "« Exemple » : la phrase qu'on verra collée dans l'app, puis transformée en questions, du début à la fin de la vidéo.", "",
  ];
  for (const s of scripts) {
    L.push("---", "", `## Vidéo ${s.numero} — pour les ${s.cible}`, "", s.idee, "", `Sujet déjà validé : « ${titres.get(s.sujet)} »`, "", "### Les accroches", "");
    for (const a of s.accroches) L.push(`- **${a.cle}.** ${a.texte}${a.gardee ? " *(gardée)*" : ""}`);
    for (const [nom, v] of Object.entries(s.versions)) {
      L.push("", `### Version ${nom}`, "", `*Environ ${Math.round((v.duree_s[0] + v.duree_s[1]) / 2)} secondes.*`, "", ...v.lignes.map((l, i) => `${i + 2}. ${l}`));
      if (v.statut !== "ok") L.push("", `> À vérifier : ${v.alertes.join(" ; ")}`);
    }
    L.push("", "### L'exemple", "", s.exemple, "", ...(s.a_l_ecran ? [`À l'écran : ${s.a_l_ecran}`, ""] : []), veilleDuScript(s, createurs), "", "### Tes réponses", "",
      `- Accroche choisie (${s.accroches.map((a) => a.cle).join(", ")}) : ${LIGNE_A_REMPLIR}`,
      `- Version que je pourrais dire telle quelle (A, B, les deux, aucune) : ${LIGNE_A_REMPLIR}`,
      `- Version qui sent le texte généré (A, B, les deux, aucune) : ${LIGNE_A_REMPLIR}`,
      `- L'exemple me va (oui, ou le mien) : ${LIGNE_A_REMPLIR}`,
      `- À changer : ${LIGNE_A_REMPLIR}`, "");
  }
  return `${L.join("\n").replaceAll("collée dans l'app", `collée dans ${marque}`)}\n`;
}

// --- Commandes ----------------------------------------------------------------------------------

function ecrireLecture({ compte, nomLot }) {
  const scripts = lireScripts(compte).filter((s) => s.lot === nomLot && s.versions && s.statut !== "de_cote").sort((a, b) => a.numero - b.numero);
  if (!scripts.length) throw new Error(`aucun script écrit pour le lot ${nomLot}`);
  const titres = new Map(scripts.map((s) => [s.sujet, lireSujet(s.sujet, { compte }).couvertures[s.langue].texte]));
  const createurs = new Map(listerFiches().map(({ donnees: d }) => [d.id, { createur: d.createur, url: d.url ?? d.contenus[0].url }]));
  const marque = lireCompte(compte).marque.nom;
  const prevu = join(cheminsCompte(compte).plans, `${nomLot}-a-lire.md`);
  // Des notes ne s'écrasent jamais : la nouvelle version va à côté.
  const fichier = existsSync(prevu) && estAnnote(readFileSync(prevu, "utf8")) ? prevu.replace(/\.md$/, "-nouveau.md") : prevu;
  ecrireAtomique(fichier, rendreLecture(scripts, { titres, createurs, marque: marque[0].toUpperCase() + marque.slice(1) }));
  return fichier;
}

function retenir(numero, { compte, accroche, version }) {
  const scripts = lireScripts(compte);
  const s = scriptNumero(scripts, numero);
  const md = rendreScript(s, { accroche, version });
  const fichier = join(cheminsCompte(compte).scriptsRetenus, `${s.numero}.md`);
  ecrireAtomique(fichier, md);
  ecrireScripts(poserScript(scripts, { ...s, statut: "a_tourner", choix: { le: new Date().toISOString().slice(0, 10), accroche, version } }), compte);
  console.log(`Script ${s.numero} retenu (accroche ${accroche}, version ${version}) : ${relatif(fichier)}. À copier dans kairn/videos/${s.numero}/script.md pour le montage.`);
}

function marquer(numero, statut, url, compte) {
  if (!STATUTS.includes(statut)) throw new Error(`statut inconnu : ${statut} (${STATUTS.join(", ")})`);
  const scripts = lireScripts(compte);
  const s = scriptNumero(scripts, numero);
  ecrireScripts(poserScript(scripts, { ...s, statut, ...(url ? { url, publie_le: new Date().toISOString().slice(0, 10) } : {}) }), compte);
  console.log(`Script ${s.numero} → ${statut}${url ? ` (${url})` : ""}.`);
}

/** Ce que ferait le lot, sans appel ni écriture. */
function annoncer(lot, compte) {
  refuserPayant();
  const reglages = lireCompte(compte).scripts;
  const fiches = lireBase();
  for (const s of lot) {
    const cands = candidates({ fiches, cible: s.cible, emprunteuses: reglages.emprunteuses });
    console.log(`  ${s.numero} · ${s.cible} · ${s.sujet} (points ${s.points.join(", ")}) · ${cands.length} fiches à regarder, dont ${cands.filter((c) => c.propre).length} de sa cible\n      ${s.idee}`);
  }
  console.log(`Dry-run : ${lot.length} scripts, tout par claude -p, 0 $. Aucun appel, aucun fichier écrit.`);
}

export async function commandeScripts(args) {
  const { values: v, positionals: [action, ...reste] } = parseArgs({ args, allowPositionals: true, options: { lot: { type: "string" }, numeros: { type: "string" }, refaire: { type: "string" }, accroche: { type: "string" }, version: { type: "string" }, "dry-run": { type: "boolean", default: false }, compte: { type: "string", default: "kairn" } } });
  const { compte } = v;
  if (action === "sujets") {
    for (const s of sujetsLibres({ compte })) console.log(`${s.id} · ${s.cible} · ${s.couverture}\n${s.points.map((p) => `   ${p.numero}${p.script ? ` [script ${p.script}]` : ""} ${p.texte}`).join("\n")}`);
    return;
  }
  if (action === "retenir") { retenir(reste[0], { compte, accroche: v.accroche, version: v.version }); return; }
  if (action === "marquer") { marquer(reste[0], reste[1], reste[2], compte); return; }
  if (!v.lot || (action && action !== "lire")) throw new Error(USAGE);
  const chemin = [resolve(v.lot), join(cheminsCompte(compte).plans, v.lot)].find(existsSync);
  if (!chemin) throw new Error(`lot introuvable : ${v.lot}`);
  const nomLot = basename(chemin).replace(/\.yaml$/, "");
  if (action === "lire") { console.log(`À lire : ${relatif(ecrireLecture({ compte, nomLot }))}`); return; }
  const lot = lireLot(chemin, { compte });
  if (v["dry-run"]) { annoncer(lot, compte); return; }
  await ecrireLot({ lot, nomLot, compte, numeros: v.numeros?.split(",").map(Number) ?? null, refaire: v.refaire ?? null });
  console.log(`À lire : ${relatif(ecrireLecture({ compte, nomLot }))}`);
}
