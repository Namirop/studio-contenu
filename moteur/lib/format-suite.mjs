// moteur/lib/format-suite.mjs
// Pipeline des projets « format » APRÈS l'Arrêt 1 (fiche projets/lapiedetective/fiche.md §5-§8), jusqu'à
// l'ARRÊT 2 (rapport final) :
//   rythme     : mesure des changements d'image (pHash, gratuit) — la fiabilité vient de l'étalonnage ;
//   niveau2    : sous-titres + logo/marque visible, 3 images par vidéo (qwen-vl) ;
//   passe2     : classement de toutes les vidéos au format dans la grille validée (gemini-flash) ;
//   niveau3    : décomposition orientée image des contrastés (qwen-omni, vidéo native) ;
//   commentaires + t4 : commentaires des contrastés, classement et SUJETS DEMANDÉS (gemini-flash) ;
//   fiches     : fiche d'identité par compte (Sonnet 5.5, 6 images de 4 vidéos + bio + transcription) ;
//   monetisation : règles gratuites sur toutes les vidéos, puis Luna sur celles qui ont un indice ;
//   communs    : sujets précis traités par plusieurs comptes (un appel Sonnet sur les sujets du niveau 1).
// Chaque étape est idempotente (un fichier par contenu/compte, cache) : une reprise ne repaie rien.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerModele } from "./openrouter.mjs";
import { MODELES } from "./taches.mjs";
import { construireMessages, partImage, partVideo } from "./entrees.mjs";
import { creerCache } from "./cache.mjs";
import { enrichir } from "./arret-a.mjs";
import { reinjecterVerbatim } from "./reinjection.mjs";
import { collecterCommentairesReprenable } from "./pilote.mjs";
import { mediane } from "./performance.mjs";
import { contrastesFormat, detecterMonetisation, dedoublonnerSujets } from "./format-regles.mjs";
import { chargerNiveau1Format, imageDa, AXES_FORMAT } from "./format.mjs";
import { rythmeVideo } from "./rythme.mjs";

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";
const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const ecrireJson = (f, o) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(o, null, 1)); };
const jpgs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".jpg")).sort().map((f) => join(d, f)) : []);
const sansSurrogats = (s) => (s ?? "").replace(/[\uD800-\uDFFF]/g, "");
const AU_FORMAT = (f) => f === "conforme" || f === "variante";

const C = (dataDir) => ({
  pilote: (c) => join(dataDir, "pilote", `${c}.json`),
  etat: (c) => join(dataDir, "etat", `${c}.json`),
  sonde: (c) => join(dataDir, "comptes", `${c}.json`),
  analyse: (id) => join(dataDir, "analyse", `${id}.json`),
  video: (id) => join(dataDir, "videos", `${id}.mp4`),
  n2: (id) => join(dataDir, "sorties", "niveau2", `${id}.json`),
  n3: (id) => join(dataDir, "sorties", "niveau3", `${id}.json`),
  t4: (id) => join(dataDir, "sorties", "t4", `${id}.json`),
  fiche: (c) => join(dataDir, "sorties", "fiches", `${c}.json`),
  mon: (id) => join(dataDir, "sorties", "monetisation", `${id}.json`),
});

/** Pool de `n` tâches asynchrones en parallèle (arrêt propre si `stop()` devient vrai). */
async function enPool(items, n, f, stop = () => false) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length && !stop()) await f(items[i++]); }));
}

/**
 * Contenus du projet : par compte, les vidéos de la période gardée au format (conforme/variante), avec
 * leur jugement de niveau 1, leur analyse (transcription, mesures) et l'état du compte. Rend
 * { comptes: [{ compte, etat, contenus: [...], tous: [...] }], n1 }.
 */
export function chargerProjet(dataDir, config) {
  const P = C(dataDir);
  const n1 = chargerNiveau1Format(dataDir);
  const comptes = [];
  for (const compte of config.comptes) {
    if (!existsSync(P.pilote(compte)) || !existsSync(P.etat(compte))) continue;
    const d = lireJson(P.pilote(compte));
    const etat = lireJson(P.etat(compte));
    const garde = new Set(etat.periode.garde);
    const tous = d.contenus;
    const contenus = tous.filter((c) => garde.has(c.id) && AU_FORMAT(n1[c.id]?.format));
    const bruts = new Map((d.bruts ?? []).map((b) => [String(b.id), b]));
    comptes.push({ compte, etat, contenus, tous, bruts, historiqueComplet: d.historiqueComplet });
  }
  return { comptes, n1 };
}

export const lireAnalyse = (dataDir, id) => (existsSync(C(dataDir).analyse(id)) ? lireJson(C(dataDir).analyse(id)) : null);

// ---------------------------------------------------------------------------------------------
// Rythme (§6) : pHash sur toutes les vidéos au format (gratuit). La FIABILITÉ est fixée par
// l'étalonnage (donnees/rythme/etalonnage.json) : si aucune méthode n'a passé, la mesure est publiée
// comme « non fiable » et les comptages manuels servent de référence.
// ---------------------------------------------------------------------------------------------

export function rythme({ dataDir, config }) {
  const fichier = join(dataDir, "rythme", "phash.json");
  const deja = existsSync(fichier) ? lireJson(fichier) : {};
  const { comptes } = chargerProjet(dataDir, config);
  let faits = 0;
  for (const { contenus } of comptes) for (const c of contenus) {
    if (deja[c.id] || !existsSync(C(dataDir).video(c.id))) continue;
    const a = lireAnalyse(dataDir, c.id);
    try { deja[c.id] = rythmeVideo(C(dataDir).video(c.id), a?.duree_s); faits++; } catch (e) { deja[c.id] = { erreur: e.message.slice(0, 120) }; }
    if (faits % 25 === 0) ecrireJson(fichier, deja);
  }
  ecrireJson(fichier, deja);
  return { faits, total: Object.keys(deja).length };
}

// ---------------------------------------------------------------------------------------------
// Niveau 2 : sous-titres + logo/marque visible (§6, §7.6), 3 images par vidéo, qwen-vl.
// ---------------------------------------------------------------------------------------------

