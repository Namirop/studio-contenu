// Montage automatique d'une vidéo de la pie (fiche-montage.md, étapes B à D + contrôles).
//
//   node projets/images-ia/production/monter.mjs --video video-01-ciclade [--voix <id>]
//        [--transition fondu|coupe] [--sfx] [--musique <fichier>] [--yes]
//
// Sans --transition : les transitions de config-pie.json (video.transitions, « coupe » par défaut).
// --sfx ajoute <transition>-sfx.mp4. Images : durée minimale, écart des images trop courtes et
// mouvements variés (config images.dureeMin / mouvements, voir lib/calage.mjs et lib/mouvements.mjs).
// La voix (payante) n'est générée qu'avec --yes, et jamais deux fois pour le même texte, la même
// voix et les mêmes réglages (cache .cache/). Tout le reste est local et gratuit.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { decoder, duree, encoder, normaliser, resserrer } from "./lib/audio.mjs";
import { calerImages, ecrans, lireScript, minuterEcrans, motsDepuis, reperer } from "./lib/calage.mjs";
import { chargerCle, debit, decompte, solde, synthese } from "./lib/elevenlabs.mjs";
import { assembler, contours, empreinteClip, enParallele, ffmpeg, planche, rendreClip, sonder, sousTitresAss } from "./lib/montage.mjs";
import { NOMS, differencierDoublons, planifier, pointInteret, zoomVisage } from "./lib/mouvements.mjs";
import { localiserVisage } from "./lib/verification.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const VEILLE = resolve(ICI, "..", "..", "..");
const rel = (p) => relative(ICI, p).replaceAll("\\", "/"); // chemins de filtres ffmpeg sans « C: »

// --- Arguments et configuration ---
const argv = process.argv.slice(2);
const arg = (nom) => {
  const i = argv.indexOf(`--${nom}`);
  return i < 0 ? undefined : argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true;
};
const video = arg("video");
if (typeof video !== "string") throw new Error("Usage : node monter.mjs --video <dossier> [--voix <id>] [--transition fondu|coupe] [--sfx] [--yes]");
const cfg = JSON.parse(readFileSync(join(ICI, "config-pie.json"), "utf8"));
const voixCfg = { ...cfg.voix, ...(typeof arg("voix") === "string" ? { id: arg("voix"), nom: arg("voix") } : {}) };
const transitions = typeof arg("transition") === "string" ? [arg("transition")] : cfg.video.transitions;
for (const t of transitions) if (!["coupe", "fondu"].includes(t)) throw new Error(`transition inconnue : ${t}`);
const { largeur, hauteur, fps } = cfg.video;

