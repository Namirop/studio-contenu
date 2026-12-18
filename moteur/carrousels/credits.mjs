// carrousels/credits.mjs
// Lignes de crédit de la légende d'un carrousel : seulement les images sous licence CC BY (Commons, Wellcome), que la
// licence oblige à créditer. Les photos des banques (Unsplash, Pexafy) ne sont pas créditées (choix de Romain,
// 18/12/2026). Libellé par langue : langues/<code>.json.

import { insererAvantHashtags, separateur } from "./redaction.mjs";

/** Image affichée d'une slide : la candidate retenue, sauf si une image construite la remplace. */
const affichee = (s) => (s.image?.construite ? null : (s.image?.candidates || []).find((x) => x.id === s.image?.choisie) ?? null);

/** Lignes de crédit d'un carrousel : les illustrations CC BY. Pur. */
export function lignesCredits(carrousel, langue) {
  const D = langue.description;
  const images = carrousel.slides.map(affichee).filter(Boolean);
  const ccBy = [...new Set(images.filter((c) => c.licence && /^cc[ -]by|^attribution$/i.test(c.licence)).map((c) => `${c.auteur} (${c.licence})${c.source === "commons" ? ", via Wikimedia Commons" : ""}`))];
  return ccBy.length ? [`${D.illustrations} ${ccBy.join(separateur(langue))}.`] : [];
}

/** Une ligne de crédit déjà posée dans une légende (pour la remplacer). Une ancienne ligne Unsplash est retirée. */
const estCredit = (l, D) => l.startsWith(D.illustrations) || /\b(sur|on) Unsplash\.$/.test(l.trim());

/** Légende avec ses lignes de crédit à jour, posées avant les hashtags. Pur. */
export function poserCredits(description, lignes, langue) {
  const sans = description.split("\n").filter((l) => !estCredit(l, langue.description)).join("\n").replace(/\n{3,}/g, "\n\n");
  return lignes.reduce((d, l) => insererAvantHashtags(d, l), sans);
}
