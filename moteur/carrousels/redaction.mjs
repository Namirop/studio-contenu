// lib/redaction.mjs
// Rédaction du texte des slides par Claude Sonnet (à partir d'un sujet + une cible, en suivant les
// règles de la langue, celles du type, et les exemples) et, dans un second temps, des consignes
// visuelles + requêtes de recherche d'images par slide. La rédaction s'arrête AVANT les images
// pour validation humaine.
//
// Langue (fr | en) : voix commune = regles-redaction.<langue>.md, lien = langues/<langue>.json.
// Cible (compte.yaml) : lecteur, scènes, mots, question de la légende et hashtags propres à la cible.
// Le texte s'écrit directement dans la langue, jamais traduit.
// Type (memo | science) : science ajoute regles-science.md et la bibliographie fermée.

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { extraireJson, slideEnTexte } from "./util.mjs";
import { validerCarrousel } from "./gabarit.mjs";
import { biblioPourPrompt, controlerScience, referencesCitees, tournuresInterdites } from "./references.mjs";
import { cheminsCompte } from "../lib/chemins.mjs";
import { cibleDuCompte, hashtagsCible, imagesAEviter } from "../lib/compte.mjs";
import { appelerTache, estPayante } from "../lib/modeles.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { RENVOI_PLAN, consignePlan, controlerPlan, mentionSuite } from "./plan.mjs";
import { appliquerProduit, contenuProduit } from "./slide-produit.mjs";

const C = cheminsCompte("kairn");

function exemplesMemo(racine) {
  const exemples = [];
  for (const nom of ["séries", "lecture", "vocabulaire-anglais"]) {
    const c = join(C.exemplesMemo, `${nom}.json`);
    if (existsSync(c)) exemples.push(readFileSync(c, "utf8"));
  }
  return exemples;
}

/** Les exemples science fournis au modèle pour une langue (index.json, au_modele) : texte JSON de chacun. */
export function exemplesScience(codeLangue) {
  const d = C.exemplesScience;
  const index = JSON.parse(readFileSync(join(d, "index.json"), "utf8"))[codeLangue];
  return (index?.au_modele ?? []).map((f) => readFileSync(join(d, codeLangue, f), "utf8"));
}

const lireVoix = (fichier) => (existsSync(join(C.voix, fichier)) ? readFileSync(join(C.voix, fichier), "utf8") : "");

/** Nombre de slides d'un carrousel de `nb` points : couverture + points + fin, plus la slide produit en science. */
export const nombreSlides = (type, nb) => nb + (type === "science" ? 3 : 2);

const gabaritMemo = (langue, nb) => `Structure imposée (${nombreSlides("memo", nb)} slides) :
- slide 1 "couverture" : { "type":"couverture", "nombre":"${nb}", "titre":[<2-3 lignes>], "sous_titre":"<une ligne>" }
- slides 2 à ${nb + 1} "technique" : { "type":"technique", "numero":<1..${nb}>, "instruction":[<1-2 lignes>], "reflexe":[<1-3 lignes>], "corps":"<2-3 phrases>" }
- slide ${nombreSlides("memo", nb)} "fin" : { "type":"fin", "titre":[<3-4 lignes>], "ligne":"<une ligne>", "paragraphe":"<phrase sur Kairn>", "lien":"${langue.lien}" }
Les tableaux = retours à la ligne voulus (coupe les lignes comme un designer, propre et lisible).`;

/**
 * Structure du type science. La slide produit se place à `produit.position` (produit.yaml) et reprend le
 * mécanisme `produit.renvoi` (celui qui précède, ou un autre déjà lu) ; sa promesse vient de la cible quand elle est connue.
 */
