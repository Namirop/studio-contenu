// moteur/lib/runner.mjs
// Runner d'émission : prépare les entrées (transcription Groq, frames T3), construit les messages
// par tâche/mode/contenu, appelle chaque candidat (cache idempotent, coût réel, disjoncteur,
// reasoning Gemini + budget élargi), et stocke les sorties. Un échec de format disqualifie le
// candidat pour la tâche ; une indisponibilité est notée, ne disqualifie pas.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { appelerTache } from "./modeles.mjs";
import { ErreurFormat, ErreurIndispo } from "./openrouter.mjs";
import { construireMessages, decouperVideo } from "./entrees.mjs";
import { analyser } from "./extraction.mjs";
import { taches } from "./taches.mjs";
import { creerCache } from "./cache.mjs";
import { codeLangue } from "./langue-parlee.mjs";
import { segmentsFins } from "./segments.mjs";

const REASONING_HEADROOM = 2500; // marge de sortie pour les tokens de raisonnement (Gemini)

const jpgs = (dossier) =>
  existsSync(dossier) ? readdirSync(dossier).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(dossier, f)) : [];

const transcriptionTexte = (segs) => (segs ?? []).map((s) => `[${s.start ?? 0}s] ${s.text}`).join("\n") || "(aucune)";

/**
 * Texte parlé sur les 0–3 s, reconstruit depuis les mots horodatés de Whisper. Les tokens portent
 * leur propre espace de tête (" Je", " ne", "'est") : on les concatène SANS séparateur, puis on
 * normalise les espaces. Rend "" si aucun mot avant 3 s.
 */
