// Génération des images d'une vidéo de la pie à partir du tableau des scènes de son script.md.
//
//   node generer-images.mjs --video <dossier> [--modele seedream-4.5|seedream-4.0|seedream-flash]
//        [--seulement 03,12,17] [--refaire] [--verif ombre|auto|non] [--essais-max 3] [--parallele 3] [--dry-run] [--remplacer-modele "<raison>"]
//
// Règles (fiche-montage) : un seul modèle par vidéo (jamais de complément avec un autre modèle si le quota ne
// suffit pas : arrêt avant tout appel) ; les images déjà présentes ne sont pas regénérées, sauf avec --seulement
// (relance simple) ou --refaire (l'ancienne image est archivée dans images/refusees/ pour garder les exemples
// de refus). Sorties : images/01.png … ; journal : generation.json + ocr. Puis la planche (planche.html).
// Blocs par défaut et leçons de validation (cadrage de la pie, objets vierges…) : blocs-communs.md.
//
// Vérification (lib/verification.mjs, Claude headless sur l'abonnement) après chaque image :
//   ombre (défaut) : rien n'est régénéré, le verdict et les défauts s'affichent sur la planche ;
//   auto : une image refusée par la vérif monte l'échelle d'escalade jusqu'à un essai validé ;
//   non : pas de vérification.
// Échelle d'escalade d'une image refusée (par Romain avec --refaire, par la vérif en mode auto) : 1 relance simple
// (2 essais), 2 cadrage resserré (1), 3 nouvelle idée réécrite par Claude (2), 4 version très simple (1), 5 repli
// sur le meilleur essai refusé de la même scène (lib/reprise.mjs ; jamais l'image d'une autre scène). La marche est choisie selon la cause du refus (lib/verification.mjs,
// marcheSuivante). Chaque essai est consigné dans validation.json (essais : marche, prompt, verdict, raison).
// Mode auto : au plus --essais-max générations par image (3 par défaut, initiale comprise, pour préserver le quota),
// puis la marche 5 ; les images sont traitées --parallele à la fois (3 par défaut). Une nouvelle idée (marches 3-4)
// validée mais moins compréhensible seule que l'idée d'origine n'est pas retenue : le meilleur essai d'origine est
// gardé et signalé sur la planche.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MODELES, REFS, chargerCle as cleDe, ecrirePng, genererImage, quota as quotaDe } from "./lib/generation.mjs";
import { lireBlocs, lireScenes, prompt } from "./lib/scenes.mjs";
import { NB_IMAGES_TITRE, controlerHook, hookV2Actif } from "./lib/hook.mjs";
import { lireScript } from "./lib/calage.mjs";
import { analyserTexte, fermerOcr } from "./lib/ocr.mjs";
import { fichierVersion, reprendreEssai } from "./lib/reprise.mjs";
import { ecrirePlanche } from "./lib/page-validation.mjs";
import { CADRAGE_SERRE, CADRAGE_SERRE_N, MARCHES, bloquants, causeRefus, RANG_COMPREHENSION, choisirMeilleurEssai, classerEssais, enParallele, marcheSuivante, reecrireScene, sceneMarche2, synchroniserEssais, verifierImage } from "./lib/verification.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
// Références de la pie redéfinie (atelier pie, 06/10/2026) ; celles de l'ancien design sont dans refs/archive/
const REFS_P = ["ref-34.png", "ref-34-gauche.png", "ref-profil.png"];
const REFS_N = ["style-ref-porte.jpg"];

