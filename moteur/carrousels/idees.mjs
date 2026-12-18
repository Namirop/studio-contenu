// carrousels/idees.mjs
// Idées d'images d'un carrousel en DA b (tâche « carrousel-idees », modeles.json) : le modèle lit tout le carrousel et
// propose, pour chaque slide à image, trois idées de natures différentes (photo d'un objet ou d'un geste, image
// construite, archive ou cerveau quand le sujet s'y prête), puis retient la plus évidente pour quelqu'un qui n'a pas
// lu le corps. Les critères suivis à la main pendant la session du 17/12/2026 sont écrits dans la consigne, avec les
// images de cette session comme exemples. Règle complète : docs/regles/images.md.

import { appelerTache } from "../lib/modeles.mjs";
import { TYPES_CONSTRUITES } from "./construites.mjs";
import { sansImage } from "./gabarit.mjs";
import { texteSlide } from "./util.mjs";
import { tournuresInterdites } from "./references.mjs";

/** Les textes d'une image construite, mis à plat (le HTML libre sans ses balises). */
const textesConstruite = (v) => (typeof v === "string" ? [v.replace(/<[^>]*>/g, " ")] : Array.isArray(v) ? v.flatMap(textesConstruite) : v && typeof v === "object" ? Object.entries(v).filter(([k]) => !["type", "photo", "requete", "barrees", "surlignees", "vignettes"].includes(k)).flatMap(([, x]) => textesConstruite(x)) : []);

/** Ce qui fait refuser le texte d'une image construite : registre (tirets, « truc », « tu » élidé…) et emoji. */
export function defautsConstruite(c) {
  const texte = textesConstruite(c).join(" ");
  return [...tournuresInterdites(texte), ...(/\p{Extended_Pictographic}/u.test(texte) ? ["emoji"] : [])];
}

export const NATURES = ["photo", "construite", "archive", "cerveau"];

