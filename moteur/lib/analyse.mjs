// lib/analyse.mjs
// Extraction et classement d'un contenu gagnant par Claude, sortie imposée par un schéma JSON.
// Ne dépend pas de la source : il lit la forme commune (lib/pubs.mjs) et le libellé de la source.
// L'outil extrait ce que le contenu fait ; il n'écrit rien pour Kairn.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

// Libellé court pour les tableaux, exemple pour la légende et la consigne du modèle.
export const ANGLES = {
  douleur: { libelle: "Douleur", exemple: "part d'un problème vécu : oublier ce qu'on lit, perdre du temps, ne pas finir ses livres" },
  identite: { libelle: "Identité", exemple: "s'adresse à un type de personne : « les gens qui lisent… », « si tu es étudiant… »" },
  preuve_chiffree: { libelle: "Preuve chiffrée", exemple: "s'appuie sur un chiffre : nombre d'utilisateurs, % de rétention, note" },
  methode: { libelle: "Méthode", exemple: "explique un mécanisme ou une technique : répétition espacée, résumés en 15 min" },
  comparaison: { libelle: "Comparaison", exemple: "se compare à une autre solution : lire le livre entier, Anki, prendre des notes" },
  curiosite: { libelle: "Curiosité", exemple: "ouvre une question ou un secret sans donner la réponse" },
  transformation: { libelle: "Transformation", exemple: "avant/après, ce que devient l'utilisateur" },
  autre: { libelle: "Autre", exemple: "aucun des précédents, précisé à côté" },
};

export const FORMATS_VIDEO = {
  face_camera: "Face caméra",
  capture_app: "Capture d'écran d'app",
  broll: "B-roll",
  ugc: "UGC",
  mixte: "Mixte",
};

const Analyse = z.object({
  hook: z.string().describe("Première phrase du texte, ou texte à l'écran des premières secondes s'il existe, tel quel"),
  angle: z.enum(Object.keys(ANGLES)),
  angle_precision: z.string().nullable().describe("Si angle = autre : lequel, en quelques mots. Sinon null"),
  promesse: z.string().describe("La promesse faite au spectateur, en une phrase"),
  cible: z.string().describe("La cible visée, déduite du texte et des images"),
  cta: z.string().describe("L'appel à l'action"),
  video: z
    .object({
      hook_visuel: z.string().describe("Ce qu'on voit dans les premières secondes"),
      hook_parle: z.string().nullable().describe("Ce qui est dit dans les premières secondes, d'après la transcription ; null si rien n'est dit ou pas de transcription"),
      hook_ecrit: z.string().nullable().describe("Texte incrusté à l'écran dans les premières secondes, recopié ; null s'il n'y en a pas"),
      format: z.enum(Object.keys(FORMATS_VIDEO)),
      structure: z
        .array(z.object({ debut_s: z.number(), fin_s: z.number(), etape: z.string() }))
        .describe("Les grandes étapes de la vidéo, horodatées"),
      apparition_produit_s: z.number().nullable().describe("Seconde où le produit (app, interface, logo) apparaît pour la première fois ; null si jamais"),
    })
    .nullable()
    .describe("Uniquement pour une vidéo ; null sinon"),
});

export const FORMATS_TIKTOK = {
  carrousel: "Carrousel",
  face_camera: "Face caméra",
  pov_texte: "POV avec texte à l'écran",
  capture_ecran: "Capture d'écran",
  montage_plans: "Montage de plans",
  autre: "Autre",
};

export const ROLES = {
  accroche: "accroche",
  mise_en_situation: "mise en situation",
  tension: "tension",
  revelation: "révélation",
  preuve: "preuve",
  chute: "chute",
  appel_action: "appel à l'action",
};

