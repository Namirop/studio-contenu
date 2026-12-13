// moteur/lib/passe2.mjs
// Passe 2 (fiche §6) : classe chaque contenu dans la grille validée v2, sur 5 axes (hook, sujet,
// structure, format + traits multi-étiquettes). Deux candidats (Luna, gemini-flash) sur tous les
// contenus ; l'accord est mesuré par axe ; les désaccords sont tranchés par Sonnet 5.5 (référence),
// et le classement final retient l'agréé, sinon l'arbitrage. Classement TEXTE depuis les niveaux
// 1-2 (pas de média), donc bon marché.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerTache } from "./modeles.mjs";
import { MODELES } from "./taches.mjs";
import { chargerNiveau1, chargerPiloteCompte, createursRetenus } from "./pilote.mjs";
import { enNicheN1 } from "./arret-a.mjs";
import { creerCache } from "./cache.mjs";

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";
const AXES = ["hook", "sujet", "structure", "format"];
const TRAITS_ENUM = ["public", "promesse", "ouverture"];
const TRAITS_BOOL = ["chiffre_hook", "mot_transgressif", "adresse_tu"];

/** Charge la grille validée v2. */
export function chargerGrille(dataDir) {
  return JSON.parse(readFileSync(join(dataDir, "grille-validee.json"), "utf8"));
}

/**
 * Schéma d'un classement (un contenu) : une catégorie par axe + traits, À PLAT. Les traits sont mis
 * au niveau racine (pas dans un sous-objet) : un objet imbriqué en mode strict fait échouer certains
 * fournisseurs (Luna renvoie HTTP 400 « Invalid body »). Les traits sont regroupés en aval.
 */
function classement(grille) {
  const enumAxe = (axe) => z.enum(grille.axes[axe].map((c) => c.nom));
  const t = grille.traits;
  return z.object({
    hook: enumAxe("hook"),
    sujet: enumAxe("sujet"),
    structure: enumAxe("structure"),
    format: enumAxe("format"),
    public: z.enum(t.public.valeurs),
    promesse: z.enum(t.promesse.valeurs),
    ouverture: z.enum(t.ouverture.valeurs),
    chiffre_hook: z.boolean(),
    mot_transgressif: z.boolean(),
    adresse_tu: z.boolean(),
  });
}

/** Schéma batch : liste { index, ...classement }. */
export function schemaPasse2(grille) {
  return z.object({ classements: z.array(classement(grille).extend({ index: z.number().int() })) });
}

const listerAxe = (grille, axe) => grille.axes[axe].map((c) => `    · ${c.nom} : ${c.definition}`).join("\n");
const listerTrait = (t) => (t.valeurs ? `${t.valeurs.join(" / ")} — ${t.desc}` : t.desc);

export function promptPasse2(niche, grille) {
  const t = grille.traits;
  return (
    `Tu classes des contenus courts (TikTok) de la niche « ${niche.description} » dans une grille FERMÉE. ` +
    `Pour CHAQUE contenu (repéré par index), choisis EXACTEMENT une catégorie par axe, dans les listes ci-dessous :\n\n` +
    `HOOK (forme de l'accroche) :\n${listerAxe(grille, "hook")}\n\n` +
    `SUJET (de quoi ça parle, séparé du hook) :\n${listerAxe(grille, "sujet")}\n\n` +
    `STRUCTURE :\n${listerAxe(grille, "structure")}\n\n` +
    `FORMAT :\n${listerAxe(grille, "format")}\n\n` +
    `Puis les TRAITS (jugés sur le hook et la légende) :\n` +
    `- public : ${listerTrait(t.public)}\n- promesse : ${listerTrait(t.promesse)}\n- ouverture : ${listerTrait(t.ouverture)}\n` +
    `- chiffre_hook (bool) : ${t.chiffre_hook.desc}\n- mot_transgressif (bool) : ${t.mot_transgressif.desc}\n- adresse_tu (bool) : ${t.adresse_tu.desc}\n\n` +
    `Utilise « Autre » seulement si aucune catégorie ne convient.\n${RENDU}`
  );
}

const pseudo = (annonceur) => (annonceur ?? "").replace(/^@/, "");
// Retire les demi-surrogates orphelins (emojis coupés par un slice) : un JSON les contenant est
// rejeté par le fournisseur (« Invalid body: failed to parse JSON value »). Cf. bug « emoji coupé » 24/09.
const sansSurrogats = (s) => (s ?? "").replace(/[\uD800-\uDFFF]/g, "");

function mapDossierT2(dataDir) {
  const dir = join(dataDir, "sorties", "t2");
  const m = {};
  if (existsSync(dir)) {
    // qwen-vl prioritaire ; gemini-flash (secours) sinon.
    for (const n of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const o = JSON.parse(readFileSync(join(dir, n), "utf8"));
      const prio = n.includes("qwen-vl") ? 2 : 1;
      if (!m[o.id] || prio >= m[o.id].prio) m[o.id] = { valeur: o.valeur, prio };
    }
  }
  return m;
}

