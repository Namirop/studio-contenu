// lib/references.mjs
// Bibliographie fermée du type science (science/references.json) et contrôles de rigueur sur le
// texte : références inconnues, chiffres hors bibliographie, pourcentages, neuromythes.

import { readFileSync } from "node:fs";
import { cheminsCompte } from "../lib/chemins.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { estSlideProduit } from "./gabarit.mjs";

let _biblio = null;

/** Map id → entrée de science/references.json. */
export function chargerReferences(racine) {
  if (_biblio) return _biblio;
  const { references } = JSON.parse(readFileSync(cheminsCompte("kairn").references, "utf8"));
  _biblio = new Map(references.map((r) => [r.id, r]));
  return _biblio;
}

// Neuromythes et formules interdites (FR + EN). Un match = erreur bloquante.
const NEUROMYTHES = [
  [/\b10\s?%\s?(of|du|de)\b/i, "« 10 % du cerveau »"],
  [/(left|right)[- ]brain(ed)?\b/i, "cerveau gauche / droit"],
  [/cerveau (gauche|droit)/i, "cerveau gauche / droit"],
  [/learning styles?\b|(visual|auditory|kinesthetic) learner/i, "styles d'apprentissage"],
  [/styles? d.apprentissage|(apprenant|profil) (visuel|auditif|kinesth)/i, "styles d'apprentissage"],
  [/hack(er)? (your|ton|son) (brain|cerveau)/i, "« hacker son cerveau »"],
  [/dopamine/i, "dopamine (hors sujet mémoire, type « real dopamine » réservé)"],
];

