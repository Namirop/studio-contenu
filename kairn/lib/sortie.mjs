// lib/sortie.mjs — écriture du dossier de sortie (slides.json, description.txt, credits.txt).

import { writeFileSync } from "node:fs";
import { join } from "node:path";

/** Slug de sujet pour un nom de dossier : minuscules, sans accents, tirets. */
export function slug(sujet) {
  return String(sujet)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 50) || "carrousel";
}

export function nomDossier(date, sujet) {
  return `${date}-${slug(sujet)}`;
}

/** credits.txt : photographe et lien de chaque image retenue. */
function texteCredits(carrousel) {
  const lignes = ["Crédits photos", "=============="];
  const parSource = new Set();
  carrousel.slides.forEach((s, i) => {
    const img = s.image;
    if (!img?.choisie) return;
    const c = (img.candidates || []).find((x) => x.id === img.choisie);
    if (!c) return;
    parSource.add(c.source);
    const lien = c.lienPhoto || c.lienAuteur || "";
    lignes.push(`Slide ${i + 1} — ${c.auteur} (${c.source})${lien ? ` — ${lien}` : ""}`);
  });
  lignes.push("");
  if (parSource.has("unsplash")) lignes.push("Photos via Unsplash (unsplash.com).");
  if (parSource.has("pexels")) lignes.push("Photos via Pexels (pexels.com).");
  return lignes.join("\n") + "\n";
}

/**
 * Écrit slides.json (état complet : contenu + images + candidates), description.txt, credits.txt.
 * slides.json est relu par la commande `remplacer` et par la génération de la planche.
 */
export function ecrireSortie(dossier, { carrousel, description }) {
  writeFileSync(join(dossier, "slides.json"), JSON.stringify(carrousel, null, 2));
  if (description != null) writeFileSync(join(dossier, "description.txt"), description.trim() + "\n");
  writeFileSync(join(dossier, "credits.txt"), texteCredits(carrousel));
}
