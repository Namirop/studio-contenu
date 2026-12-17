// lib/classement.mjs
// Classement des candidates d'une slide par un modèle de vision, sur les critères de la DA
// Kairn : lien avec le TEXTE de cette slide, lumière chaude de fin de journée, aspect photo de
// téléphone réelle (pas corporate), et une zone calme où poser le texte. Le gabarit science a ses
// propres critères (photo en encart sur page claire ; couverture = illustration du cerveau).

import { copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { texteSlide } from "./util.mjs";
import { requeteWikimedia } from "./commons.mjs";
import { appelerTache, estPayante } from "../lib/modeles.mjs";

const SYSTEME = `Tu classes des photos candidates pour une slide d'un carrousel Kairn (contenu FR sobre, fond photo sombre + texte).
Critères, par ordre d'importance :
1. LIEN AVEC LE TEXTE DE CETTE SLIDE (pas le thème général) : la photo doit illustrer ce que dit précisément la slide.
2. LUMIÈRE chaude, fin d'après-midi ou soirée avec une lampe allumée. Ni pièce noire, ni photo surexposée.
3. Aspect PHOTO DE TÉLÉPHONE réelle, prise sur le vif — surtout pas une image corporate, stock posée ou studio.
4. Une ZONE CALME (peu chargée) où le texte pourra se poser sans gêner le sujet.
Si aucune candidate ne colle vraiment au texte, préfère un gros plan sur l'OBJET dont parle la slide à un joli décor hors sujet.
Une photo personnelle (source « perso ») qui correspond au texte est à préférer quand elle est pertinente.
Note sur une échelle absolue, pas relative aux autres candidates : 9-10 = on la publierait telle quelle ; 7-8 = bonne ; 5-6 = passable ; 0-4 = hors sujet ou faible.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

const SYSTEME_SCIENCE = `Tu classes des images candidates pour une slide d'un carrousel Kairn de type « science » : page claire, l'image est posée EN ENCART (elle n'est pas un fond, aucun texte ne passe dessus). Le carrousel est vu dans un fil TikTok, en petit, par quelqu'un qui ne connaît pas le compte.
Critères, par ordre d'importance :
1. LIEN AVEC LE TITRE DE CETTE SLIDE : en voyant l'image à côté du titre, on comprend le rapport sans lire le corps. L'image montre l'objet ou le geste dont parle le titre (le livre, l'écran, le carnet, la personne qui parle anglais…), pas une ambiance vague.
2. IMAGE FORTE EN PETIT : un sujet net, gros dans le cadre, lisible à 300 pixels de large ; contraste franc. Ni décor vide, ni scène confuse, ni sujet minuscule.
3. VRAIE PHOTO : prise sur le vif, pas de stock posé (sourire à l'objectif, mise en scène de bureau, mains qui pointent un écran), pas de rendu 3D, pas d'image générée par IA. Pour la COUVERTURE, une planche anatomique ancienne, une IRM, un œil ou une main sont admis quand la consigne visuelle les demande.
4. COHÉRENCE avec les images déjà retenues pour ce carrousel (données plus bas) : même famille de photos, pas deux fois la même scène. Pour la couverture, différente des couvertures précédentes du compte.
5. Image propre : pas de filigrane, pas de texte incrusté, pas de cadre.
Note sur une échelle absolue, pas relative aux autres candidates : 9-10 = on la publierait telle quelle ; 7-8 = bonne ; 5-6 = passable, le lien demande un effort ; 0-4 = hors sujet ou faible. Si aucune ne colle, mets des notes basses : une autre recherche sera lancée.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

// DA b (18/12/2026) : l'image est jugée contre le TITRE de la slide, pour quelqu'un qui n'a pas lu le corps ; l'idée
// visuelle n'est qu'une piste. Exemples bons et mauvais jugés par Romain le 17/12 (docs/regles/images.md).
const SYSTEME_B = `Tu notes des photos candidates pour une slide d'un carrousel Kairn en DA b : page crème, la photo est posée en encart, passée en NOIR ET BLANC, vue en petit (300 pixels) dans un fil TikTok par quelqu'un qui ne connaît pas le compte et NE LIT PAS le corps de la slide.
On te donne le titre de la slide et une idée d'image : l'idée n'est qu'une piste, tu juges la photo contre le TITRE.
Critères, par ordre d'importance :
1. ÉVIDENCE : à côté du titre, le rapport saute aux yeux sans explication. L'image montre l'objet ou le geste que nomme le titre (le livre, le réveil, l'écran, la main qui écrit de mémoire). Une ambiance (café, canapé, fleurs, animal, rue, paysage) ou un symbole qu'il faut interpréter ne vaut pas plus de 4.
2. SUJET ENTIER ET BIEN CADRÉ : le sujet n'est pas coupé par le bord (un cerveau, un panneau, un visage tronqué : 3 au plus), il est gros dans le cadre et net.
3. FORT EN PETIT ET EN NOIR ET BLANC : contraste franc, un seul sujet, pas de scène confuse ni de décor vide.
4. VRAIE PHOTO : prise sur le vif ; pas de stock posé (sourire à l'objectif, bureau mis en scène), pas de rendu 3D, pas d'image générée, pas de filigrane ni de texte incrusté.
5. COHÉRENCE : différente des images déjà retenues pour ce carrousel (données plus bas).
Bons exemples : un livre ouvert à côté d'un réveil à 02:05 pour « Tu te couches tard pour le finir » ; une fille cachée derrière son livre pour « Pourquoi tu retiens si peu de ce que tu lis ».
Mauvais exemples : un chat qui dort, un canapé, des hommes dans la rue, un MacBook fermé, des fleurs séchées sur un livre, un café avec un carnet, une vieille lettre, un panneau coupé, des cerveaux coupés.
Note sur une échelle absolue : 9-10 = on la publierait telle quelle ; 7-8 = bonne, évidente ; 5-6 = il faut chercher le lien ; 0-4 = hors sujet, ambiance ou sujet coupé. Si aucune ne colle, mets des notes basses.
Réponds UNIQUEMENT en JSON : {"classement":[{"id":"...","note":<0-10>,"raison":"<courte>"}]} du meilleur au moins bon, toutes les candidates classées.`;

const SYSTEMES = { memo: SYSTEME, science: SYSTEME_SCIENCE, "science-b": SYSTEME_B };

const SCHEMA_CLASSEMENT = {
  type: "object",
  properties: { classement: { type: "array", items: { type: "object", properties: { id: { type: "string" }, note: { type: "number" }, raison: { type: "string" } }, required: ["id", "note", "raison"] } } },
  required: ["classement"],
};

/**
 * En-tête de la consigne d'une slide : son texte, le brief visuel, et les photos à écarter pour la cible
 * (`images_a_eviter` de compte.yaml). Sans liste, l'en-tête est inchangé.
 */
export function enTete(slide, consigne, eviter = [], contexte = []) {
  // DA b : le titre seul, tel que le voit quelqu'un qui ne lit pas le corps.
  const lignes = [slide.daB ? `TITRE DE LA SLIDE : « ${[slide.titre].flat().join(" ")} »` : `TEXTE DE LA SLIDE : « ${texteSlide(slide)} »`];
  if (consigne) lignes.push(`${slide.daB ? "IDÉE D'IMAGE (une piste, pas le critère)" : "CONSIGNE VISUELLE"} : ${consigne}`);
  for (const l of contexte) lignes.push(l);
  if (eviter.length) {
    lignes.push(`IMAGES À ÉCARTER pour ce public : ${eviter.join(" ; ")}. Une candidate qui montre l'une d'elles, ou qui pourrait être prise pour l'une d'elles, prend la note 0 et va en fin de classement, même si elle colle au texte.`);
  }
  return lignes.join("\n");
}

/**
 * Adresse de l'aperçu à montrer au modèle. `grand` (choix final) : une image d'environ 1000 pixels quand la source en
 * donne une de taille connue (Unsplash, Pexels, Wellcome) ; sinon l'aperçu habituel, pour ne pas charger un original.
 */
export function adresseApercu(candidate, grand = false) {
  if (!grand) return candidate.apercu;
  if (["unsplash", "pexels"].includes(candidate.source) && candidate.rendu) return candidate.rendu;
  if (candidate.source === "wellcome" && candidate.apercu) return candidate.apercu.replace(/\/full\/400,\//, "/full/1000,/");
  return candidate.apercu;
}

/** Aperçu d'une candidate écrit sur disque (pour l'outil Read de claude -p) ; rend le nom du fichier. */
async function apercuSurDisque(candidate, dossier, n, grand = false) {
  const url = adresseApercu(candidate, grand);
  const local = url && existsSync(url);
  const ext = (local ? extname(url) : "").toLowerCase() || ".jpg";
  const nom = `${String(n).padStart(2, "0")}${ext === ".png" ? ".png" : ".jpg"}`;
  if (local) { copyFileSync(url, join(dossier, nom)); return nom; }
  const r = await (candidate.source === "commons" ? requeteWikimedia(url) : fetch(url));
  if (!r.ok) throw new Error(`aperçu : HTTP ${r.status}`);
  writeFileSync(join(dossier, nom), Buffer.from(await r.arrayBuffer()));
  return nom;
}

/** Classement par le modèle de la tâche : les aperçus sont posés dans un dossier temporaire et lus un par un. */
async function classerParModele(slide, candidates, consigne, { config, gabarit, eviter, contexte, tache, grand, appel }) {
  const dossier = mkdtempSync(join(tmpdir(), "classement-"));
  try {
    const lignes = [];
    const noms = [];
    for (const [i, c] of candidates.entries()) {
      let nom;
      try { nom = await apercuSurDisque(c, dossier, i + 1, grand); } catch (e) { console.warn(`  ! ${c.id} écartée : ${e.message}`); continue; }
      const infos = [c.perso ? "photo perso" : "", c.source === "commons" ? `Wikimedia Commons, ${c.licence} : ${c.alt.slice(0, 160)}` : ""].filter(Boolean).join(" ; ");
      lignes.push(`Candidate ${i + 1} — id=${c.id} — fichier ${nom}${infos ? ` (${infos})` : ""}`);
      noms.push(nom);
    }
    const demande = `${enTete(slide, consigne, eviter, contexte)}\n\nOuvre chaque fichier avec l'outil Read, dans le dossier courant, puis classe toutes les candidates.\n${lignes.join("\n")}`;
    const r = await appelerTache(tache, { systeme: SYSTEMES[gabarit] ?? SYSTEME, consigne: demande, schema: SCHEMA_CLASSEMENT, fichiers: { dossier, noms }, maxSortie: config.classement?.maxTokens }, { simuler: appel });
    return { classement: r.resultat.classement ?? [], coutUsd: r.coutUsd };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Remet les candidates dans l'ordre du classement ; celles que le modèle n'a pas citées vont à la fin. */
export function ordonner(candidates, classement) {
  const notes = new Map();
  for (const e of classement) if (e?.id) notes.set(e.id, { note: e.note ?? 0, raison: e.raison || "" });
  const parId = new Map(candidates.map((c) => [c.id, c]));
  const ordre = [];
  for (const e of classement) if (parId.has(e.id) && !ordre.includes(parId.get(e.id))) ordre.push(parId.get(e.id));
  for (const c of candidates) if (!ordre.includes(c)) ordre.push(c);
  return { ordre, notes };
}

/**
 * Classe les candidates d'une slide. Rend { ordre: candidates triées, notes: Map<id,{note,raison}> }.
 * `consigne` = brief visuel de la slide (facultatif) ; `eviter` = images_a_eviter de la cible du carrousel ;
 * `contexte` = lignes ajoutées à la consigne (images déjà retenues, couvertures précédentes). `etape` : « tri » (premier
 * passage, tâche carrousel-classement, petits aperçus) ou « final » (tâche carrousel-choix, aperçus grands) ; sans
 * étape, un classement simple (carrousel-classement). Canal et modèle : modeles.json, sans secours par un autre canal.
 * `appelCli` simule la CLI en test. Une candidate seule est quand même notée : la note sert au seuil.
 */
export async function classerCandidates(slide, candidates, consigne, { config, budget, gabarit = "memo", eviter = [], contexte = [], etape = null, appelCli: appel = null }) {
  if (candidates.length === 0) return { ordre: [], notes: new Map() };
  const tache = etape === "final" ? "carrousel-choix" : "carrousel-classement";
  if (!appel && estPayante(tache)) budget.verifier(config.couts.estimationsUsd.classementParSlide, `classement d'une slide (${candidates.length} images)`);
  let r;
  try {
    r = await classerParModele(slide, candidates, consigne, { config, gabarit, eviter, contexte, tache, grand: etape === "final", appel });
  } catch (e) {
    throw new Error(`classement en échec, pas de secours par l'API (${e.message})`);
  }
  if (r.coutUsd) budget.ajouter(r.coutUsd);
  return ordonner(candidates, r.classement);
}