export const SYSTEME_IDEES = `Tu choisis les images d'un carrousel Kairn de type « science » : page crème, une image en encart par slide, passée en noir et blanc, vue en petit dans un fil TikTok par quelqu'un qui ne connaît pas le compte et ne lit pas le corps des slides.

Pour CHAQUE slide qui porte une image (la couverture et les mécanismes), propose exactement 3 idées de natures différentes :
- "photo" : un objet ou un geste précis, qui se voit tout de suite. Donne "phrase" : la photo voulue décrite EN ANGLAIS en une phrase précise de 15 à 35 mots (le sujet, le geste, l'objet, le lieu, le cadrage, la lumière), comme on la décrirait à un photographe : elle sert à une recherche par le sens (ex. « A teenager lying in bed late at night, reading a book by the light of a bedside lamp, alarm clock showing 2 am, close-up »). Et 3 requêtes EN ANGLAIS de 2 à 4 mots pour Unsplash.
- "construite" : un écran, un papier ou une carte dessinés dans la DA (types plus bas). Donne le contenu exact, court, écrit dans la langue du carrousel.
- "archive" (planche ancienne, gravure, document d'époque) ou "cerveau" (planche anatomique, IRM) : seulement quand le sujet s'y prête, c'est-à-dire quand le titre parle de la mémoire elle-même, de l'oubli, du sommeil ou de l'attention, sans objet concret. Un cerveau est toujours entier et bien cadré, jamais coupé. Donne 3 requêtes "commons" en anglais (ex. "brain engraving 19th century", "Gray's anatomy brain"). Quand le sujet ne s'y prête pas, la troisième idée est une deuxième photo, d'un autre objet ou d'un autre geste.

PHOTO OU IMAGE CONSTRUITE (critères suivis à la main, à appliquer) :
- Image construite quand le sujet est un écran ou un objet numérique que les banques montrent mal (une conversation avec une IA, des vidéos enregistrées, des captures d'écran, un historique de tutos, des onglets), ou quand le geste de la slide est invisible en photo (cacher une colonne de mots pour se tester, espacer ses séances dans la semaine).
- Photo sinon, quand un objet ou un geste concret se voit tout de suite : un livre ouvert la nuit, un réveil, un agenda papier, une main qui écrit de mémoire.
- Exemples d'images construites retenues à la main, à prendre pour modèles (ton, longueur, précision) :
  · conversation : « Fais-moi l'exercice 4. » / « Voici la solution complète, étape par étape. » / « Merci. Le suivant. » (couverture « 4 façons d'utiliser l'IA sans rien apprendre ») ;
  · conversation : « What's the difference between affect and effect again? » / « Same answer as last month: affect is usually the verb, effect the noun. » (couverture sur les questions qu'on repose à l'IA) ;
  · liste « Enregistrés · 214 » : Apprendre Excel en 10 minutes, 5 étirements pour le dos, … (couverture sur les vidéos enregistrées) ;
  · liste « Captures d'écran · 2 341 » : Code wifi de la location, Recette du gâteau au citron, … (couverture sur les captures d'écran) ;
  · liste « Watch history » : quatre fois le même tuto (Pivot tables in 5 minutes, Pivot tables explained simply, …) (couverture sur les tutos qu'on regarde en boucle) ;
  · liste de vocabulaire « Vocabulaire, semaine 3 · anglais caché », la colonne étrangère masquée par « ███ » (oublier · ██████), vignettes à false (slide « Tu reconnais le mot quand tu le lis. »).

CE QUI MARCHE, CE QUI NE MARCHE PAS (exemples jugés par Romain) :
- Bons : un livre ouvert à côté d'un réveil qui affiche 02:05 (« Tu te couches tard pour le finir ») ; une fille cachée derrière son livre (« Pourquoi tu retiens si peu de ce que tu lis ») ; la conversation avec l'IA ci-dessus ; la liste d'anglais masquée ci-dessus.
- Mauvais : un chat qui dort (pour « Tu comptes sur une image pour retenir le mot ») ; un canapé (« La séance t'a paru facile ») ; des hommes qui discutent dans la rue et un MacBook fermé (pour des slides sur l'IA) ; des fleurs séchées sur un livre et un café avec un carnet (ambiances, pas le geste) ; une vieille lettre et un panneau de rue coupé (pour l'anglais) ; des cerveaux coupés par le cadre.
- Une ambiance (café, canapé, fleurs, animal, rue) n'illustre jamais un titre. Une idée qui demande une explication est refusée : ne la propose pas.

RETENUE : pour chaque slide, "retenue" est l'indice (0, 1 ou 2) de l'idée la plus évidente pour quelqu'un qui n'a pas lu le corps : en voyant l'image à côté du titre, il comprend le rapport sans qu'on le lui dise. Couverture : l'image montre ce que nomme le titre (le livre, l'anglais, l'IA, le tuto).
- Au plus 3 images construites retenues dans tout le carrousel, 2 de préférence : on garde de vraies photos. Réserve-les aux slides dont le titre ne se montre pas en photo (un écran, un geste invisible, une idée abstraite comme « tu n'y penses plus »), pas à celles où un objet concret suffit. Jamais deux du même type (une seule page de notes, une seule conversation) : varie les types. Jamais deux images construites de suite : alterne une image construite et une vraie photo, surtout au début (couverture, slides 2 et 3).
- Pas deux fois la même scène, ni deux idées retenues trop proches, dans le carrousel.

TYPES D'IMAGES CONSTRUITES (champ "construite", textes courts, dans la langue du carrousel, sans marque ni logo ; leurs textes suivent le registre des slides : ni emoji, ni tiret « — », ni « truc », ni « t'as », « t'es » ; une conversation tient en 2 ou 3 messages courts) :
- {"type":"conversation","messages":[{"de":"toi"|"ia"|"autre","nom"?:"Léa","texte":"…"}]} : 2 à 4 messages.
- {"type":"liste","titre":"…","compte"?:"214","elements":["…"],"vignettes"?:false} : 4 ou 5 lignes ; « ███ » cache un mot.
- {"type":"onglets","nombre":"47","titres":["…"]} : des onglets ouverts.
- {"type":"vocabulaire","requete":"<photo de l'objet, en anglais>","mot":"<le mot dans la langue du lecteur>","masque":"<le mot étranger, caché>","indice":"En anglais ?"} : carte avec la photo de l'objet et le mot étranger caché.
- {"type":"notes","titre"?:"…","lignes":["…"],"barrees"?:[i],"surlignees"?:[i]} : page de carnet, 4 à 6 lignes.
- {"type":"agenda","titre"?:"…","jours":[{"jour":"Lun","entree"?:"…"}]} : une semaine, des séances dans certaines cases.
- {"type":"libre","html":"…"} : seulement si aucun type ne convient. Un petit fragment HTML avec style en ligne, qui remplit tout son cadre (display:flex, height:100%), sans image ni lien externe, avec les variables CSS var(--papier), var(--encre), var(--gris), var(--ecran), var(--ecran-fond), var(--bulle), var(--serif), var(--ecran-police). Jamais de bas vide ni de carré gris.
Pour une idée qui n'est pas construite, "construite" vaut null.

Réponds UNIQUEMENT en JSON : {"slides":[{"slide":<numéro>,"idees":[{"nature":"…","description":"<l'image en une phrase, en français>","evident":"<pourquoi on comprend sans lire le corps>","phrase":"<photo seulement : la phrase anglaise de recherche, sinon vide>","requetes":[…],"commons":[…],"construite":{…}|null}, …3],"retenue":<0-2>,"pourquoi":"<une phrase>"}]} pour les slides à image seulement, dans l'ordre.`;

