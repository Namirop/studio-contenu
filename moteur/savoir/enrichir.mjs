// moteur/savoir/enrichir.mjs
// Déroulé d'une fiche de contenu écrit par `claude -p` (abonnement, 0 $), UNIQUEMENT à partir des données déjà
// collectées : transcription horodatée (Whisper, donnees/banc/<nom>/analyse/) et décomposition plan par plan quand
// elle existe (sorties/niveau3/). Il rend les étapes et la mécanique : gabarit du hook, relance, bascule, appel à
// l'action et placement de produit, cités depuis la transcription. Garde-fous en code : chaque repère tombe dans la
// durée de la vidéo, aucun chiffre absent des sources n'est accepté, une citation de la mécanique doit se retrouver
// dans la transcription (relance une fois, sinon erreur). La fiche garde un déroulé paraphrasé et quelques phrases
// citées, jamais la transcription entière (PLAN-2026-12 §6.7). Les réponses sont gardées en cache hors git : relancer
// ne rappelle pas. La mécanique des carrousels est demandée au classement (savoir/depuis-veille.mjs) avec les mêmes
// champs.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { lireCompte } from "../lib/compte.mjs";
import { appelerTache, reglageTache } from "../lib/modeles.mjs";
import { nombresEnChiffres, nombresEnLettres } from "../lib/nombres.mjs";
import { lireVeilleCompte } from "../lib/veille-compte.mjs";

const TACHE = "fiche-deroule";
const VERSION = "deroule-2";
const CITATION_MAX = 240;
/** Part des mots d'une citation qui peuvent manquer à la transcription (ponctuation rétablie, « 1 » écrit « une »). */
const ECART_CITATION = 0.2;

/** Types d'appel à l'action, et leur libellé dans la fiche. */
export const APPELS = {
  commentaire_question: "question en commentaire", commentaire_mot_cle: "mot-clé à commenter", enregistrer: "enregistrer",
  partager: "partager", abonnement: "s'abonner", lien: "lien", autre: "autre",
};

const objet = (proprietes) => ({ type: "object", additionalProperties: false, required: Object.keys(proprietes), properties: proprietes });
const ouRien = (schema) => ({ anyOf: [{ type: "null" }, schema] });
const citation = { type: "string", minLength: 3, maxLength: CITATION_MAX };

/**
 * Schéma de la mécanique d'un contenu. Une vidéo situe chaque élément par sa seconde (`debut_s`) ; un carrousel, par sa
 * slide (`slide`, null quand l'élément est dans la légende) et n'a ni relance ni bascule.
 */
export function schemaMecanique({ video }) {
  const repere = video ? { debut_s: { type: "number", minimum: 0 } } : { slide: { type: ["integer", "null"], minimum: 1 } };
  return objet({
    gabarit_hook: { type: "string", minLength: 5, maxLength: CITATION_MAX },
    ...(video ? { relance: ouRien(objet({ ...repere, citation })), bascule: ouRien(objet({ ...repere, citation })) } : {}),
    appel_action: ouRien(objet({ ...repere, type: { type: "string", enum: Object.keys(APPELS) }, citation })),
    placement: ouRien(objet({
      ...repere, produit: { type: "string", minLength: 1, maxLength: 80 }, role: { type: "string", minLength: 5, maxLength: 200 },
      amene_par: { type: "string", minLength: 5, maxLength: 200 }, concurrent: { type: "boolean" },
    })),
  });
}

export const SCHEMA_DEROULE = objet({
  etapes: {
    type: "array", minItems: 2, maxItems: 10,
    items: objet({ debut_s: { type: "number", minimum: 0 }, description: { type: "string", minLength: 10, maxLength: 260 } }),
  },
  mecanique: schemaMecanique({ video: true }),
});

/** Ce que les consignes disent de la marque : son nom et le sujet de sa niche, lus dans les données du compte. */
export function marqueDe(compte = "kairn") {
  return { nom: lireCompte(compte).marque.nom, sujet: lireVeilleCompte(compte).niche.sujet_commentaires };
}