const argv = process.argv.slice(2);
const arg = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i < 0 ? undefined : argv[i + 1];
};
const video = arg("video");
if (!video) throw new Error("Usage : node generer-images.mjs --video <dossier> [--modele seedream-4.5|seedream-4.0|seedream-flash] [--seulement 03,12] [--refaire] [--verif ombre|auto|non] [--dry-run] [--remplacer-modele \"<raison>\"]");
const nomModele = arg("modele") ?? "seedream-4.5";
const modele = MODELES[nomModele];
if (!modele) throw new Error(`modèle inconnu : ${nomModele} (${Object.keys(MODELES).join(", ")})`);
const seulement = arg("seulement") ? new Set(arg("seulement").split(",").map(Number)) : null;
// --refonte "<raison>" avec --seulement : nouvelle génération (marche 0) après un changement de prompt ou de design, pas
// une relance de l'échelle d'escalade ; l'ancienne image est archivée dans images/refusees/ comme toute version remplacée
const refonte = arg("refonte");
if (refonte && !seulement) throw new Error("--refonte exige --seulement (liste des scènes à refaire)");
const refaire = argv.includes("--refaire");
// Escalade dirigée (avec --refaire et --seulement) : --marche N impose la marche ; --scene "<texte>" donne la scène des
// marches 3-4 (au lieu de la réécriture par Claude) ; --repli N désigne l'essai (version N de la même scène) repris en
// marche 5.
const marcheImposee = arg("marche") === undefined ? null : Number(arg("marche"));
const sceneImposee = arg("scene") ?? null;
const repliImpose = arg("repli") === undefined ? null : Number(arg("repli"));
if ((marcheImposee !== null || sceneImposee || repliImpose !== null) && !(refaire && arg("seulement"))) throw new Error("--marche / --scene / --repli exigent --refaire et --seulement");
if (marcheImposee !== null && ![1, 2, 3, 4, 5].includes(marcheImposee)) throw new Error(`--marche ${arg("marche")} : 1 à 5`);
if (sceneImposee && ![3, 4].includes(marcheImposee)) throw new Error("--scene s'utilise avec --marche 3 ou 4");
const modeVerif = arg("verif") ?? "ombre";
if (!["ombre", "auto", "non"].includes(modeVerif)) throw new Error(`--verif ${modeVerif} : ombre, auto ou non`);
const dryRun = argv.includes("--dry-run");
const essaisMax = arg("essais-max") !== undefined ? Number(arg("essais-max")) : modeVerif === "auto" ? 3 : Infinity;
if (!(essaisMax >= 1)) throw new Error(`--essais-max ${arg("essais-max")} : un entier ≥ 1`);
const parallele = modeVerif === "auto" ? Number(arg("parallele") ?? 3) : 1;

const DOSSIER = join(ICI, video);
const IMAGES = join(DOSSIER, "images");
const JOURNAL = join(DOSSIER, "generation.json");
const VALIDATION = join(DOSSIER, "validation.json");
const md = readFileSync(join(DOSSIER, "script.md"), "utf8");
// Blocs communs : ceux du script.md s'il en a (blocs de code « **P = » …), sinon ceux de blocs-communs.md
const blocs = /^## Blocs communs/m.test(md) && /\*\*P = /.test(md) ? lireBlocs(md) : lireBlocs(readFileSync(join(ICI, "blocs-communs.md"), "utf8"));
const scenes = lireScenes(md);
const hookActif = hookV2Actif({ cfg: JSON.parse(readFileSync(join(ICI, "config-pie.json"), "utf8")), dossier: video, md });
// Hook v2 (vidéo 6 et suivantes) : contrôles du script avant toute génération payante (scène 1 jamais en [FOND UNI], etc.)
if (hookActif) {
  const c = controlerHook({ md, texte: lireScript(md).texte, scenes });
  for (const a of c.avertissements) console.log(`  ! hook v2 : ${a}`);
  if (c.erreurs.length) throw new Error(`hook v2 — script à corriger avant de générer : ${c.erreurs.join(" | ")}`);
}
const strictPour = (n) => n <= 3 || n === scenes.length; // images d'accroche et image finale : zéro défaut visible
const journal = existsSync(JOURNAL) ? JSON.parse(readFileSync(JOURNAL, "utf8")) : { modele: null, images: {}, essais: [] };
const validation = existsSync(VALIDATION) ? JSON.parse(readFileSync(VALIDATION, "utf8")) : { video, modele: nomModele, images: [], historique: [] };
validation.essais ??= [];
const nom2 = (n) => String(n).padStart(2, "0");
const fichierDe = (n) => join(IMAGES, `${nom2(n)}.png`);
const erreursVerif = [];
const ecrireJournal = () => writeFileSync(JOURNAL, JSON.stringify(journal, null, 2) + "\n");
const ecrireValidation = () => writeFileSync(VALIDATION, JSON.stringify(validation, null, 2) + "\n");
if (synchroniserEssais(validation) && !dryRun) ecrireValidation();

