// moteur/lib/rapport-c.mjs
// Arrêt C (fiche §10) : joint la passe 2 (classement) et la performance (lift), calcule les lifts
// par créateur/axe/trait, le croisé hook × sujet, la déclinabilité, la décision 30 vs 50, et écrit
// docs/rapport-pilote.md. Tout est marqué NON CONCLUANT (2-3 créateurs, aucune réplication).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { enrichir } from "./arret-a.mjs";
import { chargerNiveau1, chargerPiloteCompte } from "./pilote.mjs";
import { calculerParCreateur, hookParSujet, declinabilite, liftsCreateurChamp, AXES } from "./calcul.mjs";

/** Joint passe 2 (classement) + lift (enrichir) par créateur. Rend map créateur → contenus. */
export function rassembler(dataDir, config) {
  const passe2 = JSON.parse(readFileSync(join(dataDir, "sorties", "passe2.json"), "utf8"));
  const niveau1 = chargerNiveau1(dataDir);
  const params = { n: config.pilote.medianeGlissanteN, ageMin: config.pilote.flopAgeMinJours };
  const parCreateur = {};
  for (const compte of config.pilote.createurs) {
    let jeu;
    try { jeu = chargerPiloteCompte(dataDir, compte); } catch { continue; }
    const enrichis = enrichir(jeu.contenus, niveau1, params);
    const contenus = [];
    for (const e of enrichis) {
      const cl = passe2.final[e.id];
      if (!cl || !e.dansNiche) continue; // classement des seuls contenus dans la niche
      contenus.push({ id: e.id, createur: compte, lift: e.lift, statut: e.statut, dateMs: e.dateMs, hook: cl.hook, sujet: cl.sujet, structure: cl.structure, format: cl.format, traits: cl.traits });
    }
    parCreateur[compte] = contenus;
  }
  return { parCreateur, accord: passe2.accord, desaccords: passe2.desaccords, nContenus: passe2.nContenus };
}

/** Candidat de la passe 2 le plus souvent d'accord avec Sonnet sur les désaccords (par axe + global). */
export function retenuPasse2(accord) {
  let luna = 0, gemini = 0;
  const parAxe = {};
  for (const [ch, a] of Object.entries(accord)) {
    parAxe[ch] = { luna: a.lunaVsSonnet, gemini: a.geminiVsSonnet, desaccords: a.desaccords, accordLunaGemini: a.accordLunaGemini };
    luna += a.lunaVsSonnet;
    gemini += a.geminiVsSonnet;
  }
  return { retenu: luna >= gemini ? "luna" : "gemini-flash", luna, gemini, parAxe };
}

/** Part de « autre » par axe dans le classement final. */
export function partAutre(parCreateur) {
  const tous = Object.values(parCreateur).flat();
  const res = {};
  for (const axe of AXES) {
    const n = tous.filter((c) => c[axe] === "Autre").length;
    res[axe] = { autre: n, total: tous.length, part: tous.length ? n / tous.length : 0 };
  }
  return res;
}

/**
 * 30 vs 50 (fiche §8) : sur les 30 contenus les plus récents de chaque créateur, recalcule les lifts
 * du hook et compare le classement (tête et queue) au calcul sur tout. Rend, par créateur, si la tête
 * et la queue du hook coïncident. Aucun appel modèle (tout en cache).
 */
export function comparer30vs50(parCreateur) {
  const teteQueue = (contenus) => {
    const l = liftsCreateurChamp(contenus, "hook").filter((x) => x.ratio != null && x.n >= 2);
    return { tete: l[0]?.valeur ?? null, queue: l.at(-1)?.valeur ?? null };
  };
  const res = {};
  for (const [createur, contenus] of Object.entries(parCreateur)) {
    const t50 = teteQueue(contenus);
    const recents = [...contenus].sort((a, b) => b.dateMs - a.dateMs).slice(0, 30);
    const t30 = teteQueue(recents);
    res[createur] = { tete50: t50.tete, queue50: t50.queue, tete30: t30.tete, queue30: t30.queue, memeTete: t50.tete === t30.tete, memeQueue: t50.queue === t30.queue };
  }
  return res;
}
