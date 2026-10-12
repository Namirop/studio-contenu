// Vérification automatique des images d'une vidéo de la pie par Claude (headless, abonnement) : voir
// lib/verification.mjs pour la grille et l'appel.
//
//   node verifier-images.mjs --video <dossier> [--seulement 03,12] [--parallele 4] [--modele opus]
//        → verdict de chaque image courante, rangé dans generation.json (images[n].verification), planche reconstruite
//   node verifier-images.mjs --calibrer video-02-retractation,video-03-garantie [--parallele 4] [--design v1]
//        → toutes les versions (y compris les refusées archivées) comparées aux verdicts de Romain (validation.json) ;
//          rapport dans calibration/verif-<horodatage>.md (+ .json brut). --design v1 : images de l'ancienne pie (vidéos 1
//          à 4), jugées avec la grille v2 sans les critères propres au nouveau design. Une vidéo sans verdict de Romain
//          est vérifiée (images courantes) et listée à part, hors du tableau d'accord.
//   node verifier-images.mjs --rejouer <video> [--attendus calibration/attendus-<video>.json]
//        → test de non-régression : la vérif actuelle rejouée (sans régénérer, sans rien écrire dans la vidéo) sur tous
//          les essais générés (images courantes et refusées archivées), ancien verdict / nouveau verdict / attendu
//          ({ "ok": ["03-v1", …], "refus": […] }) ; rapport dans calibration/rejeu-<video>-<horodatage>.md (+ .json).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lireBlocs, lireScenes, prompt } from "./lib/scenes.mjs";
import { NB_IMAGES_TITRE, hookV2Actif } from "./lib/hook.mjs";
import { DEFAUTS, MODELE_VERIF, bloquants, codesDepuisRaison, enParallele, verifierImage } from "./lib/verification.mjs";
import { fichierVersion } from "./lib/reprise.mjs";
import { ecrirePlanche } from "./lib/page-validation.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i < 0 ? undefined : argv[i + 1];
};
const parallele = Number(arg("parallele") ?? 4);
const modele = arg("modele") ?? MODELE_VERIF;
const design = arg("design") ?? "v2";
const n2 = (n) => String(n).padStart(2, "0");

/** Scènes, blocs et journal d'une vidéo (mêmes règles que generer-images.mjs). */
function chargerVideo(video) {
  const dossier = join(ICI, video);
  const md = readFileSync(join(dossier, "script.md"), "utf8");
  const blocs = /^## Blocs communs/m.test(md) && /\*\*P = /.test(md) ? lireBlocs(md) : lireBlocs(readFileSync(join(ICI, "blocs-communs.md"), "utf8"));
  const journal = JSON.parse(readFileSync(join(dossier, "generation.json"), "utf8"));
  const hookActif = hookV2Actif({ cfg: JSON.parse(readFileSync(join(ICI, "config-pie.json"), "utf8")), dossier: video, md });
  return { dossier, scenes: lireScenes(md), blocs, journal, hookActif };
}

if (arg("rejouer")) await rejouer(arg("rejouer"));
else if (arg("calibrer")) await calibrer(arg("calibrer").split(","));
else if (arg("video")) await verifierVideo(arg("video"));
else throw new Error("Usage : --video <dossier> [--seulement 03,12] | --calibrer <video>,<video>");

async function verifierVideo(video) {
  const { dossier, scenes, journal, hookActif } = chargerVideo(video);
  const seulement = arg("seulement") ? new Set(arg("seulement").split(",").map(Number)) : null;
  const erreurs = [];
  const cibles = scenes.filter((s) => journal.images[n2(s.numero)] && (!seulement || seulement.has(s.numero)));
  console.log(`${video} : vérification de ${cibles.length} images (${modele}, ${parallele} en parallèle)`);
  await enParallele(cibles, parallele, async (s) => {
    const im = journal.images[n2(s.numero)];
    const v = await verifierImage({ fichier: join(dossier, im.fichier), numero: s.numero, type: im.type ?? s.type, phrase: s.phrase, scene: im.scene ?? s.scene, strict: s.numero <= 3 || s.numero === scenes.length, titreFixe: hookActif && s.numero <= NB_IMAGES_TITRE, modele });
    im.verification = { ...v, version: im.version, date: new Date().toISOString() };
    if (v.erreur) erreurs.push(s.numero);
    console.log(`  ${n2(s.numero)} ${v.erreur ? `ERREUR ${v.erreur}` : `${v.verdict.toUpperCase()}${v.defauts.length ? " · " + v.defauts.map((d) => `${d.code}${d.niveau === "mineur" ? " (mineur)" : ""}`).join(", ") : ""}`}`);
    writeFileSync(join(dossier, "generation.json"), JSON.stringify(journal, null, 2) + "\n");
  });
  ecrirePlanche(dossier, scenes, journal);
  console.log(`→ ${join(dossier, "planche.html")}`);
  if (erreurs.length) {
    console.error(`ERREUR : vérification impossible pour ${erreurs.length} image(s) : ${erreurs.map(n2).join(", ")}`);
    process.exitCode = 1;
  }
}