export const schemaNiveau2 = z.object({
  sous_titres_presents: z.boolean(),
  mots_par_ecran: z.number(),
  position: z.enum(["haut", "centre", "bas", "variable", "aucun"]),
  couleur_texte: z.string(),
  couleur_mot_en_avant: z.string(),
  police_grasse: z.boolean(),
  majuscules: z.boolean(),
  contour_ou_ombre: z.boolean(),
  logo_ou_marque_visible: z.boolean(),
  marque_visible: z.string(),
});

export const promptNiveau2 =
  `Tu reçois 3 images d'une vidéo TikTok (illustrations successives + voix off + sous-titres incrustés). Décris les ` +
  `SOUS-TITRES incrustés (texte de la voix affiché à l'écran) :\n` +
  `- sous_titres_presents ; mots_par_ecran : nombre de mots affichés à la fois (médiane sur les images, 0 si aucun) ;\n` +
  `- position : "haut", "centre", "bas", "variable" ou "aucun" ;\n` +
  `- couleur_texte : couleur principale du texte ; couleur_mot_en_avant : couleur du mot mis en avant s'il y en a un, sinon "" ;\n` +
  `- police_grasse, majuscules, contour_ou_ombre (contour ou ombre autour des lettres) ;\n` +
  `- logo_ou_marque_visible : un logo, une app ou un produit de MARQUE réelle est-il visible (hors filigrane TikTok et hors ` +
  `nom du compte) ? marque_visible : laquelle, sinon "".\n${RENDU}`;

/** 3 images : plans à 1/3 et 2/3 de la vidéo, et le dernier plan (souvent le carton de fin ou la promo). */
export function imagesNiveau2(dataDir, id) {
  const plans = jpgs(join(dataDir, "extraction", id, "plans"));
  if (plans.length < 3) return plans.length ? plans : jpgs(join(dataDir, "extraction", id, "hook")).slice(0, 3);
  return [plans[Math.floor(plans.length / 3)], plans[Math.floor((2 * plans.length) / 3)], plans.at(-1)];
}

export async function niveau2({ dataDir, config, cles, budget }) {
  const P = C(dataDir);
  const cache = creerCache(dataDir);
  const { comptes } = chargerProjet(dataDir, config);
  const taches = comptes.flatMap((x) => x.contenus.map((c) => ({ compte: x.compte, c })));
  const journal = [];
  let arret = false;
  await enPool(taches, 5, async ({ compte, c }) => {
    if (existsSync(P.n2(c.id))) return;
    const images = imagesNiveau2(dataDir, c.id);
    if (!images.length) { journal.push({ compte, id: c.id, statut: "images-manquantes" }); return; }
    if (!budget.peutPoste("modeles", 0.01)) { arret = true; journal.push({ compte, id: c.id, statut: "budget" }); return; }
    const cle = { contenu: c.id, modele: "qwen-vl", mode: "format-niveau2", versionPrompt: "1" };
    try {
      let valeur = cache.lire(cle), cout = 0;
      if (!valeur) {
        const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.QWEN_VL.modele, messages: construireMessages(promptNiveau2, `Légende : ${sansSurrogats((c.texte || "").slice(0, 300))}`, images.map((chemin) => ({ type: "image", chemin }))), schema: schemaNiveau2, schemaNom: "niveau2_format", maxSortie: 400, retryFormat: 2 });
        valeur = r.valeur; cout = r.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cle, valeur, cout);
      }
      ecrireJson(P.n2(c.id), { id: c.id, compte, valeur, coutUsd: cout });
      journal.push({ compte, id: c.id, statut: "ok" });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte, id: c.id, statut: "echec", detail: (e.message ?? "").slice(0, 120) });
    }
  }, () => arret);
  return journal;
}

export function chargerDossier(dataDir, sous) {
  const dir = join(dataDir, "sorties", sous);
  const m = {};
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) { const o = lireJson(join(dir, f)); m[o.id ?? o.compte] = o; }
  return m;
}

// ---------------------------------------------------------------------------------------------
// Passe 2 (§5) : classement dans la grille validée, 6 axes + 6 traits, gemini-flash (comme Kairn).
// ---------------------------------------------------------------------------------------------

export const TRAITS_CLES = {
  question_hook: "question dans le hook",
  chiffre_hook: "chiffre ou prix dans le hook",
  adresse_tu: "adresse en « tu »",
  objet_quotidien_3s: "objet du quotidien nommé dans les 3 premières secondes",
  argent_en_jeu: "argent en jeu",
  personnage_premiere_image: "personnage présent dès la première image",
};
export const AXES = Object.keys(AXES_FORMAT);

export function schemaPasse2Format(grille) {
  const un = z.object({
    index: z.number().int(),
    ...Object.fromEntries(AXES.map((a) => [a, z.enum(grille[a].map((c) => c.nom))])),
    ...Object.fromEntries(Object.keys(TRAITS_CLES).map((t) => [t, z.boolean()])),
  });
  return z.object({ classements: z.array(un) });
}

export function promptPasse2Format(niche, grille) {
  const lister = (a) => grille[a].map((c) => `    · ${c.nom} : ${c.definition}`).join("\n");
  return (
    `Tu classes des vidéos TikTok d'un même FORMAT (${niche.description}) dans une grille FERMÉE. Pour CHAQUE vidéo ` +
    `(repérée par index), choisis EXACTEMENT une catégorie par axe, dans les listes ci-dessous (noms recopiés à l'identique) :\n\n` +
    AXES.map((a) => `${AXES_FORMAT[a].toUpperCase()} (${a}) :\n${lister(a)}`).join("\n\n") +
    `\n\nPuis les TRAITS (vrai/faux) :\n` +
    Object.entries(TRAITS_CLES).map(([k, v]) => `- ${k} : ${v}`).join("\n") +
    `\n(le hook = la première phrase de la voix ; « objet du quotidien » = objet concret nommé dans les 0–3 s ; ` +
    `« personnage » = le personnage principal récurrent du compte, visible sur la première image).\n` +
    `Utilise « autre » seulement si aucune catégorie ne convient.\n${RENDU}`
  );
}

