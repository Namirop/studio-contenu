// carrousels/credits.mjs
// Lignes de crédit de la légende d'un carrousel : les images sous licence CC BY (Commons, Wellcome) et les photos
// Unsplash (« Photos : Annie Spratt sur Unsplash. », règle de leur API). Libellés par langue : langues/<code>.json.

import { insererAvantHashtags, separateur } from "./redaction.mjs";

/** Image affichée d'une slide : la candidate retenue, sauf si une image construite la remplace. */
const affichee = (s) => (s.image?.construite ? null : (s.image?.candidates || []).find((x) => x.id === s.image?.choisie) ?? null);

/** Noms joints à la française ou à l'anglaise : « A, B et C ». Pur. */
const joindre = (noms, et) => (noms.length < 2 ? noms.join("") : `${noms.slice(0, -1).join(", ")} ${et} ${noms.at(-1)}`);

/** Lignes de crédit d'un carrousel, dans l'ordre : illustrations CC BY, puis photos Unsplash. Pur. */
export function lignesCredits(carrousel, langue) {
  const D = langue.description;
  const images = carrousel.slides.map(affichee).filter(Boolean);
  const ccBy = [...new Set(images.filter((c) => c.licence && /^cc[ -]by|^attribution$/i.test(c.licence)).map((c) => `${c.auteur} (${c.licence})${c.source === "commons" ? ", via Wikimedia Commons" : ""}`))];
  const unsplash = [...new Set(images.filter((c) => c.source === "unsplash").map((c) => c.auteur))];
  return [
    ...(ccBy.length ? [`${D.illustrations} ${ccBy.join(separateur(langue))}.`] : []),
    ...(unsplash.length ? [(unsplash.length > 1 ? D.unsplash.plusieurs : D.unsplash.une).replace("{auteurs}", joindre(unsplash, D.unsplash.et))] : []),
  ];
}

/** Une ligne de crédit déjà posée dans une légende (pour la remplacer). */
const estCredit = (l, D) => l.startsWith(D.illustrations) || /\b(sur|on) Unsplash\.$/.test(l.trim());

/** Légende avec ses lignes de crédit à jour, posées avant les hashtags. Pur. */
export function poserCredits(description, lignes, langue) {
  const sans = description.split("\n").filter((l) => !estCredit(l, langue.description)).join("\n").replace(/\n{3,}/g, "\n\n");
  return lignes.reduce((d, l) => insererAvantHashtags(d, l), sans);
}
