// carrousels/controle-rendu.mjs
// Contrôle des slides rendues (tâche « carrousel-controle », modeles.json) : le modèle regarde chaque slide finie, en
// format TikTok, et dit pour chacune si l'image va (ok), si elle doit être recadrée (et comment), ou remplacée.
// Il cherche un sujet ou un texte coupé, une image confuse en petit, une zone vide, deux images trop proches.

import { mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { appelerTache } from "../lib/modeles.mjs";

const SYSTEME = `Tu relis les slides finies d'un carrousel TikTok (page crème, une image en noir et blanc par slide, vue en petit dans un fil). Pour chaque slide qui porte une image, tu dis :
- "ok" si l'image est entière, nette et lisible en petit, sans zone vide, et différente des autres images du carrousel ;
- "recadrer" si le sujet est coupé ou mal placé mais qu'un autre cadrage de la même photo le montrerait entier : donne "cadrage", une valeur CSS object-position en deux pourcentages (ex. "50% 20%" pour montrer le haut de la photo, "30% 50%" pour montrer sa gauche) ;
- "remplacer" si l'image est confuse en petit, si son sujet est coupé sans remède (un cerveau ou un panneau tronqué), si elle laisse une zone vide ou un carré gris, si elle ne montre pas ce que dit le titre, ou si elle ressemble trop à une autre image du carrousel (remplace alors la seconde).
Regarde aussi le texte : un mot coupé ou qui sort de la slide se signale en "remplacer" avec la raison.
Les slides sans image (slide avec le téléphone de l'app, dernière slide) sont toujours "ok".
Sois exigeant : une image moyenne est à remplacer.
Réponds UNIQUEMENT en JSON : {"slides":[{"slide":<n>,"verdict":"ok"|"recadrer"|"remplacer","cadrage":"<object-position>"|null,"raison":"<courte>"}]} pour toutes les slides.`;

const SCHEMA = {
  type: "object",
  properties: {
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slide: { type: "integer" },
          verdict: { type: "string", enum: ["ok", "recadrer", "remplacer"] },
          cadrage: { type: ["string", "null"] },
          raison: { type: "string" },
        },
        required: ["slide", "verdict", "cadrage", "raison"],
      },
    },
  },
  required: ["slides"],
};

/** Un cadrage sûr : deux pourcentages, comme le schéma de slides.json. Pur. */
export const cadrageValide = (c) => typeof c === "string" && /^\d{1,3}% \d{1,3}%$/.test(c.trim());

/**
 * Contrôle les PNG rendus d'un carrousel. `titres` : le titre de chaque slide, dans l'ordre.
 * Rend Map<index (0..), { verdict, cadrage, raison }> ; une slide absente de la réponse est « ok ».
 */
export async function controlerRendu(pngs, titres, { appel = null } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), "controle-"));
  try {
    const noms = pngs.map((p, i) => { const n = `slide-${String(i + 1).padStart(2, "0")}.png`; copyFileSync(p, join(dossier, n)); return n; });
    const consigne = `Slides, dans l'ordre (ouvre chaque fichier avec l'outil Read) :\n${noms.map((n, i) => `${i + 1}. ${n} : « ${titres[i] ?? ""} »`).join("\n")}`;
    const r = await appelerTache("carrousel-controle", { systeme: SYSTEME, consigne, schema: SCHEMA, fichiers: { dossier, noms }, delaiMs: 420_000 }, { simuler: appel });
    const verdicts = new Map();
    for (const e of r.resultat?.slides ?? []) {
      const verdict = e.verdict === "recadrer" && !cadrageValide(e.cadrage) ? "remplacer" : e.verdict;
      verdicts.set(e.slide - 1, { verdict, cadrage: verdict === "recadrer" ? e.cadrage.trim() : null, raison: e.raison ?? "" });
    }
    return verdicts;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

export const nomFichier = (p) => basename(p);