/** Digest texte d'une vidéo pour la passe 2 (niveau 1 + légende + transcription 0–3 s et début). */
export function digestPasse2Format(c, v, analyse, { legendeSeule = false } = {}) {
  const leg = (c.texte || "").replace(/\s+/g, " ").slice(0, 200);
  if (legendeSeule) return sansSurrogats(`légende seule (vidéo non analysée) : ${leg}`);
  return sansSurrogats([
    `légende: ${leg}`,
    `premiers_mots: ${v.premiers_mots ?? ""}`,
    `0-3s: ${(analyse?.segments_0_3 ?? []).map((s) => s.text).join(" ").slice(0, 200)}`,
    `image_1: ${v.hook_visuel ?? ""}`,
    `personnage_du_compte: ${v.personnage ?? ""}`,
    `sujet: ${v.sujet ?? ""}`, `angle: ${v.angle ?? ""}`,
    `structure: ${(v.structure ?? []).join(" > ")}`, `fin: ${v.fin ?? ""}`,
    `début: ${(analyse?.texte_complet ?? "").slice(0, 220)}`,
  ].join(" | ")).slice(0, 1100);
}

/** Classe des digests [{ id, texte }] par lots de 12 (cache par contenu). Rend map id → classement. */
export async function classerFormat({ dataDir, cles, budget, grille, niche, digests, version = "v1-validee", modeLabel = "passe2-format" }) {
  const cache = creerCache(dataDir);
  const cle = (id) => ({ contenu: id, modele: "gemini-flash", mode: modeLabel, versionPrompt: version });
  const out = {};
  for (const d of digests) { const v = cache.lire(cle(d.id)); if (v) out[d.id] = v; }
  const restants = digests.filter((d) => !out[d.id]);
  const schema = schemaPasse2Format(grille);
  const prompt = promptPasse2Format(niche, grille);
  for (let i = 0; i < restants.length; i += 12) {
    const lot = restants.slice(i, i + 12);
    if (!budget.peutPoste("modeles", 0.08)) break;
    try {
      const r = await appelerModele({
        cle: cles.openrouter, modele: MODELES.GEMINI_FLASH.modele, flex: true, reasoning: true,
        messages: [{ role: "system", content: prompt }, { role: "user", content: `Vidéos :\n${lot.map((d, k) => `${k}. ${d.texte}`).join("\n")}` }],
        schema, schemaNom: "passe2_format", maxSortie: 12000, essaisMax: 3, retryFormat: 2,
      });
      budget.ajouter("modeles", r.coutUsd ?? 0);
      for (const { index, ...cl } of r.valeur.classements) if (lot[index]) { out[lot[index].id] = cl; cache.ecrire(cle(lot[index].id), cl, 0); }
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      console.error(`[${modeLabel}] lot ${i / 12 + 1} en échec : ${(e.message ?? "").slice(0, 160)}`);
    }
  }
  return out;
}

export async function passe2({ dataDir, config, cles, budget }) {
  const grille = lireJson(join(dataDir, "grille-validee.json")).grille;
  const { comptes, n1 } = chargerProjet(dataDir, config);
  const digests = comptes.flatMap((x) => x.contenus.map((c) => ({ id: c.id, compte: x.compte, texte: digestPasse2Format(c, n1[c.id], lireAnalyse(dataDir, c.id)) })));
  const cl = await classerFormat({ dataDir, cles, budget, grille, niche: config.niche, digests });
  const final = {};
  for (const d of digests) if (cl[d.id]) {
    const { question_hook, chiffre_hook, adresse_tu, objet_quotidien_3s, argent_en_jeu, personnage_premiere_image, ...axes } = cl[d.id];
    final[d.id] = { compte: d.compte, ...axes, traits: { question_hook, chiffre_hook, adresse_tu, objet_quotidien_3s, argent_en_jeu, personnage_premiere_image } };
  }
  const res = { final, nContenus: digests.length, classes: Object.keys(final).length, modele: MODELES.GEMINI_FLASH.modele, monoModele: true };
  ecrireJson(join(dataDir, "sorties", "passe2.json"), res);
  return res;
}

// ---------------------------------------------------------------------------------------------
// Performance : lift (médiane glissante du créateur), statut, contrastés à 20 %.
// ---------------------------------------------------------------------------------------------

/**
 * Contenus enrichis par compte : lift et statut calculés sur TOUTES les vidéos du compte (la médiane du
 * créateur inclut les hors-format, §4), puis restreints aux vidéos au format. Rend map compte → [items].
 */
export function performances(dataDir, config, { comptes } = chargerProjet(dataDir, config)) {
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const out = {};
  for (const x of comptes) {
    const au = new Set(x.contenus.map((c) => c.id));
    const parId = new Map(x.tous.map((c) => [c.id, c]));
    out[x.compte] = enrichir(x.tous, {}, params).filter((e) => au.has(e.id)).map((e) => ({ ...e, contenu: parId.get(e.id) }));
  }
  return out;
}

/** Contrastés (§7.1) : 20 % du haut et du bas par créateur, comptes exclus du lift (trop_peu) mis de côté. */
export function contrastesProjet(dataDir, config) {
  const { comptes } = chargerProjet(dataDir, config);
  const perf = performances(dataDir, config, { comptes });
  const res = {};
  for (const x of comptes) {
    if (x.etat.exclusLift) continue;
    res[x.compte] = contrastesFormat(perf[x.compte], config.pilote.contrastesPct);
  }
  return res;
}

const contenusContrastes = (dataDir, config) => {
  const { comptes } = chargerProjet(dataDir, config);
  const ctr = contrastesProjet(dataDir, config);
  return comptes.flatMap((x) => {
    const ids = new Set([...(ctr[x.compte]?.hauts ?? []), ...(ctr[x.compte]?.bas ?? [])]);
    return x.contenus.filter((c) => ids.has(c.id)).map((c) => ({ compte: x.compte, c, cote: ctr[x.compte].hauts.includes(c.id) ? "haut" : "bas" }));
  });
};