/** Règle d'écriture commune au déroulé et à la lecture des slides : personne, transcription douteuse. */
export const REGLES_LECTURE = [
  "PERSONNE. Rien ne dit qui parle : ne déduis ni le genre ni l'âge. Écris sans sujet (« Promet 4 techniques… », « Compare la mémoire à… ») ; ni « il », ni « elle », ni « le créateur », ni « la créatrice ».",
  "TEXTE DOUTEUX. Une transcription est automatique. Un nom propre, un nom d'appli ou de marque, ou une formule qui semble mal transcrit se recopie tel quel entre crochets avec un point d'interrogation, par exemple [« Jon et Aï » ?] : jamais comme un fait, jamais corrigé de mémoire. Un nombre déformé (« quatre-vingt-vingt » pour 80-20) s'écrit comme il se comprend seulement si la phrase autour le confirme ; sinon entre crochets.",
  "RIEN DE COMPLÉTÉ. Un titre, un nom ou une citation s'écrit tel qu'il est dit ou écrit à l'écran, ni plus ni moins : un titre de film dit à moitié reste à moitié, même si tu connais le titre entier. Quand la parole et l'écran diffèrent, l'écran fait foi pour l'orthographe d'un nom."
];

/**
 * Consigne de la mécanique. `video` : citations de la transcription, repérées par leur seconde ; sinon textes recopiés
 * des slides ou de la légende, repérés par la slide. `marque` : { nom, sujet } (marqueDe).
 */
export function consigneMecanique({ video, marque }) {
  const ou = video ? "sa seconde" : "le numéro de son image (champ slide ; null si c'est dans la légende)";
  return [
    "MÉCANIQUE. Tu relèves ce qu'un autre créateur peut réutiliser, sans rien interpréter au-delà du contenu :",
    `- gabarit_hook : ${video ? "la phrase d'accroche, réécrite" : "le titre de la couverture, réécrit"} en gabarit, ses parties variables entre crochets (« [N] techniques pour [résultat] tellement facilement que ça va te paraître illégal ») ; les mots qui font la formule restent ceux du contenu.`,
    ...(video ? [
      "- relance : la phrase qui suit l'accroche et retient le spectateur (promesse de révélation, enjeu, question), avec sa seconde ; null s'il n'y en a pas.",
      "- bascule : la phrase qui retourne le problème ou fait passer du constat à la solution (« ce n'est pas X, c'est Y »), avec sa seconde ; null s'il n'y en a pas.",
    ] : []),
    `- appel_action : ce que le contenu demande au spectateur, avec ${ou}, son type et sa formulation. Types : commentaire_question (répondre à une question), commentaire_mot_cle (écrire un mot donné), enregistrer, partager, abonnement, lien, autre. S'il y en a plusieurs, garde le premier et cite la phrase entière ; null s'il n'y en a pas.`,
    `- placement : tout produit, appli ou service recommandé, avec ${ou}, son nom tel qu'il est ${video ? "transcrit (entre crochets s'il est douteux)" : "écrit"}, ce qu'il fait d'après le contenu (role) et la phrase ou l'idée qui y amène (amene_par). concurrent vaut true quand c'est une appli ou un service pour ${marque.sujet} (fiches, flashcards, quiz, planning de révision, cours) : c'est alors un concurrent de ${marque.nom}. null s'il n'y a aucun placement.`,
    video
      ? "Les citations de la mécanique sont prises mot pour mot dans la transcription, sans la limite de dix mots (une phrase, trente mots au plus). Tu peux y rétablir la ponctuation, les majuscules et un nombre écrit en chiffres (« 1 vérité » devient « une vérité »), rien d'autre."
      : "Les citations de la mécanique sont recopiées telles quelles des slides ou de la légende, sans la limite de dix mots.",
  ].join("\n");
}

/** Consigne système du déroulé d'une vidéo. Pur. */
export function systemeDeroule(marque) {
  return [
    "Tu décris le déroulé d'une vidéo TikTok pour une base de savoir qui sert à écrire des hooks et des scripts : le lecteur veut savoir comment la vidéo est construite, pas seulement ce qu'elle dit.",
    "Tu n'utilises QUE les données fournies : la transcription horodatée et, si elle est là, la décomposition plan par plan.",
    "Tu n'inventes rien : aucun fait, aucun chiffre, aucun plan qui n'y figure pas. Si une partie est floue, tu la décris de façon générale. Si la transcription saute plusieurs secondes là où une étape devrait se trouver, tu dis qu'elle manque au lieu de la reconstituer, et tu ne lui donnes pas un numéro que la transcription ne dit pas. Une seconde ne s'écrit que dans son champ (debut_s), jamais dans le texte d'une étape ou de la mécanique.",
    "ÉTAPES. Pour chaque étape : la seconde où elle commence, puis ce qui se passe en une phrase (ce qui est dit, montré, ou écrit à l'écran), précédée de son rôle (accroche, relance, exemple vécu, analogie, technique n° 2, placement de produit, appel à l'action). Tu paraphrases ; dans une étape, une citation exacte reste sous dix mots, entre guillemets français. Garde les chiffres que la vidéo donne. Tu écris en français, au présent.",
    ...REGLES_LECTURE,
    consigneMecanique({ video: true, marque }),
  ].join("\n\n");
}