// Un seul modèle par vidéo. Changer de modèle (ex. test d'un modèle écarté) exige --remplacer-modele "<raison>" :
// toutes les images de l'ancien modèle sont archivées dans images/modele-<ancien>/, la raison est notée dans le
// journal (modelesEcartes) et la vidéo entière est refaite avec le nouveau modèle.
const raisonRemplacement = arg("remplacer-modele");
if (journal.modele && journal.modele !== nomModele) {
  if (!raisonRemplacement) throw new Error(`${video} est déjà généré avec ${journal.modele} : un seul modèle par vidéo, ${nomModele} refusé (--remplacer-modele "<raison>" pour tout refaire).`);
  if (!dryRun) {
    const arch = join(IMAGES, `modele-${journal.modele}`);
    mkdirSync(arch, { recursive: true });
    for (const k of Object.keys(journal.images)) if (existsSync(fichierDe(Number(k)))) renameSync(fichierDe(Number(k)), join(arch, `${k}.png`));
    (journal.modelesEcartes ??= []).push({ modele: journal.modele, raison: raisonRemplacement, date: new Date().toISOString(), images: Object.keys(journal.images) });
    journal.images = {};
    journal.modele = nomModele;
    ecrireJournal();
    console.log(`Modèle ${journal.modelesEcartes.at(-1).modele} écarté (${raisonRemplacement}) : images archivées, toute la vidéo passe en ${nomModele}.`);
  }
}

// Images refusées par Romain (version courante) : cibles de --refaire
const refusRomain = new Map((validation.images ?? []).filter((v) => v.statut === "refus" && v.version === journal.images[nom2(v.numero)]?.version).map((v) => [v.numero, v.raison ?? ""]));
const aFaire = scenes.filter((s) => (refaire ? refusRomain.has(s.numero) && (!seulement || seulement.has(s.numero)) : seulement ? seulement.has(s.numero) : !existsSync(fichierDe(s.numero))));
const refsDe = (type) => (type === "P" ? REFS_P : REFS_N).slice(0, modele.refsMax);
for (const f of [...REFS_P, ...REFS_N]) if (!existsSync(join(REFS, f))) throw new Error(`référence absente : ${f}`);

// Quota gratuit : tenu localement (lib/generation.mjs) à partir de tous les journaux de vidéos
const quota = () => quotaDe(nomModele);

// ─── État d'une scène : paramètres courants, essais consignés ─────────────────────────────────────────────
/** Paramètres de l'image courante : ceux d'une réécriture (marches 2 à 4) s'il y en a eu, sinon ceux du script. */
const courant = (s) => {
  const im = journal.images[nom2(s.numero)];
  return im?.scene ? { type: im.type, scene: im.scene, cadrage: im.cadrage } : { type: s.type, scene: s.scene, cadrage: s.cadrage };
};
const essaisDe = (n) => validation.essais.filter((e) => e.numero === n);
const marchesDe = (n) => {
  const m = essaisDe(n).filter((e) => e.repriseDe === undefined).map((e) => e.marche);
  return m.length ? m : journal.images[nom2(n)] ? [0] : [];
};
/** Idées déjà essayées pour une scène, avec la raison du refus (pour la réécriture des marches 3 et 4). */
const tentativesDe = (s) => {
  const e = essaisDe(s.numero).filter((x) => x.scene);
  if (e.length) return e.map((x) => ({ marche: x.marche, scene: x.scene, raison: x.raison, codes: x.verif?.defauts?.map((d) => d.code) }));
  return [{ marche: 0, scene: s.scene, raison: refusRomain.get(s.numero) ?? "" }];
};

/** Générations déjà faites pour une scène (hors replis). */
const generationsDe = (n) => essaisDe(n).filter((e) => e.marche !== 5 && e.repriseDe === undefined).length || (journal.images[nom2(n)] ? 1 : 0);

/** Plan de l'essai suivant pour une image refusée (raison libre de Romain ou codes de la vérif). */
async function planSuivant(s, refus, imposee = null) {
  const cause = causeRefus(refus);
  const marche = imposee ?? marcheSuivante(marchesDe(s.numero), cause, essaisMax - generationsDe(s.numero));
  const cur = courant(s);
  if (sceneImposee && (marche === 3 || marche === 4)) return { marche, cause, type: cur.type, scene: sceneImposee, idee: "scène fournie par Romain", cadrage: s.cadrage };
  if (marche === 1) return { marche, cause, ...cur };
  if (marche === 2) return { marche, cause, type: cur.type, ...sceneMarche2(cur, cause) };
  if (marche === 3 || marche === 4) {
    if (dryRun) return { marche, cause, ...cur, scene: "(réécrite par Claude)" };
    const r = await reecrireScene({ marche, s: { ...cur, phrase: s.phrase }, tentatives: tentativesDe(s), cause });
    return { marche, cause, type: r.type, scene: r.scene, idee: r.idee, cadrage: marche === 4 ? (r.type === "P" ? CADRAGE_SERRE : CADRAGE_SERRE_N) : s.cadrage };
  }
  return { marche: 5, cause };
}