// ---------------------------------------------------------------------------------------------
// Niveau 3 adapté (§7.2) : décomposition orientée IMAGE, qwen-omni sur la vidéo native (réduite).
// ---------------------------------------------------------------------------------------------

export const schemaNiveau3Format = z.object({
  chronologie: z.array(z.object({
    debut_s: z.number(), fin_s: z.number(),
    image: z.string(), phrase: z.string(),
    lien: z.enum(["illustration_litterale", "metaphore", "decalage_comique", "neutre"]),
    personnage_present: z.boolean(), expression: z.string(),
  })),
  relances: z.array(z.object({ seconde: z.number(), type: z.enum(["nouvelle_question", "retournement", "chiffre_choc", "interpellation", "autre"]), texte: z.string() })),
  voix: z.object({ type: z.enum(["synthetique", "humaine", "incertain"]), ton: z.string(), rythme: z.string() }),
  musique: z.object({ presente: z.boolean(), style: z.string(), volume: z.enum(["absente", "discrete", "marquee"]) }),
  hypothese: z.string(),
});

export const promptNiveau3Format =
  `Tu décomposes une vidéo TikTok au format « illustrations générées par IA qui se succèdent + voix off + sous-titres ». ` +
  `Tu reçois la vidéo (avec le son). Ne calcule pas le rythme de montage (il est mesuré à part). Renseigne :\n` +
  `- chronologie : une entrée par ILLUSTRATION (ou groupe d'illustrations très proches), { debut_s, fin_s, image (ce que montre ` +
  `l'image, une phrase), phrase (ce que dit la voix à ce moment, résumé court), lien entre l'image et la phrase ` +
  `("illustration_litterale", "metaphore", "decalage_comique" ou "neutre"), personnage_present (le personnage principal ` +
  `récurrent est-il à l'image ?), expression (son expression, "" s'il est absent) } ;\n` +
  `- relances : les moments qui relancent l'attention { seconde, type, texte } (nouvelle question, retournement, chiffre choc, ` +
  `interpellation du spectateur…) ;\n- voix : type ("synthetique" = voix IA / TTS, "humaine", "incertain"), ton, rythme ;\n` +
  `- musique : presente, style, volume ("absente", "discrete", "marquee") ;\n` +
  `- hypothese : ce qui retient l'attention ou fait décrocher, en une ou deux phrases.\n${RENDU}`;

/** Copie réduite (360 px, débit bas) d'une vidéo pour l'envoi en base64 : moins lourd, mêmes images et son. */
function videoReduite(dataDir, id) {
  const sortie = join(dataDir, "extraction", id, "n3.mp4");
  if (existsSync(sortie)) return sortie;
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", C(dataDir).video(id), "-vf", "scale=360:-2", "-r", "12", "-c:v", "libx264", "-crf", "32", "-preset", "veryfast", "-c:a", "aac", "-b:a", "64k", "-ac", "1", sortie], { stdio: ["ignore", "ignore", "pipe"] });
  return sortie;
}

/** `ids` (optionnel) : décompose ces vidéos-là (côté « haut »/« bas » donné par `cotes[id]`) au lieu des contrastés à 20 %. */
export async function niveau3({ dataDir, config, cles, budget, ids = null, cotes = {} }) {
  const P = C(dataDir);
  const cache = creerCache(dataDir);
  const taches = ids
    ? chargerProjet(dataDir, config).comptes.flatMap((x) => x.contenus.filter((c) => ids.includes(c.id)).map((c) => ({ compte: x.compte, c, cote: cotes[c.id] ?? null })))
    : contenusContrastes(dataDir, config);
  const journal = [];
  let arret = false;
  await enPool(taches, 3, async ({ compte, c, cote }) => {
    if (existsSync(P.n3(c.id))) return;
    if (!existsSync(P.video(c.id)) && !existsSync(join(dataDir, "extraction", c.id, "n3.mp4"))) { journal.push({ compte, id: c.id, statut: "video-manquante" }); return; }
    if (!budget.peutPoste("modeles", 0.05)) { arret = true; journal.push({ compte, id: c.id, statut: "budget" }); return; }
    const cle = { contenu: c.id, modele: "qwen-omni", mode: "format-niveau3", versionPrompt: "1" };
    try {
      let valeur = cache.lire(cle), cout = 0;
      if (!valeur) {
        const messages = [{ role: "system", content: promptNiveau3Format }, { role: "user", content: [{ type: "text", text: `Légende : ${sansSurrogats((c.texte || "").slice(0, 300))}` }, partVideo(videoReduite(dataDir, c.id))] }];
        const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.QWEN_OMNI.modele, messages, schema: schemaNiveau3Format, schemaNom: "niveau3_format", maxSortie: 8000, essaisMax: 3, retryFormat: 2 });
        valeur = r.valeur; cout = r.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cle, valeur, cout);
      }
      const a = lireAnalyse(dataDir, c.id);
      const chrono = reinjecterVerbatim(valeur.chronologie.map((s) => ({ ...s, entend: s.phrase })), a?.transcription ?? []);
      ecrireJson(P.n3(c.id), { id: c.id, compte, cote, ...valeur, chronologie: chrono, coutUsd: cout });
      journal.push({ compte, id: c.id, statut: "ok" });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte, id: c.id, statut: "echec", detail: (e.message ?? "").slice(0, 160) });
    }
  }, () => arret);
  return journal;
}

// ---------------------------------------------------------------------------------------------
// Commentaires (§7.3) : collecte reprenable (Kairn), classement + SUJETS DEMANDÉS (gemini-flash).
// ---------------------------------------------------------------------------------------------