const DOSSIER = join(ICI, video);
const CACHE = join(DOSSIER, ".cache");
const SORTIE = join(DOSSIER, "sortie");
for (const d of [CACHE, join(CACHE, "clips"), SORTIE]) mkdirSync(d, { recursive: true });
const json = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + "\n");
const t0 = Date.now();
const etape = (m) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s] ${m}`);

const { texte, prompts } = lireScript(readFileSync(join(DOSSIER, "script.md"), "utf8"));

// --- Étape B : voix complète avec horodatage ---
const cleVoix = createHash("sha1").update(JSON.stringify([texte, voixCfg.id, voixCfg.modele, voixCfg.reglages])).digest("hex").slice(0, 10);
const brut = join(CACHE, `voix-${cleVoix}.src.mp3`);
const brutAl = join(CACHE, `voix-${cleVoix}.src.json`);
const brutCout = join(CACHE, `voix-${cleVoix}.cout.json`);
if (!existsSync(brut) || !existsSync(brutAl)) {
  const cle = chargerCle(VEILLE);
  const caracteres = Array.from(texte).length;
  const avant = await solde(cle);
  console.log(`Voix à générer : ${voixCfg.nom} · ${voixCfg.modele} · ${JSON.stringify(voixCfg.reglages)}`);
  console.log(`Texte : ${caracteres} caractères (plafond ${voixCfg.plafondCaracteres}) · solde ${avant.restants} / ${avant.limite}`);
  if (caracteres > voixCfg.plafondCaracteres || caracteres > avant.restants) throw new Error("Refusé : plafond ou solde dépassé.");
  if (!argv.includes("--yes")) {
    console.log("Relancer avec --yes pour générer la voix (payant).");
    process.exitCode = 1;
  } else {
    const r = await synthese(cle, { voix: { voiceId: voixCfg.id, nom: voixCfg.nom }, texte, modele: voixCfg.modele, reglages: voixCfg.reglages });
    writeFileSync(brut, Buffer.from(r.audio_base64, "base64"));
    json(brutAl, r.alignment);
    // Le compteur du compte se met à jour avec retard : le décompte vient de l'historique
    const consommes = await decompte(cle, avant.utilises);
    json(brutCout, { prevus: caracteres, consommes, soldeAvant: avant.restants, limite: avant.limite, le: new Date().toISOString() });
    etape(`voix générée : ${consommes ?? "?"} caractères décomptés (solde avant : ${avant.restants})`);
  }
}

if (existsSync(brut)) await monter();

async function monter() {
  // Post-traitement local (VoixOffBD) : pauses longues raccourcies, niveau homogène.
  // Aucune accélération : le débit se règle avec le paramètre speed d'ElevenLabs.
  const alBrut = JSON.parse(readFileSync(brutAl, "utf8"));
  const serre = resserrer(decoder(brut), { pauseMax: voixCfg.pauseMax });
  const audio = normaliser(serre.echantillons, { cibleDb: voixCfg.cibleDb });
  const voixMp3 = join(DOSSIER, "voix.mp3");
  encoder(audio, voixMp3);
  const al = {
    characters: alBrut.characters,
    character_start_times_seconds: alBrut.character_start_times_seconds.map(serre.temps),
    character_end_times_seconds: alBrut.character_end_times_seconds.map(serre.temps),
  };
  const finVoix = duree(audio);
  const mesure = debit(texte, al);
  json(join(DOSSIER, "alignement.json"), { voix: voixCfg.id, modele: voixCfg.modele, reglages: voixCfg.reglages, duree: finVoix, ...mesure, ...al });
  etape(`voix : ${finVoix.toFixed(2)} s, ${mesure.mots} mots, ${mesure.motsParSeconde} mots/s (visé ${voixCfg.debitVise})`);

  // --- Étape C : calage des images ---
  const ic = cfg.images;
  const cal = calerImages({ al, prompts, finVoix, fps, finTenue: ic.finTenue, dureeMin: ic.dureeMin, dureeMax: ic.dureeMax, avanceMax: ic.avanceMax });
  const fichiers = readdirSync(join(DOSSIER, "images"));
  const imageDe = (n) => {
    const f = fichiers.find((x) => new RegExp(`^0*${n}\\.(png|jpe?g|webp)$`, "i").test(x));
    if (!f) throw new Error(`image ${n} introuvable dans ${video}/images`);
    return join(DOSSIER, "images", f);
  };
  // Clips allongés de la durée du fondu seulement si une version en fondu est demandée
  const fonduF = transitions.includes("fondu") ? Math.round(ic.fondu * fps) : 0;
  // Point d'intérêt de chaque image (contours), pour orienter les mouvements ; mis en cache
  const fInterets = join(CACHE, "interets.json");
  const interets = existsSync(fInterets) ? JSON.parse(readFileSync(fInterets, "utf8")) : {};
  for (const im of cal.images) {
    const f = imageDe(im.numero);
    const cle = `${relative(DOSSIER, f)}:${statSync(f).mtimeMs}`;
    if (!interets[cle]) {
      const c = await contours(f);
      interets[cle] = pointInteret(c.pixels, c.largeur, c.hauteur);
    }
    im.interet = interets[cle];
  }
  json(fInterets, interets);
  const plan0 = planifier(cal.images.map((im) => im.interet), ic.mouvements);
  // Image réutilisée (même fichier pour deux scènes) : mouvement différent de l'original pour ne pas faire doublon
  const empreintes = cal.images.map((im) => createHash("sha1").update(readFileSync(imageDe(im.numero))).digest("hex"));
  const doublons = differencierDoublons(plan0, empreintes, cal.images.map((im) => im.interet), ic.mouvements);
  const plan = doublons.plan;
  for (const c of doublons.changes) cal.alertes.push(`image ${cal.images[c.index].numero} = image ${cal.images[c.original].numero} (même fichier) : mouvement « ${NOMS[c.type]} » pour ne pas faire doublon`);
  // Dernière image (la question) : zoom lent vers le visage de la pie, localisé par Claude (vision, abonnement) et mis
  // en cache ; sans pie détectée, vers le haut du point d'intérêt
  const dernier = cal.images.length - 1;
  const fDernier = imageDe(cal.images[dernier].numero);
  const cleVisage = `visage:${relative(DOSSIER, fDernier)}:${statSync(fDernier).mtimeMs}`;
  if (!(cleVisage in interets)) interets[cleVisage] = await localiserVisage(fDernier);
  json(fInterets, interets);
  const visage = interets[cleVisage] ?? { x: cal.images[dernier].interet.x, y: Math.max(0.2, cal.images[dernier].interet.y - 0.15) };
  plan[dernier] = zoomVisage(visage, ic.mouvements);
  cal.alertes.push(`image ${cal.images[dernier].numero} (dernière) : zoom lent vers le visage ${interets[cleVisage] ? "" : "(pie non trouvée, vers le haut du point d'intérêt) "}jusqu'à ${Math.round((ic.mouvements.zoomVisage ?? 1.3) * 100)} %`);
  const clips = cal.images.map((im, i) => {
    const derniere = i === cal.images.length - 1;
    const o = { image: imageDe(im.numero), frames: im.frames + (derniere ? 0 : fonduF), mouvement: plan[i], fps };
    return { ...im, ...o, fichier: join(CACHE, "clips", `${String(im.numero).padStart(2, "0")}-${empreinteClip(o)}.mp4`), ecran: im.frames };
  });
  json(join(SORTIE, "calage.json"), { totalFrames: cal.totalFrames, fps, images: clips.map(({ fichier, image, ...c }) => c), ecartees: cal.ecartees, alertes: cal.alertes });
  etape(`calage : ${clips.length} images gardées, ${cal.ecartees.length} écartées, ${cal.alertes.length} remarque(s)`);

  // --- Étape D : clips zoomés (en cache), sous-titres, assemblage ---
  const aRendre = clips.filter((c) => !existsSync(c.fichier));
  await enParallele(aRendre.map((c) => () => rendreClip({ ...c, sortie: c.fichier, largeur, hauteur })), 3);
  etape(`clips : ${aRendre.length} rendus, ${clips.length - aRendre.length} en cache`);

  const st = cfg.sousTitres;
  const mots = motsDepuis(al);
  const totalS = cal.totalFrames / fps;
  const ecr = minuterEcrans(ecrans(mots, { motsMax: st.motsMax, caracteresMax: st.caracteresMax }), { tenue: st.tenue, finVideo: totalS });
  const { ass, lignes } = sousTitresAss(ecr, st, { largeur, hauteur });
  const fichierAss = join(SORTIE, "sous-titres.ass");
  writeFileSync(fichierAss, ass);

  // Déclic (option) : petit son synthétisé une fois, placé juste avant chaque phrase choisie
  const declic = join(ICI, "sons", "declic.wav");
  if (!existsSync(declic)) {
    mkdirSync(dirname(declic), { recursive: true });
    await ffmpeg(["-f", "lavfi", "-i", "aevalsrc='0.7*sin(2*PI*2300*t)*exp(-70*t)+0.5*(random(0)*2-1)*exp(-260*t)':s=48000:d=0.15", "-ac", "1", declic]);
  }
  const tempsDeclics = reperer(al, cfg.sfx.phrases).map((p) => Math.max(0, al.character_start_times_seconds[p.debut] - cfg.sfx.avance));

  const pistes = (existsSync(join(DOSSIER, "musique")) ? readdirSync(join(DOSSIER, "musique")) : []).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f));
  const musique = typeof arg("musique") === "string" ? resolve(arg("musique")) : pistes.length ? join(DOSSIER, "musique", pistes[0]) : null;

  const versions = transitions.map((t) => ({ nom: t, transition: t, musique, declics: false }));
  if (argv.includes("--sfx")) versions.push({ nom: `${transitions.at(-1)}-sfx`, transition: transitions.at(-1), musique, declics: true });
  if (musique) versions.push({ nom: "sans-musique", transition: transitions.at(-1), musique: null, declics: false });

  for (const v of versions) {
    const sortie = join(SORTIE, `${v.nom}.mp4`);
    await assembler({
      clips: clips.map((c) => ({ fichier: rel(c.fichier), frames: c.ecran })),
      transition: v.transition,
      fondu: fonduF,
      fps,
      totalFrames: cal.totalFrames,
      voix: rel(voixMp3),
      declics: v.declics ? { fichier: rel(declic), temps: tempsDeclics, volumeDb: cfg.sfx.volumeDb } : null,
      musique: v.musique,
      mix: cfg.musique,
      ass: rel(fichierAss),
      polices: "polices",
      sortie,
      cwd: ICI,
      lufs: cfg.video.lufs,
    });
    etape(`${v.nom}.mp4 rendu`);
  }

  // --- Contrôles ---
  const reference = join(SORTIE, `${versions.find((v) => v.transition === "fondu")?.nom ?? versions[0].nom}.mp4`);
  await planche({ video: rel(reference), sortie: join(SORTIE, "controle.jpg"), pas: 2, duree: totalS, police: `polices/${st.fichierPolice}`, cwd: ICI });

  const verifs = [];
  const attendu = finVoix + ic.finTenue;
  for (const v of versions) {
    const p = await sonder(join(SORTIE, `${v.nom}.mp4`));
    const d = Number(p.format.duration);
    const vs = p.streams.find((s) => s.codec_type === "video");
    const ok = Math.abs(d - attendu) <= 0.05 && vs.width === largeur && vs.height === hauteur;
    const a = p.streams.find((x) => x.codec_type === "audio");
    verifs.push(`${ok && a ? "OK" : "ÉCART"} ${v.nom}.mp4 : ${d.toFixed(2)} s (voix + ${ic.finTenue} s = ${attendu.toFixed(2)} s), ${vs.width}×${vs.height}, ${vs.codec_name}, ${vs.r_frame_rate} i/s, ${a?.codec_name ?? "pas d'audio"}`);
  }
  const chevauchements = ecr.filter((e, i) => ecr[i + 1] && e.fin > ecr[i + 1].debut + 1e-6).length;
  // Largeur estimée (Montserrat ExtraBold en capitales : ≈ 0,45 em par caractère, mesuré sur une image)
  const dispo = largeur - st.margeG - st.margeD;
  const larges = ecr.filter((e) => e.mots.join(" ").length * st.taille * st.largeurParCaractere > dispo);
  verifs.push(`${chevauchements ? "ÉCART" : "OK"} sous-titres : ${ecr.length} écrans, ${chevauchements} chevauchement(s)`);
  verifs.push(`${larges.length ? "À VOIR" : "OK"} largeur estimée des sous-titres ≤ ${dispo} px${larges.length ? ` (sauf : ${larges.map((e) => e.mots.join(" ")).join(" | ")})` : ""}`);
  const ordre = clips.every((c, i) => !i || c.numero > clips[i - 1].numero);
  const toutes = clips.length + cal.ecartees.length === prompts.length;
  verifs.push(`${ordre && toutes ? "OK" : "ÉCART"} images : ${clips.length} gardées + ${cal.ecartees.length} écartées = ${prompts.length}, dans l'ordre`);
  const repetes = clips.filter((c, i) => i && c.mouvement.type === clips[i - 1].mouvement.type).length;
  verifs.push(`${repetes ? "ÉCART" : "OK"} mouvements : ${new Set(clips.map((c) => c.mouvement.type)).size} types, ${repetes} répétition(s) d'affilée`);

  const cout = existsSync(brutCout) ? JSON.parse(readFileSync(brutCout, "utf8")) : null;
  const md = `# Montage ${video}

Généré le ${new Date().toLocaleString("fr-FR")}. Fichiers dans \`sortie/\`.

## Voix
- ${voixCfg.nom} (\`${voixCfg.id}\`), ${voixCfg.modele}, réglages ${JSON.stringify(voixCfg.reglages)}.
- ${finVoix.toFixed(2)} s, ${mesure.mots} mots, **${mesure.motsParSeconde} mots/s** (visé ${voixCfg.debitVise}). Pauses ramenées à ${voixCfg.pauseMax} s au plus (${serre.coupes.length} coupes de silence).
- Coût : ${cout ? `${cout.consommes} caractères décomptés pour ${cout.prevus} caractères de texte (solde avant : ${cout.soldeAvant} / ${cout.limite})` : "voix en cache"}.

## Versions
${versions.map((v) => `- \`${v.nom}.mp4\` : ${v.transition}${v.musique ? ", musique" : ", sans musique"}${v.declics ? `, déclics à ${tempsDeclics.map((t) => t.toFixed(2) + " s").join(" et ")}` : ""}`).join("\n")}
${musique ? "" : "- Pas de musique : `musique/` est vide (la version « sans-musique » serait identique, non produite).\n"}
## Contrôles
${verifs.map((v) => `- ${v}`).join("\n")}