const q = quota();
const verbe = refaire ? "à refaire (escalade)" : "à générer";
console.log(`${video} · ${nomModele} (${modele.fournisseur} ${modele.id}) · ${scenes.length} scènes, ${aFaire.length} ${verbe} · vérif ${modeVerif}${essaisMax < Infinity ? ` · ${essaisMax} essais max par image` : ""}`);
if (q) console.log(`Quota gratuit : ${q.restants} / ${modele.quotaGratuit} restants (décompte local)`);
console.log(`Coût estimé : ${(aFaire.length * modele.prixUsd).toFixed(3)} $${modeVerif === "auto" ? " (hors régénérations de l'escalade)" : ""}`);
if (q && modeVerif === "auto" && essaisMax < Infinity) console.log(`Quota au pire (toutes les images au plafond) : ${aFaire.length * essaisMax} images`);
if (q && aFaire.length > q.restants) {
  console.error(`Arrêt : ${aFaire.length} images à générer mais ${q.restants} gratuites restantes. Un seul modèle par vidéo : rien n'est généré, ne pas compléter avec un autre modèle.`);
  process.exitCode = 1;
} else if (dryRun) {
  for (const s of aFaire) {
    const plan = refaire ? await planSuivant(s, { raison: refusRomain.get(s.numero) }, marcheImposee) : { marche: seulement && !refonte ? 1 : 0, ...courant(s) };
    const p = plan.marche === 5 ? null : prompt(plan, blocs);
    console.log(`  ${nom2(s.numero)} ${plan.type ?? s.type} · marche ${plan.marche} (${MARCHES[plan.marche]}${plan.cause ? `, cause ${plan.cause}` : ""})${p ? ` · ${refsDe(plan.type).join(", ")} · ${p.length} car.` : ""}`);
  }
  console.log("Dry-run : aucun appel.");
} else {
  await generer();
}

async function generer() {
  mkdirSync(IMAGES, { recursive: true });
  journal.modele = nomModele;
  validation.modele ??= nomModele;
  if (modeVerif === "auto") Object.assign(validation, { modeVerif, essaisMax });
  const cle = cleDe(modele);
  const verifsEnCours = [];
  let arret = false;
  await enParallele(aFaire, parallele, async (s) => {
    if (arret) return;
    // Initial ou --seulement : prompt du script (marche 0 / relance simple) ; --refaire : marche choisie selon la raison
    let plan = refaire ? await planSuivant(s, { raison: refusRomain.get(s.numero) }, marcheImposee) : { marche: seulement && !refonte ? 1 : 0, type: s.type, scene: s.scene, cadrage: s.cadrage };
    for (;;) {
      if (arret) return;
      if (plan.marche === 5) {
        await repli(s);
        return;
      }
      const q1 = quota();
      if (q1 && q1.restants <= 0) {
        console.error("Arrêt : quota gratuit épuisé (décompte local).");
        arret = true;
        return;
      }
      const essai = await genererUne(s, plan, cle);
      if (!essai) {
        if (/quota|suspend|insufficient|exceed|limit/i.test(journal.essais.filter((e) => e.numero === s.numero).at(-1)?.erreur ?? "")) arret = true;
        return;
      }
      if (modeVerif === "non") return;
      const p = verifierEtConsigner(s, essai);
      if (modeVerif !== "auto") {
        verifsEnCours.push(p);
        return;
      }
      const v = await p;
      if (v.verdict !== "refus") {
        if (plan.marche >= 3) await garderOrigineSiPlusClaire(s, v);
        return;
      }
      plan = await planSuivant(s, { codes: bloquants(v.defauts).map((d) => d.code) });
    }
  });
  if (arret) {
    console.error("Arrêt : quota épuisé ou service suspendu. Un seul modèle par vidéo : ne pas compléter avec un autre modèle.");
    process.exitCode = 1;
  }
  await Promise.all(verifsEnCours);
  // Robustesse : une vérification en échec ne passe jamais en silence
  if (erreursVerif.length) {
    console.error(`ERREUR : vérification impossible pour ${erreursVerif.length} image(s) : ${erreursVerif.map(nom2).join(", ")} (voir les lignes ERREUR ci-dessus).`);
    process.exitCode = 1;
  }
  await fermerOcr();
  const q2 = quota();
  if (q2) console.log(`Quota gratuit restant : ${q2.restants} / ${modele.quotaGratuit} (décompte local)`);
  ecrirePlanche(DOSSIER, scenes, journal);
  console.log(`→ ${join(DOSSIER, "planche.html")}`);
}