// Champs en plus pour une vidéo ou un carrousel organique : de quoi décomposer la pièce.
const AnalyseTiktok = Analyse.extend({
  format_tiktok: z.enum(Object.keys(FORMATS_TIKTOK)),
  langue_contenu: z.string().describe("Code ISO 639-1 de la langue parlée ou écrite dans le contenu"),
  carrousel_textes: z
    .array(z.object({ image: z.number().int(), texte: z.string() }))
    .nullable()
    .describe("Carrousel : le texte de chaque image, recopié, dans l'ordre. null pour une vidéo"),
  carrousel_image_produit: z.number().int().nullable().describe("Carrousel : numéro de l'image où le produit apparaît, null s'il n'apparaît pas ou pour une vidéo"),
  produit: z.object({ mentionne: z.boolean(), lequel: z.string().nullable() }),
  appel_action: z.object({ present: z.boolean(), lequel: z.string().nullable() }),
  chronologie: z
    .array(
      z.object({
        debut_s: z.number(),
        fin_s: z.number(),
        visible: z.string().describe("Ce qu'on voit"),
        texte_ecran: z.string().nullable(),
        parole: z.string().nullable().describe("Ce qui est dit, d'après la transcription"),
        role: z.enum(Object.keys(ROLES)),
      }),
    )
    .describe("Une ligne par moment distinct, horodatée à la seconde. Pour un carrousel : une ligne par image, debut_s = fin_s = numéro de l'image"),
  retention: z.object({
    promesse_initiale: z.string().describe("Ce que le début promet au spectateur"),
    tenue_a_s: z.number().nullable().describe("Seconde (ou image) où la promesse est tenue ; null si jamais"),
    retarde: z.string().describe("Ce qui est retardé, et comment, pour pousser à rester jusqu'au bout"),
  }),
  gabarit: z.string().describe("La structure abstraite, sans le sujet, avec les plages de temps"),
});

const CONSIGNE_TIKTOK = `
Ce contenu est une vidéo ou un carrousel TikTok organique qui a fortement surperformé les habitudes de son créateur. Décompose sa mécanique :
- format_tiktok : carrousel, face_camera, pov_texte (plan de mise en situation avec texte à l'écran), capture_ecran, montage_plans, autre ;
- chronologie : chaque moment avec ce qu'on voit, le texte à l'écran, ce qui est dit, et son rôle (${Object.keys(ROLES).join(", ")}) ;
- retention : la promesse du début, où elle est tenue, ce qui est retardé et comment ;
- gabarit : la structure sans le sujet, avec les plages de temps. Exemple de forme : « scène vécue embarrassante (0-2 s) → retournement qui déculpabilise (2-5 s) → démonstration (5-15 s) → chute qui renvoie à l'ouverture (15-18 s) ». Décris la structure, n'écris aucun contenu nouveau.`;

const SYSTEME = `Tu analyses des contenus (publicités, vidéos) d'acteurs de l'apprentissage, de la lecture et de la mémorisation, pour une veille concurrentielle.
Tu extrais et tu classes ce que le contenu fait, sans le juger et sans rien proposer.
Réponds en français, mais recopie le hook, le texte incrusté et le CTA dans leur langue d'origine.

Angles, un seul, le dominant :
${Object.entries(ANGLES)
  .map(([cle, a]) => `- ${cle} : ${a.exemple}${cle === "autre" ? " ; précise lequel dans angle_precision" : ""}`)
  .join("\n")}

Pour une vidéo, tu reçois les images des premières secondes (haute résolution, horodatées), une image par plan sur la vidéo entière, la transcription quand elle existe et des mesures déjà faites. Ne décris que ce qui est visible ou audible dans ces éléments.`;

let client = null;

/**
 * Repli côté serveur si le modèle décline : documenté pour Opus 5 et Fable, où des classifieurs
 * peuvent refuser une requête. Rien à envoyer pour les autres modèles.
 */
export function optionsRepli(modele) {
  if (!/^claude-(opus-5|fable-5)/.test(modele)) return { corps: {}, requete: undefined };
  return {
    corps: { fallbacks: "default" },
    requete: { headers: { "anthropic-beta": "server-side-fallback-2026-07-01" } },
  };
}

/**
 * Analyse une pub. `mesures` : sortie de mesurerVideo, ou null. `image` : image statique, ou null.
 * Rend `{ analyse, usage }` ; lève une erreur si le modèle refuse ou si la sortie est invalide.
 */
