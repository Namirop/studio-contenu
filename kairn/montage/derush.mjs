// Dérush d'une vidéo face caméra : EDL JSON + rapport lisible.
//   node montage/derush.mjs --video videos/1 [--forcer 6:2,3:1] [--transcrire]
// Entrées (dans le dossier de la vidéo) : script.md (section « Script final », une ligne numérotée = un plan),
// rush/*.mp4, derush/transcription.json (sinon --transcrire : Groq, mot par mot).
// Sorties : derush/edl.json, derush/rapport.md. Règle : pour chaque ligne, la DERNIÈRE prise complète et fluide
// (--forcer <ligne>:<prise> impose une autre prise, numérotée à partir de 1 dans l'ordre du rush).
// Corrections d'orthographe des noms dits (Kairn…) : montage/corrections.json.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bornes, bornesVoix, enveloppe, pausesInternes, pausesVoix, retirer, texteDit, trouverPrises } from "./lib/derush.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const DOSSIER = join(ICI, "..", arg("video") ?? "");
if (!arg("video")) throw new Error("Usage : node montage/derush.mjs --video videos/1 [--forcer 6:2]");
const D = join(DOSSIER, "derush");
const r2 = (x) => Math.round(x * 100) / 100;
const tc = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;

// Script : lignes numérotées de la section « Script final »
const md = readFileSync(join(DOSSIER, "script.md"), "utf8");
const section = md.split(/^## /m).find((s) => s.startsWith("Script final"));
const lignes = [...(section ?? "").matchAll(/^\d+\.\s+(.+)$/gm)].map((m) => m[1].trim());
if (!lignes.length) throw new Error("script.md : aucune ligne numérotée sous « ## Script final »");

const rush = join(DOSSIER, "rush", readdirSync(join(DOSSIER, "rush")).find((f) => /\.(mp4|mov)$/i.test(f)));
const audio = join(D, "audio.mp3");
if (!existsSync(audio)) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", rush, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audio]);
if (argv.includes("--transcrire") || !existsSync(join(D, "transcription.json"))) execFileSync("node", [join(ICI, "transcrire.mjs"), audio, join(D, "transcription.json")], { stdio: "inherit" });
const { mots } = JSON.parse(readFileSync(join(D, "transcription.json"), "utf8"));

// Silences mesurés (−38 dB, ≥ 0,25 s) : ils calent les bornes mieux que Whisper, qui étire la fin des mots
const { stderr } = spawnSync("ffmpeg", ["-hide_banner", "-i", audio, "-af", "silencedetect=noise=-38dB:d=0.25", "-f", "null", "-"], { encoding: "utf8" });
const silences = [];
let ouvert = null;
for (const m of stderr.matchAll(/silence_(start|end): (-?[0-9.]+)/g)) {
  if (m[1] === "start") ouvert = Number(m[2]);
  else if (ouvert !== null) (silences.push({ debut: ouvert, fin: Number(m[2]) }), (ouvert = null));
}

// Corrections des erreurs de transcription : communes (montage/corrections.json) puis propres à la vidéo (derush/corrections.json)
const lireCorr = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {});
// Enveloppe d'énergie (10 ms) : la coupe se fait sur la voix, pas sur la fin des silences (qui garderait les inspirations)
const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", audio, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], { maxBuffer: 1 << 28 });
const db = enveloppe(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2));

const corrCommunes = lireCorr(join(ICI, "corrections.json"));
const corrVideo = lireCorr(join(D, "corrections.json"));
const corrections = { ...(corrCommunes.mots ?? {}), ...(corrVideo.mots ?? {}) };
const nomsPropres = [...(corrCommunes.nomsPropres ?? []), ...(corrVideo.nomsPropres ?? [])];
const forcees = Object.fromEntries((arg("forcer") ?? "").split(",").filter(Boolean).map((x) => x.split(":").map(Number)));

const reglages = existsSync(join(D, "reglages.json")) ? JSON.parse(readFileSync(join(D, "reglages.json"), "utf8")) : {};
const PAUSE_HESITATION = 1.0; // une pause interne plus longue = prise non fluide
const PAUSES_CUMULEES = 1.2; // ou des pauses internes qui totalisent plus (hésitation hachée en plusieurs silences)
const parLigne = trouverPrises(lignes, mots);
const edl = { source: rush.slice(DOSSIER.length + 1).replace(/\\/g, "/"), fps: 30, genereLe: new Date().toISOString(), regle: "dernière prise complète et fluide de chaque ligne", lignes: [], sequence: [] };

