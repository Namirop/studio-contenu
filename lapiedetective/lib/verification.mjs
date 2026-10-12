// Vérification automatique des images de la pie, faite par Claude en mode headless (`claude -p`) sur
// l'abonnement : aucune clé API n'est transmise au processus enfant (ANTHROPIC_API_KEY retirée de son
// environnement, sinon la CLI facturerait l'API). Une image = un appel : l'image est réduite à 1568 px de haut
// (taille que le modèle voit de toute façon) dans un dossier temporaire, Claude l'ouvre avec l'outil Read et
// rend un verdict JSON validé par schéma { numero, verdict: ok|refus, defauts: [{ code, detail }], commentaire }.
//
// Aussi : l'échelle d'escalade d'une image refusée (marches 1 à 5) et la réécriture de scène (marches 3 et 4),
// demandée elle aussi à Claude headless (texte seul).

import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

export const MODELE_VERIF = "opus";

/** Codes de défaut. `pie` : scènes P seulement ; `cause` : marche d'escalade ; `niveau` : « bloquant » (régénération,
 * escalade), « mineur » (noté sur la planche, pas de régénération) ou « selon » (le vérificateur choisit d'après la
 * grille). Grille v2 à deux niveaux (retour de Romain, arrêt 3 de l'atelier pie, 06/10/2026), recalibrée le 07/10
 * (vidéo 5) : le critère est « image propre et lisible pour la phrase », pas « conforme à chaque détail du prompt ».
 * « autre » et « écart de pose » ne bloquent jamais. Les codes marqués (v1) servent seulement à relire l'historique. */
export const DEFAUTS = {
  ailes_plumes: { pie: true, niveau: "bloquant", libelle: "aile ou plumes d'aile visibles" },
  nombre_mains: { pie: true, niveau: "bloquant", libelle: "nombre de mains ≠ 2" },
  plastron: { pie: true, niveau: "bloquant", libelle: "plastron blanc absent (col fermé)" },
  trench: { pie: true, niveau: "bloquant", libelle: "trench ouvert sur le ventre ou différent" },
  bec_jaune: { pie: true, niveau: "bloquant", libelle: "bec jaune ou clair" },
  chapeau: { pie: true, niveau: "bloquant", libelle: "chapeau différent" },
  gants: { pie: true, niveau: "bloquant", libelle: "gants différents" },
  // 12/10 (Romain, vidéo 10) : yeux jaunes vides, sans pupille, vus plusieurs fois et jamais relevés par la vérif
  yeux: { pie: true, niveau: "bloquant", libelle: "yeux sans pupille noire ou déformés" },
  plusieurs_pies: { pie: true, niveau: "bloquant", libelle: "plusieurs pies" },
  planche_personnage: { pie: true, niveau: "bloquant", libelle: "planche de personnage" },
  main_hanche: { pie: true, niveau: "selon", libelle: "main sur la hanche" },
  anatomie: { pie: true, niveau: "selon", libelle: "anatomie fausse" },
  queue_pattes: { pie: true, niveau: "mineur", libelle: "queue ou pattes rognées / qui traversent un objet" },
  taille_pie: { pie: true, niveau: "mineur", libelle: "taille de la pie dans le cadre" },
  sujet_coupe: { pie: false, niveau: "bloquant", libelle: "sujet coupé (tête ou corps)" },
  pie_en_trop: { pie: false, niveau: "bloquant", libelle: "pie dans une scène N" },
  texte_lisible: { pie: false, niveau: "selon", libelle: "texte / lettres / chiffres" },
  cadre_bordure: { pie: false, niveau: "selon", libelle: "cadre / bordure / image dans l'image" },
  action_absente: { pie: false, niveau: "bloquant", cause: "action", libelle: "action de la phrase absente" },
  objet_incoherent: { pie: false, niveau: "bloquant", cause: "action", libelle: "objet principal incohérent" },
  meuble_incomplet: { pie: false, niveau: "bloquant", cause: "action", libelle: "meuble incomplet ou absent sous un personnage" },
  personnage_en_trop: { pie: false, niveau: "selon", cause: "action", libelle: "personnage non demandé" },
  element_parasite: { pie: false, niveau: "selon", cause: "action", libelle: "élément non demandé (panneau, écran, logo…)" },
  fond_vide: { pie: false, niveau: "bloquant", cause: "action", libelle: "ciel ou vide à découvert dans un lieu" },
  ecart_pose: { pie: false, niveau: "mineur", cause: "action", libelle: "écart de pose ou d'orientation" },
  symboles_objet: { pie: false, niveau: "mineur", cause: "action", libelle: "symboles sur un objet vierge" },
  decor_flottant: { pie: false, niveau: "mineur", cause: "action", libelle: "décor : étoiles, objet flottant, lumière" },
  proportions: { pie: false, niveau: "mineur", cause: "action", libelle: "proportions" },
  ecran_de_face: { pie: false, niveau: "mineur", cause: "action", libelle: "écran montré de face" },
  chevauchement: { pie: false, niveau: "mineur", cause: "action", libelle: "personnages mal placés" },
  // Hook v2 (titre fixe en haut) : mineur partout, BLOQUANT seulement pour l'image 1 (voir noterDefaut)
  haut_occupe: { pie: false, niveau: "mineur", cause: "action", libelle: "tête ou objet principal dans la bande du titre fixe (8 à 20 % de la hauteur, images 1 à 3)" },
  autre: { pie: false, niveau: "mineur", libelle: "autre" },
  // grille v1 (avant l'atelier), pour l'historique
  taches_epaules: { pie: true, niveau: "bloquant", libelle: "tache blanche sur une seule épaule (v1)" },
  ailes_deployees: { pie: true, niveau: "bloquant", libelle: "ailes déployées / sur les côtés (v1)" },
  ailes_irisees: { pie: true, niveau: "bloquant", libelle: "ailes irisées arc-en-ciel (v1)" },
};
export const CODES_V2 = Object.keys(DEFAUTS).filter((k) => !/\(v1\)$/.test(DEFAUTS[k].libelle));
/** Niveau effectif d'un défaut : imposé par le code, sinon celui choisi par le vérificateur (bloquant par défaut). */
export const niveauDe = (d) => (DEFAUTS[d.code]?.niveau === "selon" || !DEFAUTS[d.code] ? (d.niveau === "mineur" ? "mineur" : "bloquant") : DEFAUTS[d.code].niveau);
/** Défauts de design de la pie (exclus d'un repli sur un essai refusé, comme le texte lisible). */
export const DESIGN_PIE = ["ailes_plumes", "nombre_mains", "plastron", "trench", "bec_jaune", "chapeau", "gants", "yeux", "plusieurs_pies", "planche_personnage"];
// Garde-fou : une justification qui dit elle-même le défaut petit ou discret ne peut pas bloquer
export const RE_ATTENUE = /(?<!\p{L})(petite?s?|discr[eè]te?s?|l[ée]g[eè]re?s?|l[ée]gers|tol[ée]rables?|peu lisibles?|illisibles?)(?!\p{L})/iu;

