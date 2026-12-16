// L'exemple d'une vidéo : une phrase courte, la même du début à la fin, et ce que l'app en a vraiment tiré. Fonctions
// pures sur la phrase et sa fiche ; l'enregistrement est dans kairn/montage/exemple.mjs.

import { createHash } from "node:crypto";

export const LONGUEUR_MAX = 90; // au-delà, la phrase ne se lit plus dans le champ du dépôt

/** Phrase écrite sous « ## Exemple » dans script.md, sans gras ni puce ; null si la section manque ou est vide. */
export function lireExemple(md) {
  const section = md.replace(/\r/g, "").split(/^## /m).find((s) => /^Exemple\b/.test(s));
  const ligne = section?.split("\n").slice(1).map((l) => l.replace(/^[-*]\s+/, "").replace(/\*\*/g, "").trim()).find(Boolean);
  return ligne ?? null;
}

/** Nom du dossier de cache d'un exemple : lisible, et propre à la phrase et à sa langue. */
export function cleExemple(phrase, langue) {
  const mots = phrase.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return `${langue}-${mots}-${createHash("sha1").update(`${langue}|${phrase}`).digest("hex").slice(0, 6)}`;
}

/**
 * Les deux lignes d'une bulle : « I'm rooting for you » puis « = je te soutiens ». Une phrase qui ne définit rien tient
 * en une ligne.
 */
export function enBulle(phrase) {
  const m = /^(.+?)\s+(?:veut dire|signifie|désigne|=|means)\s+(.+?)[.!]?$/i.exec(phrase);
  if (!m) return { titre: phrase.replace(/[.]$/, "") };
  return { titre: m[1], sous: `= ${m[2].replace(/^[«"“]\s*|\s*[»"”]$/g, "")}` };
}

const FORMATS = {
  fr: { MCQ: "QCM", CLOZE: "Texte à trou", TRUE_FALSE: "Vrai ou faux", SHORT_ANSWER: "Réponse courte", EXPLAIN: "Explication", CODE: "Code" },
  en: { MCQ: "Multiple choice", CLOZE: "Fill the gap", TRUE_FALSE: "True or false", SHORT_ANSWER: "Short answer", EXPLAIN: "Explain", CODE: "Code" },
};

/** Guillemets et ponctuation double attachés à leur mot : un « » » seul en début de ligne se lit mal. Aucun mot ne change. */
export const insecables = (t) => t.replace(/« /g, "«\u00a0").replace(/ ([»?!:;])/g, "\u00a0$1");

/** Les questions de la fiche telles qu'on les montre : format en clair, texte de l'app sans un mot changé. */
export function questionsAffichees(fiche) {
  return fiche.questions.slice(0, 4).map((q) => ({
    format: FORMATS[fiche.langue]?.[q.format] ?? q.format,
    texte: insecables((q.format === "CLOZE" && typeof q.payload?.sentence === "string" ? q.payload.sentence : q.texte).replace(/`/g, "").replace(/_{2,}|\{\{[^}]*\}\}|\[\.\.\.\]/g, "___")),
  }));
}

/**
 * Demande d'un exemple au modèle (tâche « montage-exemple » de moteur/modeles.json, abonnement, 0 $), quand le script
 * n'en donne pas. Romain le relit avant toute génération payante.
 */
export function demandeDExemple(script, langue) {
  const fr = langue !== "en";
  return {
    systeme: "Tu choisis l'exemple d'une vidéo courte sur une app de mémorisation. La même phrase est montrée du début à la fin : l'utilisateur la colle dans l'app, l'app en tire des questions, puis les repose plus tard.",
    consigne: `Script de la vidéo, une ligne par plan :

${script.map((l, i) => `${i + 1}. ${l}`).join("\n")}

Écris UNE phrase que le spectateur de cette vidéo voudrait retenir, et qu'il pourrait coller telle quelle dans l'app.
- Elle illustre le sujet du script : s'il parle de mots d'anglais, c'est un mot ou une expression d'anglais et son sens.
- Exacte et vérifiable : un fait établi, une traduction correcte. Aucun chiffre incertain.
- Utile dans la vie de ce spectateur : ce qu'il entendra, lira ou dira vraiment. Pour une langue, une expression courante dont le sens ne se devine pas mot à mot, jamais un mot rare ou savant.
- Concrète, ni banale ni scolaire.
- ${LONGUEUR_MAX - 10} caractères au plus, une seule phrase, écrite directement en ${fr ? "français" : "anglais"}.
- Pour une expression ou un mot : ${fr ? "« expression » veut dire « sens »." : "“expression” means “meaning”."}
- Si le script cite déjà un exemple, reprends-le.`,
    schema: { type: "object", properties: { phrase: { type: "string" } }, required: ["phrase"], additionalProperties: false },
  };
}
