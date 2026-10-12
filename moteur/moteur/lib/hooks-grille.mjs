// moteur/lib/hooks-grille.mjs
// Grille des 3 premières secondes (étude « hooks », projets « format ») : ce que MONTRENT les 9 images du hook
// (3 images/s sur 0–3 s, 512 px, déjà extraites dans extraction/<id>/hook/). Le modèle ne fait que DÉCRIRE
// (premier plan, texte incrusté, texte des sous-titres image par image) ; les décisions (lisibilité de la phrase,
// taille, comptes de mots) sont calculées en code à partir de sa transcription : voir `lisibiliteHook`.
// Sortie : sorties/hook-grille/<id>.json. Idempotent (cache + fichier), un seul appel qwen-vl par vidéo
// (secours gemini-flash).

import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { appelerModele } from "./openrouter.mjs";
import { MODELES } from "./taches.mjs";
import { construireMessages } from "./entrees.mjs";
import { creerCache } from "./cache.mjs";

export const VERSION_PROMPT_GRILLE = "4";
export const INSTANTS_HOOK = [0, 0.33, 0.67, 1, 1.33, 1.67, 2, 2.33, 2.67];

export const PREMIERES_IMAGES = ["mascotte_seule_fond_uni", "mascotte_en_situation", "scene_sans_mascotte", "objet_seul", "autre"];
export const TAILLES = ["petite", "moyenne", "grande", "aucune"];

export const schemaGrilleHook = z.object({
  premiere_image: z.enum(PREMIERES_IMAGES),
  premiere_image_floue: z.boolean(),
  premiere_image_detail: z.string(),
  titre: z.object({
    present: z.boolean(),
    visible_des_image_1: z.boolean(),
    position: z.enum(["haut", "centre", "bas", "aucun"]),
    taille: z.enum(TAILLES),
    contenu: z.enum(["promesse", "question", "chiffre_ou_somme", "autre", "rien"]),
    texte: z.string(),
  }),
  sous_titres: z.object({
    texte_par_image: z.array(z.string()),
    position: z.enum(["haut", "centre", "bas", "variable", "aucun"]),
    taille: z.enum(TAILLES),
    mot_en_avant: z.boolean(),
  }),
  changements_image: z.number(),
  mouvement_dans_image: z.enum(["aucun", "zoom", "pan", "animation", "autre"]),
  chiffre_ecrit: z.object({ present: z.boolean(), texte: z.string() }),
});

export const promptGrilleHook =
  `Tu reçois les 9 premières images (de 0 s à 2,67 s, une toutes les 0,33 s, dans l'ordre) d'une vidéo TikTok au format ` +
  `« illustrations générées par IA qui se succèdent + voix off + sous-titres incrustés ». Décris UNIQUEMENT ce que tu vois, sans interpréter.\n` +
  `- premiere_image : la 1re image (0 s). "mascotte_seule_fond_uni" = le personnage récurrent du compte seul sur un fond uni ou quasi uni, sans décor ni objet ; ` +
  `"mascotte_en_situation" = le personnage dans un décor, ou avec un objet / une action liée au sujet ; "scene_sans_mascotte" = scène sans le personnage récurrent ` +
  `(autres personnages, lieu) ; "objet_seul" = un objet ou un symbole seul ; "autre" = le reste (texte seul, écran vide…). ` +
  `Le contexte te dit quel est le personnage du compte. premiere_image_detail : une phrase.\n` +
  `- titre : texte incrusté FIXE (titre, accroche, bandeau), distinct des sous-titres qui défilent ; il est fixe s'il reste le même d'une image à l'autre. Un logo, une marque ou un texte qui fait partie du dessin (enseigne, panneau, document) n'est PAS un titre. ` +
  `present ; visible_des_image_1 : ce titre est déjà visible sur la TOUTE PREMIÈRE image (0 s), pas apparu ensuite ; position ("haut", "centre", "bas", "aucun") ; taille des lettres relative à la hauteur de l'image : "petite" (< 3 %), "moyenne" (3 à 5 %), "grande" (> 5 %), "aucune" s'il n'y en a pas ; ` +
  `contenu : "promesse" (annonce un bénéfice ou un secret), "question", "chiffre_ou_somme" (un nombre ou un montant en vedette), "autre", "rien" ; texte : le texte exact, "" sinon.\n` +
  `- sous_titres : texte_par_image = EXACTEMENT 9 chaînes, le texte des sous-titres (la voix retranscrite à l'écran) visible sur chaque image dans l'ordre, ` +
  `"" s'il n'y en a pas encore ; n'y mets pas le titre fixe. position ; taille (mêmes seuils) ; mot_en_avant : un mot est-il d'une autre couleur ou taille que les autres ?\n` +
  `- changements_image : nombre de fois où l'illustration de fond change (coupe vers une autre image) entre la 1re et la 9e image ; ` +
  `mouvement_dans_image : "zoom", "pan", "animation" si l'image bouge sans changer d'illustration, sinon "aucun".\n` +
  `- chiffre_ecrit : un nombre, un prix ou une somme est-il ÉCRIT à l'écran (titre, sous-titre, objet) dans ces images ? texte : lequel.\n` +
  `Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.`;