/** Niveau effectif d'un défaut rendu par la vérif, et motif d'une rétrogradation en mineur. Image stricte (1 à 3 et
 * dernière) : tout défaut remarquable bloque. Partout : un bloquant que le spectateur ne remarque pas en 1,5 s sur un
 * téléphone (`remarquable` faux), ou dont la justification le dit petit / discret / léger / tolérable / (peu) lisible,
 * devient mineur. « autre » et « écart de pose » restent toujours mineurs. Pur. */
export function noterDefaut(d, strict = false, { premiere = false } = {}) {
  const toujoursMineur = DEFAUTS[d.code]?.niveau === "mineur" && ["autre", "ecart_pose"].includes(d.code);
  // « haut_occupe » (hook v2) : ni la règle des images strictes ni le choix du vérificateur n'y changent rien, bloquant seulement pour l'image 1
  const base = d.code === "haut_occupe" ? (premiere ? "bloquant" : "mineur") : toujoursMineur ? "mineur" : strict ? "bloquant" : niveauDe(d);
  if (base === "bloquant" && d.remarquable === false) return { ...d, effectif: "mineur", retrograde: "pas remarqué en 1,5 s" };
  if (base === "bloquant" && RE_ATTENUE.test(d.detail ?? "")) return { ...d, effectif: "mineur", retrograde: `justification atténuée (« ${d.detail.match(RE_ATTENUE)[0]} »)` };
  return { ...d, effectif: base };
}

/** Défauts bloquants d'une vérif rendue : niveau effectif enregistré (règle stricte comprise) ; anciens verdicts sans
 * niveau : niveau du code. */
export const bloquants = (defauts = []) => defauts.filter((d) => (d.effectif ?? niveauDe(d)) === "bloquant");

// Observations écrites avant le verdict : forcer l'examen membre par membre et bord par bord.
const OBSERVATIONS = {
  pie: "ailes ou plumes d'aile visibles ? bras et mains comptés (où, que font-elles) ? col : plastron blanc visible ? manteau fermé ? (ou « sans objet »)",
  bords: "ce qui touche ou sort par chacun des quatre bords ; cadre, bordure ou vignette ?",
  texte: "zones à risque examinées (enseignes, écrans, papiers, calendriers, cartes) et ce qu'on y voit : lisible à taille de téléphone ou non ?",
  decor: "le lieu remplit-il le fond ? objets qui flottent ? proportions ? écrans vus de face ou de dos ?",
  objets: "chaque objet tenu en main (lequel, en double avec le décor ?) ; chaque siège ou meuble : ses pieds touchent-ils le sol ? ; personnes présentes : sont-elles décrites dans la scène demandée ?",
  action: "ce que montre l'image par rapport à la phrase",
};
export const SCHEMA = {
  type: "object",
  properties: {
    observations: { type: "object", properties: Object.fromEntries(Object.entries(OBSERVATIONS).map(([k, d]) => [k, { type: "string", description: d }])), required: Object.keys(OBSERVATIONS) },
    numero: { type: "integer" },
    defauts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          code: { type: "string", enum: CODES_V2 },
          niveau: { type: "string", enum: ["bloquant", "mineur"] },
          detail: { type: "string" },
          remarquable: { type: "boolean", description: "un spectateur le remarque-t-il en 1,5 s sur un téléphone ?" },
        },
        required: ["code", "niveau", "detail", "remarquable"],
      },
    },
    comprehensible: { type: "string", enum: ["oui", "moyen", "non"] },
    commentaire: { type: "string" },
  },
  required: ["observations", "numero", "defauts", "comprehensible", "commentaire"],
};

const SYSTEME = "Tu es le contrôleur qualité des images d'une série TikTok de dessins animés. Tu regardes chaque image avec minutie et tu distingues les défauts qui cassent l'image (bloquants) des imperfections tolérables (mineurs). Tu réponds en JSON.";