export function gabaritScience(langue, nb, produit) {
  const p = Math.min(Math.max(produit.position, 3), nb + 2);
  const n = p - 2; // mécanismes lus avant la slide produit
  const r = Math.min(produit.renvoi ?? n, n);
  const avant = n === 1 ? `- slide 2 "mecanisme" #1` : `- slides 2 à ${p - 1} "mecanisme" #1 à #${n}`;
  const apres = n < nb ? `\n- slides ${p + 1} à ${nb + 2} "mecanisme" #${n + 1} à #${nb} (même forme).` : "";
  const promesse = produit.promesse ? `\nPromesse de la slide produit pour cette cible (garde l'idée, écrite dans la langue du carrousel) : « ${produit.promesse} »` : "";
  return `Structure imposée (${nombreSlides("science", nb)} slides, dans cet ordre) :
- slide 1 "couverture" : { "type":"couverture", "titre":[<1-3 lignes courtes>] }
${avant} : { "type":"mecanisme", "numero":<n>, "nom":"<nom court du mécanisme>", "titre":[<1-2 lignes>], "corps":"<2-3 phrases>", "refs":["<id de la bibliographie>", ...] } — le #${r} est le mécanisme que Kairn fait à ta place (se tester, revenir dessus au bon moment).
- slide ${p} "produit" : ${produit.titre && produit.corps ? `recopie-la telle quelle : { "type":"produit", "renvoi":${r}, "titre":[${JSON.stringify(produit.titre)}], "corps":${JSON.stringify(produit.corps)} }` : `{ "type":"produit", "renvoi":${r}, "titre":[<titre>], "corps":"<ce que tu colles, puis ce que Kairn en fait>" }`}${apres}
- slide ${nombreSlides("science", nb)} "fin" : { "type":"fin", "titre":[<une phrase, 1-3 lignes>], "lien":"${langue.lien}" } : un geste précis à faire aujourd'hui, ou une question à laquelle on répond tout de suite ; sans Kairn ; elle ne redit ni la slide produit ni la question de la légende.${promesse}`;
}

/** Positions possibles de la slide produit choisie par post (`--produit`), à tester comme variante. */
export const POSITIONS_PRODUIT = [3, 4];

/**
 * Réglages de la slide produit avec la position choisie pour ce post (sinon celle de produit.yaml). `renvoi` : le
 * mécanisme qu'elle reprend ; par défaut celui qui précède. Un sujet du plan renvoie toujours au #1.
 */
export function avecPosition(produit, position = null, renvoi = null) {
  if (position == null) return renvoi == null ? produit : { ...produit, renvoi };
  if (!POSITIONS_PRODUIT.includes(position)) throw new Error(`position de la slide produit : ${POSITIONS_PRODUIT.join(" ou ")} (reçu ${position})`);
  return { ...produit, position, renvoi: renvoi ?? position - 2 };
}

/** Voix propre à la cible dans une langue (compte.yaml, cibles.<id>.voix.<langue>), en bloc de consigne. */
export function consigneVoixCible(voix) {
  const liste = (titre, xs) => (xs?.length ? `\n- ${titre} : ${xs.join(" ; ")}` : "");
  return `VOIX DE LA CIBLE (s'ajoute aux règles ci-dessus) :\n- Lecteur : ${voix.lecteur}` +
    liste("Scènes où il se reconnaît (prends-y tes exemples)", voix.scenes) +
    liste("Mots à employer", voix.mots) +
    liste("À ne jamais écrire", voix.eviter) +
    (voix.ton ? `\n- Ton : ${voix.ton}` : "");
}

/** Consigne de la légende : question de la cible (sinon une question ouverte), réponse type, hashtags de la cible. */
export function consigneDescription(langue, hashtags, voix) {
  const h = hashtags;
  const toujours = h.toujours.length ? `toujours ${h.toujours.join(" ")}, puis ` : "";
  const question = voix.question
    ? `la question « ${voix.question} » (garde-la, ou une variante proche liée au sujet), suivie d'un exemple de réponse en première personne dans l'esprit de « ${voix.reponse ?? "…"} »`
    : "une question à laquelle chacun a sa propre réponse, un exemple de réponse en première personne";
  return `"description" = la légende du post, écrite en ${langue.nom} : ${question}, puis exactement ${h.nombre} hashtags en minuscules (${toujours}les plus pertinents pour CE sujet parmi : ${h.suggestions.join(" ")} ; aucun autre).`;
}

