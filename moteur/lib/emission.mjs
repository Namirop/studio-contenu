// moteur/lib/emission.mjs
// Plan à sec (dry-run) de l'émission : pour chaque tâche × contenu × candidat × mode, estime les
// tokens d'entrée/sortie et le coût, à partir du jeu figé (formats, durées, nombres d'images). Sert
// de point de contrôle avant toute dépense. Le runner d'émission réel réutilise la sélection des
// contenus et les tailles calculées ici.

import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { taches } from "./taches.mjs";

// Prix OpenRouter vérifiés (USD / million de tokens), palier retenu (Flex pour Gemini).
export const PRIX = {
  "anthropic/claude-haiku-4.5": { in: 1.0, out: 5.0 },
  "anthropic/claude-sonnet-5": { in: 2.0, out: 10.0 },
  "openai/gpt-5.6-luna": { in: 0.2, out: 1.2 },
  "google/gemini-3.7-flash": { in: 0.375, out: 1.875 },
  "google/gemini-3.1-pro-preview": { in: 2.0, out: 12.0 },
  "qwen/qwen3-vl-32b-instruct": { in: 0.104, out: 0.416 },
  "qwen/qwen3.8-omni-flash": { in: 0.15, out: 0.47 },
};

// Estimations de tokens (ordres de grandeur, affinés au coût réel à l'émission).
const TOK_IMAGE = 600; // une image 512 px verticale
const TOK_MOSAIQUE = 1400; // mosaïque 3×3 (768 px de large)
const TOK_VIDEO_PAR_S = 130; // vidéo native, ~média_resolution moyenne
const tokTexte = (mots) => Math.round(mots * 1.3); // ~1,3 token/mot
const tokTranscription = (dureeS) => tokTexte((dureeS || 0) * 2.5); // ~2,5 mots/s
const PROMPT_TOK = 250; // consigne de tâche

const dureeDe = (e) => e.mesures?.duree_s ?? 0;
const nbImagesCarrousel = (dataDir, id) => {
  const d = join(dataDir, "images", id);
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".jpg")).length : 0;
};
const imagesT3 = (dureeS) => Math.min(60, Math.max(1, Math.ceil((dureeS || 0) / 2))); // 1 img/2 s, 60 max

/** Sélectionne les contenus par tâche depuis le jeu figé. */
export function contenusParTache(jeu) {
  const videos = jeu.filter((e) => e.format === "video");
  const carrousels = jeu.filter((e) => e.format === "carrousel");
  const principaux = jeu.filter((e) => e.role === "reussite" || e.role === "flop");
  const reussites = principaux.filter((e) => e.role === "reussite").sort((a, b) => (b.ratioMediane ?? 0) - (a.ratioMediane ?? 0));
  const flops = principaux.filter((e) => e.role === "flop").sort((a, b) => (a.ratioMediane ?? 9) - (b.ratioMediane ?? 9));
  return {
    t1: jeu, // tous
    t2: jeu, // tous
    // T3 : 4 réussites + 4 flops des principaux + 2 carrousels.
    t3: [...reussites.slice(0, 4), ...flops.slice(0, 4), ...carrousels.slice(0, 2)],
    // T4 : 8 contenus les plus commentés.
    t4: [...jeu].sort((a, b) => (b.commentaires ?? 0) - (a.commentaires ?? 0)).slice(0, 8),
    videos,
    carrousels,
  };
}

/** Tokens d'entrée estimés d'un contenu pour une tâche/mode. */
function tokEntree(tache, mode, entree, e, dataDir) {
  const carr = e.format === "carrousel";
  if (tache === "t1") {
    const img = carr ? Math.min(nbImagesCarrousel(dataDir, e.id) || 5, 8) * TOK_IMAGE : TOK_IMAGE;
    return PROMPT_TOK + tokTranscription(dureeDe(e)) + 40 + img;
  }
  if (tache === "t2") {
    if (mode === "a") return PROMPT_TOK + (carr ? TOK_IMAGE : 9 * TOK_IMAGE) + 25;
    if (mode === "b") return PROMPT_TOK + (carr ? TOK_IMAGE : TOK_MOSAIQUE) + 25;
    if (mode === "c") return PROMPT_TOK + 3 * TOK_VIDEO_PAR_S; // 0–3 s natif
  }
  if (tache === "t3") {
    if (entree === "images") return PROMPT_TOK + imagesT3(dureeDe(e)) * TOK_IMAGE + tokTranscription(dureeDe(e));
    return PROMPT_TOK + Math.round(dureeDe(e) * TOK_VIDEO_PAR_S); // vidéo native
  }
  if (tache === "t4") return PROMPT_TOK + 30 * 50; // 30 commentaires ~50 tok
  return PROMPT_TOK;
}

/** Plan à sec complet : lignes par tâche × candidat × mode, avec appels, tokens et coût estimé. */
export function planAsec(jeu, dataDir) {
  const sel = contenusParTache(jeu);
  const lignes = [];
  for (const t of Object.values(taches)) {
    const contenus = sel[t.id];
    for (const c of t.candidats) {
      const modes = t.id === "t2" ? c.modes : [c.entree ?? null];
      for (const mode of modes) {
        // T2 mode c = vidéo : seulement sur les vidéos. Sinon tous les contenus de la tâche.
        const cible = t.id === "t2" && mode === "c" ? contenus.filter((e) => e.format === "video") : contenus;
        let tin = 0;
        for (const e of cible) tin += tokEntree(t.id, mode, c.entree, e, dataDir);
        const tout = cible.length * t.maxSortie;
        const prix = PRIX[c.modele];
        const cout = (tin * prix.in + tout * prix.out) / 1e6;
        lignes.push({
          tache: t.id,
          colonne: `${c.id}${mode ? `:${mode}` : ""}`,
          modele: c.modele,
          flex: !!c.flex,
          appels: cible.length,
          tokIn: tin,
          tokOut: tout,
          coutUsd: cout,
        });
      }
    }
  }
  const total = lignes.reduce((s, l) => s + l.coutUsd, 0);
  return { lignes, total };
}