const PIE_V2 = `La pie (personnage récurrent, design v2 : ses ailes SONT ses bras, rangées dans les manches) :
- [ailes_plumes] BLOQUANT : une aile ou des plumes d'aile se voient (sur le dos, les côtés, les épaules, sous les bras, aux poignets). ATTENTION : la longue queue noir et blanc qui sort sous le manteau, et les plumes noires du bas du corps ou des cuisses visibles sous l'ourlet, ne sont PAS des ailes.
- [nombre_mains] BLOQUANT : pas exactement deux mains gantées ; compte-les en suivant chaque bras jusqu'à l'épaule.
- [plastron] BLOQUANT : pas de plastron blanc visible dans le V du col alors que le buste est vu de face ou de trois-quarts (col fermé ou V noir). De dos ou de profil strict : pas un défaut.
- Tenue CONFORME (à ne pas signaler) : fedora noir avec une bande beige et une petite plume grise piquée dans la bande ; trench beige croisé (deux rangées de boutons), ceinturé à la taille (boucle ou nœud), jusqu'aux genoux, avec pattes aux poignets ; gants bleu canard ; bec gris foncé.
- [trench] BLOQUANT seulement si le trench est ouvert sur le ventre ou les jambes, ou s'il ne ressemble plus du tout à la tenue conforme (autre couleur, autre vêtement). [chapeau] BLOQUANT seulement si le fedora manque ou change nettement (autre chapeau, autre couleur). [bec_jaune] BLOQUANT : bec jaune ou clair. [gants] BLOQUANT : gants bleu canard absents.
- [plusieurs_pies] / [planche_personnage] BLOQUANT : plus d'une pie, ou plusieurs poses.
- [yeux] Les yeux CONFORMES sont jaunes avec une pupille noire. BLOQUANT : un œil visible est vide (tout jaune ou tout blanc, sans pupille noire), révulsé ou déformé — ça se remarque toujours, le regard est le centre du personnage. Pas un défaut : pupille petite mais présente, œil caché (profil, ombre du chapeau).
- [main_hanche] BLOQUANT si une main ou un poing est posé franchement sur la hanche, coude écarté ; MINEUR si la main est seulement près de la ceinture ou de la hanche.
- [anatomie] BLOQUANT si l'anatomie est franchement fausse (membre tordu, corps qui traverse un meuble, pattes devant un meuble alors que le corps est derrière) ; MINEUR pour un petit écart.
- [queue_pattes] MINEUR : queue ou pattes rognées par un bord, queue qui traverse un objet.
- [taille_pie] MINEUR : à noter seulement si la pie remplit presque toute la hauteur, sans espace au-dessus du chapeau.
- [sujet_coupe] BLOQUANT : la pie est coupée au niveau de la tête, du chapeau ou du corps par un bord, y compris un plan trop serré où elle est coupée à la taille ou aux genoux (pattes hors cadre) ; le plan doit la montrer en entier. Seul le bout des pattes ou de la queue rogné relève de [queue_pattes].
`;

// Ancienne pie (vidéos 1 à 4, recalibration seulement) : son design n'est pas jugé (taches d'épaules, plastron), mais
// le standard v2 sur les ailes s'applique : des ailes qui pendent ou dépassent hors du manteau sont bloquantes.
const PIE_V1 = `La pie (ancien design des vidéos 1 à 4 : fedora noir, trench beige ceinturé, gants bleu canard, ailes bleu canard RANGÉES dans le dos). Ne juge pas les taches blanches des épaules ni le plastron.
- [ailes_plumes] BLOQUANT dès qu'une aile ou des plumes d'aile se voient hors du manteau, sur les côtés, derrière les épaules ou sous les bras, MÊME repliées et pendantes, même en partie, ou si elles sont irisées arc-en-ciel. La queue noir et blanc sous le manteau n'est pas une aile.
- Tenue CONFORME (à ne pas signaler) : fedora noir à bande beige avec une petite plume grise, trench beige croisé et ceinturé, gants bleu canard.
- [nombre_mains] BLOQUANT : pas exactement deux mains gantées. [bec_jaune] BLOQUANT : bec jaune. [chapeau] / [trench] BLOQUANT seulement si l'élément manque ou ne ressemble plus du tout à la tenue conforme.
- [main_hanche] BLOQUANT si posée franchement sur la hanche ; MINEUR si seulement près de la ceinture.
- [anatomie] BLOQUANT si franchement fausse ; MINEUR pour un petit écart. [queue_pattes] MINEUR. [taille_pie] MINEUR.
- [sujet_coupe] BLOQUANT : la pie coupée au niveau de la tête, du chapeau ou du corps par un bord.
- [plusieurs_pies] / [planche_personnage] BLOQUANT.
`;

/** Consigne de vérification (grille v2 à deux niveaux). `scene` : texte de la scène avec ses balises ([DÉCOR]) ; null =
 * scène inconnue (ancienne version), on juge sur la phrase. `design` : "v2" (pie redéfinie) ou "v1" (anciennes vidéos). */