export async function analyserPub({ pub, groupe, mesures, image, images, reglages, cleApi, libelleSource }) {
  const organique = pub.source === "tiktok_organique";
  client ??= new Anthropic({ apiKey: cleApi, maxRetries: 4 });

  const contenu = [];
  const texte = [
    `Source : ${libelleSource}`,
    `Annonceur : ${pub.annonceur}`,
    `Pays : ${pub.pays}`,
    `Format : ${pub.format}`,
    organique
      ? `Publié il y a ${groupe.jours} jours · ${groupe.metriques?.vues ?? "?"} vues, ${groupe.metriques?.abonnes ?? "?"} abonnés`
      : `Diffusion : ${groupe.jours} jours, ${groupe.variantes} variante(s)`,
    `Titre : ${pub.titre || "(aucun)"}`,
    `CTA affiché : ${pub.cta || "(aucun)"}`,
    `Texte principal :\n${pub.texte || "(aucun)"}`,
  ];

  if (mesures) {
    contenu.push({ type: "text", text: `Premières secondes (${mesures.hook_images.length} images) :` });
    for (const i of mesures.hook_images) {
      contenu.push({ type: "text", text: `t = ${i.t} s` });
      contenu.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.base64 } });
    }
    // Une image par seconde quand elle existe (organique), sinon un cliché par plan.
    const suite = mesures.chrono_images?.length ? mesures.chrono_images : mesures.plan_images;
    const legende = mesures.chrono_images?.length ? "à intervalle régulier" : "un cliché par plan";
    contenu.push({ type: "text", text: `Vidéo entière, ${legende} (${suite.length}) :` });
    for (const i of suite) {
      contenu.push({ type: "text", text: `t = ${i.t} s` });
      contenu.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: i.base64 } });
    }
    texte.push(
      `Mesures : durée ${mesures.duree_s} s, ${mesures.nb_plans} plan(s), ${mesures.coupes_par_s ?? "?"} coupe(s)/s`,
      mesures.transcription
        ? `Transcription :\n${mesures.transcription.map((s) => `[${s.start.toFixed(1)}–${s.end.toFixed(1)} s] ${s.text}`).join("\n")}`
        : `Transcription : indisponible (${mesures.transcription_erreur}). hook_parle = null.`,
    );
  } else if (images?.length) {
    images.forEach((i, n) => {
      contenu.push({ type: "text", text: `Image ${n + 1} :` });
      contenu.push({ type: "image", source: { type: "base64", media_type: i.media, data: i.base64 } });
    });
    texte.push(`Carrousel de ${images.length} images, jointes dans l'ordre. video = null.`);
  } else if (image) {
    contenu.push({ type: "image", source: { type: "base64", media_type: image.media, data: image.base64 } });
    texte.push("L'image de la pub est jointe. Ce n'est pas une vidéo : video = null.");
  } else {
    texte.push("Aucun visuel disponible : analyse sur le texte seul. video = null.");
  }
  contenu.push({ type: "text", text: texte.join("\n") });

  const repli = optionsRepli(reglages.modele);
  const requete = {
    model: reglages.modele,
    max_tokens: 16000,
    system: organique ? `${SYSTEME}
${CONSIGNE_TIKTOK}` : SYSTEME,
    output_config: { effort: reglages.effort, format: zodOutputFormat(organique ? AnalyseTiktok : Analyse) },
    messages: [{ role: "user", content: contenu }],
    ...repli.corps,
  };

  // La sortie structurée ne contraint pas toujours les listes fermées : il arrive que le modèle
  // rende un angle hors liste. Le SDK le refuse à la validation ; un second essai suffit en général.
  for (let essai = 1; ; essai++) {
    let reponse;
    try {
      reponse = await client.messages.parse(requete, repli.requete);
    } catch (erreur) {
      if (essai < 2 && /parse structured output/i.test(erreur.message)) continue;
      throw erreur;
    }
    if (reponse.stop_reason === "refusal") {
      throw new Error(`refus du modèle (${reponse.stop_details?.category ?? "sans catégorie"})`);
    }
    if (reponse.stop_reason === "max_tokens" || !reponse.parsed_output) {
      if (essai < 2) continue;
      throw new Error(`sortie invalide (stop_reason : ${reponse.stop_reason})`);
    }
    return { analyse: reponse.parsed_output, usage: reponse.usage, modele: reponse.model, essais: essai };
  }
}