/** Sources textuelles d'un contenu : transcription horodatée et décomposition, en lignes lisibles. Pur. */
export function sources({ analyse, niveau3 }) {
  const transcription = (analyse?.transcription ?? []).map((s) => `[${s.start.toFixed(1)}-${s.end.toFixed(1)} s] ${s.text.trim()}`);
  const plans = (niveau3?.chronologie ?? []).map((s) => `[${s.debut_s}-${s.fin_s} s] voit : ${s.voit ?? ""}${s.texte_ecran ? ` · écran : ${s.texte_ecran}` : ""}`);
  return { transcription, plans, duree: analyse?.duree_s ?? null };
}

/** Consigne envoyée au modèle. Pur. */
export function consigneDeroule({ etiquettes, src }) {
  return [
    `Vidéo de ${src.duree ? Math.round(src.duree) : "?"} s. Structure repérée : « ${etiquettes.structure} ». Hook : « ${etiquettes.hook} ».`,
    "", "TRANSCRIPTION HORODATÉE :", ...src.transcription,
    ...(src.plans.length ? ["", "DÉCOMPOSITION PLAN PAR PLAN :", ...src.plans] : ["", "(Pas de décomposition plan par plan : décris d'après la transcription seule.)"]),
    "", "Rends 3 à 10 étapes, dans l'ordre, qui couvrent toute la vidéo, puis la mécanique.",
  ].join("\n");
}

const secondes = (t) => String(Math.round(t * 10) / 10).replace(".", ",");
const sansGuillemets = (t) => t.trim().replace(/^[«"“”\s]+|[»"“”\s]+$/g, "");
/** Mots porteurs d'un texte (quatre lettres ou plus, sans accents ni casse) ; un passage entre crochets est un doute, pas une citation. */
const motsPorteurs = (t) => t.replace(/\[[^\]]*\]/g, " ").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z0-9]{4,}/g) ?? [];

/** Éléments de la mécanique qui existent, avec leur nom. */
const elements = (m) => ["relance", "bascule", "appel_action", "placement"].filter((k) => m?.[k]).map((k) => [k, m[k]]);

/**
 * Écarts d'un déroulé face à ses sources : étape ou élément de mécanique hors de la durée, ordre non croissant, chiffre
 * absent des sources (un nombre que la source écrit en lettres vaut ses chiffres), citation de la mécanique dont les
 * mots ne sont pas dans la transcription. Pur ; [] si tout va bien.
 */
export function ecartsDeroule(sortie, src) {
  const ecarts = [];
  const texteSources = [...src.transcription.map((l) => l.replace(/^\[[^\]]*\]\s*/, "")), ...src.plans.map((l) => l.replace(/^\[[^\]]*\]\s*/, ""))].join(" ");
  const permis = new Set([...nombresEnChiffres(texteSources), ...nombresEnLettres(texteSources).map(String)]);
  const chiffres = (texte) => { for (const n of nombresEnChiffres(texte ?? "")) if (!permis.has(n)) ecarts.push(`chiffre « ${n} » absent des sources`); };
  const horsDuree = (t) => src.duree && t > src.duree + 1;
  let avant = -1;
  for (const e of sortie.etapes) {
    if (horsDuree(e.debut_s)) ecarts.push(`étape à ${e.debut_s} s après la fin (${Math.round(src.duree)} s)`);
    if (e.debut_s < avant) ecarts.push(`étape à ${e.debut_s} s avant la précédente`);
    avant = e.debut_s;
    chiffres(e.description);
  }
  const m = sortie.mecanique;
  if (!m) return ecarts;
  const dits = new Set(motsPorteurs(texteSources));
  chiffres(m.gabarit_hook);
  for (const [nom, x] of elements(m)) {
    if (horsDuree(x.debut_s)) ecarts.push(`${nom} à ${x.debut_s} s après la fin (${Math.round(src.duree)} s)`);
    for (const texte of [x.citation, x.role, x.amene_par]) chiffres(texte);
    if (!x.citation) continue;
    const mots = motsPorteurs(x.citation);
    const absents = mots.filter((w) => !dits.has(w));
    if (absents.length > Math.max(1, Math.floor(mots.length * ECART_CITATION))) ecarts.push(`${nom} : citation absente de la transcription (« ${absents.slice(0, 4).join(" », « ")} »), à recopier mot pour mot`);
  }
  return ecarts;
}