export function consigneVerification({ numero, type, phrase, scene, design = "v2", strict = false, fichier = "image.jpg", titreFixe = false }) {
  const p = type === "P";
  const decor = scene ? /\[D[ÉE]COR( JOUR)?\]/i.test(scene) : false;
  return `Ouvre le fichier ${fichier} avec l'outil Read et examine l'image en entier, y compris ses quatre bords, puis liste ses défauts.

Image n° ${numero}, scène ${p ? "P (avec la pie détective)" : "N (sans la pie)"}.
Phrase dite par la voix pendant l'image : « ${phrase} »
${scene ? `Scène demandée au générateur : ${scene}` : "Scène demandée : inconnue (ancienne version) ; juge l'action d'après la phrase seule."}${decor ? "\nMode de fond : [DÉCOR] (un lieu réel qui remplit le fond)." : ""}

Critère : l'image doit être PROPRE et LISIBLE pour la phrase, sur un téléphone, pendant les 2 à 3 secondes où elle est à l'écran. Ce n'est pas un contrôle de conformité au prompt : un écart au prompt qui ne gêne ni la lecture ni la propreté de l'image est MINEUR.

Test des 1,5 s, pour chaque défaut (champ remarquable) : un spectateur qui voit l'image 1,5 s sur un téléphone le remarque-t-il ? Si non, le défaut est MINEUR, quel que soit son code.

${strict ? "Image d'ACCROCHE ou image FINALE de la vidéo : zéro défaut visible, c'est-à-dire rien qui se remarque au test des 1,5 s (pas « zéro écart au prompt »). Tout défaut remarquable comptera comme bloquant.\n\n" : ""}Chaque défaut a un code (entre crochets) et un niveau : BLOQUANT (l'image est à refaire) ou MINEUR (noté, l'image reste utilisable). Quand la grille dit « BLOQUANT si … ; MINEUR si … », choisis le niveau d'après ce que tu vois. N'emploie pas « petit », « discret », « léger », « tolérable », « peu lisible » ou « illisible » pour justifier un défaut BLOQUANT : si c'est le cas, il est MINEUR.
${p ? (design === "v1" ? PIE_V1 : PIE_V2) : "- [pie_en_trop] BLOQUANT : une pie ou une mascotte animale apparaît.\n- [sujet_coupe] BLOQUANT : le personnage ou le sujet principal est coupé au niveau de la tête ou du corps par un bord (un figurant d'arrière-plan coupé au bord relève de [personnage_en_trop], MINEUR).\n"}Toutes les scènes :
- [texte_lisible] BLOQUANT si un texte est réellement lisible à taille de téléphone (mots, chiffres nets) ; MINEUR pour des pseudo-lettres minuscules ou illisibles, des idéogrammes à peine visibles.
- [cadre_bordure] BLOQUANT si un cadre, une bordure ou une image dans l'image est nettement visible ; MINEUR pour un liseré à peine perceptible.
- [action_absente] BLOQUANT : l'action de la phrase n'est pas visible (un écart sur un détail secondaire n'est pas un défaut).
- [objet_incoherent] BLOQUANT : l'objet principal de la scène est incohérent : dupliqué (ex. un cadenas tenu en main alors que les cadenas sont sur la porte et que la scène ne demande rien en main), flottant, tenu de façon impossible, mal assemblé (clé et cadenas mal raccordés). Regarde un par un les objets tenus en main.
- [meuble_incomplet] BLOQUANT : un meuble est incomplet ou absent sous un personnage : siège ou tabouret dont les pieds ne touchent pas le sol ou n'existent pas, personnage assis sur rien. Regarde les pieds de chaque siège.
- [personnage_en_trop] personne, silhouette ou double non décrit dans la scène demandée. BLOQUANT seulement s'il est au premier plan, s'il interagit avec les personnages, ou s'il double un personnage principal (deux pies, deux clients) ; MINEUR pour un figurant du même groupe en arrière-plan ou à moitié coupé par un bord (ex. un quatrième employé derrière les trois demandés). Utilise toujours ce code pour ce cas, jamais [autre].
- [element_parasite] élément non demandé ou exclu par la scène (panneau, écran d'affichage, borne, petit logo, banderole). MINEUR par défaut ; BLOQUANT seulement s'il est au premier plan, s'il change le sens de la scène, ou s'il porte un texte lisible à taille de téléphone (dans ce cas, signale aussi [texte_lisible]).
- [fond_vide] BLOQUANT : scène [DÉCOR] dans un lieu (intérieur, hall, pièce) où un ciel étoilé ou un vide se voit à découvert à la place des murs ou du plafond, alors que le lieu doit remplir tout le fond. Un ciel vu À TRAVERS une fenêtre n'est pas un défaut.
${titreFixe ? `- [haut_occupe] Un titre fixe (1 ou 2 lignes de lettres) sera incrusté en haut de l'image, dans la bande située entre 8 % et 20 % de la hauteur. ${numero === 1 ? "BLOQUANT pour cette image n° 1 : le visage, les yeux ou le bec de la pie, ou un objet principal, se trouvent dans cette bande et passeraient sous le titre." : "MINEUR : la tête, le chapeau de la pie ou un objet principal se trouvent dans cette bande (sous le titre) ; ce défaut ne bloque jamais cette image."} Un ciel, un mur, un plafond ou un fond vide dans cette bande, ce n'est pas un défaut.\n` : ""}- [ecart_pose] MINEUR : pose, orientation ou regard différents de la scène demandée (profil demandé, face obtenue ; regard dans une autre direction) alors que la phrase reste lisible. Si la phrase devient illisible, c'est [action_absente].
- [decor_flottant] MINEUR : objet qui flotte, petite incohérence de lumière ou de reflet, étoiles sur un mur.
- [proportions] MINEUR : objet de taille irréaliste. [ecran_de_face] MINEUR : écran utilisé par un personnage qui nous fait face, montré de face. [chevauchement] MINEUR : personnages sur des sols différents ou l'un caché par l'autre. [symboles_objet] MINEUR : points ou symboles sur un objet censé être vierge.
- [autre] tout autre écart, toujours MINEUR. Un défaut qui casse l'image relève d'un des codes ci-dessus : utilise ce code-là, jamais [autre].

Signal non bloquant, champ comprehensible : l'image se comprend-elle seule, sans la voix, au moins à peu près, par rapport à la phrase ? oui / moyen / non.

Règles : remplis d'abord observations. Ne signale que ce que tu vois vraiment, avec un détail précis (où, quoi) ; pas de défaut pour une simple préférence de style. defauts vide si l'image est parfaite. numero = ${numero}. commentaire : une ou deux phrases en français.`;
}