/** Digest par contenu pour le classement (niveaux 1-2 + légende + type de format). */
export function digestPasse2(dataDir, config) {
  const niveau1 = chargerNiveau1(dataDir);
  const n2 = mapDossierT2(dataDir);
  const bruts = [];
  for (const compte of createursRetenus(config)) {
    try { bruts.push(...chargerPiloteCompte(dataDir, compte).contenus); } catch { /* dataset absent */ }
  }
  const contenus = bruts.filter((c) => enNicheN1(niveau1[c.id]));
  return contenus.map((c) => {
    const t1 = niveau1[c.id] ?? {};
    const t2 = n2[c.id]?.valeur;
    const texte =
      `légende: ${(c.texte || "").replace(/\s+/g, " ").slice(0, 160)} | premiers_mots: ${t1.premiers_mots ?? ""} | ` +
      `hook: ${t1.hook ?? ""} | sujet: ${t1.sujet ?? ""} | structure: ${(t1.structure ?? []).join(" > ")} | ` +
      `visuel: ${t2 ? `${t2.cadrage ?? ""} ; ${t2.hook_visuel ?? ""}` : ""} | carrousel: ${c.format === "carrousel" ? "oui" : "non"}`;
    return { id: c.id, compte: pseudo(c.annonceur), format: c.format, texte: sansSurrogats(texte) };
  });
}

/** Classe un lot de contenus avec un modèle (batché). Rend map id → classement. */
async function classerLot({ cle, modele, reasoning, digests, grille, niche, budget }) {
  const schema = schemaPasse2(grille);
  const parIndex = digests.map((d, i) => `${i}. ${d.texte}`).join("\n");
  const r = await appelerTache("banc-passe2", {
    modele, reasoning,
    messages: [
      { role: "system", content: promptPasse2(niche, grille) },
      { role: "user", content: `Contenus :\n${parIndex}` },
    ],
    schema, schemaNom: "passe2", maxSortie: reasoning ? 12000 : 6000, essaisMax: 3, retryFormat: 2,
  });
  budget.ajouter("modeles", r.coutUsd ?? 0);
  const out = {};
  for (const c of r.valeur.classements) if (digests[c.index]) {
    const { index, ...cl } = c;
    out[digests[c.index].id] = cl;
  }
  return out;
}

/** Classe tous les digests avec un modèle, par lots de `taille`. */
async function classerTout({ cle, modele, reasoning, digests, grille, niche, budget, taille = 12 }) {
  const res = {};
  for (let i = 0; i < digests.length; i += taille) {
    const lot = digests.slice(i, i + taille);
    Object.assign(res, await classerLot({ cle, modele, reasoning, digests: lot, grille, niche, budget }));
  }
  return res;
}

/** Valeur d'un champ (axe ou trait) pour un classement à plat rendu par le modèle. */
function valeur(cl, champ) {
  return cl ? cl[champ] : null;
}

export const CHAMPS = [...AXES, ...TRAITS_ENUM, ...TRAITS_BOOL];

/** Valeur finale d'un champ : l'accord Luna/gemini s'impose ; sinon l'arbitrage Sonnet ; sinon Luna. */
export const valeurFinale = (vl, vg, vs) => (vl === vg ? vl : vs ?? vl);

/**
 * Passe 2 MONO-MODÈLE : gemini-flash seul (déjà retenu deux fois vs Luna/Sonnet) — pas de duel ni
 * d'arbitrage. Cache par contenu (reprise sans repayer), limite de temps optionnelle (arrêt propre en
 * fin de lot). FORMAT : un carrousel est classé « Carrousel » d'après les MÉTADONNÉES, pas le modèle.
 */
