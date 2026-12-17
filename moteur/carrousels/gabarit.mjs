// lib/gabarit.mjs
// Schéma d'un carrousel (le contenu texte des slides) et validation. Deux gabarits :
// - "memo" (défaut, inchangé) : couverture, 1–5 « technique », fin ;
// - "science" : couverture, 3–5 « mecanisme » (un mécanisme de la mémoire, avec ses références), fin.
// Chaque champ multi-lignes accepte soit une chaîne, soit un tableau de lignes (retours à la ligne
// voulus par le design). `langue` (fr | en) et `gabarit` sont portés par le JSON du carrousel.

import { z } from "zod";
import { LANGUES, TYPES } from "./langue.mjs";

/** Types de la slide produit : « produit », et « kairn » gardé en alias (carrousels d'octobre). */
export const TYPES_PRODUIT = ["produit", "kairn"];
export const estSlideProduit = (s) => TYPES_PRODUIT.includes(s?.type);
/** Dernière slide du type science : une phrase et le lien (celle du memo porte une `ligne` et une photo). */
const estFinScience = (s) => s?.type === "fin" && s.ligne === undefined;
/** Slides sans photo à chercher : slide produit (capture de l'app), tier list (grille) et fin du type science. */
export const sansImage = (s) => estSlideProduit(s) || s?.type === "tier" || estFinScience(s);

// Une chaîne OU un tableau de lignes → toujours normalisé en tableau de lignes.
const Lignes = z
  .union([z.string().min(1), z.array(z.string().min(1)).min(1)])
  .transform((v) => (Array.isArray(v) ? v : [v]));

// Champs images facultatifs : présents une fois la recherche faite, absents en mode texte pur.
// `.catchall` : on laisse passer les métadonnées de pipeline (notes, source…) sans les lister.
const Image = z
  .object({
    consigne: z.string().optional(), // brief visuel propre à CETTE slide
    requetes: z.array(z.string()).optional(), // requêtes de recherche (banques photo)
    commons: z.array(z.string()).optional(), // requêtes Wikimedia Commons (type science)
    chemin: z.string().optional(), // photo retenue (chemin local, fond du rendu)
    choisie: z.string().nullable().optional(), // id de la candidate retenue
    cadrage: z.string().regex(/^\d{1,3}% \d{1,3}%$/).optional(), // partie gardée par le recadrage de l'encart (science), ex. « 50% 10% » = le haut
    candidates: z.array(z.any()).optional(), // pool classé (id, source, apercu, rendu, auteur, note…)
  })
  .catchall(z.any());

// --- Gabarit memo (inchangé) ---------------------------------------------------------------------
const Couverture = z.object({
  type: z.literal("couverture"),
  nombre: z.string().min(1),
  titre: Lignes,
  sous_titre: z.string().min(1),
  image: Image.optional(),
});

const Technique = z.object({
  type: z.literal("technique"),
  numero: z.number().int().min(1).max(99),
  instruction: Lignes,
  reflexe: Lignes,
  corps: z.string().min(1),
  image: Image.optional(),
});

const Fin = z.object({
  type: z.literal("fin"),
  titre: Lignes,
  ligne: z.string().min(1),
  paragraphe: z.string().min(1),
  lien: z.string().min(1).default("kairn.me"),
  image: Image.optional(),
});

// --- Gabarit science -----------------------------------------------------------------------------
const CouvertureScience = z.object({
  type: z.literal("couverture"),
  titre: Lignes,
  suite: z.string().min(1).optional(), // mention sous le titre d'un sujet qui en prolonge un autre (« Pt. 2 »)
  accent: z.string().min(1).optional(), // DA b, couverture « affiche » : le mot du titre mis en couleur
  image: Image.optional(),
});

const Mecanisme = z.object({
  type: z.literal("mecanisme"),
  numero: z.number().int().min(1).max(9),
  nom: z.string().min(1), // nom court du mécanisme (étiquette mono)
  titre: Lignes, // l'effet observable, en une phrase
  corps: z.string().min(1), // ce qu'on a observé + ce que ça change ; *mots* soulignés
  refs: z.array(z.string().min(1)).min(1).max(3), // ids de science/references.json
  image: Image.optional(),
});

// Slide produit, placée juste après le mécanisme que Kairn fait à la place de l'utilisateur.
// Une capture de l'appli (la question) + la règle de planification en deux lignes. L'étiquette de ce qu'on colle
// vient de produit.yaml ; `depot` et `question` sont les légendes des anciens carrousels, plus affichées.
const KairnScience = z.object({
  type: z.enum(TYPES_PRODUIT),
  renvoi: z.number().int().min(1).max(9), // numéro du mécanisme que Kairn fait à ta place
  titre: Lignes, // « Kairn t'évite le #1. »
  capture: z.string().min(1).optional(), // capture de la banque propre à ce carrousel, à la place de celle de la cible
  depot: z.string().min(1).optional(),
  question: z.string().min(1).optional(),
  rate: z.string().min(1).optional(), // DA d'octobre : ce qui se passe quand on se trompe
  reussi: z.string().min(1).optional(), // DA d'octobre : ce qui se passe quand on a juste
  corps: z.string().min(1).optional(), // DA b : le point de la liste, écrit comme les autres (ce qu'on colle, ce que Kairn en fait)
  image: Image.optional(),
});

