// lib/sortie.mjs — écriture du dossier de sortie (slides.json, description.txt, credits.txt et,
// pour le type science, sources.md). Les sorties sont rangées par langue : sorties/<langue>/….

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chargerReferences, controlerScience } from "./references.mjs";
import { estSlideProduit } from "./gabarit.mjs";
import { cheminsCompte } from "../lib/chemins.mjs";

/** Slug de sujet pour un nom de dossier : minuscules, sans accents, tirets. */
export function slug(sujet) {
  return String(sujet)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .replace(/^(.{0,60})(-.*)?$/, "$1") // coupe à 60 caractères au plus, sur une limite de mot
    .slice(0, 60) || "carrousel";
}

export function nomDossier(date, sujet) {
  return `${date}-${slug(sujet)}`;
}

/** Dossier de sortie d'un carrousel : sorties/<langue>/<date>-<sujet>. */
export function dossierSortie(racine, langue, date, sujet) {
  return join(cheminsCompte("kairn").sorties, langue, nomDossier(date, sujet));
}

const SOURCES_IMAGES = {
  unsplash: "Photos via Unsplash (unsplash.com).",
  pexels: "Photos via Pexels (pexels.com).",
  pixabay: "Photos via Pixabay (pixabay.com), Pixabay Content License.",
  flickr: "Photos via Flickr (flickr.com), licences indiquées par image. This product uses the Flickr API but is not endorsed or certified by SmugMug, Inc.",
  openverse: "Photos du domaine public ou CC0 trouvées avec Openverse (openverse.org), page d'origine indiquée par image.",
  wellcome: "Planches anciennes de la Wellcome Collection (wellcomecollection.org), licences indiquées par image.",
  commons: "Illustrations via Wikimedia Commons (commons.wikimedia.org), licences indiquées par image.",
};

/** credits.txt : auteur, licence (Commons) et lien de chaque image retenue. */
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
    const licence = c.licence ? `, ${c.licence}` : "";
    lignes.push(`Slide ${i + 1} — ${c.auteur} (${c.source}${licence})${lien ? ` — ${lien}` : ""}`);
  });
  lignes.push("");
  for (const s of ["unsplash", "pexels", "pixabay", "flickr", "openverse", "wellcome", "commons"]) if (parSource.has(s)) lignes.push(SOURCES_IMAGES[s]);
  return lignes.join("\n") + "\n";
}

const lignesTexte = (v) => (Array.isArray(v) ? v.join(" ") : v || "");
const sansMarques = (s) => String(s || "").replace(/\*([^*]+)\*/g, "$1");

/** sources.md : pour chaque slide, l'affirmation et la référence qui la soutient (à relire avant publication). */
export function texteSources(carrousel, racine) {
  const biblio = chargerReferences(racine);
  const { erreurs, alertes } = controlerScience(carrousel, racine);
  const out = [
    `# Sources — ${carrousel.sujet} (${carrousel.langue})`,
    "",
    "À relire avant publication. Pour chaque slide : ce qu'elle affirme (texte tel que publié), la",
    "référence qui le soutient, ce que cette référence établit et ce qu'il ne faut pas en tirer.",
    "Bibliographie fermée : `science/references.json` (DOI vérifiés par `scripts/verifier-references.mjs`).",
    "",
  ];
  const citees = new Map();
  carrousel.slides.forEach((s, i) => {
    const n = i + 1;
    if (s.type === "couverture") {
      out.push(`## Slide ${n} — couverture`, "", `> ${lignesTexte(s.titre)}`, "",
        "Accroche, pas d'affirmation à sourcer en propre : chaque mécanisme annoncé est sourcé sur sa slide.", "");
      return;
    }
    if (s.type === "tier") {
      out.push(`## Slide ${n} — tier list`, "", ...s.rangs.map((r) => `- **${r.rang}** : ${r.items.join(", ")}`), `- *${s.case}*`, "",
        "Classement : un jugement appuyé sur les études ci-dessous et justifié rang par rang sur les slides",
        "suivantes. Il se discute (c'est le but) ; il ne doit rien affirmer que ces études ne soutiennent pas.", "");
      for (const id of s.refs || []) {
        const r = biblio.get(id);
        if (!r) { out.push(`- **Référence inconnue : ${id}**`); continue; }
        citees.set(id, r);
        out.push(`- **${r.court}** — ${r.etabli}`);
      }
      out.push("");
      return;
    }
    if (estSlideProduit(s)) {
      out.push(`## Slide ${n} — Kairn (reprend le #${s.renvoi})`, "",
        `> ${lignesTexte(s.titre)} ${s.corps ? sansMarques(s.corps) : `${sansMarques(s.rate)} / ${sansMarques(s.reussi)}`}`, "",
        "Slide produit : elle décrit ce que fait l'app (dépôt, questions, répétition espacée FSRS : une question",
        "ratée revient plus tôt, réussie revient plus tard — voir PRODUCT.md de l'app). Ce n'est pas une",
        "affirmation scientifique et elle ne s'appuie sur aucune étude.", "");
      return;
    }
    if (s.type === "fin") {
      out.push(`## Slide ${n} — fin`, "", `> ${lignesTexte(s.titre)}`, "",
        "La phrase résume les slides précédentes (mêmes sources).", "");
      return;
    }
    out.push(`## Slide ${n} — ${String(s.numero).padStart(2, "0")} · ${s.nom}`, "",
      `> **${lignesTexte(s.titre)}** ${sansMarques(s.corps)}`, "");
    for (const id of s.refs || []) {
      const r = biblio.get(id);
      if (!r) { out.push(`- **Référence inconnue : \`${id}\`** (hors bibliographie, à corriger).`, ""); continue; }
      citees.set(id, r);
      out.push(`**${r.court}** — ${r.citation}${r.doi ? ` https://doi.org/${r.doi}` : ""}`, "",
        `- Ce que la référence établit : ${r.etabli}`,
        `- Limites (à ne pas dépasser) : ${r.limites}`,
        `- Chiffres citables : ${r.chiffres.length ? r.chiffres.join(", ") : "aucun"}`, "");
    }
  });
  out.push("## Contrôle automatique", "");
  if (!erreurs.length && !alertes.length) out.push("Aucune erreur ni alerte (références connues, aucun chiffre hors source, aucun neuromythe détecté).");
  for (const e of erreurs) out.push(`- ERREUR : ${e}`);
  for (const a of alertes) out.push(`- alerte : ${a}`);
  out.push("", "## Bibliographie", "");
  for (const r of citees.values()) out.push(`- ${r.citation}${r.doi ? ` https://doi.org/${r.doi}` : ""}`);
  return out.join("\n") + "\n";
}

/**
 * Écrit slides.json (état complet : contenu + images + candidates), description.txt, credits.txt
 * et, pour le type science, sources.md. slides.json est relu par `images`, `remplacer` et la planche.
 */
export function ecrireSortie(dossier, { carrousel, description, racine }) {
  writeFileSync(join(dossier, "slides.json"), JSON.stringify(carrousel, null, 2));
  if (description != null) writeFileSync(join(dossier, "description.txt"), description.trim() + "\n");
  writeFileSync(join(dossier, "credits.txt"), texteCredits(carrousel));
  if (carrousel.gabarit === "science" && racine) writeFileSync(join(dossier, "sources.md"), texteSources(carrousel, racine));
}