async function passe2Mono({ dataDir, cle, grille, niche, digests, budget, limiteMs }) {
  const cache = creerCache(dataDir);
  const version = grille.version ?? "v3";
  const cleCache = (id) => ({ contenu: id, modele: "gemini-flash", mode: "passe2", versionPrompt: version });
  const gflash = {};
  for (const d of digests) { const c = cache.lire(cleCache(d.id)); if (c) gflash[d.id] = c; }
  const restants = digests.filter((d) => !gflash[d.id]);
  const t0 = Date.now();
  let stoppe = false, faits = 0;
  const taille = 12;
  for (let i = 0; i < restants.length; i += taille) {
    if (limiteMs && Date.now() - t0 > limiteMs) { stoppe = true; break; }
    if (!budget.peut(0.001)) { stoppe = true; break; }
    const lot = restants.slice(i, i + taille);
    const res = await classerLot({ cle, modele: MODELES.GEMINI_FLASH.modele, reasoning: true, digests: lot, grille, niche, budget });
    for (const [id, cl] of Object.entries(res)) { gflash[id] = cl; cache.ecrire(cleCache(id), cl, 0); faits++; }
  }
  const final = {};
  for (const d of digests) {
    const cl = gflash[d.id];
    if (!cl) continue;
    // Override format : la source de vérité du carrousel = les métadonnées ; le modèle ne décide pas.
    const format = d.format === "carrousel" ? "Carrousel" : cl.format === "Carrousel" ? "autre" : cl.format;
    const traits = {};
    for (const ch of [...TRAITS_ENUM, ...TRAITS_BOOL]) traits[ch] = cl[ch];
    final[d.id] = { compte: d.compte, hook: cl.hook, sujet: cl.sujet, structure: cl.structure, format, traits };
  }
  mkdirSync(join(dataDir, "sorties"), { recursive: true });
  writeFileSync(join(dataDir, "sorties", "passe2.json"), JSON.stringify({ final, accord: {}, gflash, monoModele: true, nContenus: digests.length, classes: Object.keys(final).length, stoppe }, null, 1));
  return { final, accord: {}, nContenus: digests.length, classes: Object.keys(final).length, stoppe, restants: restants.length - faits };
}

/**
 * Passe 2 complète : Luna + gemini-flash sur tous les contenus, accord par axe, arbitrage Sonnet
 * sur les désaccords, classement final (agréé, sinon arbitrage). Sauve sorties/passe2.json.
 * `monoModele` (défaut false) bascule sur gemini-flash seul (passe2Mono).
 */
export async function executerPasse2({ dataDir, config, cles, budget, monoModele = false, limiteMs = 0 }) {
  const grille = chargerGrille(dataDir);
  const niche = config.niche;
  const digests = digestPasse2(dataDir, config);
  const cle = cles.openrouter;

  if (monoModele) return passe2Mono({ dataDir, cle, grille, niche, digests, budget, limiteMs });

  const luna = await classerTout({ cle, modele: MODELES.LUNA.modele, reasoning: false, digests, grille, niche, budget });
  const gflash = await classerTout({ cle, modele: MODELES.GEMINI_FLASH.modele, reasoning: true, digests, grille, niche, budget });

  // Désaccords : un contenu où Luna et gemini divergent sur AU MOINS un champ.
  const desaccordIds = digests.filter((d) => CHAMPS.some((ch) => valeur(luna[d.id], ch) !== valeur(gflash[d.id], ch))).map((d) => d.id);
  const digestsDes = digests.filter((d) => desaccordIds.includes(d.id));
  const sonnet = digestsDes.length
    ? await classerTout({ cle, modele: config.pilote.grille.modele, reasoning: true, digests: digestsDes, grille, niche, budget, taille: 10 })
    : {};

  // Accord par champ (Luna vs gemini) + accord de chaque candidat avec Sonnet sur les désaccords.
  const accord = {};
  for (const ch of CHAMPS) {
    let memeLG = 0, lunaVsS = 0, gVsS = 0, nDes = 0;
    for (const d of digests) {
      if (valeur(luna[d.id], ch) === valeur(gflash[d.id], ch)) memeLG++;
    }
    for (const id of desaccordIds) {
      const s = valeur(sonnet[id], ch);
      if (s == null) continue;
      if (valeur(luna[id], ch) !== valeur(gflash[id], ch)) {
        nDes++;
        if (valeur(luna[id], ch) === s) lunaVsS++;
        if (valeur(gflash[id], ch) === s) gVsS++;
      }
    }
    accord[ch] = { accordLunaGemini: digests.length ? memeLG / digests.length : 1, desaccords: nDes, lunaVsSonnet: lunaVsS, geminiVsSonnet: gVsS };
  }

  // Classement final : si Luna==gemini → cette valeur ; sinon → arbitrage Sonnet (sinon Luna).
  const final = {};
  for (const d of digests) {
    const cl = { hook: null, sujet: null, structure: null, format: null, traits: {} };
    for (const ch of CHAMPS) {
      const v = valeurFinale(valeur(luna[d.id], ch), valeur(gflash[d.id], ch), valeur(sonnet[d.id], ch));
      if (AXES.includes(ch)) cl[ch] = v;
      else cl.traits[ch] = v;
    }
    final[d.id] = { compte: d.compte, ...cl };
  }

  mkdirSync(join(dataDir, "sorties"), { recursive: true });
  writeFileSync(join(dataDir, "sorties", "passe2.json"), JSON.stringify({ final, accord, luna, gflash, sonnet, desaccords: desaccordIds.length, nContenus: digests.length }, null, 1));
  return { final, accord, nContenus: digests.length, desaccords: desaccordIds.length };
}