/**
 * Mécanique en Markdown, sous le déroulé. `ou` situe un élément (« 12,5 s », « slide 3 », « légende ») ; `marque` nomme
 * la marque qu'un placement concurrence. "" sans mécanique (fiche écrite avant elle). Pur.
 */
export function mecaniqueMarkdown(m, { ou = (x) => `${secondes(x.debut_s)} s`, marque = null } = {}) {
  if (!m) return "";
  const cite = (nom, x, detail = "") => `- ${nom}, ${ou(x)}${detail} : « ${sansGuillemets(x.citation)} »`;
  const p = m.placement;
  return ["### Mécanique", "", ...[
    `- gabarit du hook : ${sansGuillemets(m.gabarit_hook)}`,
    m.relance && cite("relance", m.relance),
    m.bascule && cite("bascule", m.bascule),
    m.appel_action && cite("appel à l'action", m.appel_action, ` (${APPELS[m.appel_action.type] ?? m.appel_action.type})`),
    p && `- placement de produit, ${ou(p)} : ${p.produit.trim()}, ${p.role.trim().replace(/\.$/, "")} ; amené par : ${p.amene_par.trim().replace(/\.$/, "")}${p.concurrent ? ` ; concurrent${marque ? ` de ${marque.nom}` : ""}` : ""}.`,
  ].filter(Boolean)].join("\n");
}

/** Déroulé Markdown depuis les étapes validées, suivi de la mécanique quand elle est là. Pur. */
export const derouleMarkdown = (etapes, mecanique = null, marque = null) =>
  [etapes.map((e) => `- ${secondes(e.debut_s)} s : ${e.description.trim()}`).join("\n"), mecaniqueMarkdown(mecanique, { marque })].filter(Boolean).join("\n\n");

/**
 * Déroulé d'un contenu, par cache ou par `claude -p`. Rend le Markdown, ou null si aucune transcription n'existe
 * (la fiche porte alors « non collecté »). `appeler` est remplaçable pour les tests ; `marque` vient du compte.
 */
export async function enrichirDeroule({ id, etiquettes, analyse, niveau3, dossierCache, appeler = null, marque = marqueDe() }) {
  const src = sources({ analyse, niveau3 });
  if (!src.transcription.length && !src.plans.length) return null;
  const systeme = systemeDeroule(marque);
  const consigne = consigneDeroule({ etiquettes, src });
  const cle = createHash("sha256").update([VERSION, reglageTache(TACHE).modele, systeme, consigne].join("\n")).digest("hex").slice(0, 16);
  const fichier = join(dossierCache, `${id}-${cle}.json`);
  const rendre = (sortie) => derouleMarkdown(sortie.etapes, sortie.mecanique, marque);
  if (existsSync(fichier)) return rendre(JSON.parse(readFileSync(fichier, "utf8")));

  let sortie = null;
  let ecarts = [];
  for (let essai = 0; essai < 2; essai++) {
    const relance = ecarts.length ? `\n\nTa réponse précédente a été refusée : ${ecarts.join(" ; ")}. Corrige sans rien inventer.` : "";
    ({ resultat: sortie } = await appelerTache(TACHE, { systeme, consigne: consigne + relance, schema: SCHEMA_DEROULE }, { simuler: appeler }));
    ecarts = ecartsDeroule(sortie, src);
    if (!ecarts.length) break;
  }
  if (ecarts.length) throw new Error(`déroulé de ${id} refusé deux fois : ${ecarts.join(" ; ")}`);
  mkdirSync(dossierCache, { recursive: true });
  writeFileSync(fichier, JSON.stringify(sortie, null, 1));
  return rendre(sortie);
}