async function rejouer(video) {
  const { dossier, scenes, journal, hookActif } = chargerVideo(video);
  const validation = JSON.parse(readFileSync(join(dossier, "validation.json"), "utf8"));
  const attendus = arg("attendus") ? JSON.parse(readFileSync(join(ICI, arg("attendus")), "utf8")) : { ok: [], refus: [] };
  const attenduDe = (cle) => (attendus.ok.includes(cle) ? "ok" : attendus.refus.includes(cle) ? "refus" : null);
  // Essais générés seulement : une reprise est la copie d'un essai déjà listé, une ancienne réutilisation celle d'une autre scène
  const items = validation.essais
    .filter((e) => e.marche !== 5 && e.repriseDe === undefined && !e.reutilisee)
    .map((e) => {
      const s = scenes.find((x) => x.numero === e.numero);
      const cle = `${n2(e.numero)}-v${e.version}`;
      return { cle, numero: e.numero, version: e.version, type: e.type ?? s.type, phrase: s.phrase, scene: e.scene ?? s.scene, strict: s.numero <= 3 || s.numero === scenes.length, titreFixe: hookActif && s.numero <= NB_IMAGES_TITRE, fichier: fichierVersion(dossier, journal, e.numero, e.version), ancien: e.verif, attendu: attenduDe(cle) };
    })
    .filter((it) => existsSync(it.fichier) || (console.warn(`  ${it.cle} : fichier absent, ignoré`), false));
  console.log(`Rejeu ${video} : ${items.length} essais (${modele}, ${parallele} en parallèle)`);
  await enParallele(items, parallele, async (it) => {
    it.nouveau = await verifierImage({ fichier: it.fichier, numero: it.numero, type: it.type, phrase: it.phrase, scene: it.scene, strict: it.strict, titreFixe: it.titreFixe, modele });
    console.log(`  ${it.cle} ancien ${it.ancien?.verdict ?? "—"} · nouveau ${it.nouveau.erreur ? "ERREUR" : it.nouveau.verdict}${it.attendu ? ` · attendu ${it.attendu}` : ""}`);
  });
  const enErreur = items.filter((i) => i.nouveau.erreur);
  if (enErreur.length) throw new Error(`rejeu : ${enErreur.length} vérification(s) en échec (${enErreur.map((i) => i.cle).join(", ")}) : ${enErreur[0].nouveau.erreur}`);
  items.sort((a, b) => a.numero - b.numero || a.version - b.version);
  const libs = (v, filtre) => (v?.defauts ?? []).filter(filtre).map((d) => `${DEFAUTS[d.code]?.libelle ?? d.code}${d.retrograde ? ` (rétrogradé : ${d.retrograde})` : ""}`).join(" ; ");
  const bloq = (v) => libs({ defauts: bloquants(v?.defauts) }, () => true);
  const retro = (v) => libs(v, (d) => d.retrograde);
  const juges = items.filter((i) => i.attendu);
  const accord = (cle) => juges.filter((i) => i[cle]?.verdict === i.attendu).length;
  const ligne = (i) => `| ${i.cle}${i.strict ? " ★" : ""} | ${i.attendu ?? "—"} | ${i.ancien?.verdict ?? "—"}${bloq(i.ancien) ? ` : ${bloq(i.ancien)}` : ""} | **${i.nouveau.verdict}**${bloq(i.nouveau) ? ` : ${bloq(i.nouveau)}` : ""}${retro(i.nouveau) ? `<br>rétrogradés : ${retro(i.nouveau)}` : ""} | ${i.attendu ? (i.nouveau.verdict === i.attendu ? "✓" : "✗") : ""} |`;
  const rapport = `# Rejeu de la vérif — ${video}

${new Date().toISOString().slice(0, 10)} · modèle ${modele} · grille recalibrée (image propre et lisible, test des 1,5 s) · ${items.length} essais, sans régénération. ★ = image stricte (1 à 3 et dernière).

Accord avec l'attendu de Romain : **nouvelle vérif ${accord("nouveau")} / ${juges.length}** (ancienne : ${accord("ancien")} / ${juges.length}).
Doivent passer : ${juges.filter((i) => i.attendu === "ok").length} — passent : ${juges.filter((i) => i.attendu === "ok" && i.nouveau.verdict === "ok").length}. Doivent rester refusées : ${juges.filter((i) => i.attendu === "refus").length} — refusées : ${juges.filter((i) => i.attendu === "refus" && i.nouveau.verdict === "refus").length}.

| Essai | Attendu | Ancien verdict (bloquants) | Nouveau verdict (bloquants) | Accord |
|---|---|---|---|---|
${items.map(ligne).join("\n")}
`;
  const dossierCal = join(ICI, "calibration");
  mkdirSync(dossierCal, { recursive: true });
  const base = join(dossierCal, `rejeu-${video}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`);
  writeFileSync(`${base}.json`, JSON.stringify({ video, modele, date: new Date().toISOString(), items: items.map(({ fichier, ...r }) => r) }, null, 2) + "\n");
  writeFileSync(`${base}.md`, rapport);
  console.log(`\n${rapport}\n→ ${base}.md`);
}