// Tournures qui attribuent une cause : souvent au-delà de ce que l'étude a testé (alerte).
const CAUSAL = /c[’']est (pour ça|pourquoi)|voilà pourquoi|ce qui explique|that's why|which is why|this is why|that explains/i;

// Dernière slide (type science) : une phrase qui se lit d'un coup, et qui ne répète pas ce que fait l'app.
const CONCLUSION_MAX = 100;
const REDIT_LE_PRODUIT = /\b(tu colles|redemande|revient plus t(ô|a)|you paste|asks? you (again|about)|comes? back (sooner|later))/i;

const lignes = (v) => (Array.isArray(v) ? v.join(" ") : v || "");

// Registre (docs/regles/redaction.md) : ni tiret cadratin ou demi-cadratin, ni parlé (« t'as », « t'en » pour « tu en »,
// « truc »). « t'en » pour « te en » (« essaie de t'en souvenir », « il t'en reste ») reste admis.
const TOURNURES = [
  [/[—–]/, "tiret « — » ou « – »"],
  [/\bt[’']as\b/i, "« t'as »"],
  [/\bt[’']en (as|avais|auras|retiens|oublies|apprends|sais|veux|souviens pas)\b/i, "« t'en » pour « tu en »"],
  [/\btrucs?\b/i, "« truc »"],
];
// « tu » élidé devant un verbe (relevés le 18/12/2026), hors d'une parole citée entre « » (« Toi, t'es visuel ») ;
// « te » élidé reste admis (« ça t'apprend », « tu t'entraînes »).
const TU_ELIDE = /(^|[^\p{L}])t[’'](es|étais|hésites|écoutes|apprends|avais|arrives|oublies|retiens)\b/iu;

/** Tournures interdites d'un texte publié (slide ou légende) : la liste de leurs noms, vide si rien. */
export function tournuresInterdites(texte) {
  const noms = TOURNURES.filter(([motif]) => motif.test(texte)).map(([, nom]) => nom);
  if (TU_ELIDE.test(String(texte).replace(/«[^»]*»/g, ""))) noms.push("« t'es », « t'hésites »… pour « tu »");
  return noms;
}

/** Texte affiché d'une slide science (pour les contrôles). */
function texteAffiche(slide) {
  const tier = slide.rangs ? [...slide.rangs.flatMap((r) => r.items), slide.case] : [];
  // `paragraphe`, `depot` et `question` (anciens carrousels) ne sont plus affichés.
  return [lignes(slide.titre), ...tier, slide.corps, slide.rate, slide.reussi]
    .filter(Boolean).join(" ");
}

/**
 * Contrôle un carrousel science contre la bibliographie.
 * Rend { erreurs: [...], alertes: [...] } — les erreurs bloquent, les alertes sont à relire.
 */
export function controlerScience(carrousel, racine) {
  const biblio = chargerReferences(racine);
  const erreurs = [];
  const alertes = [];
  const produit = slideProduit("kairn", carrousel.langue || "fr", carrousel.cible);
  const attendue = carrousel.produit_position ?? produit.position;
  const origine = carrousel.produit_position ? "choisie pour ce post, --produit" : "produit.yaml, slide_produit";
  carrousel.slides.forEach((s, i) => {
    const n = i + 1;
    const texte = texteAffiche(s);
    // Nommer un mythe est permis seulement pour le démonter : la slide cite alors une référence
    // de démontage (mécanisme « neuromythe… » dans la bibliographie). La dopamine reste interdite.
    const demonte = (s.refs || []).some((r) => /^neuromythe/.test(biblio.get(r)?.mecanisme || ""));
    for (const [motif, nom] of NEUROMYTHES) {
      if (demonte && !/dopamine/.test(nom)) continue;
      if (motif.test(texte)) erreurs.push(`slide ${n} : neuromythe ou formule interdite (${nom}).`);
    }
    if (/!/.test(texte)) erreurs.push(`slide ${n} : point d'exclamation.`);
    for (const nom of tournuresInterdites(texte)) erreurs.push(`slide ${n} : ${nom}.`);
    if (/\p{Extended_Pictographic}/u.test(texte)) erreurs.push(`slide ${n} : emoji.`);
    if (s.type === "mecanisme") {
      const refs = s.refs || [];
      if (!refs.length) erreurs.push(`slide ${n} : aucune référence.`);
      const inconnues = refs.filter((r) => !biblio.has(r));
      if (inconnues.length) erreurs.push(`slide ${n} : référence(s) hors bibliographie : ${inconnues.join(", ")}.`);
      if (refs.length && refs.every((r) => biblio.get(r)?.appui)) {
        erreurs.push(`slide ${n} : seulement des références d'appui (${refs.join(", ")}) : une slide = un mécanisme de la mémoire.`);
      }
      if (CAUSAL.test(s.corps || "")) alertes.push(`slide ${n} : tournure causale (« c'est pour ça que »…) : vérifier que la source teste cette cause.`);
      if (/%/.test(texte)) erreurs.push(`slide ${n} : pourcentage (interdit : formulation qualitative).`);
      // Un nombre n'est admis que s'il figure dans `chiffres` d'une des références citées.
      const permis = refs.flatMap((r) => biblio.get(r)?.chiffres || []).map((c) => c.toLowerCase());
      const nombres = texte.match(/\d+([.,]\d+)?/g) || [];
      for (const nb of nombres) {
        if (!permis.some((c) => c.includes(nb))) {
          erreurs.push(`slide ${n} : nombre « ${nb} » absent des chiffres autorisés de ${refs.join(", ") || "(aucune ref)"}.`);
        }
      }
      if (!/\*[^*]+\*/.test(s.corps || "")) alertes.push(`slide ${n} : aucun mot souligné (*…*) dans le corps.`);
    } else if (s.type !== "couverture" && /%/.test(texte)) {
      erreurs.push(`slide ${n} : pourcentage.`);
    }
    if (!estSlideProduit(s) && /kairn/i.test(texte)) erreurs.push(`slide ${n} : Kairn cité ailleurs que sur la slide Kairn.`);
    if (s.type === "fin") {
      if (texte.length > CONCLUSION_MAX) alertes.push(`slide ${n} : conclusion de ${texte.length} signes (${CONCLUSION_MAX} au plus, une phrase courte).`);
      if (REDIT_LE_PRODUIT.test(texte)) alertes.push(`slide ${n} : la conclusion redit la slide produit (coller, redemander, revenir plus tôt ou plus tard).`);
    }
    if (s.type === "tier") {
      const inconnues = (s.refs || []).filter((r) => !biblio.has(r));
      if (inconnues.length) erreurs.push(`slide ${n} : référence(s) hors bibliographie : ${inconnues.join(", ")}.`);
      if (/\d/.test(texte)) erreurs.push(`slide ${n} : chiffre dans la tier list.`);
    }
    if (estSlideProduit(s)) {
      if (/\d/.test(texte.replace(/#\d/g, ""))) erreurs.push(`slide ${n} : chiffre sur la slide Kairn (aucune promesse chiffrée).`);
      if (i !== attendue - 1) alertes.push(`slide ${n} : la slide Kairn est prévue en ${attendue}e position (${origine}).`);
    }
  });
  if (!carrousel.slides.some(estSlideProduit)) {
    alertes.push(`pas de slide Kairn (prévue en ${attendue}e position, juste après le mécanisme qu'elle reprend).`);
  }
  return { erreurs, alertes };
}

/** Références citées dans le carrousel, dans l'ordre d'apparition, sans doublon. */
export function referencesCitees(carrousel, racine) {
  const biblio = chargerReferences(racine);
  const vus = new Set();
  const liste = [];
  for (const s of carrousel.slides) {
    for (const id of s.refs || []) {
      if (!vus.has(id) && biblio.has(id)) { vus.add(id); liste.push(biblio.get(id)); }
    }
  }
  return liste;
}

/** Bibliographie résumée pour le prompt de rédaction (id, mécanisme, ce qui est établi, limites, chiffres). */
export function biblioPourPrompt(racine) {
  return [...chargerReferences(racine).values()]
    .map((r) =>
      `- id="${r.id}" [${r.mecanisme}] ${r.court}\n  ÉTABLI : ${r.etabli}\n  LIMITES : ${r.limites}\n  CHIFFRES AUTORISÉS : ${r.chiffres.length ? r.chiffres.join(" | ") : "aucun"}`,
    )
    .join("\n");
}
