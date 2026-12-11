// moteur/lib/tri-cibles.mjs
// Tri de contenus TikTok par cible du compte, par `claude -p` (abonnement, 0 $) : chaque contenu va dans la cible
// qu'il sert, ou dans « aucune ». Consigne : public et geste de chaque cible (compte.yaml), ou la consigne de cible
// de veille.yaml (decouverte.consignes_cibles), plus les exclusions de la pertinence. Les lots ne mêlent pas les
// langues : la consigne décrit les publics dans la langue du lot. Utilisé par le banc d'essai des mots-clés
// (outils/banc-motscles.mjs) et par la découverte quotidienne (sources/decouverte.mjs).

import { appelCli } from "./claude-cli.mjs";

export const AUCUNE = "aucune";
const NOMS_LANGUES = { fr: "français", en: "anglais" };
const TAILLE_LOT = 25;
const MODELE = "claude-haiku-4-5";

/** Consigne système du tri pour une langue. `cibles` : section cibles de compte.yaml. Pur. */
export function consigneTri({ cibles, langue, exclusions, consignesCibles = {} }) {
  const lignes = Object.entries(cibles).map(([id, c]) => `- ${id} : ${consignesCibles[id] ?? `${c.public[langue] ?? c.public.fr} (geste : ${c.geste[langue] ?? c.geste.fr})`}`);
  return [
    "Tu ranges des vidéos TikTok, d'après leur légende et leur créateur, dans la cible qu'elles servent.",
    "Cibles :", ...lignes,
    `- ${AUCUNE} : aucune des cibles (hors sujet, ou sujet seulement effleuré).`,
    "", "Exclusions, à ranger dans « aucune » :", exclusions,
    `- les vidéos pour un public qui ne parle pas ${NOMS_LANGUES[langue] ?? langue} : légende écrite dans une autre langue (espagnol, vietnamien…), hors la langue qu'on y apprend.`,
    "", "Une seule cible par vidéo, la principale. En cas de doute réel entre une cible et « aucune », choisis « aucune ».",
  ].join("\n");
}

/** Lignes de la pertinence (veille.yaml) qui servent d'exclusions au tri. Pur. */
export const exclusionsDe = (veille) => veille.pertinence.consigne.split(/\n/).filter((l) => l.trim().startsWith("- ")).join("\n");

/** Lots d'au plus `taille` contenus d'une seule langue, dans l'ordre des langues. Pur. */
export function lotsParLangue(contenus, taille = TAILLE_LOT) {
  const lots = [];
  for (const [langue, cs] of Map.groupBy(contenus, (c) => c.langue ?? "fr")) {
    for (let i = 0; i < cs.length; i += taille) lots.push({ langue, contenus: cs.slice(i, i + taille) });
  }
  return lots;
}

/**
 * Range `contenus` ({ id, annonceur, texte, langue }) par cible. Rend { id: cible }. `surLot(partiel)` est appelé
 * après chaque lot (sauvegarde au fil de l'eau). `appel` : appelCli, remplaçable en test.
 */
export async function trierParCible({ contenus, compte, veille, surLot = () => {}, appel = appelCli }) {
  const cibles = [...Object.keys(compte.cibles), AUCUNE];
  const schema = { type: "object", additionalProperties: false, required: ["resultats"], properties: { resultats: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "cible"], properties: { n: { type: "integer" }, cible: { type: "string", enum: cibles } } } } } };
  const exclusions = exclusionsDe(veille);
  const tri = {};
  for (const lot of lotsParLangue([...new Map(contenus.map((c) => [c.id, c])).values()])) {
    const consigne = lot.contenus.map((c, n) => `${n}. [@${c.annonceur.replace(/^@/, "")}] ${Array.from((c.texte || "(sans légende)").replace(/\s+/g, " ")).slice(0, 300).join("")}`).join("\n");
    const systeme = consigneTri({ cibles: compte.cibles, langue: lot.langue, exclusions, consignesCibles: veille.decouverte?.consignes_cibles });
    const { resultat } = await appel({ systeme, consigne, modele: MODELE, schema });
    const partiel = {};
    for (const r of resultat.resultats) if (lot.contenus[r.n]) partiel[lot.contenus[r.n].id] = r.cible;
    Object.assign(tri, partiel);
    surLot(partiel);
  }
  return tri;
}