// Tier list (type science) : un classement contestable, rang par rang, et une case laissée au lecteur
// (« prouve-moi que j'ai tort » : c'est elle qui fait commenter). Les rangs sont justifiés sur les
// slides suivantes ; `refs` liste les études qui fondent le classement (sources.md, légende).
// style « revue » : le classement en tableau de revue (filets, serif), pour suivre une couverture
// figure ; chaque rang peut porter la note de l'étude (`note`, ex. « Élevée ») et jusqu'à 5 items.
const TierScience = z.object({
  type: z.literal("tier"),
  titre: Lignes,
  style: z.enum(["galets", "revue"]).default("galets"),
  rangs: z
    .array(z.object({ rang: z.string().min(1).max(3), note: z.string().min(1).optional(), items: z.array(z.string().min(1)).min(1).max(5) }))
    .min(3)
    .max(6),
  case: z.string().min(1), // la case vide pour le lecteur (« Ta méthode ? »)
  refs: z.array(z.string().min(1)).default([]),
  image: Image.optional(),
}).refine((t) => t.style === "revue" || t.rangs.every((r) => r.items.length <= 4), {
  message: "4 items max par rang en galets (5 en style revue)",
});

const FinScience = z.object({
  type: z.literal("fin"),
  titre: Lignes, // la phrase de conclusion, seule sur la slide
  paragraphe: z.string().min(1).optional(), // anciens carrousels : la phrase Kairn, plus affichée
  lien: z.string().min(1).default("kairn.me"),
  image: Image.optional(),
});

const SLIDES = {
  memo: z.discriminatedUnion("type", [Couverture, Technique, Fin]),
  science: z.discriminatedUnion("type", [CouvertureScience, Mecanisme, KairnScience, TierScience, FinScience]),
};
const MILIEU = { memo: "technique", science: "mecanisme" };
const BORNES = { memo: [1, 99], science: [3, 5] }; // nombre de slides « milieu » (hors slide Kairn)
const SLIDES_MAX = { memo: 99, science: 7 };

function schema(gabarit) {
  return z
    .object({
      sujet: z.string().min(1),
      gabarit: z.enum(TYPES).default("memo"),
      langue: z.enum(LANGUES).default("fr"),
      // Métadonnées facultatives (rédaction, cible…), tolérées et ignorées au rendu.
      cible: z.string().optional(),
      produit_position: z.number().int().min(3).optional(), // position choisie pour ce post (rediger --produit)
      plan: z.string().optional(), // sujet du plan d'où vient le texte (rediger --plan)
      couverture_type: z.enum(["promesse", "scene"]).optional(), // type de couverture du sujet, noté au registre
      // DA du carrousel, lue au rendu pour que deux variantes coexistent : « 2026-10 » (page bleutée, soulignés,
      // slide produit sombre ; défaut des anciens carrousels) ou « b » (noir et blanc, serif). `couverture` : la
      // variante de couverture testée en DA b, « titre » (titre + image) ou « affiche » (gros titre condensé).
      da: z.enum(["2026-10", "b"]).optional(),
      couverture: z.enum(["titre", "affiche"]).optional(),
      description: z.string().optional(),
      slides: z.array(SLIDES[gabarit]).min(3),
    })
    .superRefine((c, ctx) => {
      const s = c.slides;
      if (s[0]?.type !== "couverture") {
        ctx.addIssue({ code: "custom", path: ["slides", 0], message: "la première slide doit être une couverture" });
      }
      if (s.at(-1)?.type !== "fin") {
        ctx.addIssue({ code: "custom", path: ["slides", s.length - 1], message: "la dernière slide doit être une fin" });
      }
      if (s.length > SLIDES_MAX[gabarit]) {
        ctx.addIssue({ code: "custom", path: ["slides"], message: `${SLIDES_MAX[gabarit]} slides au maximum (${s.length})` });
      }
      const milieu = s.slice(1, -1);
      const kairn = milieu.filter(estSlideProduit);
      const mecas = milieu.filter((x) => !estSlideProduit(x));
      const [min, max] = BORNES[gabarit];
      if (mecas.length < min || mecas.length > max) {
        ctx.addIssue({ code: "custom", path: ["slides"], message: `${min} à ${max} slides « ${MILIEU[gabarit]} » attendues (${mecas.length})` });
      }
      for (let i = 0; i < milieu.length; i++) {
        if (milieu[i].type !== MILIEU[gabarit] && !sansImage(milieu[i])) {
          ctx.addIssue({ code: "custom", path: ["slides", i + 1], message: `les slides du milieu doivent être de type « ${MILIEU[gabarit]} »` });
        }
      }
      // Slide produit : une seule, juste après un mécanisme ; elle renvoie à celui-là ou à un mécanisme déjà lu.
      if (kairn.length > 1) ctx.addIssue({ code: "custom", path: ["slides"], message: "une seule slide produit" });
      const ik = s.findIndex(estSlideProduit);
      if (ik !== -1) {
        const avant = s[ik - 1];
        const lus = s.slice(0, ik).filter((x) => x.type === "mecanisme").map((x) => x.numero);
        if (avant?.type !== "mecanisme" || !lus.includes(s[ik].renvoi)) {
          ctx.addIssue({ code: "custom", path: ["slides", ik], message: `la slide produit doit suivre un mécanisme, et le #${s[ik].renvoi} doit être déjà lu` });
        }
      }
    });
}

export const Carrousel = schema("memo");
export const CarrouselScience = schema("science");

/** Lit et valide un objet carrousel (le gabarit vient de `brut.gabarit`, « memo » par défaut). */
export function validerCarrousel(brut) {
  const gabarit = brut?.gabarit ?? "memo";
  if (!TYPES.includes(gabarit)) throw new Error(`carrousel invalide : gabarit inconnu « ${gabarit} »`);
  const r = (gabarit === "science" ? CarrouselScience : Carrousel).safeParse(brut);
  if (!r.success) {
    const details = r.error.issues.map((i) => `  - ${i.path.join(".")} : ${i.message}`).join("\n");
    throw new Error(`carrousel invalide :\n${details}`);
  }
  return r.data;
}
