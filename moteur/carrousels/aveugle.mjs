// carrousels/aveugle.mjs
// Test à l'aveugle d'une image (tâche « carrousel-aveugle », modeles.json) : un appel séparé voit l'image seule, telle
// qu'elle sera sur la slide (cadrée, en noir et blanc), et une liste de titres dans le désordre. Il ne voit ni l'idée,
// ni la consigne, ni la note : celui qui a eu l'idée ne la valide pas. Il dit à quel titre elle correspond et pourquoi.
// Une erreur, une hésitation ou un lien qu'il faut chercher : l'image est refusée.
//
// Titres proposés :
// - pour une slide de mécanisme : les titres des mécanismes du carrousel ;
// - pour la couverture : son titre et des couvertures d'autres cibles de la même langue (la couverture dit le sujet ;
//   ses mécanismes, plus précis, lui prendraient l'image). Les couvertures du témoin « étudiants », qui parlent de
//   réviser en général, n'y vont qu'auprès d'un carrousel étudiants.
// Une erreur, un lien indirect (ambiance, symbole) ou une hésitation entre deux titres : refusée.

import { basename, dirname } from "node:path";
import { appelerTache } from "../lib/modeles.mjs";

const SYSTEME = `On te montre une image, seule, et une liste de titres de slides d'un carrousel TikTok. Dis à quel titre l'image correspond.
Tu juges comme quelqu'un qui fait défiler son fil : en un coup d'œil, sans contexte et sans chercher.
- "titre" : le numéro du titre auquel l'image correspond, ou null si aucun ne lui correspond.
- "lien" : "direct" si l'image montre ce que nomme le titre (l'objet, le geste, la scène dont il parle), sans qu'il faille l'expliquer ; "indirect" s'il faut passer par une idée, une ambiance, un symbole ou une métaphore ; "aucun" si rien ne colle.
  Beaucoup de titres décrivent une erreur (« Tu relis tes fiches au lieu de te tester ») : une image qui montre l'objet de cette erreur ou le geste qui la corrige (des fiches retournées face cachée) a un lien direct quand on le voit sans explication.
- "autre" : le numéro d'un autre titre auquel l'image irait AUSSI BIEN, si tu hésites vraiment entre deux ; sinon null. Un titre qui irait nettement moins bien ne compte pas.
- "pourquoi" : en une phrase, ce que tu vois et le lien avec le titre.
Réponds UNIQUEMENT en JSON : {"titre":<n>|null,"lien":"direct"|"indirect"|"aucun","autre":<n>|null,"pourquoi":"…"}.`;

const SCHEMA = {
  type: "object",
  properties: {
    titre: { type: ["integer", "null"] },
    lien: { type: "string", enum: ["direct", "indirect", "aucun"] },
    autre: { type: ["integer", "null"] },
    pourquoi: { type: "string" },
  },
  required: ["titre", "lien", "autre", "pourquoi"],
};

const lignes = (v) => (Array.isArray(v) ? v.join(" ") : String(v ?? ""));

/** Mélange stable (graine tirée d'un texte) : le même test redonne le même ordre. Pur. */
export function melanger(liste, graine = "") {
  let h = [...String(graine)].reduce((s, c) => (s * 33 + c.charCodeAt(0)) >>> 0, 5381) || 1;
  const t = [...liste];
  for (let i = t.length - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    [t[i], t[j]] = [t[j], t[i]];
  }
  return t;
}

/**
 * Titres proposés pour l'image de la slide `index` : { titres (dans le désordre), attendu (numéro à partir de 1) }.
 * @param autresCouvertures couvertures d'autres cibles dans la même langue (couverture seulement)
 */
export function titresDuTest(carrousel, index, autresCouvertures = []) {
  const slide = carrousel.slides[index];
  const propre = lignes(slide.titre).replace(/\s+/g, " ").trim();
  const autres = slide.type === "couverture"
    ? autresCouvertures.slice(0, 5)
    : carrousel.slides.filter((s, k) => k !== index && s.type === "mecanisme").map((s) => lignes(s.titre).replace(/\s+/g, " ").trim());
  const titres = melanger([propre, ...autres.filter((t) => t !== propre)], `${carrousel.sujet}|${index}`);
  return { titres, attendu: titres.indexOf(propre) + 1 };
}

/** Verdict : seule une bonne réponse, au lien direct et sans hésitation, passe. Pur. */
export function verdictAveugle(reponse, attendu) {
  const hesitation = reponse?.autre ?? null;
  const ok = reponse?.titre === attendu && reponse?.lien === "direct" && hesitation == null;
  return { ok, titre: reponse?.titre ?? null, attendu, certitude: reponse?.lien ?? null, hesitation, pourquoi: reponse?.pourquoi ?? "" };
}

/**
 * Test à l'aveugle d'une image déjà rendue (PNG du visuel tel qu'il est sur la slide).
 * Rend { ok, titre, attendu, certitude, hesitation, pourquoi, titres }.
 */
export async function testerAveugle(fichier, { titres, attendu }, { appel = null } = {}) {
  const consigne = `Titres :\n${titres.map((t, i) => `${i + 1}. ${t}`).join("\n")}\n\nL'image est le fichier ${basename(fichier)} : ouvre-le avec l'outil Read.`;
  const r = await appelerTache("carrousel-aveugle", { systeme: SYSTEME, consigne, schema: SCHEMA, fichiers: { dossier: dirname(fichier), noms: [basename(fichier)] } }, { simuler: appel });
  return { ...verdictAveugle(r.resultat, attendu), titres };
}