lignes.forEach((ligne, li) => {
  const prises = parLigne[li].map((c, k) => {
    const motsPrise = mots.slice(c.d, c.f + 1);
    const b = bornes(motsPrise, silences);
    const pauses = pausesInternes(b, silences, motsPrise);
    const complete = c.couverture >= 0.8 && c.debutOk && c.finOk;
    const total = pauses.reduce((a, p) => a + p.duree, 0);
    const hesitation = pauses.find((p) => p.duree > PAUSE_HESITATION) ?? (total > PAUSES_CUMULEES ? { duree: total, debut: pauses[0].debut, cumul: true } : null);
    return { numero: k + 1, ...b, motsPrise, pauses, complete, fluide: !hesitation, hesitation, couverture: c.couverture, texte: motsPrise.map((w) => w.mot).join(" ") };
  });
  if (!prises.length) throw new Error(`ligne ${li + 1} : aucune prise trouvée (« ${ligne} »)`);
  let retenue;
  let motif;
  if (forcees[li + 1]) {
    retenue = prises[forcees[li + 1] - 1];
    motif = "imposée (--forcer)";
  } else {
    retenue = [...prises].reverse().find((p) => p.complete && p.fluide);
    motif = "dernière prise complète et fluide";
    if (!retenue) (retenue = [...prises].reverse().find((p) => p.complete) ?? prises.at(-1)), (motif = "aucune prise à la fois complète et fluide : dernière complète");
  }
  // Coupe : bornes sur la voix (traîne plus longue sur la dernière ligne), pauses de plus de 0,35 s ramenées à ~0,22 s
  const derniere = li === lignes.length - 1;
  const bv = bornesVoix(db, retenue.motsPrise, { apres: derniere ? 0.45 : 0.22 });
  // Réglage à la main (derush/reglages.json, « raccourcirFin » : { ligne: secondes }) : regard qui part hors champ, geste…
  const raccourci = reglages.raccourcirFin?.[li + 1] ?? 0;
  if (raccourci) bv.fin = r2(bv.fin - raccourci);
  const coupes = pausesVoix(db, bv);
  const segments = retirer(bv, coupes);
  const texte = texteDit(ligne, retenue.motsPrise, corrections, nomsPropres);
  const ecartees = prises.filter((p) => p !== retenue).map((p) => ({
    numero: p.numero, debut: p.debut, fin: p.fin, texte: p.texte,
    raison: !p.complete ? `incomplète (${Math.round(p.couverture * 100)} % du texte)` : !p.fluide ? `hésitation de ${p.hesitation.duree.toFixed(1)} s ${p.hesitation.cumul ? "en plusieurs pauses, à partir de" : "au milieu,"} ${tc(p.hesitation.debut)}` : p.numero < retenue.numero ? "une prise plus récente est complète et fluide" : "prise plus récente que la retenue (choix imposé)",
  }));
  edl.lignes.push({
    numero: li + 1, script: ligne, texte: texte.map((w) => w.mot).join(" "),
    mots: texte.map((w) => ({ ...w, debut: r2(w.debut), fin: r2(w.fin) })),
    prise: { numero: retenue.numero, sur: prises.length, debut: bv.debut, fin: bv.fin, motif },
    segments, coupes: coupes.map((p) => ({ debut: r2(p.debut), fin: r2(p.fin), duree: r2(p.duree) })), ecartees,
  });
  for (const s of segments) edl.sequence.push({ ligne: li + 1, debut: s.debut, fin: s.fin });
});
edl.dureeMontee = r2(edl.sequence.reduce((a, s) => a + s.fin - s.debut, 0));
writeFileSync(join(D, "edl.json"), JSON.stringify(edl, null, 1));

// Rapport lisible
const L = [`# Dérush — ${DOSSIER.split(/[\\/]/).slice(-2).join("/")}`, "", `Source : \`${edl.source}\` (${tc(mots.at(-1).fin)} de parole). Règle : ${edl.regle} ; coupe sur la voix (seuil −42 dB) : début 0,06 s avant la voix, fin 0,22 s après la dernière trace de voix (−50 dB ; 0,45 s sur la dernière ligne), ce qui retire les inspirations ; pauses de plus de 0,35 s ramenées à 0,22 s ; une pause de plus de ${PAUSE_HESITATION} s, ou des pauses qui totalisent plus de ${PAUSES_CUMULEES} s, rendent une prise non fluide. **Durée montée : ${edl.dureeMontee.toFixed(1)} s.**`, ""];
L.push("| # | Ligne du script | Prise retenue | Timecodes (rush) | Durée gardée | Coupes internes | Prises écartées |", "|---|---|---|---|---|---|---|");
for (const l of edl.lignes) {
  const garde = l.segments.reduce((a, s) => a + s.fin - s.debut, 0);
  L.push(`| ${l.numero} | ${l.script} | ${l.prise.numero} sur ${l.prise.sur} | ${tc(l.prise.debut)} → ${tc(l.prise.fin)} | ${garde.toFixed(2)} s | ${l.coupes.length ? l.coupes.map((c) => `${c.duree.toFixed(2)} s à ${tc(c.debut)}`).join(", ") : "—"} | ${l.ecartees.length ? l.ecartees.map((e) => `n° ${e.numero} (${tc(e.debut)}) : ${e.raison}`).join(" ; ") : "—"} |`);
}
L.push("", "## Texte des sous-titres (la prise fait foi)", "", "Les mots dits qui diffèrent du script sont en **gras** ; ceux corrigés d'une erreur de transcription en *italique*.", "");
for (const l of edl.lignes) L.push(`${l.numero}. ${l.mots.map((w) => (w.source === "dit" ? `**${w.mot}**` : w.source === "correction" ? `*${w.mot}*` : w.mot)).join(" ")}`);
L.push("", "## Prises écartées, mot pour mot", "");
for (const l of edl.lignes) for (const e of l.ecartees) L.push(`- ligne ${l.numero}, prise ${e.numero} (${tc(e.debut)} → ${tc(e.fin)}) : « ${e.texte} » — ${e.raison}`);
writeFileSync(join(D, "rapport.md"), L.join("\n") + "\n");
console.log(`EDL : ${edl.lignes.length} lignes, ${edl.sequence.length} segments, ${edl.dureeMontee.toFixed(1)} s montées → ${join(D, "edl.json")}`);
