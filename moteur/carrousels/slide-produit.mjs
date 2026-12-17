// carrousels/slide-produit.mjs
// Texte et capture de la slide produit d'un post en DA b : un titre qui se lit comme un conseil de la liste, le corps
// « <ce qu'on colle> <ce que Kairn en fait> », et une question cadrée de la cible, en couleur dans un téléphone.
// Titres et questions tournent d'un post à l'autre : le rang du post dans sa langue, au calendrier du cycle, choisit
// lesquels (deux posts qui se suivent n'ont ni le même titre ni la même question). Réglages : produit.yaml.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { ASSETS_KAIRN } from "../lib/chemins.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { lireCycle } from "./plan.mjs";

/** Rang d'un sujet parmi les posts de sa langue dans le calendrier (ordre des jours puis des créneaux) ; null s'il n'y est pas. */
export function rangDuPost(cal, sujet, langue) {
  const posts = (cal?.jours ?? []).flatMap((j) => j.posts ?? []).filter((p) => p.langue === langue);
  const i = posts.findIndex((p) => p.sujet === sujet);
  return i === -1 ? null : i;
}

/** Rang stable tiré d'un texte, pour un post hors calendrier. */
const rangDuTexte = (t) => [...String(t ?? "")].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Questions cadrées disponibles pour la cible : la liste de produit.yaml, sinon les fichiers numérotés de la banque, sinon le repli. */
export function questionsDisponibles(reglages, codeLangue, dossier = ASSETS_KAIRN) {
  const liste = reglages.captures.questions?.length ? reglages.captures.questions : [];
  const presentes = liste.filter((f) => existsSync(join(dossier, f)));
  if (presentes.length) return presentes;
  const cible = reglages.cible ?? "lecteurs";
  const numerotees = [1, 2, 3].map((k) => `${cible}-${codeLangue}-question-cadree-${k}-mobile.png`).filter((f) => existsSync(join(dossier, f)));
  if (numerotees.length) return numerotees;
  return reglages.captures.question ? [reglages.captures.question] : [];
}

/**
 * Contenu de la slide produit d'un carrousel : { titre, corps, capture, rang }.
 * @param carrousel { langue, cible, plan?, sujet }
 * @param o.cal calendrier déjà lu (sinon le cycle 1) ; o.dossier banque des captures (tests)
 */
export function contenuProduit(carrousel, { cal = null, dossier = ASSETS_KAIRN } = {}) {
  const langue = carrousel.langue || "fr";
  const r = slideProduit("kairn", langue, carrousel.cible);
  let calendrier = cal;
  if (!calendrier && carrousel.plan) { try { calendrier = lireCycle("1"); } catch { calendrier = null; } }
  const rang = (carrousel.plan && rangDuPost(calendrier, carrousel.plan, langue)) ?? rangDuTexte(carrousel.plan || carrousel.sujet);
  const questions = questionsDisponibles(r, langue, dossier);
  return {
    titre: r.titres[rang % r.titres.length],
    corps: `${r.colle} ${r.suite}`,
    capture: questions.length ? questions[rang % questions.length] : null,
    rang,
  };
}

/** Pose le contenu de la slide produit sur le carrousel (titre, corps, capture) ; rend le carrousel. */
export function appliquerProduit(carrousel, o = {}) {
  const slide = carrousel.slides.find((s) => s.type === "produit" || s.type === "kairn");
  if (!slide) return carrousel;
  const c = contenuProduit(carrousel, o);
  slide.titre = [c.titre];
  slide.corps = c.corps;
  if (c.capture) slide.capture = c.capture;
  return carrousel;
}
