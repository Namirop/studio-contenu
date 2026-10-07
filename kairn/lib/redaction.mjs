// lib/redaction.mjs
// Rédaction du texte des slides par Claude Sonnet (à partir d'un sujet + une cible, en suivant
// regles-redaction.md et les exemples) et, dans un second temps, des consignes visuelles + requêtes
// de recherche d'images par slide. La rédaction s'arrête AVANT les images pour validation humaine.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { extraireJson, slideEnTexte } from "./util.mjs";
import { coutClaude } from "./budget.mjs";
import { validerCarrousel } from "./gabarit.mjs";

function reglesEtExemples(racine) {
  const regles = existsSync(join(racine, "regles-redaction.md"))
    ? readFileSync(join(racine, "regles-redaction.md"), "utf8")
    : "";
  const exemples = [];
  for (const nom of ["séries", "lecture", "vocabulaire-anglais"]) {
    const c = join(racine, "exemples", `${nom}.json`);
    if (existsSync(c)) exemples.push(readFileSync(c, "utf8"));
  }
  return { regles, exemples };
}

const GABARIT = `Structure imposée (6 slides) :
- slide 1 "couverture" : { "type":"couverture", "nombre":"<N>", "titre":[<2-3 lignes>], "sous_titre":"<une ligne>" }
- slides 2 à 5 "technique" : { "type":"technique", "numero":<1..4>, "instruction":[<1-2 lignes>], "reflexe":[<1-3 lignes>], "corps":"<2-3 phrases>" }
- slide 6 "fin" : { "type":"fin", "titre":[<3-4 lignes>], "ligne":"<une ligne>", "paragraphe":"<phrase sur Kairn>", "lien":"kairn.me" }
Les tableaux = retours à la ligne voulus (coupe les lignes comme un designer, propre et lisible).`;

/**
 * Rédige un carrousel à partir d'un sujet et d'une cible. Rend { carrousel, description }.
 * N'appelle PAS la recherche d'images : à valider avant.
 */
export async function redigerCarrousel({ sujet, cible, nbTechniques = 4 }, { racine, client, config, prix, budget }) {
  const { regles, exemples } = reglesEtExemples(racine);
  budget.verifier(config.couts.estimationsUsd.redaction, "rédaction du texte");

  const systeme = `Tu rédiges le texte d'un carrousel Kairn (app d'apprentissage/mémorisation, FR).
Suis STRICTEMENT ces règles de rédaction :
${regles || "(règles absentes — reste sobre : tutoiement, aucun point d'exclamation, aucun emoji.)"}

${GABARIT}

Rends UNIQUEMENT un JSON : { "sujet":"...", "cible":"...", "slides":[...], "description":"..." }.
"description" = la légende du post : une question à laquelle chacun a sa propre réponse, un exemple de réponse en première personne, puis trois hashtags. Rien d'autre que le JSON.`;

  const messages = [
    {
      role: "user",
      content:
        `SUJET : ${sujet}\nCIBLE : ${cible || "(non précisée)"}\nNOMBRE DE TECHNIQUES : ${nbTechniques}\n\n` +
        `Exemples de carrousels déjà publiés (pour le ton et la structure, ne les copie pas) :\n` +
        exemples.map((e, i) => `--- exemple ${i + 1} ---\n${e}`).join("\n\n"),
    },
  ];

  const rep = await client.messages.create({
    model: config.modeles.redaction,
    max_tokens: config.redaction.maxTokens,
    output_config: { effort: config.redaction.effort },
    system: systeme,
    messages,
  });
  budget.ajouter(coutClaude(rep.usage, config.modeles.redaction, prix));

  const texte = rep.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const parse = extraireJson(texte);
  const carrousel = validerCarrousel(parse);
  return { carrousel, description: (parse.description || "").trim() };
}

const SYS_IMAGES = `Pour chaque slide d'un carrousel Kairn, tu écris :
- "consigne" : une phrase FR décrivant la photo idéale, liée au TEXTE DE CETTE slide (pas au thème général) — une scène concrète, lumière chaude de soirée, aspect photo de téléphone réelle.
- "requetes" : 3 ou 4 requêtes de recherche d'images, EN ANGLAIS (meilleure couverture des banques), concrètes et variées.
Réponds UNIQUEMENT en JSON : {"slides":[{"consigne":"...","requetes":["...","..."]}, ...]} dans l'ordre des slides.`;

/**
 * Écrit consigne visuelle + requêtes par slide et les attache à carrousel.slides[i].image.
 * Rend le carrousel modifié (mute aussi les slides en place).
 */
export async function consignesImages(carrousel, { client, config, prix, budget }) {
  budget.verifier(config.couts.estimationsUsd.redaction, "consignes visuelles");
  const liste = carrousel.slides.map((s, i) => `Slide ${i + 1} (${s.type}) : ${slideEnTexte(s)}`).join("\n");
  const rep = await client.messages.create({
    model: config.modeles.redaction,
    max_tokens: config.redaction.maxTokens,
    output_config: { effort: config.redaction.effort },
    system: SYS_IMAGES,
    messages: [{ role: "user", content: `Carrousel « ${carrousel.sujet} » :\n${liste}` }],
  });
  budget.ajouter(coutClaude(rep.usage, config.modeles.redaction, prix));

  const texte = rep.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const parse = extraireJson(texte);
  const slides = Array.isArray(parse) ? parse : parse.slides || [];
  carrousel.slides.forEach((s, i) => {
    const info = slides[i] || {};
    s.image = { ...(s.image || {}), consigne: info.consigne || "", requetes: (info.requetes || []).filter(Boolean) };
  });
  return carrousel;
}