export const CATEGORIES_COMMENTAIRES = ["demande_sujet", "question", "temoignage", "reaction", "debat_ou_correction", "hors_sujet"];
export const schemaT4Format = z.object({
  commentaires: z.array(z.object({ index: z.number().int(), categorie: z.enum(CATEGORIES_COMMENTAIRES) })),
  sujets_demandes: z.array(z.object({ index: z.number().int(), sujet: z.string() })),
  citations: z.array(z.string()),
});
export const promptT4Format =
  `Tu classes les commentaires d'une vidéo TikTok (format : illustrations IA + voix off qui raconte une histoire ou explique ` +
  `un fait). Pour CHAQUE commentaire (repéré par son index), une catégorie :\n` +
  `- "demande_sujet" : demande une vidéo sur un sujet (« fais une vidéo sur… », « et pour les… ? », « partie 2 sur… ») ;\n` +
  `- "question" : question sur le contenu (sans demander une nouvelle vidéo) ;\n- "temoignage" : raconte sa propre expérience ;\n` +
  `- "reaction" : émotion, blague, avis sur la vidéo ;\n- "debat_ou_correction" : conteste, corrige ou complète l'information ;\n` +
  `- "hors_sujet" : sans rapport, spam.\n` +
  `Puis "sujets_demandes" : pour chaque commentaire "demande_sujet", { index, sujet } avec le sujet demandé en quelques mots ` +
  `(nom commun, ex. « les impôts sur l'héritage »). Puis "citations" : jusqu'à 3 verbatims parlants.\n${RENDU}`;

/** `ids` (optionnel) : commentaires de ces vidéos-là au lieu des contrastés à 20 %. */
export async function commentaires({ dataDir, config, veilleConfig, cles, budget, gestionnaire, ids = null }) {
  const taches = ids
    ? chargerProjet(dataDir, config).comptes.flatMap((x) => x.contenus.filter((c) => ids.includes(c.id)).map((c) => ({ compte: x.compte, c })))
    : contenusContrastes(dataDir, config);
  const coms = await collecterCommentairesReprenable({ dataDir, contenus: taches.map((t) => t.c), veilleConfig, cles, budget, gestionnaire, tailleTranche: 15 });
  const P = C(dataDir);
  const cache = creerCache(dataDir);
  const journal = [];
  await enPool(taches, 4, async ({ compte, c }) => {
    const liste = coms[c.id]?.commentaires ?? [];
    if (existsSync(P.t4(c.id))) return;
    if (!liste.length) { journal.push({ compte, id: c.id, statut: "sans-commentaire" }); return; }
    if (!budget.peutPoste("modeles", 0.02)) { journal.push({ compte, id: c.id, statut: "budget" }); return; }
    const cle = { contenu: c.id, modele: "gemini-flash", mode: "format-t4", versionPrompt: "1" };
    try {
      let valeur = cache.lire(cle), cout = 0;
      if (!valeur) {
        const texte = sansSurrogats(`Commentaires (index. texte [likes]) :\n${liste.map((x, i) => `${i}. ${(x.texte ?? "").replace(/\s+/g, " ").slice(0, 300)} [${x.likes ?? 0}]`).join("\n")}`);
        const r = await appelerModele({ cle: cles.openrouter, modele: MODELES.GEMINI_FLASH.modele, flex: true, reasoning: true, messages: construireMessages(promptT4Format, texte), schema: schemaT4Format, schemaNom: "t4_format", maxSortie: 5000, essaisMax: 3, retryFormat: 2 });
        valeur = r.valeur; cout = r.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cle, valeur, cout);
      }
      ecrireJson(P.t4(c.id), { id: c.id, compte, nCommentaires: liste.length, ...valeur, coutUsd: cout });
      journal.push({ compte, id: c.id, statut: "ok" });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte, id: c.id, statut: "echec", detail: (e.message ?? "").slice(0, 160) });
    }
  });
  return journal;
}

/** Sujets demandés dédoublonnés sur tous les contrastés (avec likes cumulés). */
export function sujetsDemandes(dataDir) {
  const t4 = chargerDossier(dataDir, "t4");
  const demandes = Object.values(t4).flatMap((o) => (o.sujets_demandes ?? []).map((s) => ({ sujet: s.sujet, compte: o.compte, id: o.id })));
  return dedoublonnerSujets(demandes);
}

// ---------------------------------------------------------------------------------------------
// Fiches d'identité (§7.5) : Sonnet 5.5, 6 images de 4 vidéos (2 réussites, 2 flops), avatar, bio,
// transcription d'une vidéo. Descriptif (pas un prompt de copie).
// ---------------------------------------------------------------------------------------------

export const schemaFiche = z.object({
  personnage: z.object({ qui: z.string(), trait_de_caractere: z.string(), tenue: z.string(), elements_fixes: z.string() }),
  style_image: z.string(), palette: z.string(), decors: z.string(),
  voix_et_ton: z.string(), sous_titres: z.string(), musique: z.string(),
  reconnaissable_en_une_seconde: z.string(),
  coherence_du_personnage: z.string(),
});
export const promptFiche =
  `Tu rédiges la FICHE D'IDENTITÉ d'un compte TikTok au format « illustrations générées par IA + voix off + sous-titres ». ` +
  `Tu reçois : l'avatar (s'il est disponible), la bio, 6 images tirées de 4 vidéos du compte, la transcription d'une vidéo, et ` +
  `des mesures (sous-titres, musique). Décris, factuellement et brièvement (une à deux phrases par champ) :\n` +
  `- personnage : qui (ou « aucun personnage récurrent »), trait de caractère, tenue, éléments fixes ;\n` +
  `- style_image, palette, decors ; voix_et_ton ; sous_titres ; musique ;\n` +
  `- reconnaissable_en_une_seconde : ce qui rend le compte reconnaissable au premier coup d'œil ;\n` +
  `- coherence_du_personnage : comment la cohérence est tenue d'une image à l'autre (pose répétée, tenue identique, ` +
  `accessoires fixes, cadrage…).\nC'est une DESCRIPTION, pas un prompt pour copier le compte.\n${RENDU}`;