async function calibrer(videos) {
  const items = [];
  for (const video of videos) {
    const { dossier, scenes, blocs, journal, hookActif } = chargerVideo(video);
    const validation = JSON.parse(readFileSync(join(dossier, "validation.json"), "utf8"));
    // Sans verdict de Romain : images courantes, sans attendu
    const jugees = [...validation.images, ...(validation.historique ?? [])].filter((v) => v.statut);
    const attendus = jugees.length ? jugees : scenes.filter((s) => journal.images[n2(s.numero)]).map((s) => ({ numero: s.numero, version: journal.images[n2(s.numero)].version, statut: null }));
    for (const attendu of attendus) {
      const s = scenes.find((x) => x.numero === attendu.numero);
      const courante = journal.images[n2(s.numero)]?.version === attendu.version;
      const fichier = courante ? join(dossier, "images", `${n2(s.numero)}.png`) : join(dossier, "images", "refusees", `${n2(s.numero)}-v${attendu.version}.png`);
      if (!existsSync(fichier)) {
        console.warn(`  ${video} ${n2(s.numero)} v${attendu.version} : fichier absent, ignoré`);
        continue;
      }
      // Version → essai (les essais réussis d'une scène, dans l'ordre, donnent v1, v2…). La scène n'est connue que
      // si le prompt de cette version est celui du script actuel ; sinon on juge sur la phrase seule.
      const essai = journal.essais.filter((e) => e.numero === s.numero && e.ok)[attendu.version - 1];
      const sha = createHash("sha1").update(prompt(s, blocs)).digest("hex").slice(0, 10);
      const connue = essai && !essai.reutilisee && essai.promptSha === sha;
      const romain = attendu.statut === null ? null : attendu.statut === "ok" ? "ok" : "refus"; // « acceptée par défaut » : gardée malgré des défauts
      items.push({ video, titreFixe: hookActif && s.numero <= NB_IMAGES_TITRE, numero: s.numero, version: attendu.version, strict: s.numero <= 3 || s.numero === scenes.length, type: s.type, phrase: s.phrase, scene: connue ? s.scene : null, cadrage: connue ? s.cadrage : null, fichier, romain, statutRomain: attendu.statut, raison: attendu.raison ?? "", codesRomain: codesDepuisRaison(attendu.raison ?? "") });
    }
  }
  console.log(`Calibration : ${items.length} images (${modele}, ${parallele} en parallèle)`);
  await enParallele(items, parallele, async (it) => {
    it.verif = await verifierImage({ fichier: it.fichier, numero: it.numero, type: it.type, phrase: it.phrase, scene: it.scene, design, strict: it.strict, titreFixe: it.titreFixe, modele });
    console.log(`  ${it.video.slice(0, 8)} ${n2(it.numero)} v${it.version} Romain ${it.romain} · vérif ${it.verif.erreur ? "ERREUR" : it.verif.verdict}${it.verif.defauts?.length ? " (" + it.verif.defauts.map((d) => d.code).join(", ") + ")" : ""}`);
  });
  // Robustesse : une vérification en échec arrête la calibration avec une erreur visible (taux faussés sinon)
  const enErreur = items.filter((i) => i.verif.erreur);
  if (enErreur.length) throw new Error(`calibration : ${enErreur.length} vérification(s) en échec (${enErreur.map((i) => `${i.video} ${n2(i.numero)} v${i.version}`).join(", ")}) : ${enErreur[0].verif.erreur}`);
  const rapport = rapportCalibration(items);
  const dossier = join(ICI, "calibration");
  mkdirSync(dossier, { recursive: true });
  const base = join(dossier, `verif-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}`);
  writeFileSync(`${base}.json`, JSON.stringify({ modele, design, date: new Date().toISOString(), items: items.map(({ fichier, ...r }) => ({ ...r, fichier: fichier.slice(ICI.length + 1).replace(/\\/g, "/") })) }, null, 2) + "\n");
  writeFileSync(`${base}.md`, rapport);
  console.log(`\n${rapport}\n→ ${base}.md`);
}

