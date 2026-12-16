// moteur/lib/scripts-consignes.mjs
// Consignes et sorties attendues des modèles qui écrivent et relisent un script face caméra (lib/generateur.mjs). Tout est
// pur : le public, les mots à employer et à éviter viennent de compte.yaml, ce qu'on peut dire de l'app de produit.yaml,
// ce que la recherche permet de references.json, la façon de parler des prises retranscrites.

import { z } from "zod";

import { ACCROCHE_MOTS_MAX, EXEMPLE_MAX, LIGNES, LIGNE_MOTS_MAX, motsDuCorps } from "./scripts-garde-fous.mjs";

/** Tâches de moteur/modeles.json. Deux rédactions : deux modèles comparés à l'aveugle. */
export const TACHES = { matiere: "scripts-matiere", accroches: "scripts-accroches", redaction: ["scripts-redaction", "scripts-redaction-comparee"], controle: "scripts-controle" };

const assembler = (lignes) => lignes.filter((l) => l !== null && l !== undefined).join("\n");

const LANGUE = [
  "Langue :",
  "- du français parlé, écrit directement en français. Jamais traduit, jamais calqué de l'anglais ;",
  "- si la phrase ne se dit pas à voix haute à un ami, elle ne s'écrit pas. Tutoiement ; l'oral léger est bienvenu (« t'as », « un truc », « c'est pas ») sans en mettre partout ;",
  "- des phrases courtes de longueurs inégales, un verbe concret plutôt qu'un nom abstrait ;",
  "- ce qui trahit un texte généré, à ne jamais écrire : les oppositions balancées à répétition (« ce n'est pas X, c'est Y » : une au plus dans tout le script), les listes de trois, les questions d'une syllabe qui relancent (« Le pire ? », « Résultat ? », « Et tu sais quoi ? »), les aphorismes en fin de ligne, « spoiler », « et c'est là que », « la clé, c'est », « ton cerveau adore », « imagine » ;",
  "- ni point d'exclamation, ni emoji, ni superlatif.",
].join("\n");

const blocRefs = (refs) => refs.map((r) => `- ${r.mecanisme}. ÉTABLI : ${r.etabli}\n  LIMITES : ${r.limites}\n  CHIFFRES AUTORISÉS : ${r.chiffres.length ? r.chiffres.join(" | ") : "aucun"}`).join("\n");

const blocMatiere = (choisies) => (choisies.length
  ? choisies.map((f, i) => `[${i + 1}] ${f.quoi} : ${f.phrase}${f.gabarit ? ` (gabarit : ${f.gabarit})` : ""}`).join("\n")
  : "(la veille n'a rien donné d'utile pour ce sujet)");

/** Ce que les deux écritures partagent : public, idée, références, matière, voix. */
function blocCommun({ script, cible, refs, oral, langue }) {
  const v = cible.voix[langue];
  return assembler([
    `À qui on parle : ${v.lecteur}.`,
    v.scenes.length ? `Ses scènes à lui, pour t'inspirer : ${v.scenes.join(" ; ")}.` : null,
    v.mots.length ? `Ses mots : ${v.mots.join(", ")}.` : null,
    v.eviter.length ? `À éviter, sauf si l'idée l'exige : ${v.eviter.join(", ")}.` : null,
    v.ton ? `Ton : ${v.ton}.` : null,
    "", `L'idée, une seule : ${script.idee}`, `Ce qu'on raconte : ${script.raconter}`, script.a_eviter ? `À ne pas faire : ${script.a_eviter}` : null,
    "", "Ce que la recherche permet de dire, et rien de plus :", blocRefs(refs),
    "Aucun chiffre hors de ceux-là, ni en chiffres ni en lettres (pas de « cinq minutes », « deux jours » ou « trois fois » s'ils ne sont pas autorisés). Un délai autorisé (« une semaine après ») sert à raconter le test de l'étude, jamais à donner un rythme au spectateur. Ni nom de chercheur, ni date, ni nom de revue. Si l'étude porte sur autre chose que le cas du spectateur, raconte l'étude pour ce qu'elle est, puis fais le lien en proposant au spectateur d'essayer sur son cas. Ne récite pas la limite à voix haute (« ça portait sur des objets, pas des livres ») : il suffit de ne rien affirmer de trop.",
    "", "Ce que la veille a trouvé d'utile chez d'autres créateurs. Ce sont des mécaniques : refais-les sur notre idée, avec nos mots. Ne reprends aucune phrase.", blocMatiere(script.matiere.choisies),
    "", "Comment parle la personne qui dira ce texte (une vraie prise, mot pour mot). Garde ce naturel, pas ses phrases :", oral,
    "", LANGUE,
  ]);
}