async function avatarLocal(dataDir, compte, url) {
  const chemin = join(dataDir, "etat", `avatar-${compte}.jpg`);
  if (existsSync(chemin)) return chemin;
  if (!url) return null;
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    writeFileSync(chemin, Buffer.from(await r.arrayBuffer()));
    return chemin;
  } catch { return null; }
}

export async function fiches({ dataDir, config, cles, budget }) {
  const P = C(dataDir);
  const cache = creerCache(dataDir);
  const { comptes } = chargerProjet(dataDir, config);
  const perf = performances(dataDir, config, { comptes });
  const n2 = chargerDossier(dataDir, "niveau2");
  const journal = [];
  for (const x of comptes) {
    if (existsSync(P.fiche(x.compte))) { journal.push({ compte: x.compte, statut: "deja" }); continue; }
    const tri = perf[x.compte].filter((e) => e.lift != null).sort((a, b) => b.lift - a.lift);
    const choix = [...tri.slice(0, 2), ...tri.slice(-2)];
    const imgs = [];
    for (const [k, e] of choix.entries()) {
      const plans = jpgs(join(dataDir, "extraction", e.id, "plans"));
      const di = imageDa(dataDir, e.id);
      if (di) imgs.push(di);
      if (k < 2 && plans.length) imgs.push(plans[Math.floor(plans.length / 2)] === di ? plans[Math.floor(plans.length / 3)] : plans[Math.floor(plans.length / 2)]);
    }
    const auteur = x.bruts.values().next().value?.authorMeta ?? lireJson(P.sonde(x.compte)).auteur ?? {};
    const avatar = await avatarLocal(dataDir, x.compte, auteur.avatar ?? auteur.originalAvatarUrl);
    const transcription = lireAnalyse(dataDir, choix[0]?.id)?.texte_complet ?? "";
    const mesures = choix.map((e) => n2[e.id]?.valeur).filter(Boolean)[0];
    const musiques = [...new Set(x.contenus.map((c) => x.bruts.get(c.id)?.musicMeta).filter(Boolean).map((m) => (m.musicOriginal ? "son original" : `${m.musicName} — ${m.musicAuthor}`)))].slice(0, 5);
    const texte = sansSurrogats(
      `Compte @${x.compte} (« ${auteur.nickName ?? ""} »), ${auteur.fans ?? "?"} abonnés.\nBio : ${auteur.signature ?? ""}\n` +
      `Avatar : ${avatar ? "joint (1re image)" : "indisponible"}.\nSous-titres mesurés : ${mesures ? JSON.stringify(mesures) : "?"}\n` +
      `Sons utilisés (métadonnées) : ${musiques.join(" ; ")}\nTranscription d'une vidéo réussie :\n${transcription.slice(0, 2500)}`,
    );
    const medias = [...(avatar ? [avatar] : []), ...imgs.slice(0, 6)].map((chemin) => ({ type: "image", chemin }));
    const cle = { contenu: `fiche:${x.compte}:${choix.map((e) => e.id).join(",")}`, modele: "anthropic/claude-sonnet-5.5", mode: "format-fiche", versionPrompt: "1" };
    try {
      let valeur = cache.lire(cle), cout = 0;
      if (!valeur) {
        if (!budget.peutPoste("modeles", 0.2)) { journal.push({ compte: x.compte, statut: "budget" }); break; }
        const r = await appelerModele({ cle: cles.openrouter, modele: "anthropic/claude-sonnet-5.5", reasoning: true, messages: construireMessages(promptFiche, texte, medias), schema: schemaFiche, schemaNom: "fiche_identite", maxSortie: 6000, essaisMax: 2, retryFormat: 1 });
        valeur = r.valeur; cout = r.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cle, valeur, cout);
      }
      ecrireJson(P.fiche(x.compte), { compte: x.compte, valeur, videos: choix.map((e) => e.id), avatar: Boolean(avatar), images: medias.length, coutUsd: cout });
      journal.push({ compte: x.compte, statut: "ok" });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte: x.compte, statut: "echec", detail: (e.message ?? "").slice(0, 160) });
    }
  }
  return journal;
}

// ---------------------------------------------------------------------------------------------
// Monétisation (§7.6) : règles sur toutes les vidéos collectées, Luna sur celles qui ont un indice.
// ---------------------------------------------------------------------------------------------

export const TYPES_MONETISATION = ["aucune", "partenariat_declare", "partenariat_probable", "affiliation_code_promo", "auto_promo"];
export const schemaMonetisation = z.object({ type: z.enum(TYPES_MONETISATION), marque: z.string(), secteur: z.string(), indice: z.string() });
export const promptMonetisation =
  `Tu classes la MONÉTISATION d'une vidéo TikTok à partir de sa légende, de sa transcription, de la bio du compte, d'un ` +
  `éventuel logo vu à l'image et d'indices déjà repérés. type :\n` +
  `- "aucune" : pas d'intérêt commercial (une marque citée en exemple, sans appel ni avantage, = aucune) ;\n` +
  `- "partenariat_declare" : partenariat payant affiché (#sponso, « en partenariat avec », label TikTok) ;\n` +
  `- "partenariat_probable" : marque mise en avant avec un appel (télécharger, s'inscrire, « grâce à »), sans déclaration ;\n` +
  `- "affiliation_code_promo" : code promo, réduction ou lien d'affiliation vers une marque TIERCE ;\n` +
  `- "auto_promo" : produit, guide, formation, boutique ou autre compte DU CRÉATEUR (un code promo sur son propre guide = auto_promo).\n` +
  `marque : la marque ou le produit ("" si aucune) ; secteur : banque, assurance, comparateur, app, formation, édition, ` +
  `e-commerce… ("" si aucune) ; indice : la citation exacte qui justifie le classement ("" si aucune).\n${RENDU}`;