/** Séparateur d'une liste dans la légende : espace avant le point-virgule en français seulement. */
export const separateur = (langue) => (langue.code === "fr" ? " ; " : "; ");

/** Insère la ligne « études citées » avant les hashtags de la description (type science). */
export function ajouterEtudes(description, refs, langue) {
  if (!refs.length) return description;
  return insererAvantHashtags(description, `${langue.description.etudesCitees} ${refs.map((r) => r.court).join(separateur(langue))}.`);
}

/** Insère une ligne juste avant les hashtags finaux de la description (ou à la fin s'il n'y en a pas). */
export function insererAvantHashtags(description, ligne) {
  if (description.includes(ligne)) return description;
  // Les hashtags finaux (sur leur ligne ou en fin de phrase) sont détachés puis remis à la fin.
  const m = description.trim().match(/^([\s\S]*?)((?:\s*#[\p{L}\p{N}_]+)+)\s*$/u);
  if (!m) return `${description.trim()}\n\n${ligne}`;
  return `${m[1].trimEnd()}\n\n${ligne}\n\n${m[2].trim()}`;
}

/**
 * Un appel de rédaction : canal et modèle de la tâche « carrousel-redaction » (modeles.json), sans secours par un autre
 * canal. `ctx.appelCli` simule la CLI dans les tests.
 */
async function appelClaude({ systeme, messages }, ctx, quoi) {
  const { config, budget, appelCli = null } = ctx;
  if (!appelCli && estPayante("carrousel-redaction")) budget.verifier(config.couts.estimationsUsd.redaction, quoi);
  let r;
  try {
    r = await appelerTache("carrousel-redaction", { systeme, messages, maxSortie: config.redaction?.maxTokens, effort: config.redaction?.effort }, { simuler: appelCli });
  } catch (e) {
    throw new Error(`${quoi} en échec, pas de secours par l'API (${e.message})`);
  }
  if (r.coutUsd) budget.ajouter(r.coutUsd);
  if (!appelCli) console.log(`  ${quoi} : ${r.canal}, ${r.modele} (${Math.round(r.duree / 1000)} s${r.coutUsd ? `, ${r.coutUsd.toFixed(3)} $` : ""}).`);
  return r.resultat;
}

/**
 * Rédige un carrousel à partir d'un sujet et d'une cible. Rend { carrousel, description, controle }.
 * N'appelle PAS la recherche d'images : à valider avant.
 * @param sujetsDeja  sujets déjà traités dans cette langue (pour ne pas se répéter)
 * @param plan  sujet validé (plan.mjs, lireSujet) : couverture recopiée mot pour mot et points développés dans
 *              l'ordre, avec leurs références ; un écart persistant après la relance fait échouer la rédaction.
 */
export async function redigerCarrousel(
  { sujet, cible, nbTechniques = 4, langue, type = "memo", sujetsDeja = [], positionProduit = null, plan = null },
  ctx,
) {
  const { racine } = ctx;
  const science = type === "science";
  if (plan && !science) throw new Error(`plan ${plan.id} : type science attendu`);
  const nb = plan ? plan.points.length : nbTechniques;
  // `cible` : un identifiant de cible de compte.yaml (public, voix, hashtags, promesse de la slide produit).
  const fiche = cibleDuCompte("kairn", cible);
  const voix = fiche.voix[langue.code];
  // Titre et corps de la slide produit : la rotation de produit.yaml pour ce post (slide-produit.mjs), recopiés tels quels.
  const texteProduit = contenuProduit({ langue: langue.code, cible, plan: plan?.id, sujet });
  const produit = { ...avecPosition(slideProduit("kairn", langue.code, cible), positionProduit, plan ? RENVOI_PLAN : null), titre: texteProduit.titre, corps: texteProduit.corps };
  const cibleTexte = fiche.public[langue.code];

  const blocs = [
    `Tu rédiges le texte d'un carrousel Kairn (app d'apprentissage et de mémorisation) pour ce public : ${cibleTexte}.`,
    `LANGUE DU CARROUSEL : ${langue.nom}. Écris directement dans cette langue, avec les tournures, références et exemples de ce public. Ne traduis jamais depuis une autre langue.`,
    `Suis STRICTEMENT ces règles de voix :\n${langue.texteRegles || "(règles absentes — reste sobre : aucun point d'exclamation, aucun emoji.)"}`,
    consigneVoixCible(voix),
  ];
  if (science) {
    blocs.push(`Règles du type « science » (prioritaires sur la structure memo) :\n${lireVoix("regles-science.md")}`);
    blocs.push(`BIBLIOGRAPHIE (les seules références citables, par leur id) :\n${biblioPourPrompt(racine)}`);
  }
  blocs.push(science ? gabaritScience(langue, nb, produit) : gabaritMemo(langue, nb));
  blocs.push(`Rends UNIQUEMENT un JSON : { "sujet":"...", "cible":"...", "slides":[...], "description":"..." }.\n${consigneDescription(langue, hashtagsCible("kairn", cible, langue.code), voix)} Rien d'autre que le JSON.`);
  const systeme = blocs.join("\n\n");

  const deja = sujetsDeja.length && !plan
    ? `\nSUJETS DÉJÀ TRAITÉS DANS CETTE LANGUE (trouve un angle neuf, ne recopie ni leurs titres ni leurs exemples) :\n${sujetsDeja.map((s) => `- ${s}`).join("\n")}\n`
    : "";
  let contenu = `SUJET : ${sujet}\nCIBLE : ${cibleTexte}\nNOMBRE DE ${science ? "MÉCANISMES" : "TECHNIQUES"} : ${nb}\n${deja}`;
  if (plan) contenu += `\n${consignePlan(plan, langue.code)}\n`;
  if (science) {
    contenu += `\nExemples validés de carrousels science dans cette langue (ton, niveau d'exigence, structure ; ne les copie pas, ne reprends ni leurs titres ni leurs exemples). Leur slide produit porte l'ancien type « kairn » et deux légendes (depot, question) : écris « produit », sans ces légendes. Leur dernière slide a un paragraphe sur Kairn : n'en écris plus.\n` +
      exemplesScience(langue.code).map((e, i) => `--- exemple ${i + 1} ---\n${e}`).join("\n\n");
  }
  if (!science) {
    const note = langue.code === "fr" ? "" : " Ils sont en français : ne t'en sers que pour la structure et le niveau d'exigence, n'en traduis rien.";
    contenu += `\nExemples de carrousels déjà publiés (pour le ton et la structure, ne les copie pas).${note}\n` +
      exemplesMemo(racine).map((e, i) => `--- exemple ${i + 1} ---\n${e}`).join("\n\n");
  }

  const messages = [{ role: "user", content: contenu }];
  // Une relance corrective au plus : JSON hors schéma, ou (type science) erreurs de rigueur.
  for (let essai = 1; ; essai++) {
    const texte = await appelClaude({ systeme, messages }, ctx, essai === 1 ? "rédaction du texte" : "relance corrective");
    let resultat = null;
    let erreurs;
    try {
      resultat = analyser(texte, { langue, type, racine, cible: produit.cible, positionProduit, plan });
      erreurs = resultat.controle.erreurs;
    } catch (e) {
      resultat = null;
      erreurs = [e.message];
    }
    if (!erreurs.length || essai === 2) {
      if (!resultat) throw new Error(`rédaction invalide après relance :\n${erreurs.join("\n")}`);
      if (plan && resultat.controle.plan.length) throw new Error(`rédaction non conforme au plan ${plan.id} après relance :\n${resultat.controle.plan.join("\n")}`);
      return resultat;
    }
    console.log(`${erreurs.length} erreur(s) au contrôle, relance corrective…`);
    messages.push({ role: "assistant", content: texte });
    messages.push({
      role: "user",
      content: `Le contrôle automatique a relevé ces erreurs :\n${erreurs.map((e) => `- ${e}`).join("\n")}\nCorrige-les sans rien changer d'autre, et rends le JSON complet au format imposé.`,
    });
  }
}

function analyser(texte, { langue, type, racine, cible = null, positionProduit = null, plan = null }) {
  const parse = extraireJson(texte);
  parse.gabarit = type;
  parse.langue = langue.code;
  if (plan) { parse.plan = plan.id; parse.couverture_type = plan.couvertures[langue.code].type; }
  if (positionProduit) parse.produit_position = positionProduit; // relue par le contrôle et le registre
  if (cible) parse.cible = cible; // identifiant de compte.yaml : relu au rendu et au contrôle (slide produit)
  if (plan && parse.slides?.[0]) parse.slides[0].suite = mentionSuite(plan);
  const carrousel = validerCarrousel(parse);
  const fin = carrousel.slides.at(-1);
  if (fin?.type === "fin") fin.lien = langue.lien; // le lien vient de la langue, jamais du modèle
  let description = (parse.description || "").trim();
  let controle = { erreurs: [], alertes: [] };
  if (type === "science") {
    carrousel.da = "b"; // DA en vigueur depuis le 17/12/2026 (rendu-science-b.mjs) ; la couverture vient du calendrier
    appliquerProduit(carrousel); // titre, corps et question cadrée de la slide produit : produit.yaml, jamais le modèle
    controle = controlerScience(carrousel, racine);
    description = ajouterEtudes(description, referencesCitees(carrousel, racine), langue);
  }
  for (const nom of tournuresInterdites(description)) controle.erreurs.push(`légende : ${nom}.`);
  // Rédigé depuis le plan : couverture mot pour mot, points dans l'ordre avec leurs références.
  controle.plan = plan ? controlerPlan(carrousel, plan, langue.code) : [];
  controle.erreurs = [...controle.erreurs, ...controle.plan];
  delete carrousel.description;
  return { carrousel, description, controle };
}

const SYS_IMAGES_MEMO = `Pour chaque slide d'un carrousel Kairn, tu écris :
- "consigne" : une phrase FR décrivant la photo idéale, liée au TEXTE DE CETTE slide (pas au thème général) — une scène concrète, lumière chaude de soirée, aspect photo de téléphone réelle.
- "requetes" : 3 ou 4 requêtes de recherche d'images, EN ANGLAIS (meilleure couverture des banques), concrètes et variées.
Réponds UNIQUEMENT en JSON : {"slides":[{"consigne":"...","requetes":["...","..."]}, ...]} dans l'ordre des slides.`;

const SYS_IMAGES_SCIENCE = `Pour chaque slide d'un carrousel Kairn de type « science » (page claire, une photo en encart par slide), tu écris :
(La slide produit et la dernière n'ont pas d'image : "consigne" vide, aucune requête.)
Le carrousel est vu en petit dans un fil TikTok : en voyant l'image à côté du titre, on doit comprendre le rapport sans lire le reste.
- "consigne" : une phrase FR décrivant l'image idéale, liée au TITRE DE CETTE slide (pas au thème général).
  · Couverture : l'image montre ce que nomme le titre (un livre, l'anglais en voyage, un écran plein de vidéos enregistrées, un tuto, une conversation avec une IA…), en un sujet net et fort. Le registre cerveau et corps (planche anatomique ancienne, IRM, œil, main) est réservé aux titres qui ne nomment aucun objet concret et parlent de la mémoire elle-même, de l'oubli, du sommeil ou de l'attention.
  · Mécanismes : une photo réelle, prise sur le vif, du geste, du moment ou de l'objet que dit le titre. Pas de stock posé ni d'image générée.
  · Les images d'un même carrousel vont ensemble (même famille de photos) et ne montrent pas deux fois la même scène.
- "requetes" : 3 ou 4 requêtes EN ANGLAIS pour les banques photo (photos réelles), concrètes (l'objet, le geste), variées. Couverture en registre cerveau : [].
- "commons" : requêtes EN ANGLAIS pour Wikimedia Commons et la Wellcome Collection. Couverture en registre cerveau : 3 ou 4 requêtes d'illustrations anatomiques (ex. "brain engraving 18th century", "Gray's anatomy brain", "brain MRI sagittal", "eye anatomy engraving"). Sinon [] sauf si une image historique colle mieux au titre (ex. portrait de Hermann Ebbinghaus).
Réponds UNIQUEMENT en JSON : {"slides":[{"consigne":"...","requetes":[...],"commons":[...]}, ...]} dans l'ordre des slides.`;

const SYS_RELANCE = `Une recherche d'images pour une slide d'un carrousel n'a rien donné d'assez fort. Tu reçois le texte de la slide, la consigne visuelle, les requêtes déjà essayées et ce qui n'allait pas avec la meilleure image trouvée.
Propose 3 ou 4 NOUVELLES requêtes EN ANGLAIS, différentes des précédentes : plus concrètes (l'objet, le geste, le lieu), en deux à quatre mots, comme on les taperait sur Unsplash. Si la consigne demande une illustration anatomique ou historique, mets-les dans "commons" et laisse "requetes" vide.
Réponds UNIQUEMENT en JSON : {"requetes":["..."],"commons":["..."]}.`;

/**
 * Nouvelles requêtes pour une slide dont les images restent sous le seuil (`essais` : requêtes déjà faites et meilleure
 * note obtenue à chaque tour). Rend { requetes, commons } sans celles déjà essayées.
 */
export async function relancerRequetes(slide, essais, ctx) {
  const deja = new Set(essais.flatMap((e) => [...(e.requetes || []), ...(e.commons || [])]).map((q) => q.toLowerCase()));
  const lignes = essais.map((e, i) => `Tour ${i + 1} : ${[...(e.requetes || []), ...(e.commons || [])].map((q) => `« ${q} »`).join(", ") || "aucune requête"} → ${e.meilleure ? `meilleure note ${e.meilleure.note}/10 (${e.meilleure.raison})` : `${e.trouvees} image(s), aucune notée`}`);
  const texte = await appelClaude(
    { systeme: SYS_RELANCE, messages: [{ role: "user", content: `Slide (${slide.type}) : ${slideEnTexte(slide)}\nConsigne visuelle : ${slide.image?.consigne || "aucune"}\n${lignes.join("\n")}` }] },
    ctx,
    "nouvelles requêtes d'images",
  );
  const r = extraireJson(texte);
  const neuves = (l) => (Array.isArray(l) ? l : []).filter((q) => q && !deja.has(q.toLowerCase()));
  return { requetes: neuves(r.requetes), commons: neuves(r.commons) };
}

/**
 * Message des consignes visuelles : les slides, et les images à éviter pour la cible du carrousel
 * (`images_a_eviter` de compte.yaml), pour que ni la consigne ni les requêtes ne les appellent.
 */
export function messageImages(carrousel, liste) {
  const eviter = imagesAEviter("kairn", carrousel.cible);
  const note = eviter.length
    ? `\n\nIMAGES À ÉVITER pour ce public : ${eviter.join(" ; ")}. Aucune consigne ne les décrit, aucune requête ne les cherche (ni leurs équivalents anglais).`
    : "";
  return `Carrousel « ${carrousel.sujet} » :\n${liste}${note}`;
}

/**
 * Écrit consigne visuelle + requêtes par slide et les attache à carrousel.slides[i].image.
 * Rend le carrousel modifié (mute aussi les slides en place).
 */
export async function consignesImages(carrousel, ctx) {
  const science = carrousel.gabarit === "science";
  const liste = carrousel.slides.map((s, i) => `Slide ${i + 1} (${s.type}) : ${slideEnTexte(s)}`).join("\n");
  const texte = await appelClaude(
    { systeme: science ? SYS_IMAGES_SCIENCE : SYS_IMAGES_MEMO, messages: [{ role: "user", content: messageImages(carrousel, liste) }] },
    ctx,
    "consignes visuelles",
  );
  const parse = extraireJson(texte);
  const slides = Array.isArray(parse) ? parse : parse.slides || [];
  carrousel.slides.forEach((s, i) => {
    if (s.image?.chemin) return; // image déjà fournie : on n'y touche pas
    const info = slides[i] || {};
    s.image = {
      ...(s.image || {}),
      consigne: info.consigne || "",
      requetes: (info.requetes || []).filter(Boolean),
      ...(science ? { commons: (info.commons || []).filter(Boolean) } : {}),
    };
  });
  return carrousel;
}