/** Consigne des accroches et de l'exemple. `dejaDites` : accroches de nos autres vidéos. */
export function consigneAccroches(o) {
  const { script, familles, nombre, produit, marque, dejaDites, cibleId, reglages } = o;
  const gardees = script.accroches_gardees ?? [];
  const aEcrire = nombre - gardees.length;
  return assembler([
    `Tu écris les ouvertures d'une vidéo face caméra de ${reglages.duree_s.join(" à ")} secondes, et l'exemple qui sera montré à l'écran. La suite de la vidéo sera écrite par quelqu'un d'autre et devra marcher après n'importe laquelle de tes ouvertures.`, "",
    blocCommun(o), "",
    gardees.length ? `Déjà choisies, à ne pas toucher ni recopier dans ta réponse : ${gardees.map((a) => `« ${a.texte} » (${a.famille})`).join(" ")}. Les tiennes s'y ajoutent et doivent mener à la même suite qu'elles.` : null,
    `Écris ${aEcrire} accroche${aEcrire > 1 ? "s VRAIMENT différentes" : " VRAIMENT différente des autres"} : pas une autre formulation de la même phrase, une autre porte d'entrée.`,
    `- chacune d'une famille différente, prise dans : ${familles.filter((f) => !gardees.some((a) => a.famille === f)).join(", ")} ;`,
    "- elle se comprend seule, en deux secondes, par quelqu'un qui ne connaît ni le compte ni le sujet. Une seule pensée : elle entre par l'histoire de la vidéo (un objet, une expérience) OU par la vie du spectateur, jamais les deux collés. La suite fera le lien ;",
    "- elle donne envie d'entendre la suite sans donner la réponse ;",
    "- toutes mènent à la même suite : la ligne d'après est la même pour les trois. Si l'une parle d'un objet ou d'une expérience, aucune autre n'en prend un différent. Donne dans « suite » ce que cette ligne doit faire, en une phrase ;",
    `- une phrase, deux au plus, ${ACCROCHE_MOTS_MAX} mots au plus (une apostrophe sépare deux mots), et plutôt la moitié. Elle ne nomme pas ${marque} ;`,
    "- elle ne prête aucun vécu à la personne qui parle (« je viens d'apprendre », « ça m'est arrivé ») ;",
    "- concrète : un geste, un objet, un moment. Pas de promesse creuse. Dis-la à voix haute : si tu dois la relire pour la comprendre, elle est ratée ;",
    "- fiche : le numéro de la mécanique dont elle se sert, null si aucune. Se servir de la veille n'est pas obligatoire ; ne cite une fiche que si l'accroche lui doit vraiment quelque chose. comment : en quelques mots simples, ce qui en vient.",
    dejaDites.length ? `Déjà dites dans nos autres vidéos, à ne pas refaire : ${dejaDites.map((t) => `« ${t} »`).join(" ")}` : null,
    "",
    ...(script.exemple_impose ? [`L'exemple montré à l'écran du début à la fin est déjà choisi, recopie-le tel quel : « ${script.exemple_impose} »`] : [
    `L'exemple : UNE phrase courte que ce spectateur voudrait retenir, et qu'on verra collée dans ${marque}, puis transformée en questions. Elle reste à l'écran du début à la fin de la vidéo.`,
    `- ${marque}, c'est : ${produit.fait}. Ce spectateur y colle : ${produit.depots[cibleId]} ;`,
    "- liée au sujet de la vidéo : elle doit paraître évidente quand on l'entend parler. Si la vidéo raconte un objet, un geste ou une langue, l'exemple vient de là ;",
    script.piste_exemple ? `- piste : ${script.piste_exemple} ;` : null,
    "- c'est une connaissance que cette personne a lue, vue ou entendue et veut garder. Jamais la morale de la vidéo, ni un conseil ou un fait sur la mémoire, l'apprentissage ou l'illusion de savoir ;",
    "- vraie et vérifiable : un fait établi, une traduction exacte. Aucun chiffre, aucune citation de livre, aucun nom d'auteur ;",
    "- elle apprend quelque chose de précis, sur quoi on peut poser une question ; concrète, un peu surprenante ;",
    `- ${EXEMPLE_MAX - 5} caractères au plus. Pour un mot ou une expression : « expression » veut dire « sens ».`,
    ]),
  ]);
}

export const schemaAccroches = (familles) => z.object({
  accroches: z.array(z.object({ texte: z.string(), famille: z.enum(familles), fiche: z.number().int().nullable(), comment: z.string().nullable() })),
  suite: z.string(),
  exemple: z.string(),
});