## Images écartées (durée minimale ${ic.dureeMin} s)
${cal.ecartees.length ? cal.ecartees.map((e) => `- ${e.numero} « ${e.titre} »${e.titre === e.phrase ? "" : ` (phrase : « ${e.phrase} »)`} : ${e.raison === "suite" ? "suite écartée" : "phrase trop courte, couverte par l'image voisine"}`).join("\n") : "- Aucune."}

## Remarques de calage
${cal.alertes.length ? cal.alertes.map((a) => `- ${a}`).join("\n") : "- Aucune."}

## Calage des images
| # | Phrase | Début | Durée | Mouvement |
|---|---|---|---|---|
${clips.map((im) => `| ${im.numero} | ${im.titre} | ${(im.debut / fps).toFixed(2)} s | ${(im.ecran / fps).toFixed(2)} s | ${NOMS[im.mouvement.type]} |`).join("\n")}

## Sous-titres
${lignes.map((l) => `${l.debut.toFixed(2)}–${l.fin.toFixed(2)} ${l.mots.join(" ").toLocaleUpperCase("fr-FR")}${l.orUtilise ? " ★" : ""}`).join("  \n")}
`;
  writeFileSync(join(SORTIE, "rapport.md"), md);
  etape("contrôles :");
  for (const v of verifs) console.log(`  ${v}`);
  for (const e of cal.ecartees) console.log(`  − écartée ${e.numero} « ${e.titre} »${e.titre === e.phrase ? "" : ` (« ${e.phrase} »)`}`);
  if (cal.alertes.length) for (const a of cal.alertes) console.log(`  · ${a}`);
  console.log(`→ ${SORTIE}`);
}