/** Archive l'image courante d'une scène dans images/refusees/NN-vK.png (exemples de refus pour la calibration). */
function archiver(n) {
  if (!existsSync(fichierDe(n))) return;
  const arch = join(IMAGES, "refusees");
  mkdirSync(arch, { recursive: true });
  renameSync(fichierDe(n), join(arch, `${nom2(n)}-v${journal.images[nom2(n)]?.version ?? 1}.png`));
}

/** Une génération selon un plan (type, scène, cadrage, marche). Renvoie l'essai consigné ou null en cas d'échec. */
async function genererUne(s, plan, cle) {
  const fichier = fichierDe(s.numero);
  const p = prompt(plan, blocs);
  const refs = refsDe(plan.type);
  const t0 = Date.now();
  const r = await genererImage({ modele, cle, prompt: p, refs });
  const duree = Math.round((Date.now() - t0) / 100) / 10;
  const essai = { numero: s.numero, modele: nomModele, ok: r.ok, duree, date: new Date().toISOString(), refs, promptSha: createHash("sha1").update(p).digest("hex").slice(0, 10), marche: plan.marche };
  if (!r.ok) {
    essai.erreur = r.erreur;
    console.log(`  ${nom2(s.numero)} ${plan.type} ÉCHEC ${r.erreur}`);
    journal.essais.push(essai);
    ecrireJournal();
    return null;
  }
  archiver(s.numero);
  const taille = ecrirePng(r.image, fichier);
  const ocr = await analyserTexte(fichier);
  const precedent = journal.images[nom2(s.numero)];
  const version = (precedent?.version ?? 0) + 1;
  // Une scène réécrite (marches 2 à 4) garde ses paramètres dans le journal : la planche les affiche, la marche
  // suivante repart d'eux. Retour au prompt du script (marche 0/1 depuis le script) : plus de réécriture.
  const reecrite = plan.scene !== s.scene || plan.type !== s.type || plan.cadrage !== s.cadrage;
  journal.images[nom2(s.numero)] = {
    fichier: `images/${nom2(s.numero)}.png`, type: plan.type, taille, duree, coutUsd: r.cout ?? modele.prixUsd, usage: r.usage ?? null, ocr, version, date: essai.date, marche: plan.marche,
    ...(reecrite ? { scene: plan.scene, cadrage: plan.cadrage, idee: plan.idee ?? null } : {}),
  };
  Object.assign(essai, { taille, coutUsd: r.cout ?? modele.prixUsd, usage: r.usage ?? null, texteDetecte: ocr.suspects });
  journal.essais.push(essai);
  ecrireJournal();
  const consigne = { numero: s.numero, version, marche: plan.marche, ...(refonte ? { refonte } : {}), type: plan.type, scene: plan.scene, cadrage: plan.cadrage ?? null, idee: plan.idee ?? null, prompt: p, date: essai.date, verif: null, verdict: null, raison: "" };
  validation.essais.push(consigne);
  ecrireValidation();
  console.log(`  ${nom2(s.numero)} ${plan.type} v${version} marche ${plan.marche} ${taille} ${duree} s ${(r.cout ?? modele.prixUsd).toFixed(3)} $${ocr.suspects.length ? `  ⚠ texte : ${ocr.suspects.join(" ")}` : ""}`);
  return consigne;
}