/** Une façon de bâtir la phrase sur l'app par script du lot : sans cela, elles finissent toutes pareilles. */
const TOURNURES = (marque) => [
  `commence par le geste : « Colle cette phrase dans ${marque} »`, `a ${marque} pour sujet : c'est lui qui en fait des questions, une fois la phrase collée`,
  "commence par la phrase de l'écran, puis dit où on la colle", "commence par le but : la garder", `commence par « Dans ${marque}, »`,
];

/** Consigne du corps. `rang` : place du script dans le lot. `acces` : mention d'accès à dire, ou null ; `phrasesAvant` : phrases sur l'app des autres scripts. */
export function consigneCorps(o) {
  const { script, produit, marque, reglages, acces, phrasesAvant } = o;
  const [min, max] = motsDuCorps(script.accroches, reglages);
  return assembler([
    `Tu écris la suite d'une vidéo face caméra de ${reglages.duree_s.join(" à ")} secondes, à dire telle quelle. L'accroche est déjà écrite ; tu écris tout ce qui vient après.`, "",
    blocCommun(o), "",
    "Les accroches possibles. Une seule sera tournée, on ne sait pas laquelle : ta première ligne doit s'enchaîner naturellement après CHACUNE, sans la répéter ni répondre à une question que seule l'une d'elles pose.",
    ...script.accroches.map((a) => `- « ${a.texte} »`), script.suite ? `Ce que ta première ligne doit faire : ${script.suite}` : null, "",
    `À l'écran, pendant toute la vidéo, on verra cet exemple : « ${script.exemple} ». La voix le dit, avec ses mots, dans une ligne à lui, AVANT la ligne sur ${marque} : amène-le comme une chose que le spectateur vient de lire, de voir ou d'entendre. La ligne sur ${marque} dit alors seulement « cette phrase » ou « la phrase des koalas », sans la redire. C'est elle qu'on colle, et rien d'autre (ni « tes notes », ni « ta liste », ni « ta capture »). Si tu fais chercher un mot ou un fait au spectateur, c'est celui-là.`,
    script.a_l_ecran ? `À l'écran : ${script.a_l_ecran}` : null, "",
    "Le texte :",
    `- ${LIGNES[0]} à ${LIGNES[1]} lignes ; une ligne = un plan, une à trois phrases courtes, ${LIGNE_MOTS_MAX} mots au plus ;`,
    `- entre ${min} et ${max} mots en tout (une apostrophe sépare deux mots). Vise le milieu ;`,
    "- une seule idée, racontée : du concret d'abord, l'explication ensuite, puis ce que le spectateur peut faire ce soir, même sans l'app ;",
    "- une seule expérience racontée, la plus parlante. S'il y a une autre référence, elle t'autorise à donner le conseil, pas à raconter une deuxième étude ;",
    "- ne prête aucun vécu à la personne qui parle (« moi le premier », « ça m'est arrivé », « je fais ça tous les jours ») : elle ne dit que ce qu'elle peut assumer ;",
    "- ne donne pas la cause d'un résultat si la référence ne la donne pas ;",
    "- chaque ligne s'appuie sur la précédente. Enlève toute ligne dont l'absence ne se remarquerait pas ;",
    `- ${marque} arrive comme l'outil du geste que tu viens de donner, dans UNE ligne d'UNE seule phrase, jamais comme une pub. ${marque}, c'est uniquement : ${produit.fait}. La phrase dit trois gestes, simplement : on colle la phrase de l'écran, ça devient des questions, elles reviennent. Pour le moment où elles reviennent, dis ${reglages.formules.map((f) => `« ${f} »`).join(" ou ")}, sans chercher mieux. ${marque} n'est pas : ${produit.nest_pas.join(" ; ")}. Interdits : ${produit.interdits.join(" ; ")} ;`,
    acces ? `- cette phrase se termine par « ${acces} » ;` : "- pas de lien, pas d'adresse, pas de « lien en bio » ;",
    `- cette ligne ${TOURNURES(marque)[o.rang % TOURNURES(marque).length]} ;`,
    phrasesAvant.length ? `- ne recopie pas celle de nos autres vidéos, change l'ordre ou l'objet, reste simple : ${phrasesAvant.map((p) => `« ${p} »`).join(" ")} ;` : null,
    "- la dernière ligne ne vend rien et ne demande pas de s'abonner : une petite chose à faire ou à répondre, liée à l'idée.",
    "",
    "fiches : les numéros des mécaniques de la veille dont tu t'es vraiment servi, et pour quoi, en quelques mots. Vide si aucune.",
  ]);
}