/** Tableau d'accord et liste des désaccords. */
function rapportCalibration(items) {
  const sansVerdict = items.filter((i) => i.romain === null && !i.verif.erreur);
  const ok = items.filter((i) => !i.verif.erreur && i.romain !== null);
  const c = (r, v) => ok.filter((i) => i.romain === r && i.verif.verdict === v);
  const refusRefus = c("refus", "refus");
  const rates = refusRefus.map((i) => ({ ...i, manquants: i.codesRomain.filter((k) => !i.verif.defauts.some((d) => d.code === k)) })).filter((i) => i.manquants.length);
  const ligne = (i) => `| ${i.video.replace(/^video-/, "v")} ${n2(i.numero)} v${i.version} | ${i.type} | ${i.statutRomain}${i.raison ? ` : ${i.raison}` : ""} | ${i.verif.verdict}${i.verif.defauts.length ? " : " + i.verif.defauts.map((d) => `${d.code} (${d.detail})`).join(" ; ") : ""} |`;
  return `# Calibration de la vérification automatique

${new Date().toISOString().slice(0, 10)} · modèle ${modele} · grille v2, design ${design} · ${ok.length} images jugées par Romain${sansVerdict.length ? ` + ${sansVerdict.length} sans verdict` : ""}${items.filter((i) => i.verif.erreur).length ? ` (${items.filter((i) => i.verif.erreur).length} en erreur)` : ""}

| Romain \\ vérif | ok | refus |
|---|---|---|
| **ok** | ${c("ok", "ok").length} | ${c("ok", "refus").length} (faux positifs) |
| **refus** | ${c("refus", "ok").length} (refus ratés) | ${refusRefus.length} (dont ${rates.length} avec un défaut raté) |

Accord sur le verdict : ${c("ok", "ok").length + refusRefus.length} / ${ok.length}.

## Faux positifs (Romain ok, vérif refus)

| Image | Type | Romain | Vérif |
|---|---|---|---|
${c("ok", "refus").map(ligne).join("\n") || "| — | | | |"}

## Refus ratés (Romain refus, vérif ok)

| Image | Type | Romain | Vérif |
|---|---|---|---|
${c("refus", "ok").map(ligne).join("\n") || "| — | | | |"}

## Défauts ratés dans un refus commun

| Image | Type | Romain | Vérif | Défaut raté |
|---|---|---|---|---|
${rates.map((i) => `${ligne(i)} ${i.manquants.map((k) => DEFAUTS[k].libelle).join(", ")} |`).join("\n") || "| — | | | | |"}
${
  sansVerdict.length
    ? `
## Sans verdict de Romain (vérif seule)

${sansVerdict.filter((i) => i.verif.verdict === "ok").length} ok, ${sansVerdict.filter((i) => i.verif.verdict === "refus").length} refus.

| Image | Type | Vérif |
|---|---|---|
${sansVerdict.map((i) => `| ${i.video.replace(/^video-/, "v")} ${n2(i.numero)} v${i.version} | ${i.type} | ${i.verif.verdict}${i.verif.defauts.length ? " : " + i.verif.defauts.map((d) => `${d.code} (${d.detail})`).join(" ; ") : ""} |`).join("\n")}
`
    : ""
}`;
}