/** Vérification d'une image tout juste générée ; résultat rangé dans le journal (planche) et dans l'essai. */
async function verifierEtConsigner(s, essai) {
  const v = await verifierImage({ fichier: fichierDe(s.numero), numero: s.numero, type: essai.type, phrase: s.phrase, scene: essai.scene, strict: strictPour(s.numero), titreFixe: hookActif && s.numero <= NB_IMAGES_TITRE });
  const im = journal.images[nom2(s.numero)];
  if (im?.version === essai.version) im.verification = { ...v, version: essai.version, date: new Date().toISOString() };
  essai.verif = v.erreur ? { erreur: v.erreur } : { verdict: v.verdict, defauts: v.defauts, commentaire: v.commentaire };
  if (modeVerif === "auto" && !v.erreur) Object.assign(essai, { verdict: v.verdict, raison: bloquants(v.defauts).map((d) => `${d.code} : ${d.detail}`).join(" ; "), source: "verif" });
  if (v.erreur) erreursVerif.push(s.numero);
  ecrireJournal();
  ecrireValidation();
  console.log(`  ${nom2(s.numero)} v${essai.version} vérif ${v.erreur ? `ERREUR ${v.erreur}` : `${v.verdict.toUpperCase()}${v.defauts.length ? " · " + v.defauts.map((d) => `${d.code}${d.niveau === "mineur" ? " (mineur)" : ""}`).join(", ") : ""}`}`);
  return v.erreur ? { verdict: "erreur", defauts: [] } : v;
}

/**
 * Essais générés d'une scène, avec leur fichier et leur vérif, pour un repli. Déclaration de fonction (hissée) et non
 * `const` : generer() tourne au niveau du module avant cette ligne, et une marche 3+ l'appelait avant son initialisation.
 */
function candidatsDe(s, filtre = () => true) {
  return essaisDe(s.numero)
    .filter((e) => e.marche !== 5 && e.repriseDe === undefined && !e.reutilisee && filtre(e))
    .map((e) => ({ version: e.version, fichier: fichierVersion(DOSSIER, journal, s.numero, e.version), verif: e.verif }))
    .filter((e) => existsSync(e.fichier));
}

/** Reprend un essai et le consigne (journal, validation, console). */
function reprendre(s, version, motif) {
  const v = reprendreEssai({ dossier: DOSSIER, journal, validation, s, version, source: "verif", motif, modele: nomModele });
  ecrireJournal();
  ecrireValidation();
  console.log(`  ${nom2(s.numero)} v${v} : essai v${version} repris (${motif})`);
}

/** Marche 5 : reprendre le moins grave des essais refusés de la scène, sans défaut de design de la pie ni texte lisible
 * (choisi par la vérif, qui compare les images à égalité). Jamais l'image d'une autre scène. */
async function repli(s) {
  const { eligibles } = classerEssais(candidatsDe(s));
  if (repliImpose !== null && !candidatsDe(s).some((e) => e.version === repliImpose)) throw new Error(`--repli ${repliImpose} : pas un essai de la scène ${nom2(s.numero)}`);
  const choix = repliImpose !== null ? { version: repliImpose, raison: "choisi par Romain" } : await choisirMeilleurEssai({ s, candidats: eligibles });
  if (!choix) {
    console.log(`  ${nom2(s.numero)} marche 5 : aucun essai refusé sans défaut de design de la pie ni texte lisible, image laissée refusée (à signaler)`);
    return;
  }
  reprendre(s, choix.version, `repli : meilleur essai refusé — ${choix.raison}`);
}

/** Nouvelle idée (marches 3-4) validée mais moins compréhensible seule que l'idée d'origine : elle n'est pas retenue,
 * le meilleur essai d'origine (moins grave d'abord, sans design de la pie ni texte lisible si possible) est gardé. */
async function garderOrigineSiPlusClaire(s, v) {
  const origine = candidatsDe(s, (e) => e.marche <= 2 && e.verif?.comprehensible);
  const meilleure = Math.max(...origine.map((e) => RANG_COMPREHENSION[e.verif.comprehensible]));
  if (!origine.length || !(RANG_COMPREHENSION[v.comprehensible] < meilleure)) return;
  const { eligibles, tous } = classerEssais(origine);
  const choix = await choisirMeilleurEssai({ s, candidats: eligibles.length ? eligibles : tous });
  const lib = Object.keys(RANG_COMPREHENSION).find((k) => RANG_COMPREHENSION[k] === meilleure);
  reprendre(s, choix.version, `nouvelle idée écartée (compréhensible seule : ${v.comprehensible} < ${lib} pour l'idée d'origine) — meilleur essai d'origine gardé : ${choix.raison}`);
}