export async function monetisation({ dataDir, config, cles, budget }) {
  const P = C(dataDir);
  const cache = creerCache(dataDir);
  const { comptes } = chargerProjet(dataDir, config);
  const n2 = chargerDossier(dataDir, "niveau2");
  const regles = {};
  const aVerifier = [];
  for (const x of comptes) {
    const auteur = x.bruts.values().next().value?.authorMeta ?? {};
    for (const c of x.tous) {
      const b = x.bruts.get(c.id) ?? {};
      const a = lireAnalyse(dataDir, c.id);
      const r = detecterMonetisation({ texte: c.texte, transcription: a?.texte_complet ?? "", meta: { isAd: b.isAd, isSponsored: b.isSponsored, hasTikTokShopProduct: b.hasTikTokShopProduct } });
      const logo = n2[c.id]?.valeur?.logo_ou_marque_visible ? n2[c.id].valeur.marque_visible : "";
      if (logo) r.faibles.push(`logo visible : ${logo} (images)`);
      regles[c.id] = { compte: x.compte, ...r, aVerifier: r.aVerifier || Boolean(logo) };
      if (regles[c.id].aVerifier) aVerifier.push({ compte: x.compte, c, a, r: regles[c.id], bio: `${auteur.signature ?? ""} ${auteur.bioLink ?? ""}`, logo });
    }
  }
  ecrireJson(join(dataDir, "sorties", "monetisation-regles.json"), regles);
  const journal = [];
  await enPool(aVerifier, 5, async ({ compte, c, a, r, bio, logo }) => {
    if (existsSync(P.mon(c.id))) return;
    if (!budget.peutPoste("modeles", 0.01)) { journal.push({ compte, id: c.id, statut: "budget" }); return; }
    const cle = { contenu: c.id, modele: "luna", mode: "format-monetisation", versionPrompt: "1" };
    const texte = sansSurrogats(`Compte @${compte}. Bio : ${bio}\nLégende : ${(c.texte ?? "").slice(0, 500)}\nLogo à l'image : ${logo || "aucun"}\nIndices repérés : ${[...r.indices, ...r.faibles].join(" ; ")}\nTranscription :\n${(a?.texte_complet ?? "").slice(0, 3000)}`);
    try {
      let valeur = cache.lire(cle), cout = 0;
      if (!valeur) {
        const res = await appelerModele({ cle: cles.openrouter, modele: MODELES.LUNA.modele, messages: construireMessages(promptMonetisation, texte), schema: schemaMonetisation, schemaNom: "monetisation", maxSortie: 400, retryFormat: 2 });
        valeur = res.valeur; cout = res.coutUsd ?? 0;
        budget.ajouter("modeles", cout);
        cache.ecrire(cle, valeur, cout);
      }
      ecrireJson(P.mon(c.id), { id: c.id, compte, regles: r, valeur, coutUsd: cout });
      journal.push({ compte, id: c.id, statut: "ok" });
    } catch (e) {
      budget.ajouter("modeles", e.coutUsd ?? 0);
      journal.push({ compte, id: c.id, statut: "echec", detail: (e.message ?? "").slice(0, 160) });
    }
  });
  return { journal, nVideos: Object.keys(regles).length, nAVerifier: aVerifier.length };
}

/** Monétisation finale par vidéo : le modèle s'il a vérifié, sinon la règle (sans indice → aucune). */
export function monetisationFinale(dataDir) {
  const regles = existsSync(join(dataDir, "sorties", "monetisation-regles.json")) ? lireJson(join(dataDir, "sorties", "monetisation-regles.json")) : {};
  const llm = chargerDossier(dataDir, "monetisation");
  return Object.fromEntries(Object.entries(regles).map(([id, r]) => [id, llm[id]
    ? { compte: r.compte, ...llm[id].valeur, source: "modèle", indices: [...r.indices, ...r.faibles] }
    : { compte: r.compte, type: r.type, marque: "", secteur: "", indice: r.indices[0] ?? "", source: "règles", indices: [...r.indices, ...r.faibles] }]));
}

// ---------------------------------------------------------------------------------------------
// Sujets communs à plusieurs comptes (§7.7) et étiquettes des vidéos de décollage hors collecte (§7.4).
// ---------------------------------------------------------------------------------------------

export const schemaCommuns = z.object({ groupes: z.array(z.object({ sujet: z.string(), ids: z.array(z.string()) })) });
export const promptCommuns =
  `Tu reçois la liste des sujets de vidéos TikTok de 12 comptes (une ligne : id | compte | sujet). Trouve les sujets PRÉCIS ` +
  `traités par AU MOINS DEUX COMPTES DIFFÉRENTS (même situation ou même fait, ex. « la réparation d'écran de téléphone », ` +
  `« la photo de classe » ; pas une simple famille comme « droit du travail »). Pour chaque cas : sujet (quelques mots) et ids ` +
  `(toutes les vidéos concernées, de tous les comptes). N'invente aucun id.\n${RENDU}`;

export async function communs({ dataDir, config, cles, budget }) {
  const sortie = join(dataDir, "sorties", "sujets-communs.json");
  if (existsSync(sortie)) return { ...lireJson(sortie), deja: true };
  const { comptes, n1 } = chargerProjet(dataDir, config);
  const lignes = comptes.flatMap((x) => x.contenus.map((c) => `${c.id} | ${x.compte} | ${sansSurrogats(n1[c.id]?.sujet ?? "")}`));
  const cache = creerCache(dataDir);
  const cle = { contenu: `communs:${lignes.length}`, modele: "anthropic/claude-sonnet-5.5", mode: "format-communs", versionPrompt: "1" };
  let valeur = cache.lire(cle), cout = 0;
  if (!valeur) {
    if (!budget.peutPoste("modeles", 0.3)) throw new Error("budget OpenRouter insuffisant pour les sujets communs");
    const r = await appelerModele({ cle: cles.openrouter, modele: "anthropic/claude-sonnet-5.5", reasoning: true, messages: construireMessages(promptCommuns, lignes.join("\n")), schema: schemaCommuns, schemaNom: "sujets_communs", maxSortie: 12000, essaisMax: 2, retryFormat: 1 });
    valeur = r.valeur; cout = r.coutUsd ?? 0;
    budget.ajouter("modeles", cout);
    cache.ecrire(cle, valeur, cout);
  }
  // Garde-fous : ids existants seulement, et au moins deux comptes distincts par groupe.
  const compteDe = new Map(comptes.flatMap((x) => x.contenus.map((c) => [c.id, x.compte])));
  const groupes = valeur.groupes.map((g) => ({ sujet: g.sujet, ids: [...new Set(g.ids)].filter((id) => compteDe.has(id)) }))
    .map((g) => ({ ...g, comptes: [...new Set(g.ids.map((id) => compteDe.get(id)))] })).filter((g) => g.comptes.length >= 2);
  const res = { groupes, coutUsd: cout };
  ecrireJson(sortie, res);
  return res;
}