const SCHEMA_IDEES = {
  type: "object",
  properties: {
    slides: {
      type: "array",
      items: {
        type: "object",
        properties: {
          slide: { type: "integer" },
          idees: {
            type: "array",
            items: {
              type: "object",
              properties: {
                nature: { type: "string", enum: NATURES },
                description: { type: "string" },
                evident: { type: "string" },
                phrase: { type: "string" },
                requetes: { type: "array", items: { type: "string" } },
                commons: { type: "array", items: { type: "string" } },
                construite: { type: ["object", "null"] },
              },
              required: ["nature", "description", "evident", "requetes", "commons", "construite"],
            },
          },
          retenue: { type: "integer" },
          pourquoi: { type: "string" },
        },
        required: ["slide", "idees", "retenue", "pourquoi"],
      },
    },
  },
  required: ["slides"],
};

/** Message des idées : les slides du carrousel, la langue, la cible et les images à éviter. */
export function messageIdees(carrousel, { eviter = [], exclues = [], seule = null, budget = null } = {}) {
  const lignes = carrousel.slides.map((s, i) => `Slide ${i + 1} (${s.type}${sansImage(s) ? ", sans image" : ""}) : ${texteSlide(s)}${s.corps ? ` | corps : ${String(s.corps).replace(/\*/g, "")}` : ""}`);
  return [
    `Carrousel « ${carrousel.sujet} » — langue ${carrousel.langue}, cible ${carrousel.cible ?? "?"}.`,
    ...lignes,
    eviter.length ? `IMAGES À ÉVITER pour ce public : ${eviter.join(" ; ")}.` : "",
    exclues.length ? `IDÉES DÉJÀ ESSAYÉES ET REFUSÉES, avec la raison (ne les repropose pas, trouve d'autres objets ou gestes, plus évidents) : ${exclues.join(" ; ")}.` : "",
    seule != null ? `Propose des idées pour la slide ${seule + 1} SEULEMENT.` : "",
    budget ?? "",
  ].filter(Boolean).join("\n");
}

/** Une idée lisible et sûre : nature connue, construite d'un type connu, requêtes en liste. Rend null si inutilisable. */
export function normaliserIdee(i) {
  if (!i || !NATURES.includes(i.nature)) return null;
  const idee = { ...i, phrase: (i.phrase ?? "").trim(), requetes: (i.requetes ?? []).filter(Boolean).slice(0, 4), commons: (i.commons ?? []).filter(Boolean).slice(0, 4) };
  if (idee.nature === "construite") {
    if (!idee.construite || !TYPES_CONSTRUITES.includes(idee.construite.type)) return null;
    // Le texte d'une image construite est publié : mêmes règles de registre que les slides.
    if (defautsConstruite(idee.construite).length) return null;
  } else {
    idee.construite = null;
    if (!idee.phrase && !idee.requetes.length && !idee.commons.length) return null;
  }
  return idee;
}

/**
 * Idées des slides à image : Map<index de slide (0..), { idees, retenue, pourquoi }>. Les idées inutilisables sont
 * retirées ; la retenue reste désignée par son contenu, pas par son rang.
 */
export function lireIdees(resultat, carrousel) {
  const parSlide = new Map();
  for (const e of resultat?.slides ?? []) {
    const i = e.slide - 1;
    const slide = carrousel.slides[i];
    if (!slide || sansImage(slide)) continue;
    const brutes = e.idees ?? [];
    const retenueBrute = brutes[e.retenue] ?? brutes[0];
    const idees = brutes.map(normaliserIdee).filter(Boolean);
    const retenue = Math.max(0, idees.findIndex((x) => x.description === retenueBrute?.description));
    parSlide.set(i, { idees, retenue, pourquoi: e.pourquoi ?? "" });
  }
  return parSlide;
}

/** Ordre d'essai des idées d'une slide : la retenue, puis les autres dans l'ordre proposé. */
export const ordreIdees = ({ idees, retenue }) => [idees[retenue], ...idees.filter((_, k) => k !== retenue)].filter(Boolean);

/**
 * Appel du modèle des idées (Opus). `seule` : l'index d'une slide, pour une relance après des idées refusées
 * (`exclues` : ce qui a été essayé, avec la raison du refus). `appel` simule la CLI en test.
 */
export async function proposerIdees(carrousel, { eviter = [], exclues = [], seule = null, budget = null, appel = null } = {}) {
  const r = await appelerTache("carrousel-idees", { systeme: SYSTEME_IDEES, consigne: messageIdees(carrousel, { eviter, exclues, seule, budget }), schema: SCHEMA_IDEES, delaiMs: 420_000 }, { simuler: appel });
  const idees = lireIdees(r.resultat, carrousel);
  if (seule != null) for (const k of [...idees.keys()]) if (k !== seule) idees.delete(k);
  return idees;
}