const sansSurrogats = (s) => (s ?? "").replace(/[\uD800-\uDFFF]/g, "");

export const imagesHook = (dataDir, id) => {
  const d = join(dataDir, "extraction", id, "hook");
  return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(d, f)) : [];
};

/** Décrit les 9 images du hook d'une vidéo. `contexte` : { personnage, hook_visuel, legende }. Rend { valeur, coutUsd, modele }. */
export async function grillerHook({ dataDir, id, contexte, cles, budget }) {
  const images = imagesHook(dataDir, id);
  if (images.length < 9) throw new Error(`hook incomplet (${images.length}/9 images)`);
  const cache = creerCache(dataDir);
  const texte = `Contexte — personnage récurrent du compte : ${sansSurrogats(contexte.personnage || "inconnu")}. Hook visuel selon un 1er passage : ${sansSurrogats(contexte.hook_visuel || "")}. ` +
    `Légende : ${sansSurrogats((contexte.legende || "").slice(0, 200))}`;
  for (const [m, opts] of [[MODELES.QWEN_VL, {}], [MODELES.GEMINI_FLASH, { flex: true, reasoning: true }]]) {
    const cle = { contenu: id, modele: m.id, mode: "hooks-grille", versionPrompt: VERSION_PROMPT_GRILLE };
    const deja = cache.lire(cle);
    if (deja) return { valeur: deja, coutUsd: 0, modele: m.id, cache: true };
    try {
      const r = await appelerModele({
        cle: cles.openrouter, modele: m.modele, messages: construireMessages(promptGrilleHook, texte, images.map((chemin) => ({ type: "image", chemin }))),
        schema: schemaGrilleHook, schemaNom: "grille_hook", maxSortie: 2500, essaisMax: 3, retryFormat: 2, ...opts,
      });
      if (r.valeur.sous_titres.texte_par_image.length !== 9) throw new Error(`texte_par_image: ${r.valeur.sous_titres.texte_par_image.length} entrées au lieu de 9`);
      budget?.ajouter("modeles", r.coutUsd ?? 0);
      cache.ecrire(cle, r.valeur, r.coutUsd ?? 0);
      return { valeur: r.valeur, coutUsd: r.coutUsd ?? 0, modele: m.id };
    } catch (e) {
      budget?.ajouter("modeles", e.coutUsd ?? 0);
      if (m === MODELES.GEMINI_FLASH) throw e;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Mesures déduites (pures, testables)
// ---------------------------------------------------------------------------------------------

const normaliser = (s) => (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const mots = (s) => normaliser(s).split(" ").filter(Boolean);

/**
 * Lisibilité de la phrase du hook à l'écran. `phrase` : la 1re phrase prononcée. `texteParImage` : sous-titres vus par image
 * (9, instants INSTANTS_HOOK) ; `titre` : texte du titre fixe ("" si aucun). La phrase est « lisible en entier » à l'instant t si les mots
 * de la phrase (au plus `maxMots` premiers, car aucun spectateur ne lit 25 mots en 2 s) sont TOUS présents ensemble dans le texte visible
 * (sous-titre + titre) d'une même image avec t ≤ `avant` s.
 * Rend { mots_phrase, mots_evalues, mots_max_simultanes, couverture_max (0-1, meilleure image ≤ avant s), lisible_entier (bool), lisible_a_s }.
 */
export function lisibiliteHook({ phrase, texteParImage, titre = "", avant = 2, maxMots = 12 }) {
  const m = mots(phrase);
  const cible = m.slice(0, maxMots);
  const res = { mots_phrase: m.length, mots_evalues: cible.length, mots_max_simultanes: 0, couverture_max: 0, lisible_entier: false, lisible_a_s: null };
  texteParImage.forEach((sub, i) => {
    const t = INSTANTS_HOOK[i];
    res.mots_max_simultanes = Math.max(res.mots_max_simultanes, mots(sub).length);
    if (t > avant || !cible.length) return;
    const visible = new Set(mots(`${sub} ${titre}`));
    const couverture = cible.filter((w) => visible.has(w)).length / cible.length;
    if (couverture > res.couverture_max) res.couverture_max = Math.round(couverture * 100) / 100;
    if (couverture >= 0.999 && !res.lisible_entier) { res.lisible_entier = true; res.lisible_a_s = t; }
  });
  return res;
}

/** Instant (s) où les premiers sous-titres apparaissent ; null s'il n'y en a pas dans les 9 images. */
export function premierSousTitreS(texteParImage) {
  const i = texteParImage.findIndex((s) => mots(s).length > 0);
  return i < 0 ? null : INSTANTS_HOOK[i];
}

/** Écrit sorties/hook-grille/<id>.json. */
export function ecrireGrilleHook(dataDir, id, objet) {
  const d = join(dataDir, "sorties", "hook-grille");
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${id}.json`), JSON.stringify({ id, ...objet }, null, 1));
}

// ---------------------------------------------------------------------------------------------
// Taille relative du texte (sous-titres et titre fixe) : boîtes englobantes demandées à qwen-vl (coordonnées 0–1000)
// sur UNE image choisie (celle où les sous-titres sont les plus longs). Hauteur d'une ligne = hauteur de la boîte / nb_lignes,
// en % de la hauteur de l'image. Sortie : sorties/hook-tailles/<id>.json.
// ---------------------------------------------------------------------------------------------

export const VERSION_PROMPT_TAILLES = "1";
export const schemaTailles = z.object({
  elements: z.array(z.object({
    texte: z.string(),
    boite: z.object({ x1: z.number(), y1: z.number(), x2: z.number(), y2: z.number() }),
    nb_lignes: z.number(),
  })),
});
export const promptTailles =
  "Repère tous les blocs de TEXTE incrustés (sous-titres = la voix retranscrite ; titre ou accroche fixe) sur cette image, en ignorant les textes qui font partie du dessin " +
  "(enseigne, panneau, document). Pour chaque bloc : texte exact, boîte englobante en coordonnées relatives de 0 à 1000 sur toute l'image " +
  "(x1,y1 = coin haut-gauche, x2,y2 = coin bas-droit), nb_lignes. JSON uniquement.";

/** Hauteur d'une ligne de texte (% de la hauteur de l'image) d'une boîte. */
export const hauteurLignePct = (e) => Math.round(((e.boite.y2 - e.boite.y1) / Math.max(1, e.nb_lignes)) / 10 * 100) / 100;

/** Rend { image, elements:[{texte, hauteur_pct, role}] } ; role = "sous_titre" | "titre" | "autre" (rapproché du texte déjà lu dans la grille). */
export async function mesurerTailles({ dataDir, id, grille, cles, budget }) {
  const images = imagesHook(dataDir, id);
  if (images.length < 9) throw new Error("hook incomplet");
  const sous = grille.sous_titres.texte_par_image;
  let idx = 0, max = -1;
  sous.forEach((s, i) => { const n = mots(s).length; if (n > max) { max = n; idx = i; } });
  if (max <= 0) idx = 0; // pas de sous-titres : image 1 (le titre éventuel y est déjà)
  const cache = creerCache(dataDir);
  const cle = { contenu: id, modele: "qwen-vl", mode: "hooks-tailles", versionPrompt: VERSION_PROMPT_TAILLES };
  let valeur = cache.lire(cle), cout = 0;
  if (!valeur) {
    const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.QWEN_VL.modele, messages: construireMessages(promptTailles, "", [{ type: "image", chemin: images[idx] }]), schema: schemaTailles, schemaNom: "tailles", maxSortie: 1500, essaisMax: 3, retryFormat: 2 });
    valeur = r.valeur; cout = r.coutUsd ?? 0;
    budget?.ajouter("modeles", cout);
    cache.ecrire(cle, valeur, cout);
  }
  const ts = new Set(mots(sous[idx]));
  const tt = new Set(mots(grille.titre.texte));
  const recouvre = (a, ref) => { const m = mots(a); return m.length && ref.size && m.filter((w) => ref.has(w)).length / m.length >= 0.5; };
  const elements = valeur.elements.map((e) => ({
    texte: e.texte, hauteur_pct: hauteurLignePct(e), nb_lignes: e.nb_lignes, y_centre_pct: Math.round((e.boite.y1 + e.boite.y2) / 20),
    role: recouvre(e.texte, ts) ? "sous_titre" : recouvre(e.texte, tt) ? "titre" : "autre",
  }));
  return { image: idx, elements, coutUsd: cout };
}

export function ecrireTailles(dataDir, id, objet) {
  const d = join(dataDir, "sorties", "hook-tailles");
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${id}.json`), JSON.stringify({ id, ...objet }, null, 1));
}

/** Texte réellement présent sur la TOUTE première image (0 s) : sert à vérifier « titre fixe dès 0:00 ». Sortie : sorties/hook-image0/<id>.json. */
export async function lireImage0({ dataDir, id, grille, cles, budget }) {
  const images = imagesHook(dataDir, id);
  if (!images.length) throw new Error("hook absent");
  const cache = creerCache(dataDir);
  const cle = { contenu: id, modele: "qwen-vl", mode: "hooks-image0", versionPrompt: "1" };
  let valeur = cache.lire(cle), cout = 0;
  if (!valeur) {
    const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.QWEN_VL.modele, messages: construireMessages(promptTailles, "", [{ type: "image", chemin: images[0] }]), schema: schemaTailles, schemaNom: "image0", maxSortie: 1500, essaisMax: 3, retryFormat: 2 });
    valeur = r.valeur; cout = r.coutUsd ?? 0;
    budget?.ajouter("modeles", cout);
    cache.ecrire(cle, valeur, cout);
  }
  const tt = new Set(mots(grille.titre.texte));
  // Le titre peut s'écrire lettre à lettre (« POURQU »…) : un mot compte s'il est le début d'un mot du titre ; et il doit se trouver dans la bande de l'écran où la grille place le titre (haut < 35 %, centre 35–65 %, bas > 65 %), pour ne pas le confondre avec un sous-titre.
  const bande = { haut: [0, 35], centre: [35, 65], bas: [65, 100] }[grille.titre.position] ?? [0, 100];
  const debutDeMot = (w) => [...tt].some((t) => t.startsWith(w));
  const titre = valeur.elements.find((e) => { const m = mots(e.texte); const yc = (e.boite.y1 + e.boite.y2) / 20; return m.length && tt.size && yc >= bande[0] && yc <= bande[1] && m.filter(debutDeMot).length / m.length >= 0.5; });
  return { elements: valeur.elements, titre_visible_0s: Boolean(titre), titre_hauteur_pct: titre ? hauteurLignePct(titre) : null, coutUsd: cout };
}