/**
 * Étiquettes (sujet, hook, structure) des vidéos de DÉCOLLAGE (§7.4) : passe 2 si la vidéo est dans la
 * collecte ; sinon (premières vidéos, métadonnées seules) classement sur la LÉGENDE SEULE, marqué tel.
 */
export async function etiquettesDecollage({ dataDir, config, cles, budget }) {
  const grille = lireJson(join(dataDir, "grille-validee.json")).grille;
  const passe = existsSync(join(dataDir, "sorties", "passe2.json")) ? lireJson(join(dataDir, "sorties", "passe2.json")).final : {};
  const digests = [];
  const res = {};
  for (const compte of config.comptes) {
    const f = C(dataDir).etat(compte);
    if (!existsSync(f)) continue;
    const t = lireJson(f).trajectoire;
    const id = t?.decollage?.id;
    if (!id) continue;
    if (passe[id]) { res[compte] = { id, source: "passe 2", ...passe[id] }; continue; }
    const p = join(dataDir, "premieres", `${compte}.json`);
    const c = existsSync(p) ? lireJson(p).contenus.find((x) => x.id === id) : null;
    if (c) digests.push({ id, compte, texte: digestPasse2Format(c, {}, null, { legendeSeule: true }) });
  }
  const cl = digests.length ? await classerFormat({ dataDir, cles, budget, grille, niche: config.niche, digests, modeLabel: "decollage-legende" }) : {};
  for (const d of digests) if (cl[d.id]) res[d.compte] = { id: d.id, source: "légende seule", ...cl[d.id] };
  ecrireJson(join(dataDir, "sorties", "decollage-etiquettes.json"), res);
  return res;
}

// ---------------------------------------------------------------------------------------------
// Estimation (dry-run) des étapes restantes jusqu'à l'Arrêt 2, sur les volumes RÉELS (déjà fait = 0).
// ---------------------------------------------------------------------------------------------

const UNITES = { niveau2: 0.0008, passe2: 0.003, niveau3: 0.012, t4: 0.003, fiche: 0.06, monetisation: 0.0008, communs: 0.15, decollage: 0.01 };

export function estimerSuite({ dataDir, config, veilleConfig }) {
  const P = C(dataDir);
  const { comptes } = chargerProjet(dataDir, config);
  const videos = comptes.flatMap((x) => x.contenus);
  const ctr = contenusContrastes(dataDir, config);
  const nComs = veilleConfig.tiktok.commentairesParVideo;
  const prixCom = veilleConfig.couts.apifyTiktok.commentaire;
  const reste = (liste, fait) => liste.filter((x) => !fait(x)).length;
  const passe2Faite = existsSync(join(dataDir, "sorties", "passe2.json"));
  const n = {
    niveau2: reste(videos, (c) => existsSync(P.n2(c.id))),
    passe2: passe2Faite ? 0 : videos.length,
    niveau3: reste(ctr, (t) => existsSync(P.n3(t.c.id))),
    coms: reste(ctr, (t) => existsSync(join(dataDir, "commentaires", `${t.c.id}.json`))),
    t4: reste(ctr, (t) => existsSync(P.t4(t.c.id))),
    fiches: reste(comptes, (x) => existsSync(P.fiche(x.compte))),
    // Monétisation : une vidéo sur cinq environ porte un indice (estimation ; la règle est gratuite).
    monetisation: Math.ceil(comptes.reduce((s, x) => s + x.tous.length, 0) / 5),
  };
  const postes = [
    { etape: "niveau 2 (sous-titres, logos)", famille: "openrouter", usd: n.niveau2 * UNITES.niveau2, detail: `${n.niveau2} vidéos × 3 images, qwen-vl` },
    { etape: "passe 2", famille: "openrouter", usd: n.passe2 * UNITES.passe2, detail: `${n.passe2} vidéos, gemini-flash par lots de 12` },
    { etape: "niveau 3 (contrastés)", famille: "openrouter", usd: n.niveau3 * UNITES.niveau3, detail: `${n.niveau3} vidéos, qwen-omni vidéo native` },
    { etape: "commentaires (contrastés)", famille: "apify", usd: n.coms * nComs * prixCom, detail: `${n.coms} vidéos × ${nComs} commentaires` },
    { etape: "classement commentaires", famille: "openrouter", usd: n.t4 * UNITES.t4, detail: `${n.t4} vidéos, gemini-flash` },
    { etape: "fiches d'identité", famille: "openrouter", usd: n.fiches * UNITES.fiche, detail: `${n.fiches} comptes, Sonnet 5.5` },
    { etape: "monétisation (indices)", famille: "openrouter", usd: n.monetisation * UNITES.monetisation, detail: `~${n.monetisation} vidéos à vérifier, Luna (règles gratuites)` },
    { etape: "sujets communs + décollages", famille: "openrouter", usd: (existsSync(join(dataDir, "sorties", "sujets-communs.json")) ? 0 : UNITES.communs) + UNITES.decollage, detail: "Sonnet 5.5 (1 appel) + légendes des décollages" },
    { etape: "rythme (pHash)", famille: "openrouter", usd: 0, detail: "local, gratuit" },
  ];
  const somme = (fam) => postes.filter((p) => !fam || p.famille === fam).reduce((s, p) => s + p.usd, 0);
  return { n, postes, apify: somme("apify"), openrouter: somme("openrouter"), total: somme() };
}