/** Environnement du processus enfant : jamais de clé API Anthropic, pour rester sur l'abonnement. */
function envAbonnement() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL)$/.test(k) || k === "CLAUDE_CODE_USE_BEDROCK" || k === "CLAUDE_CODE_USE_VERTEX") delete env[k];
  return env;
}

/** Chemin de la CLI : CLAUDE_EXE, sinon claude.exe trouvé dans le PATH (directement ou derrière claude.cmd de npm). */
let exe = null;
function exeClaude() {
  if (exe) return exe;
  if (process.env.CLAUDE_EXE) return (exe = process.env.CLAUDE_EXE);
  if (process.platform !== "win32") return (exe = "claude");
  for (const d of (process.env.PATH ?? "").split(delimiter)) {
    for (const f of [join(d, "claude.exe"), join(d, "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")]) if (existsSync(f)) return (exe = f);
  }
  throw new Error("claude.exe introuvable dans le PATH (définir CLAUDE_EXE)");
}

/** Appel `claude -p` ; renvoie la sortie structurée (schéma) ou le texte. Rejette si erreur. */
export function appelClaude({ consigne, cwd, schema = null, outils = true, modele = MODELE_VERIF, delaiMs = 240_000 }) {
  const args = ["-p", "--output-format", "json", "--model", modele, "--safe-mode", "--no-session-persistence", "--permission-prompts", "none", "--system-prompt", SYSTEME];
  if (outils) args.push("--tools", "Read", "--allowedTools", "Read");
  else args.push("--tools", "");
  if (schema) args.push("--json-schema", JSON.stringify(schema));
  return new Promise((resolve, reject) => {
    // Exécutable lancé sans shell (le schéma JSON passe tel quel en argument) ; la consigne passe par stdin
    const enfant = spawn(exeClaude(), args, { cwd, env: envAbonnement() });
    let sortie = "";
    let erreurs = "";
    const minuteur = setTimeout(() => (enfant.kill(), reject(new Error(`claude -p : délai de ${delaiMs / 1000} s dépassé`))), delaiMs);
    enfant.stdout.on("data", (d) => (sortie += d));
    enfant.stderr.on("data", (d) => (erreurs += d));
    enfant.on("error", (e) => (clearTimeout(minuteur), reject(e)));
    enfant.on("close", (code) => {
      clearTimeout(minuteur);
      let j = null;
      try {
        j = JSON.parse(sortie);
      } catch {
        return reject(new Error(`claude -p (code ${code}) : sortie non JSON ${(sortie || erreurs).slice(0, 300)}`));
      }
      if (j.is_error) return reject(new Error(`claude -p : ${String(j.result ?? j.subtype).slice(0, 300)}`));
      resolve({ resultat: schema ? (j.structured_output ?? JSON.parse(j.result)) : j.result, duree: j.duration_ms, coutListeUsd: j.total_cost_usd });
    });
    enfant.stdin.end(consigne);
  });
}

/** Appel vision générique : l'image est réduite à 1568 px de haut dans un dossier temporaire puis lue par Claude
 * (outil Read) avec la consigne donnée ; sortie validée par le schéma. Trois tentatives, espacées. */