export function texte0_3DepuisMots(mots) {
  return (mots ?? [])
    .filter((m) => (m.start ?? 9) < 3)
    .map((m) => m.word)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

// --- Préparation --------------------------------------------------------------------------------

/** Transcrit une vidéo (Groq large-v3) une fois, mise en cache dans analyse/{id}.json. */
export async function transcrire(dataDir, contenu, racineVideo) {
  if (contenu.format !== "video") return null;
  const chemin = join(dataDir, "analyse", `${contenu.id}.json`);
  if (existsSync(chemin)) return JSON.parse(readFileSync(chemin, "utf8"));
  const { mesures, debit } = await analyser({
    video: join(dataDir, "videos", `${contenu.id}.mp4`),
    sortieDir: join(dataDir, "extraction", contenu.id),
    racineVideo,
    reglages: { transcrire: true },
  });
  const mots = mesures.transcription_mots ?? [];
  const segs = segmentsFins(mesures.transcription ?? [], mots);
  // Hook 0–3 s : depuis les mots horodatés si on les a (OpenRouter segmente en blocs de ~30 s, trop
  // grossier), sinon depuis les segments (Groq les rend déjà fins). Segment unique {0,3,texte}.
  const texte03 = mots.length ? texte0_3DepuisMots(mots) : null;
  const segments_0_3 = texte03 != null
    ? (texte03 ? [{ start: 0, end: 3, text: texte03 }] : [])
    : segs.filter((s) => (s.start ?? 0) < 3);
  const analyse = {
    id: contenu.id,
    duree_s: mesures.duree_s,
    debit,
    musique: mesures.musique,
    backend: mesures.transcription_backend ?? null, // "openrouter" | "groq" | "groq(secours)" | null
    langue_parlee: codeLangue(mesures.transcription_langue),
    transcription: segs,
    texte_complet: segs.map((s) => s.text).join(" ").trim(),
    segments_0_3,
    // Mesures sans LLM (détection de plans ffmpeg) : rythme des images, gratuit (projets « format » §6).
    mesures: {
      nb_plans: mesures.nb_plans ?? null, coupes: mesures.coupes ?? null, coupes_par_s: mesures.coupes_par_s ?? null,
      coupes_par_min: mesures.coupes_par_min ?? null, coupes_hook: mesures.coupes_hook ?? null,
      largeur: mesures.largeur ?? null, hauteur: mesures.hauteur ?? null, a_audio: mesures.a_audio ?? null,
    },
  };
  mkdirSync(join(dataDir, "analyse"), { recursive: true });
  writeFileSync(chemin, JSON.stringify(analyse, null, 1));
  return analyse;
}

/**
 * Extrait les frames T3 (≈ 1 img/2 s, 60 max) d'une vidéo, en cache sur disque. Rend leurs chemins.
 * fps = min(0.5, 60/durée) : sans le second terme, `--max-frames 60` à 0,5 fps coupait à 120 s et
 * privait les colonnes « images » des dernières secondes des vidéos > 120 s (bug repéré à l'Arrêt B).
 */
export function framesT3(dataDir, contenu, racineVideo, python = "python") {
  const dossier = join(dataDir, "extraction", contenu.id, "t3");
  const existant = jpgs(dossier);
  if (existant.length) return existant;
  mkdirSync(dossier, { recursive: true });
  const duree = contenu.mesures?.duree_s ?? 0;
  const fps = duree > 0 ? Math.min(0.5, 60 / duree) : 0.5;
  execFileSync(
    python,
    [join(racineVideo, "video", "vendor", "claude-video", "frames.py"),
      join(dataDir, "videos", `${contenu.id}.mp4`), dossier,
      "--fps", String(fps), "--max-frames", "60", "--resolution", "512", "--no-dedup"],
    { stdio: ["ignore", "ignore", "pipe"], maxBuffer: 8 * 1024 * 1024 },
  );
  return jpgs(dossier);
}

// --- Construction des entrées par tâche ---------------------------------------------------------

function coverImage(dataDir, contenu) {
  if (contenu.format === "carrousel") return jpgs(join(dataDir, "images", contenu.id))[0];
  return join(dataDir, "extraction", contenu.id, "hook", "frame_0001.jpg");
}

function entree(tache, mode, contenu, ctx) {
  const { dataDir, analyse } = ctx;
  const carr = contenu.format === "carrousel";
  const legende = contenu.texte || "(aucune)";
  if (tache === "t1") {
    const texte = `Légende : ${legende}\nTranscription horodatée :\n${carr ? "(carrousel : pas de parole)" : transcriptionTexte(analyse?.transcription)}`;
    const medias = carr
      ? jpgs(join(dataDir, "images", contenu.id)).map((c) => ({ type: "image", chemin: c }))
      : [{ type: "image", chemin: coverImage(dataDir, contenu) }];
    return { texte, medias };
  }
  if (tache === "t2") {
    const t03 = carr ? "(carrousel)" : transcriptionTexte(analyse?.segments_0_3);
    const texte = `Transcription 0–3 s :\n${t03}`;
    if (carr) return { texte, medias: [{ type: "image", chemin: coverImage(dataDir, contenu) }] };
    if (mode === "a") return { texte, medias: jpgs(join(dataDir, "extraction", contenu.id, "hook")).map((c) => ({ type: "image", chemin: c })) };
    if (mode === "b") return { texte, medias: [{ type: "image", chemin: join(dataDir, "extraction", contenu.id, "mosaique.jpg") }] };
    if (mode === "c") {
      const clip = decouperVideo(join(dataDir, "videos", `${contenu.id}.mp4`), join(dataDir, "extraction", contenu.id, "clip_0_3.mp4"), 0, 3);
      return { texte, medias: [{ type: "video", chemin: clip }] };
    }
  }
  if (tache === "t3") {
    if (contenu.format === "carrousel" || ctx.entreeT3 === "images") {
      const imgs = carr ? jpgs(join(dataDir, "images", contenu.id)) : framesT3(dataDir, contenu, ctx.racineVideo, ctx.python);
      const texte = `Légende : ${legende}\nTranscription complète :\n${carr ? "(carrousel)" : transcriptionTexte(analyse?.transcription)}`;
      return { texte, medias: imgs.map((c) => ({ type: "image", chemin: c })) };
    }
    // vidéo native
    return { texte: `Légende : ${legende}`, medias: [{ type: "video", chemin: join(dataDir, "videos", `${contenu.id}.mp4`) }] };
  }
  if (tache === "t4") {
    const coms = ctx.commentaires?.[contenu.id]?.commentaires ?? [];
    const liste = coms.map((c, i) => `${i}. ${c.texte}`).join("\n");
    return { texte: `Commentaires (index. texte) :\n${liste}`, medias: [] };
  }
  return { texte: "", medias: [] };
}

// --- Boucle d'émission --------------------------------------------------------------------------

/**
 * Émet une tâche : pour chaque contenu × candidat (× mode/entrée), appelle le modèle, valide,
 * met en cache, journalise le coût réel. Rend le journal (statuts, coûts, disqualifications).
 */
export async function emettreTache({ tache, contenus, ctx, cle, budget, disjoncteur, cache, sortieDir, estimations = {}, filtreCandidats = null, filtreModes = null, disqualifierSurFormat = true }) {
  const t = taches[tache];
  const journal = [];
  for (const c of t.candidats) {
    // Pilote : un seul modèle retenu par niveau (et un seul mode pour T2). Le banc les laisse tous.
    if (filtreCandidats && !filtreCandidats.includes(c.id)) continue;
    const variantes = tache === "t2" ? c.modes : [c.entree ?? null];
    for (const mode of variantes) {
      if (filtreModes && mode && !filtreModes.includes(mode)) continue;
      const colonne = `${c.id}${mode ? `:${mode}` : ""}`;
      let disqualifie = false;
      let cumulCol = 0; // coût réel cumulé de la colonne (échecs compris) — surveillé par le disjoncteur
      const estimeCol = estimations[`${tache}:${colonne}`] ?? Infinity;
      for (const contenu of contenus) {
        // T2 mode c (vidéo) : vidéos seulement. T3 images/vidéo : géré via ctx.entreeT3.
        if (tache === "t2" && mode === "c" && contenu.format !== "video") continue;
        const cleCache = { contenu: contenu.id, modele: colonne, mode: tache, versionPrompt: t.version };
        if (disqualifie) {
          journal.push({ tache, colonne, id: contenu.id, statut: "disqualifie" });
          continue;
        }
        const dejaFait = cache.lire(cleCache);
        if (dejaFait) {
          journal.push({ tache, colonne, id: contenu.id, statut: "cache", cout: 0 });
          continue;
        }
        const ctxContenu = { ...ctx, entreeT3: c.entree, analyse: ctx.analyses?.[contenu.id] };
        const { texte, medias } = entree(tache, mode, contenu, ctxContenu);
        // Garde-fou : un média attendu mais absent (carrousel sans images téléchargées, frame vidéo
        // manquante) donnerait un chemin undefined → crash dans partImage/partVideo. On saute le
        // contenu et on le journalise (à retraiter une fois le média récupéré) au lieu d'interrompre
        // toute la passe. Incident du 30/09 : niveau 2 planté sur un carrousel in-niche sans images.
        if ((medias ?? []).some((m) => !m?.chemin || !existsSync(m.chemin))) {
          journal.push({ tache, colonne, id: contenu.id, statut: "media-manquant" });
          continue;
        }
        const prompt = typeof t.prompt === "function" ? t.prompt(ctx.niche) : t.prompt;
        const messages = construireMessages(prompt, texte, medias);
        const maxSortie = t.maxSortie + (c.reasoning ? REASONING_HEADROOM : 0);
        if (!budget.peut(0.0001)) {
          journal.push({ tache, colonne, id: contenu.id, statut: "budget-epuise" });
          return journal;
        }
        try {
          const r = await appelerTache("banc-candidats", { modele: c.modele, messages, schema: t.schema, schemaNom: t.schemaNom, maxSortie, flex: c.flex, reasoning: c.reasoning, retryFormat: 2 });
          const cout = r.coutUsd ?? 0;
          budget.ajouter("modeles", cout);
          cumulCol += cout;
          disjoncteur.verifierCout(colonne, estimeCol, cumulCol); // arrêt si la colonne dépasse son estimation de +50 %
          cache.ecrire(cleCache, r.valeur, cout);
          mkdirSync(join(sortieDir, tache), { recursive: true });
          writeFileSync(join(sortieDir, tache, `${contenu.id}__${colonne.replace(/:/g, "_")}.json`),
            JSON.stringify({ tache, colonne, id: contenu.id, modele: r.modele, provider: r.provider, coutUsd: cout, reessaisFormat: r.reessaisFormat ?? 0, valeur: r.valeur }, null, 1));
          journal.push({ tache, colonne, id: contenu.id, statut: "ok", cout, provider: r.provider, reessais: r.reessaisFormat ?? 0 });
        } catch (err) {
          if (err instanceof ErreurFormat) {
            // Banc : un échec de format écarte le candidat pour la tâche (comparaison équitable).
            // Pilote (modèle unique retenu) : on saute seulement CE contenu et on continue.
            if (disqualifierSurFormat) disqualifie = true;
            budget.ajouter("modeles", err.coutUsd ?? 0); // l'échec a coûté (tokens générés) : on le compte
            cumulCol += err.coutUsd ?? 0;
            disjoncteur.verifierCout(colonne, estimeCol, cumulCol);
            mkdirSync(join(sortieDir, "..", "echecs"), { recursive: true });
            writeFileSync(
              join(sortieDir, "..", "echecs", `${tache}_${colonne.replace(/:/g, "_")}_${contenu.id}.txt`),
              `finish_reason: ${err.raison ?? "?"}\nlongueur: ${(err.brut ?? "").length}\n\n${err.brut ?? ""}`,
            );
            journal.push({ tache, colonne, id: contenu.id, statut: "echec-format", detail: err.message.slice(0, 200) });
          } else if (err instanceof ErreurIndispo) {
            journal.push({ tache, colonne, id: contenu.id, statut: "indispo", detail: err.message.slice(0, 200) });
          } else {
            journal.push({ tache, colonne, id: contenu.id, statut: "erreur", detail: err.message.slice(0, 200) });
          }
        }
      }
    }
  }
  return journal;
}