export const schemaCorps = z.object({ lignes: z.array(z.string()), fiches: z.array(z.object({ n: z.number().int(), pour: z.string() })) });

const PROBLEMES = {
  "au-dela-etude": "une affirmation va plus loin que ce que les références établissent, ou oublie une de leurs limites au point de tromper",
  "promesse-app": "l'app se voit attribuer autre chose que ce qui est autorisé",
  "pas-parle": "une phrase qu'on ne dirait pas à voix haute, ou qui sonne comme une traduction de l'anglais",
  "texte-genere": "une tournure qui trahit un texte généré (opposition balancée de trop, liste de trois, aphorisme, relance creuse)",
  recopie: "une phrase est la traduction ou la paraphrase d'une accroche d'origine listée plus bas, et pas seulement sa mécanique",
  enchainement: "la première ligne ne suit pas naturellement une des accroches, ou la répète",
  "plusieurs-idees": "la vidéo défend plus d'une idée, ou une ligne n'a rien à y faire",
  "vecu-invente": "la personne qui parle se voit prêter une habitude, un souvenir ou un résultat personnel",
  "hors-ecran": "la voix n'a pas nommé l'exemple montré à l'écran au plus tard dans la phrase sur l'app, ou elle dit de coller autre chose que cette phrase exacte (des notes, une liste, une capture), ou elle fait chercher pendant la vidéo un autre mot ou fait. Ce que le spectateur fera ce soir sur ses propres lectures, ses phrases ou ses captures n'est pas concerné. C'est toujours grave",
  demande: "quelque chose de « ce qu'on raconte » manque, ou quelque chose de « à ne pas faire » s'y trouve. C'est toujours grave",
  incomprehensible: "une accroche ne se comprend pas seule, ou donne déjà la réponse",
  "exemple-faux": "l'exemple est faux, incertain, sans rapport avec le sujet, ou trop vague pour qu'on en tire des questions",
};
export const schemaControle = z.object({ problemes: z.array(z.object({ type: z.enum(Object.keys(PROBLEMES)), ou: z.string(), detail: z.string(), grave: z.boolean() })) });

/** Consigne du contrôle : accroches et exemple seuls, ou script complet avec `lignes`. `origines` : accroches reprises. */
export function consigneControle({ script, cible, langue, refs, produit, marque, reglages, lignes = null, origines = [] }) {
  return assembler([
    "Tu relis un texte de vidéo avant qu'une personne le dise face caméra. Tu cherches ce qui la mettrait dans l'embarras : une chose fausse, une phrase imprononçable, une promesse de trop. Tu ne réécris rien et tu ne signales pas des préférences.",
    "", `Idée de la vidéo : ${script.idee}`, `Ce qu'on raconte : ${script.raconter}`, script.a_eviter ? `À ne pas faire : ${script.a_eviter}` : null, "", "Références :", blocRefs(refs),
    "", `Seule chose qu'on a le droit de dire de ${marque} : « ${produit.fait} » ; « ${cible.promesse[langue]} ». Dire que les questions reviennent ${reglages.formules.map((f) => `« ${f} »`).join(" ou ")} est admis. ${marque} n'est pas : ${produit.nest_pas.join(" ; ")}. Interdits : ${produit.interdits.join(" ; ")}.`,
    origines.length ? `\nAccroches d'origine des vidéos dont on s'est inspiré :\n${origines.map((t) => `- ${t}`).join("\n")}` : null,
    script.accroches_gardees?.length ? `\nDéjà choisies par la personne qui tourne, à ne pas juger : ${script.accroches_gardees.map((a) => `« ${a.texte} »`).join(" ")}` : null,
    script.a_l_ecran ? `\nÀ l'écran : ${script.a_l_ecran}` : null,
    "", "Accroches (une seule sera dite) :", ...script.accroches.map((a, i) => `${i + 1}. ${a.texte}`), `Exemple montré à l'écran : ${script.exemple}`,
    ...(lignes ? ["", "Suite, une ligne par plan :", ...lignes.map((l, i) => `ligne ${i + 2}. ${l}`), "", "Les accroches et l'exemple ont déjà été relus : ne juge que la suite, et son enchaînement après chaque accroche."] : ["", "La suite n'est pas encore écrite : ne juge que les accroches et l'exemple."]),
    "", "Types de problèmes :", ...Object.entries(PROBLEMES).map(([k, d]) => `- ${k} : ${d} ;`),
    "ou : le numéro de la ligne, de l'accroche, ou « exemple ». detail : ce qui ne va pas, en une phrase. grave : true seulement si le texte ne peut pas être tourné ainsi. Aucun problème : liste vide, c'est une réponse normale.",
  ]);
}