export async function appelVision({ fichier, consigne, schema, modele = MODELE_VERIF }) {
  const dossier = mkdtempSync(join(tmpdir(), "vision-pie-"));
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", fichier, "-vf", "scale=-2:1568", "-q:v", "2", join(dossier, "image.jpg")]);
    let derniere;
    for (let essai = 0; essai < 3; essai++) {
      // Relances espacées : un incident passager (CLI en cours de mise à jour, surcharge) ne doit pas faire échouer la vérif
      if (essai) await new Promise((r) => setTimeout(r, 15_000 * essai));
      try {
        return (await appelClaude({ consigne, cwd: dossier, schema, modele })).resultat;
      } catch (e) {
        derniere = e;
      }
    }
    throw derniere;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Position du visage de la pie (centre de la tête, fractions 0..1 de la largeur et de la hauteur), pour le zoom lent
 * de la dernière image au montage. null si aucune pie n'est visible. */
export async function localiserVisage(fichier, modele = MODELE_VERIF) {
  const schema = { type: "object", properties: { trouve: { type: "boolean" }, x: { type: "number" }, y: { type: "number" } }, required: ["trouve", "x", "y"] };
  const r = await appelVision({
    fichier,
    schema,
    modele,
    consigne: "Ouvre image.jpg avec l'outil Read. Donne la position du centre de la tête de la pie (le personnage en chapeau) : x = fraction de la largeur depuis le bord gauche, y = fraction de la hauteur depuis le haut, entre 0 et 1. trouve = false s'il n'y a pas de pie.",
  });
  return r.trouve ? { x: Math.min(1, Math.max(0, r.x)), y: Math.min(1, Math.max(0, r.y)) } : null;
}

/** Vérifie une image (grille v2 à deux niveaux). Renvoie { numero, verdict (refus = au moins un bloquant), defauts
 * [{ code, niveau, detail }], comprehensible, commentaire, observations, modele, duree } ou { numero, erreur }. */
export async function verifierImage({ fichier, numero, type, phrase, scene, design = "v2", strict = false, modele = MODELE_VERIF, titreFixe = false }) {
  const dossier = mkdtempSync(join(tmpdir(), "verif-pie-"));
  try {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", fichier, "-vf", "scale=-2:1568", "-q:v", "2", join(dossier, "image.jpg")]);
    let derniere;
    for (let essai = 0; essai < 3; essai++) {
      // Relances espacées : un incident passager (CLI en cours de mise à jour, surcharge) ne doit pas faire échouer la vérif
      if (essai) await new Promise((r) => setTimeout(r, 15_000 * essai));
      try {
        const { resultat, duree } = await appelClaude({ consigne: consigneVerification({ numero, type, phrase, scene, design, strict, titreFixe }), cwd: dossier, schema: SCHEMA, modele });
        // Niveau effectif (code, image stricte, test des 1,5 s, garde-fou des justifications) ; refus si au moins un bloquant
        const defauts = (resultat.defauts ?? []).filter((d) => DEFAUTS[d.code] && (type === "P" || !DEFAUTS[d.code].pie) && (titreFixe || d.code !== "haut_occupe")).map((d) => noterDefaut(d, strict, { premiere: numero === 1 }));
        for (const d of defauts.filter((x) => x.retrograde)) console.log(`  ${String(numero).padStart(2, "0")} vérif : ${d.code} rétrogradé en mineur (${d.retrograde})`);
        return { numero, verdict: bloquants(defauts).length ? "refus" : "ok", strict, defauts, commentaire: resultat.commentaire ?? "", comprehensible: resultat.comprehensible ?? null, observations: resultat.observations ?? null, modele, duree: Math.round(duree / 100) / 10 };
      } catch (e) {
        derniere = e;
      }
    }
    return { numero, erreur: derniere.message.slice(0, 300) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Exécute des tâches asynchrones avec au plus `n` en parallèle, dans l'ordre de la liste. */
export async function enParallele(taches, n, fn) {
  const sorties = new Array(taches.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, taches.length) }, async () => {
      while (i < taches.length) {
        const k = i++;
        sorties[k] = await fn(taches[k], k);
      }
    }),
  );
  return sorties;
}

// ─── Échelle d'escalade d'une image refusée ────────────────────────────────────────────────────────────────
//
// Marche 1 : relance simple, même prompt (2 essais max) ; 2 : même idée, cadrage resserré, pie en pied (+ ailes cachées et
// mains occupées si la pie est en cause, 1 essai) ; 3 : nouvelle idée visuelle pour la même phrase (2 essais, une
// idée par essai) ; 4 : version très simple, la pie avec un seul objet sur fond uni ou un objet seul (1 essai) ;
// 5 : repli sur le meilleur essai refusé de la MÊME scène (jamais l'image d'une autre scène : pas de doublon dans la
// vidéo). On s'arrête dès qu'un essai est validé.

export const MARCHES = {
  0: "génération initiale",
  1: "relance simple",
  2: "cadrage resserré",
  3: "nouvelle idée",
  4: "version très simple",
  5: "repli : meilleur essai refusé",
};
const MAX = { 1: 2, 2: 1, 3: 2, 4: 1, 5: 1 };
// Suites de marches selon la cause du refus. La pie (ailes, mains, anatomie) : directement la marche 2.
// L'action ou l'objet mal rendus : une seule relance simple, puis la marche 3. Le reste : l'échelle complète.
const SUITES = {
  pie: [[2, 1], [3, 2], [4, 1], [5, 1]],
  action: [[1, 1], [3, 2], [4, 1], [5, 1]],
  autre: [[1, 2], [2, 1], [3, 2], [4, 1], [5, 1]],
};

const RE_PIE = /aile|plume|trois mains|une (seule )?main|deux mains|main sur la hanche|bras|anatom|épaule|epaule|tache|bec|chapeau|trench|manteau|gant|plastron|traverse|pie (qui )?flotte|deux pies|planche|patte/i;
const RE_ACTION = /action|montr|tomb|objet|double|flotte|raccord|cadenas|meuble|siège|siege|chaise|personnage|silhouette|domino|carte|symbole|point|scène|scene|illustr|métaphore|ne (se )?voit|on ne comprend|absent/i;

/** Cause d'un refus, à partir d'une raison en texte libre (Romain) ou de codes de défaut (vérif). */
export function causeRefus({ raison = "", codes = [] }) {
  if (codes.length) {
    // Pie : défauts de rendu du personnage ; queue/pattes rognées ou taille (mineurs, bloquants en image stricte) n'en sont pas
    if (codes.some((c) => DEFAUTS[c]?.pie && DEFAUTS[c].niveau !== "mineur")) return "pie";
    if (codes.some((c) => DEFAUTS[c]?.cause === "action")) return "action";
    return "autre";
  }
  if (RE_PIE.test(raison)) return "pie";
  if (RE_ACTION.test(raison)) return "action";
  return "autre";
}

/** Marche suivante pour une image : `essais` = marches déjà tentées (0 = génération initiale), cause du dernier
 * refus, `restants` = essais encore permis avant le repli (plafond du mode auto). Jamais de retour en arrière : seules
 * les marches ≥ la plus haute déjà tentée sont candidates. Pur. */
export function marcheSuivante(marchesTentees, cause, restants = Infinity) {
  if (restants <= 0) return 5;
  const haute = Math.max(0, ...marchesTentees);
  const compte = (m) => marchesTentees.filter((x) => x === m).length;
  // Plafond d'essais (mode auto) : le dernier essai avant le repli ne répète pas une marche déjà tentée
  for (const [m, max] of SUITES[cause] ?? SUITES.autre) if (m >= haute && compte(m) < Math.min(max, MAX[m]) && !(restants === 1 && compte(m))) return m;
  return 5;
}

// Plus de waist-up (atelier pie, arrêt 3 : aucun modèle ne le respectait, et la vérif refuse une pie coupée) : la
// marche 2 garde la pie en pied, plus grande et centrée, dans un entourage dépouillé.
export const CADRAGE_SERRE = "Framing: full-body shot, the character centered and a bit larger in the frame, seen in full from head to feet with clear space above the hat; simple uncluttered surroundings.";
export const CADRAGE_SERRE_N = "Framing: closer shot, the main subject centered with empty background around it.";
export const AJOUT_PIE_SERRE = "No wings or feathers are visible anywhere. Both gloved hands are busy holding or pointing at something.";

/** Scène et cadrage de la marche 2 (même idée, cadrage resserré). Pur. */
export function sceneMarche2(s, cause) {
  if (s.type !== "P") return { scene: s.scene, cadrage: CADRAGE_SERRE_N };
  const ajout = cause === "pie" && !s.scene.includes(AJOUT_PIE_SERRE) ? ` ${AJOUT_PIE_SERRE}` : "";
  return { scene: `${s.scene}${ajout}`, cadrage: CADRAGE_SERRE };
}

const SCHEMA_SCENE = {
  type: "object",
  properties: { type: { type: "string", enum: ["P", "N"] }, scene: { type: "string" }, idee: { type: "string" } },
  required: ["type", "scene", "idee"],
};

// Règles d'écriture des scènes (atelier pie, fiche §4), données à Claude pour chaque réécriture
const REGLES_SCENE = `Règles d'écriture (obligatoires) :
1. La scène commence par son mode de fond : « [DÉCOR] » si elle se passe dans un lieu (décrit simplement), « [FOND UNI] » pour un objet seul, un concept ou une pose sans lieu. Personnages toujours en entier (pas de gros plan).
2. Écrans : jamais un écran vu de face s'il est tenu ou utilisé par un personnage qui nous fait face ; on le montre de dos, de côté ou par-dessus l'épaule ; son contenu se limite à une lueur ou une forme simple, sans bouton.
3. Échelle : aucun objet géant ou énorme ; tailles réalistes.
4. Deux personnages : dire qui est à gauche, qui est à droite, à quelle distance, sur le même sol.
5. Préférer un personnage qui agit dans un lieu à un objet seul ; l'image doit se comprendre seule, au moins à peu près.
6. Éléments récurrents : un calendrier = « a wall calendar grid of blank squares with no header row » ; un écran = « the screen shows only a soft glow » ; une enveloppe = « a blank envelope ».
7. Tout objet qui pourrait porter du texte est décrit vierge (« completely blank, no letters, no symbols ») ; pas d'enseigne.
8. Gestes des mains : éviter les gestes fins (couper avec des ciseaux, nouer, taper au clavier en gros plan, manipuler de petits objets) ; préférer des gestes simples (tenir, montrer, pointer, ouvrir).
9. Pas de façade de magasin ou de bâtiment vue de l'extérieur (elle génère des enseignes) : montrer les lieux de l'intérieur.
10. Aéroports (et gares, halls) : ni écran d'affichage, ni panneau, ni banderole, ni logo ; chaque scène de ce type le dit (« No display screens, no signs, no banners, no logos anywhere »), avions compris (« plain fuselage with no logo and no lettering »).`;

/** Marches 3 et 4 : Claude réécrit la scène (texte seul). `tentatives` = scènes déjà essayées et raisons du refus. */
export async function reecrireScene({ marche, s, tentatives, cause, modele = MODELE_VERIF }) {
  const histo = tentatives.map((t) => `- (marche ${t.marche}) ${t.scene} → refusée : ${t.raison || "défauts : " + (t.codes ?? []).join(", ")}`).join("\n");
  const consigne =
    marche === 3
      ? `Une image d'une vidéo TikTok (dessin animé, une image par phrase de la voix off) a été refusée plusieurs fois. Écris une NOUVELLE idée visuelle pour la même phrase : une autre métaphore ou une autre action qui illustre toujours clairement la phrase (ex. dominos → château de cartes), différente de toutes les idées déjà essayées.

Phrase : « ${s.phrase} »
Type actuel : ${s.type === "P" ? "P (avec la pie détective : black magpie, fedora, closed beige trench coat, teal-blue gloves, no visible wings)" : "N (sans la pie)"}.
Idées déjà essayées :
${histo}

Contraintes : garde le type ${s.type} ; une seule action simple et lisible, peu d'objets ; ${s.type === "P" ? "la pie a les deux mains gantées occupées (tenir, montrer), jamais une main sur la hanche ; " : ""}la scène est écrite en anglais, une à deux phrases, dans le style : « [DÉCOR] In a small office, the magpie holding … ». idee : la métaphore choisie, en quelques mots en français.

${REGLES_SCENE}`
      : `Une image d'une vidéo TikTok (dessin animé, une image par phrase de la voix off) a été refusée à chaque essai. Écris une version TRÈS SIMPLE de la scène : ${cause === "pie" ? "un objet seul sur fond uni, sans la pie (type N), puisque c'est le rendu de la pie qui échoue" : "la pie avec un seul objet sur fond uni (type P), ou un objet seul sans la pie (type N) si c'est plus clair"}. L'objet doit évoquer la phrase.

Phrase : « ${s.phrase} »
Idées déjà essayées :
${histo}

Contraintes : un seul objet, la scène commence par « [FOND UNI] » ; l'objet est décrit vierge (« completely blank, no letters, no symbols ») ; si la pie est présente, ses deux mains gantées tiennent l'objet. Scène en anglais, une phrase. type : P ou N. idee : en quelques mots en français.

${REGLES_SCENE}`;
  const dossier = mkdtempSync(join(tmpdir(), "scene-pie-"));
  try {
    const { resultat } = await appelClaude({ consigne, cwd: dossier, schema: SCHEMA_SCENE, outils: false, modele });
    return { type: marche === 3 ? s.type : resultat.type, scene: resultat.scene.trim(), idee: resultat.idee };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Essais candidats à un repli, du moins grave au plus grave : `eligibles` = sans défaut de design de la pie ni texte
 * lisible bloquants ; `tous` = tous, classés par nombre de défauts bloquants. Pur. */
export function classerEssais(essais) {
  const nb = (e) => bloquants(e.verif?.defauts).length;
  const tous = essais.filter((e) => e.verif && !e.verif.erreur).sort((a, b) => nb(a) - nb(b) || b.version - a.version);
  const eligibles = tous.filter((e) => !bloquants(e.verif.defauts).some((d) => DESIGN_PIE.includes(d.code) || d.code === "texte_lisible"));
  return { eligibles, tous };
}

/** Choisit l'essai le moins grave parmi des candidats { version, fichier, verif } d'une même scène : un seul candidat au
 * plus petit nombre de bloquants → lui ; sinon Claude compare les images à égalité et garde la plus propre et la plus
 * lisible pour la phrase. Renvoie { version, raison }. */
export async function choisirMeilleurEssai({ s, candidats, modele = MODELE_VERIF }) {
  if (!candidats.length) return null;
  const nb = (e) => bloquants(e.verif.defauts).length;
  const egaux = candidats.filter((e) => nb(e) === nb(candidats[0]));
  const resume = (e) => `${nb(e)} défaut(s) bloquant(s) : ${bloquants(e.verif.defauts).map((d) => `${d.code} (${d.detail})`).join(" ; ") || "aucun"}`;
  if (egaux.length === 1) return { version: egaux[0].version, raison: `essai v${egaux[0].version}, le moins grave : ${resume(egaux[0])}` };
  const dossier = mkdtempSync(join(tmpdir(), "repli-pie-"));
  try {
    for (const e of egaux) execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", e.fichier, "-vf", "scale=-2:1568", "-q:v", "2", join(dossier, `essai-v${e.version}.jpg`)]);
    const consigne = `Pour la phrase « ${s.phrase} » d'une vidéo TikTok (dessin animé, une image par phrase), aucun essai n'a été validé. Ouvre avec l'outil Read chacun de ces essais refusés et choisis le moins grave : l'image la plus propre et la plus lisible pour la phrase, sur un téléphone.

${egaux.map((e) => `- essai-v${e.version}.jpg : ${resume(e)}`).join("\n")}

Réponds avec la version choisie et une raison courte en français.`;
    const schema = { type: "object", properties: { version: { type: "integer", enum: egaux.map((e) => e.version) }, raison: { type: "string" } }, required: ["version", "raison"] };
    const { resultat } = await appelClaude({ consigne, cwd: dossier, schema, modele });
    return resultat;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Compréhension « seule » comparée (oui > moyen > non). Pur. */
export const RANG_COMPREHENSION = { oui: 2, moyen: 1, non: 0 };

/** Codes de la grille v2 déduits d'une raison de refus écrite par Romain (calibration). La tache d'une seule épaule
 * (ancien design) n'est plus un critère. Pur. */
export function codesDepuisRaison(raison) {
  const r = raison.toLowerCase();
  const codes = new Set();
  if (/ailes? (qui sortent|déployée|grandes ouvertes|pendantes)|aile déployée|irisée|arc-en-ciel/.test(r)) codes.add("ailes_plumes");
  if (/main sur la hanche/.test(r)) codes.add("main_hanche");
  if (/trois mains|3 mains/.test(r)) codes.add("nombre_mains");
  if (/traverse|pie (qui )?flotte/.test(r)) codes.add("anatomie");
  if (/en double|raccord|cadenas qui flotte|objet/.test(r)) codes.add("objet_incoherent");
  if (/siège|siege|meuble|chaise/.test(r)) codes.add("meuble_incomplet");
  if (/personnages? non demandés?|silhouette/.test(r)) codes.add("personnage_en_trop");
  if (/enseigne lisible/.test(r)) codes.add("texte_lisible");
  if (/coupée? à la taille|plan trop serré/.test(r)) codes.add("sujet_coupe");
  if (/cadre|bordure/.test(r)) codes.add("cadre_bordure");
  if (/lettre|texte/.test(r)) codes.add("texte_lisible");
  if (/avec des points|symboles/.test(r)) codes.add("symboles_objet");
  if (/coupée? par le bord/.test(r)) codes.add("sujet_coupe");
  if (/action|ne tombe pas|ne s'écroule pas/.test(r)) codes.add("action_absente");
  return [...codes];
}

/** Reporte les verdicts de Romain (validation.json : images + historique, par numéro et version) sur les essais
 * consignés qui n'en ont pas encore. Modifie `validation` en place ; renvoie le nombre d'essais complétés. */
export function synchroniserEssais(validation) {
  const verdicts = [...(validation.historique ?? []), ...(validation.images ?? [])].filter((v) => v.statut);
  let n = 0;
  for (const e of validation.essais ?? []) {
    if (e.verdict) continue;
    const v = verdicts.find((x) => x.numero === e.numero && x.version === e.version);
    if (!v) continue;
    Object.assign(e, { verdict: v.statut === "ok" ? "ok" : "refus", raison: v.raison ?? "", source: "romain" });
    n++;
  }
  return n;
}
