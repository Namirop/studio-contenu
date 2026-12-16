// moteur/lib/generateur.mjs
// Phase 4 (archive/2026-10/moteur-docs/phase-4-generateur.md) : générateur de scripts par lots de 5. La COMPOSITION du lot
// (quels patterns, quelle sous-niche, quelle catégorie) est déterministe et faite en code AVANT tout
// appel modèle. La RÉDACTION (Sonnet 5.5, un appel par script) ne fait que le texte. Garde-fous en
// code après la réponse : plagiat (8 mots), statistique inventée, promesse hors liste (mots interdits
// + contrôle Luna oui/non), hook conforme à la catégorie de base (Luna), mention d'accès alternée
// (essai / bio), phrase kairn variée d'un script à l'autre, longueur ±15 %. Sorties : kairn/lots/lot-AAAA-MM-JJ.md (lisible,
// traçable) + donnees/banc/kairn/scripts/registre.json (base de la phase 5). Aucun Apify, aucun modèle d'analyse.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerTache } from "./modeles.mjs";
import { creerCache } from "./cache.mjs";
import { usd } from "./budget-projet.mjs";
import { mediane } from "./performance.mjs";
import { dossierLots } from "./chemins.mjs";
import { produitPourLangue } from "./produit.mjs";
import { listerFiches } from "../savoir/index.mjs";

const SOUS_NICHES_DEFAUT = ["revision", "revision", "langues", "langues", "memoire"];
const TAG_SOUS_NICHE = { "révision": "revision", révision: "revision", langues: "langues", mémoire: "memoire", mémoire: "memoire" };
const FORTS = new Set(["replique", "tendance", "signature"]);
const INGREDIENTS_AXES = new Set(["chiffre_hook", "adresse_tu", "promesse", "ouverture", "public", "format"]);
const cleP = (p) => `${p.axe}:${p.valeur}`;
const parClePatterns = (patterns) => Object.fromEntries(patterns.map((p) => [cleP(p), p]));

// ---------------------------------------------------------------------------------------------
// Chargement
// ---------------------------------------------------------------------------------------------

/** Tout ce qu'on peut affirmer sur kairn : le mécanisme (`fait`) + les mentions d'accès (essai, bio). */
const faitsAutorises = (kairn) => [kairn.fait, ...Object.values(kairn.acces ?? {})].join(" ; ");

/** Affirmations autorisées du produit, version française (le générateur écrit des scripts FR pour kairn). */
export const chargerKairn = () => produitPourLangue("kairn", "fr");

/** Ids (sans préfixe) des fiches hors sujet : leurs contenus ne servent d'exemple à personne. */
export const idsHorsSujet = (fiches = listerFiches()) => new Set(fiches.filter((f) => f.donnees.hors_sujet).map((f) => f.donnees.id.replace(/^[a-z]+-/, "")));

/**
 * Patterns et gabarits. Un exemple à la matière douteuse (savoir/marquer.mjs) est retiré : son hook est inventé. Celui
 * d'une fiche hors sujet aussi.
 */
export function chargerBibliotheque(dataDir, horsSujet = idsHorsSujet()) {
  const dir = join(dataDir, "bibliotheque");
  const sain = (e) => !horsSujet.has(String(e.id)) && !lireAnalyse(dataDir, e.id)?.matiere_douteuse;
  return {
    patterns: JSON.parse(readFileSync(join(dir, "patterns.json"), "utf8")).map((p) => ({ ...p, exemples_reussis: (p.exemples_reussis ?? []).filter(sain) })),
    gabarits: JSON.parse(readFileSync(join(dir, "gabarits.json"), "utf8")),
  };
}

export function chargerRegistre(dataDir) {
  const f = join(dataDir, "scripts", "registre.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
}
export function ecrireRegistre(dataDir, registre) {
  mkdirSync(join(dataDir, "scripts"), { recursive: true });
  writeFileSync(join(dataDir, "scripts", "registre.json"), JSON.stringify(registre, null, 1));
}

// ---------------------------------------------------------------------------------------------
// Composition (code, déterministe, avant tout appel modèle)
// ---------------------------------------------------------------------------------------------

const MOTS_SOUS_NICHE = {
  memoire: /m[ée]moris|m[ée]moire|retenir|par c(?:oe|œ)ur|oubli|rappel actif|r[ée]p[ée]tition esp/i,
  langues: /anglais|langue|vocabulaire|traduction|prononciation|conjugaison|verbe|expression|russe|espagnol/i,
  revision: /r[ée]vis|examen|\bbac\b|cours|fiche|concentration|organis|planning|m[ée]thode|rentr[ée]e/i,
};
/**
 * Sous-niche d'une déclinaison + sujet. Le modèle n'a pas toujours mis le tag « (révision) » : on
 * l'utilise s'il est là, sinon on infère par mots-clés (priorité mémoire > langues > révision, défaut
 * révision). Sujet = texte sans le tag éventuel.
 */
export function inferSousNiche(texte) {
  const t = String(texte);
  const m = t.match(/\(([^)]+)\)\s*$/);
  if (m) { const tag = TAG_SOUS_NICHE[m[1].trim().toLowerCase()]; if (tag) return { sousNiche: tag, sujet: t.slice(0, m.index).trim() }; }
  for (const sn of ["memoire", "langues", "revision"]) if (MOTS_SOUS_NICHE[sn].test(t)) return { sousNiche: sn, sujet: t.trim() };
  return { sousNiche: "revision", sujet: t.trim() };
}

/** Un pattern est-il utilisable comme base/ingrédient (face caméra, pas sous la moyenne du créateur, pas usé sauf signature) ? */
export function utilisable(p) {
  if (p.pertinence_kairn?.tournable !== "oui") return false;
  if (p.niveau === "sous_moyenne") return false;
  if (["declinant", "saturé"].includes(p.fraicheur?.etiquette) && p.niveau !== "signature") return false;
  return true;
}

const EXCLUS_BASE = new Set(["Recommandation ou offre"]); // ne pas recommander d'œuvres (§4c)
const BASES_VECU = new Set(["Récit personnel", "Témoignage ou expérience personnelle"]); // vécu : seulement avec comptes/kairn/banc/vecu.md
const INGREDIENTS_OBLIGATOIRES = ["format:Face caméra gros plan", "promesse:facilite"]; // dans TOUS les scripts (§1)
// Ingrédients tendance pour « remonter » une base non_concluant à bonne audience (§2 bis). On évite
// « promesse:eviter_erreur » qui entre en conflit avec la promesse:facilite obligatoire.
const INGREDIENTS_TENDANCE = ["chiffre_hook:true", "ouverture:question", "public:tres_etroit", "promesse:eviter_erreur"];
const COMS_NICHE_MIN_BASE = 0.45; // une base non_concluant n'est admise qu'au-dessus de ce taux
const CIBLE_CATEGORIE = { tendance: 3, signature: 2 }; // composition par défaut

/** Niveau « de quota » : signature à part, tout le reste (replique/tendance/non_concluant admis) = tendance. */
const niveauQuota = (base) => (base.niveau === "signature" ? "signature" : "tendance");
/** Catégorie AFFICHÉE d'un script : une base non_concluant devient « tendance (par ingrédients) ». */
const categorieAffichee = (base) => (base.niveau === "non_concluant" ? "tendance (par ingrédients)" : base.niveau);
const rangNiveau = { replique: 4, tendance: 3, signature: 2, non_concluant: 1, sous_moyenne: -1 };

/**
 * Compose un lot de `taille` scripts. CATÉGORIE affichée = niveau de la BASE (hook/structure), sauf
 * une base `non_concluant` à forte audience (coms niche ≥ 45 %, hors sous_moyenne) qui est admise et
 * devient « tendance (par ingrédients) » : elle reçoit alors ≥ 2 ingrédients tendance. Face caméra +
 * promesse:facilite sont OBLIGATOIRES partout. Exclut : sous_moyenne, déclinant/saturé (sauf signature),
 * divertissement (coms niche < 15 %), « Recommandation ou offre », le vécu sans config/vecu.md, les
 * bases de `basesExclues`, et les SUJETS déjà au registre (la réutilisation d'un pattern sur un sujet
 * neuf est autorisée). Une formule de hook par lot. Cible `cibleCategorie` ; rend la compo RÉELLE.
 */
export function composerLot({ patterns, registre = [], sousNiches = SOUS_NICHES_DEFAUT, forcePattern = null, taille = 5, avecVecu = false, cibleCategorie = CIBLE_CATEGORIE, basesExclues = new Set() }) {
  const cle = (p) => `${p.axe}:${p.valeur}`;
  const exclSet = basesExclues instanceof Set ? basesExclues : new Set(basesExclues);
  const pp = parClePatterns(patterns);
  const sujetsPris = new Set(registre.map((r) => (r.sujet ?? "").toLowerCase().trim()).filter(Boolean));
  const notes = [];
  const exclue = (p) => EXCLUS_BASE.has(p.valeur) || (BASES_VECU.has(p.valeur) && !avecVecu) || exclSet.has(cle(p));
  const eligibleBase = (p) => FORTS.has(p.niveau) || (p.niveau === "non_concluant" && (p.qualite?.coms_niche ?? 0) >= COMS_NICHE_MIN_BASE);
  const bases = patterns.filter((p) => ["hook", "structure"].includes(p.axe) && eligibleBase(p) && utilisable(p) && p.pertinence_kairn.public !== "divertissement" && !exclue(p));

  const obligatoires = INGREDIENTS_OBLIGATOIRES.map((k) => pp[k]).filter(Boolean);
  const manquants = INGREDIENTS_OBLIGATOIRES.filter((k) => !pp[k]);
  if (manquants.length) notes.push(`ingrédient obligatoire absent de la bibliothèque : ${manquants.join(", ")}.`);
  const ingTendanceDispo = INGREDIENTS_TENDANCE.map((k) => pp[k]).filter((p) => p && !INGREDIENTS_OBLIGATOIRES.includes(cle(p)));

  // Par base : un sujet (déclinaison) disponible par sous-niche, hors sujets déjà pris.
  const infos = bases.map((base) => {
    const parSn = {};
    for (const decl of base.redaction?.declinaisons_kairn ?? []) {
      const { sousNiche, sujet } = inferSousNiche(decl);
      if (!sujet || sujetsPris.has(sujet.toLowerCase().trim())) continue;
      if (!parSn[sousNiche]) parSn[sousNiche] = sujet;
    }
    return { base, parSn, quota: niveauQuota(base) };
  }).filter((bi) => Object.keys(bi.parSn).length);
  const force = (bi) => cle(bi.base) === forcePattern || bi.base.valeur === forcePattern;
  infos.sort((a, b) => (Number(force(b)) - Number(force(a))) || (rangNiveau[b.base.niveau] - rangNiveau[a.base.niveau]) || ((b.base.lift_median ?? 0) - (a.base.lift_median ?? 0)) || cle(a.base).localeCompare(cle(b.base)));

  const quotaSn = {}; for (const sn of sousNiches) quotaSn[sn] = (quotaSn[sn] ?? 0) + 1;
  const quotaCat = { ...cibleCategorie };
  const utilisees = new Set();
  const choisis = [];
  const prendre = (bi, sn) => { choisis.push({ base: bi.base, sousNiche: sn, sujet: bi.parSn[sn] }); utilisees.add(cle(bi.base)); quotaSn[sn] -= 1; if (quotaCat[bi.quota] != null) quotaCat[bi.quota] -= 1; };
  const libre = (bi) => !utilisees.has(cle(bi.base));
  // 1) honorer la cible de catégorie en visant les sous-niches encore dues.
  for (const catVoulue of Object.keys(quotaCat)) {
    while (quotaCat[catVoulue] > 0 && choisis.length < taille) {
      const sn = Object.keys(quotaSn).find((s) => quotaSn[s] > 0 && infos.some((b) => libre(b) && b.quota === catVoulue && b.parSn[s]));
      const bi = infos.find((b) => libre(b) && b.quota === catVoulue && (sn ? b.parSn[sn] : Object.keys(b.parSn).length));
      if (!bi) break;
      prendre(bi, sn ?? Object.keys(bi.parSn)[0]);
    }
  }
  // 2) repli : compléter jusqu'à `taille` avec n'importe quelle base restante (sous-niche due d'abord).
  while (choisis.length < taille) {
    const sn = Object.keys(quotaSn).find((s) => quotaSn[s] > 0 && infos.some((b) => libre(b) && b.parSn[s]));
    const bi = infos.find((b) => libre(b) && (sn ? b.parSn[sn] : Object.keys(b.parSn).length));
    if (!bi) break;
    prendre(bi, sn ?? Object.keys(bi.parSn)[0]);
  }

  // Ingrédients : obligatoires partout ; +2 ingrédients tendance pour une base non_concluant.
  const scripts = choisis.map((c) => {
    let ing = obligatoires;
    if (c.base.niveau === "non_concluant") {
      const tend = ingTendanceDispo.slice(0, 2);
      if (tend.length < 2) notes.push(`base non_concluant « ${c.base.valeur} » : moins de 2 ingrédients tendance disponibles.`);
      ing = [...obligatoires, ...tend];
    }
    return { base: c.base, sousNiche: c.sousNiche, sujet: c.sujet, categorie: categorieAffichee(c.base), ingredients: ing, patterns: [cle(c.base), ...ing.map(cle)] };
  });

  const parCategorie = scripts.reduce((a, s) => ((a[s.categorie] = (a[s.categorie] ?? 0) + 1), a), {});
  if (scripts.length < taille) notes.push(`seulement ${scripts.length}/${taille} scripts composables (bases éligibles ou sujets épuisés).`);
  const parQuota = choisis.reduce((a, c) => ((a[niveauQuota(c.base)] = (a[niveauQuota(c.base)] ?? 0) + 1), a), {});
  for (const q of Object.keys(cibleCategorie)) if ((parQuota[q] ?? 0) !== cibleCategorie[q]) notes.push(`catégorie « ${q} » : ${parQuota[q] ?? 0} au lieu de ${cibleCategorie[q]} visé.`);
  const nParSn = {}; for (const s of scripts) nParSn[s.sousNiche] = (nParSn[s.sousNiche] ?? 0) + 1;
  return { scripts, notes, repartition: { parSousNiche: nParSn, parCategorie } };
}

// ---------------------------------------------------------------------------------------------
// Durée / longueur cible (débit des réussites du pattern)
// ---------------------------------------------------------------------------------------------

const lireAnalyse = (dataDir, id) => { const f = join(dataDir, "analyse", `${id}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };

/**
 * Durée visée (médiane des réussites du pattern, bornée 30-60 s) et nombre de mots cible = durée ×
 * `motsParSeconde` (CONSTANTE de config, 2,6 par défaut, à recalibrer plus tard sur les posts de
 * Romain). Plafond ~155 mots (60 s). Le garde-fou ±15 % s'applique à cette cible.
 */
export function dureeEtMots(dataDir, base, motsParSeconde = 2.6) {
  const ids = (base.exemples_reussis ?? []).map((e) => e.id);
  const an = ids.map((id) => lireAnalyse(dataDir, id)).filter(Boolean);
  const duree = Math.max(30, Math.min(60, mediane(an.map((a) => a.duree_s).filter((x) => x > 0)) ?? 45));
  return { dureeS: Math.round(duree), motsCible: Math.round(duree * motsParSeconde), motsParSeconde };
}

// ---------------------------------------------------------------------------------------------
// Garde-fous (code, après la réponse)
// ---------------------------------------------------------------------------------------------

const normaliser = (t) => String(t).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9àâäéèêëîïôöùûüç\s]/gi, " ").replace(/\s+/g, " ").trim();
export const compterMots = (t) => normaliser(t).split(" ").filter(Boolean).length;
const ngrammes = (t, n = 8) => { const m = normaliser(t).split(" ").filter(Boolean); const o = []; for (let i = 0; i + n <= m.length; i++) o.push(m.slice(i, i + n).join(" ")); return o; };

/** Index des 8-grammes de toutes les transcriptions de la veille (anti-plagiat). Construit une fois. */
export function construireIndexPlagiat(dataDir) {
  const dir = join(dataDir, "analyse");
  const set = new Set();
  if (!existsSync(dir)) return set;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const t = JSON.parse(readFileSync(join(dir, f), "utf8"))?.texte_complet;
    if (t) for (const g of ngrammes(t, 8)) set.add(g);
  }
  return set;
}

/**
 * Texte réellement lu. Le modèle met d'ordinaire le hook et la fin DANS `script` (« texte complet ») :
 * on ne les ajoute que s'ils n'y sont pas, sinon ~30 mots comptés deux fois (lot 2 : +20 % affiché pour
 * +0 à +7 % réel).
 */
export function texteParle(s) {
  const script = s.script ?? "";
  const dedans = (x) => x && normaliser(script).includes(normaliser(x));
  return [dedans(s.hook) ? null : s.hook, script, dedans(s.fin) ? null : s.fin].filter(Boolean).join("\n");
}

/**
 * La « phrase kairn » du texte lu : dans chaque paragraphe qui nomme kairn, de la première phrase qui
 * le nomme jusqu'à la fin du paragraphe (« Il te les repose… », « Lien dans la bio. » en font partie ;
 * ce qui précède, sur le sujet, n'en fait pas partie). Sert aux mots interdits et à la variété.
 */
export const phraseKairn = (s) => texteParle(s).split(/\n+/).map((p) => {
  const phrases = p.split(/(?<=[.?!…])\s+/);
  const i = phrases.findIndex((x) => /kairn/i.test(x));
  return i < 0 ? "" : phrases.slice(i).join(" ");
}).filter(Boolean).join(" ").trim();

const NGRAMME_VARIETE = 10; // mots communs à partir desquels deux phrases kairn sont « la même »

/** Mention d'accès du script n° `numero` dans son lot : l'essai sans compte un script sur deux, sinon la bio. */
export const accesPour = (numero) => (numero % 2 === 1 ? "essai" : "bio");

/**
 * Garde-fous §5 hors Luna (purs). Rend { ok, raison, mots }. `acces` (« essai » | « bio ») et
 * `phrasesKairnAvant` (phrases kairn des autres scripts du lot) sont facultatifs.
 */
export function verifierScript(sortie, { indexPlagiat, kairn, motsCible, acces = null, phrasesKairnAvant = [] }) {
  const parle = texteParle(sortie);
  const tout = [parle, sortie.texte_ecran].filter(Boolean).join(" ");
  const n = compterMots(parle);
  // plagiat : 8 mots consécutifs communs avec une transcription de la veille
  for (const g of ngrammes(parle, 8)) if (indexPlagiat.has(g)) return { ok: false, raison: `plagiat (8 mots) : « ${g} »`, mots: n };
  // statistique inventée : % ou nombre à 2+ chiffres (les comptes et intervalles sont à 1 chiffre)
  if (/%/.test(tout) || /\d{2,}/.test(tout)) return { ok: false, raison: "statistique/chiffre à 2 chiffres (interdit)", mots: n };
  // promesse hors liste : mots interdits (sous-chaînes), cherchés SEULEMENT dans la phrase kairn (un
  // script langues dit légitimement « comment on dit ça en anglais »)
  const bas = phraseKairn(sortie).toLowerCase();
  const interdit = (kairn.mots_interdits ?? []).find((m) => bas.includes(m.toLowerCase()));
  if (interdit) return { ok: false, raison: `promesse hors liste : « ${interdit} »`, mots: n };
  // mention d'accès : l'essai sans compte un script sur deux, sinon « lien dans la bio »
  if (acces === "essai" && !/kairn\.me/i.test(parle)) return { ok: false, raison: "mention « essai sans compte sur kairn.me » attendue", mots: n };
  if (acces === "bio" && (/kairn\.me|sans compte/i.test(tout) || !/\bbio\b/i.test(parle))) return { ok: false, raison: "« lien dans la bio » attendu, sans l'essai sans compte (réservé à un script sur deux)", mots: n };
  // phrase kairn : formulation différente des autres scripts du lot. Les mentions d'accès (formules
  // fixes) sont retirées avant comparaison ; seuil de 10 mots communs, calibré sur les corrections de
  // Romain au lot 2 (« …dessus et te les repose au bon moment » commun à deux phrases jugées variées).
  const sansAcces = (t) => Object.values(kairn.acces ?? {}).reduce((x, m) => x.replace(new RegExp(m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " "), t);
  const avant = new Set(phrasesKairnAvant.flatMap((p) => ngrammes(sansAcces(p), NGRAMME_VARIETE)));
  const reprise = ngrammes(sansAcces(phraseKairn(sortie)), NGRAMME_VARIETE).find((g) => avant.has(g));
  if (reprise) return { ok: false, raison: `phrase kairn reprise d'un autre script du lot : « ${reprise} »`, mots: n };
  // longueur ±15 %
  if (n < motsCible * 0.85 || n > motsCible * 1.15) return { ok: false, raison: `longueur ${n} mots hors ±15 % de ${motsCible}`, mots: n };
  return { ok: true, mots: n };
}

const schemaLuna = z.object({ hors_liste: z.boolean(), base_conforme: z.boolean(), sous_niche: z.enum(["revision", "langues", "memoire", "autre"]), detail: z.string() });

/** Consigne Luna sur la base : le HOOK rédigé relève-t-il de la catégorie de hook (ou le script suit-il la structure) ? */
export function consigneBase(base) {
  if (!base) return "base_conforme = true";
  const fiche = [base.redaction?.description, base.redaction?.formule_hook?.forme && `formule : ${base.redaction.formule_hook.forme}`].filter(Boolean).join(" ; ");
  return base.axe === "hook"
    ? `base_conforme = true si le HOOK (première phrase) relève bien de la catégorie de hook « ${base.valeur} »${fiche ? ` (${fiche})` : ""}, false s'il relève d'une autre catégorie`
    : `base_conforme = true si le script suit bien la structure « ${base.valeur} »${fiche ? ` (${fiche})` : ""}, false sinon`;
}
/**
 * Contrôle Luna (un appel) : (1) le script attribue-t-il à Kairn une promesse HORS de la liste
 * autorisée ? (2) le hook rédigé relève-t-il de la catégorie de la BASE (ou le script de sa
 * structure) ? (3) à quelle sous-niche le SUJET appartient-il vraiment (§3) ? Rend { horsListe,
 * baseConforme, sousNiche, detail, coutUsd }.
 */
export async function controleProduitLuna({ sortie, sousNicheVisee, base = null, kairn, cle, appeler }) {
  const prompt = `Voici un script vidéo court pour apprendre.\n` +
    `La SEULE chose qu'on a le droit d'affirmer sur l'app « Kairn » : « ${faitsAutorises(kairn)} ». Kairn n'est PAS : ${kairn.nest_pas.join(" ; ")}. Interdits : ${kairn.interdits.join(" ; ")}.\n\n` +
    `Script :\n${texteParle(sortie)}\n\n` +
    `Réponds en JSON : hors_liste = true si le script attribue à Kairn une promesse/caractéristique hors de la liste ; ` +
    `${consigneBase(base)} ; ` +
    `sous_niche = la sous-niche RÉELLE du sujet parmi revision (méthodes d'étude, examens), langues (apprendre une langue), memoire (mémorisation, répétition espacée), autre ; detail = une courte justification. (Sous-niche visée annoncée : ${sousNicheVisee}.)`;
  const r = await appeler("scripts-controle", { schema: schemaLuna, schemaNom: "controle_kairn", maxSortie: 400, temperature: 0, messages: [{ role: "user", content: prompt }] });
  return { horsListe: r.valeur.hors_liste === true, baseConforme: r.valeur.base_conforme !== false, sousNiche: r.valeur.sous_niche, detail: r.valeur.detail, coutUsd: r.coutUsd ?? 0 };
}

// ---------------------------------------------------------------------------------------------
// Rédaction (Sonnet 5.5, un appel par script)
// ---------------------------------------------------------------------------------------------

export const schemaScript = z.object({
  hook: z.string(),
  texte_ecran: z.string(),
  script: z.string(),
  fin: z.string(),
  indication_tournage: z.string(),
});

export function promptScript({ combinaison, kairn, dureeS, motsCible, acces = null, phrasesKairnAvant = [] }) {
  const mention = acces ? kairn.acces?.[acces] : null;
  const fiches = [combinaison.base, ...combinaison.ingredients].map((p) => ({
    axe: p.axe, valeur: p.valeur, niveau: p.niveau,
    description: p.redaction?.description, formule: p.redaction?.formule_hook, gabarit: p.redaction?.gabarit,
    reussi_vs_rate: p.redaction?.ce_qui_separe_reussi_rate,
  }));
  const hooks = (combinaison.base.exemples_reussis ?? []).slice(0, 3).map((e) => e.hook_verbatim).filter(Boolean);
  return [
    `Tu écris UN script de vidéo courte TikTok (face caméra) pour « Kairn », à lire tel quel.`,
    `Sous-niche : ${combinaison.sousNiche}. Sujet imposé : « ${combinaison.sujet} ». Durée visée : ${dureeS} s (~${motsCible} mots dans le texte parlé).`,
    ``,
    `Patterns à combiner (description, formule, gabarit, « réussi vs raté ») — inspire-toi en, ne recopie pas :`,
    JSON.stringify(fiches),
    `Hooks verbatim d'exemples (ton, pas à copier) : ${JSON.stringify(hooks)}`,
    ``,
    `Kairn — SEULES affirmations autorisées : « ${faitsAutorises(kairn)} ». Kairn n'est PAS : ${kairn.nest_pas.join(" ; ")}. Interdits : ${kairn.interdits.join(" ; ")}.`,
    `Voix : tutoiement, phrases simples, pas d'emoji, pas de point d'exclamation dans le texte à l'écran.`,
    ``,
    `Règles d'écriture :`,
    `- la valeur arrive avant 10 s, aucun préambule sur la douleur de l'étudiant ;`,
    `- tous les éléments annoncés sont donnés, chacun avec un exemple concret ;`,
    `- kairn apparaît comme l'OUTIL de la méthode, brièvement, dans le corps ou juste avant la fin, jamais comme une vente ;`,
    `- la phrase sur kairn décrit EXACTEMENT ce mécanisme (rien de plus, rien de moins), mais avec TES mots, adaptés au sujet : ne recopie pas la formulation de la liste${phrasesKairnAvant.length ? `, et formule-la autrement que dans les autres scripts du lot : ${JSON.stringify(phrasesKairnAvant)}` : ""} ;`,
    ...(mention ? [`- la phrase sur kairn se termine par la mention « ${mention} »${acces === "bio" ? " (ne parle PAS de kairn.me ni d'essai sans compte dans ce script)" : ""} ;`] : []),
    `- la fin est une action liée au contenu (question à laquelle répondre en commentaire, mini-quiz, « enregistre et reviens-y dans trois jours »), jamais « abonne-toi » ni un entonnoir ;`,
    `- tournable avec RIEN d'autre que : le visage face caméra, du texte à l'écran, et une capture d'écran de Kairn. N'exige aucun extrait de série, de film, ni aucune image externe ;`,
    `- une SEULE langue étrangère dans le script (ne mélange pas, par exemple, anglais et espagnol) ;`,
    `- AUCUNE statistique ni pourcentage ; les seuls nombres admis sont le nombre d'éléments annoncés et les intervalles de révision (demain, dans trois jours, une semaine). Écris les nombres en toutes lettres.`,
    ``,
    `Rends un JSON STRICT : hook (0-3 s), texte_ecran (titre affiché au début), script (texte complet à lire, paragraphes courts), fin (dernière phrase, séparée), indication_tournage (une ligne, ou vide).`,
  ].join("\n");
}

/** Rédige un script (jusqu'à 2 essais), garde-fous + Luna, rend { valeur:{...script, statut, mots}, coutUsd }. */
async function produireScript({ combinaison, kairn, dureeS, motsCible, motsPrompt = motsCible, acces = null, phrasesKairnAvant = [], indexPlagiat, cle, appeler }) {
  let cout = 0, derniere = null, raison = "", mots;
  for (let essai = 0; essai < 2; essai++) {
    const rappel = essai === 0 ? "" : `\nESSAI PRÉCÉDENT REJETÉ (${raison}). Corrige ce point en gardant les autres règles : pas de chiffre à deux chiffres ni de %, ~${motsPrompt} mots lus, hook de la catégorie « ${combinaison.base.valeur} », rien sur Kairn hors de la liste autorisée.`;
    const r = await appeler("scripts-redaction", { schema: schemaScript, schemaNom: "script_kairn", maxSortie: 6000, essaisMax: 2, temperature: 0.3, messages: [{ role: "user", content: promptScript({ combinaison, kairn, dureeS, motsCible: motsPrompt, acces, phrasesKairnAvant }) + rappel }] });
    cout += r.coutUsd ?? 0;
    derniere = r.valeur;
    const v = verifierScript(r.valeur, { indexPlagiat, kairn, motsCible, acces, phrasesKairnAvant });
    mots = v.mots;
    if (!v.ok) { raison = v.raison; continue; }
    const luna = await controleProduitLuna({ sortie: r.valeur, sousNicheVisee: combinaison.sousNiche, base: combinaison.base, kairn, cle, appeler });
    cout += luna.coutUsd;
    if (luna.horsListe) { raison = `promesse hors liste (Luna) : ${luna.detail}`; continue; }
    if (!luna.baseConforme) { raison = `${combinaison.base.axe === "hook" ? "hook" : "structure"} hors catégorie « ${combinaison.base.valeur} » (Luna) : ${luna.detail}`; continue; }
    return { valeur: { ...r.valeur, statut: "ok", mots: v.mots, acces, sousNicheReelle: luna.sousNiche }, coutUsd: cout };
  }
  return { valeur: { ...derniere, statut: "a_verifier", raison, mots, acces }, coutUsd: cout };
}

/** Numéro du script dans son lot (suffixe de l'id S-AAAAMMJJ-n). */
const numeroDansLot = (id) => Number(String(id).match(/-(\d+)$/)?.[1] ?? 1);
/** Phrases kairn des AUTRES scripts du lot (registre), pour en varier la formulation. */
const phrasesKairnDuLot = (registre, lot, saufId) => registre.filter((r) => r.lot === lot && r.id !== saufId && r.redaction?.script).map((r) => phraseKairn(r.redaction)).filter(Boolean);

// ---------------------------------------------------------------------------------------------
// Sorties : lot markdown + registre
// ---------------------------------------------------------------------------------------------

const x1 = (r) => (r == null ? "—" : "×" + r.toFixed(1));
const urlPost = (c, id) => `https://www.tiktok.com/@${c}/video/${id}`;

function blocTracabilite(combinaison) {
  const L = ["", "> **Traçabilité**  "];
  for (const p of [combinaison.base, ...combinaison.ingredients]) {
    const ex = (p.exemples_reussis ?? []).slice(0, 2).map((e) => `[${e.createur}](${e.url})`).join(" · ");
    const comptes = (p.comptes ?? []).slice(0, 3).map((c) => `${c.createur} (${c.sous_niche ?? "—"})`).join(", ");
    L.push(`> ${p.axe} « ${p.valeur} » — ${p.niveau}, lift ${x1(p.lift_median)}, ↑${p.haut_bas?.total_haut}/↓${p.haut_bas?.total_bas}, ${p.fraicheur?.etiquette} ; vu chez ${comptes}${ex ? ` ; ex. ${ex}` : ""}  `);
  }
  return L.join("\n");
}

export function rendreLotMd(lot, dateStr) {
  const L = [`# Scripts — lot du ${dateStr}`, ""];
  L.push(`${lot.scripts.length} scripts, face caméra. Composition : ${JSON.stringify(lot.repartition.parCategorie)} ; sous-niches : ${JSON.stringify(lot.repartition.parSousNiche)}.`);
  if (lot.notes?.length) L.push("", ...lot.notes.map((n) => `> ⚠️ ${n}`));
  L.push("");
  for (const s of lot.scripts) {
    const r = s.redaction;
    L.push(`## ${s.id} — ${s.sousNiche} — « ${s.sujet} »`, "");
    if (r.statut === "a_verifier") L.push(`> ⚠️ **À VÉRIFIER** (${r.raison})`, "");
    L.push(`**Hook (0-3 s).** ${r.hook}`, "");
    L.push(`**Texte à l'écran.** ${r.texte_ecran}`, "");
    L.push(r.script, "");
    L.push(`**Fin.** ${r.fin}`, "");
    if (r.indication_tournage) L.push(`*Tournage : ${r.indication_tournage}*`, "");
    L.push(`*(${r.mots ?? "?"} mots, cible ${s.dureeS} s)*`);
    L.push(blocTracabilite(s), "");
  }
  return L.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------------------------

const dateDuJour = () => new Date().toISOString().slice(0, 10);

/** Importe ../kairn/lots/lot-1.md dans le registre (statut a_tourner). Idempotent (saute les ids déjà là). */
export function importerLot1(dataDir, racineVeille) {
  const chemin = join(dossierLots(), "lot-1.md");
  if (!existsSync(chemin)) return { importes: [], raison: "kairn/lots/lot-1.md absent" };
  const md = readFileSync(chemin, "utf8");
  const entrees = [];
  for (const b of md.split(/^## Script\s+/m).slice(1)) {
    const ligne1 = b.split("\n")[0];
    const num = (ligne1.match(/^(\d+)/) ?? [])[1];
    if (!num) continue;
    const titre = ligne1.replace(/^\d+\s*[—-]\s*/, "").trim();
    const ecran = (b.match(/Texte à l'écran[^\n]*?:\s*\*{0,2}\s*(.+)/) ?? [])[1]?.replace(/\*+$/, "").trim() ?? null;
    const aDire = (b.split(/\*\*À dire\*\*\s*:?/)[1] ?? "");
    const texte = aDire.split("\n").filter((l) => l.trim().startsWith(">")).map((l) => l.replace(/^>\s?/, "").trim()).filter(Boolean).join("\n\n");
    entrees.push({ id: `L1-S${num}`, lot: "lot-1", sujet: titre, texte_ecran: ecran, patterns: [], statut: "a_tourner", redaction: texte ? { statut: "importe", script: texte, texte_ecran: ecran } : null, url: null, publieLe: null, j2: {}, j7: {} });
  }
  const registre = chargerRegistre(dataDir);
  const existants = new Set(registre.map((r) => r.id));
  const importes = entrees.filter((e) => !existants.has(e.id));
  ecrireRegistre(dataDir, [...registre, ...importes]);
  return { importes };
}

/** Réécrit le markdown d'un lot depuis le registre, sans aucun appel modèle (après édition/suppression). */
export function reRendreLot(dataDir, racineVeille, date) {
  const { patterns } = chargerBibliotheque(dataDir);
  const pp = parClePatterns(patterns);
  const duLot = chargerRegistre(dataDir).filter((r) => r.lot === date).map((r) => scriptDepuisEntree(r, pp));
  const dir = dossierLots();
  mkdirSync(dir, { recursive: true });
  const chemin = join(dir, `lot-${date}.md`);
  writeFileSync(chemin, rendreLotMd({ scripts: duLot, notes: [], repartition: { parSousNiche: {}, parCategorie: {} } }, date));
  return chemin;
}

/** Marque un script du registre (statut + url). Rend le registre mis à jour ou lève si introuvable. */
export function marquerScript(dataDir, id, statut, url) {
  const registre = chargerRegistre(dataDir);
  const r = registre.find((x) => x.id === id);
  if (!r) throw new Error(`script ${id} introuvable dans le registre`);
  r.statut = statut;
  if (url) { r.url = url; r.publieLe = new Date().toISOString(); }
  ecrireRegistre(dataDir, registre);
  return r;
}

/**
 * Génère un lot (ou régénère un script). Dry-run : compose seulement, estime le coût, n'écrit rien.
 * `regenerer` = id d'un script existant à remplacer (garde les autres).
 */
export async function executerGenerateur({ dataDir, racineVeille, projetDir, config, cles, budget, dryRun, sousNiche, forcePattern, taille = 5, cibleCategorie, basesExclues, sousNichesVoulues, ajustements = {} }) {
  const { patterns } = chargerBibliotheque(dataDir);
  const kairn = chargerKairn();
  const registre = chargerRegistre(dataDir);

  const avecVecu = existsSync(join(projetDir, "vecu.md"));
  const sousNiches = sousNichesVoulues ?? (sousNiche ? Array(taille).fill(sousNiche) : SOUS_NICHES_DEFAUT);
  const motsParSeconde = config.pilote?.generateur?.motsParSeconde ?? 2.6;
  // Facteur sur la longueur DEMANDÉE au modèle (le garde-fou reste sur la vraie cible). 1 par défaut.
  const facteurMotsPrompt = config.pilote?.generateur?.facteurMotsPrompt ?? 1;
  const dejaToures = new Set(registre.filter((r) => r.statut !== "a_tourner").flatMap((r) => r.patterns ?? []));
  const lot = composerLot({ patterns, registre, sousNiches, forcePattern, avecVecu, taille, cibleCategorie, basesExclues });
  // Ajustements ciblés (sous-niche/sujet imposés par base) : compo précise demandée par Romain.
  for (const s of lot.scripts) {
    const a = ajustements[`${s.base.axe}:${s.base.valeur}`];
    if (a) { if (a.sousNiche) s.sousNiche = a.sousNiche; if (a.sujet) s.sujet = a.sujet; }
  }
  // pour chaque script, durée/mots cible (débit = constante de config, recalibrée plus tard)
  for (const s of lot.scripts) Object.assign(s, dureeEtMots(dataDir, s.base, motsParSeconde));
  // « un seul pattern nouveau vs déjà tournés » : note indicative (registre vide au 1er lot)
  for (const s of lot.scripts) s.nouveaux = s.patterns.filter((p) => !dejaToures.has(p)).length;

  const estParScript = config.pilote?.generateur?.estimationUsdParScript ?? 0.09;
  if (dryRun) {
    return { lot, estimationUsd: lot.scripts.length * estParScript, estParScript, registreVide: registre.length === 0 };
  }
  if (!cles.openrouter) throw new Error("MOTEUR_OPENROUTER_API_KEY absente");
  const indexPlagiat = construireIndexPlagiat(dataDir);
  const cache = creerCache(dataDir);
  const appeler = appelerTache;
  const date = dateDuJour();
  const n0 = registre.filter((r) => r.lot === date).length;

  for (const [i, s] of lot.scripts.entries()) {
    s.id = `S-${date.replace(/-/g, "")}-${n0 + i + 1}`;
    if (!budget.peut(estParScript)) { s.redaction = { statut: "a_verifier", raison: "budget du lot épuisé" }; continue; }
    const avant = budget.lignes.modeles;
    const phrasesKairnAvant = [...phrasesKairnDuLot(registre, date), ...lot.scripts.slice(0, i).map((x) => x.redaction?.script && phraseKairn(x.redaction)).filter(Boolean)];
    const res = await produireScript({ combinaison: s, kairn, dureeS: s.dureeS, motsCible: s.motsCible, motsPrompt: Math.round(s.motsCible * facteurMotsPrompt), acces: accesPour(n0 + i + 1), phrasesKairnAvant, indexPlagiat, cle: cles.openrouter, appeler });
    budget.ajouter("modeles", res.coutUsd ?? 0);
    s.redaction = res.valeur;
    // Sous-niche vérifiée par Luna (§3) : on relabellise si le sujet appartient en réalité à une autre.
    const reelle = res.valeur.sousNicheReelle;
    if (reelle && ["revision", "langues", "memoire"].includes(reelle) && reelle !== s.sousNiche) {
      lot.notes.push(`${s.id} : sous-niche corrigée ${s.sousNiche} → ${reelle} (contrôle Luna).`);
      s.sousNiche = reelle;
    } else if (reelle === "autre") {
      lot.notes.push(`${s.id} : Luna juge le sujet hors des trois sous-niches (à vérifier).`);
    }
    console.log(`[scripts] ${s.id} (${s.sousNiche}, ${s.categorie}) → ${s.redaction.statut} ${usd(budget.lignes.modeles - avant)}`);
  }

  // Registre (texte + clés de patterns inclus, pour régénérer un script sans l'autre) + lot markdown
  for (const s of lot.scripts) {
    registre.push({
      id: s.id, lot: date, sousNiche: s.sousNiche, sujet: s.sujet, categorie: s.categorie,
      base: cleP(s.base), ingredients: s.ingredients.map(cleP), patterns: s.patterns,
      dureeVisee_s: s.dureeS, motsCible: s.motsCible, statut: "a_tourner",
      redaction: s.redaction, url: null, publieLe: null, j2: {}, j7: {},
    });
  }
  ecrireRegistre(dataDir, registre);
  // Rendu du lot COMPLET (scripts gardés + nouveaux) depuis le registre, avec les notes de composition.
  const pp = parClePatterns(patterns);
  const tousDuLot = registre.filter((r) => r.lot === date).map((r) => scriptDepuisEntree(r, pp));
  const parCategorie = tousDuLot.reduce((a, s) => ((a[s.categorie] = (a[s.categorie] ?? 0) + 1), a), {});
  const parSousNiche = tousDuLot.reduce((a, s) => ((a[s.sousNiche] = (a[s.sousNiche] ?? 0) + 1), a), {});
  const racineScripts = dossierLots();
  mkdirSync(racineScripts, { recursive: true });
  const cheminMd = join(racineScripts, `lot-${date}.md`);
  writeFileSync(cheminMd, rendreLotMd({ scripts: tousDuLot, notes: lot.notes, repartition: { parCategorie, parSousNiche } }, date));
  return { lot, cheminMd, aVerifier: lot.scripts.filter((s) => s.redaction?.statut === "a_verifier").length };
}

/** Reconstruit un objet script (base, ingrédients, rédaction) depuis une entrée de registre. */
function scriptDepuisEntree(entry, pp) {
  return {
    id: entry.id, sousNiche: entry.sousNiche, sujet: entry.sujet, categorie: entry.categorie,
    base: pp[entry.base], ingredients: (entry.ingredients ?? []).map((k) => pp[k]).filter(Boolean),
    patterns: entry.patterns, dureeS: entry.dureeVisee_s, motsCible: entry.motsCible, redaction: entry.redaction,
  };
}

/**
 * Régénère UN seul script (par id) : garde sa combinaison et son sujet, relance la rédaction, met à
 * jour le registre et réécrit le lot markdown entier depuis le registre (les autres scripts intacts).
 */
export async function regenererUnScript({ dataDir, racineVeille, projetDir, config = {}, cles, budget }) {
  return async (id) => {
    const { patterns } = chargerBibliotheque(dataDir);
    const pp = parClePatterns(patterns);
    const kairn = chargerKairn();
    const registre = chargerRegistre(dataDir);
    const entry = registre.find((r) => r.id === id);
    if (!entry) throw new Error(`script ${id} introuvable`);
    const s = scriptDepuisEntree(entry, pp);
    const indexPlagiat = construireIndexPlagiat(dataDir);
    const facteur = config.pilote?.generateur?.facteurMotsPrompt ?? 1;
    const res = await produireScript({ combinaison: s, kairn, dureeS: s.dureeS, motsCible: s.motsCible, motsPrompt: Math.round(s.motsCible * facteur), acces: accesPour(numeroDansLot(id)), phrasesKairnAvant: phrasesKairnDuLot(registre, entry.lot, id), indexPlagiat, cle: cles.openrouter, appeler: appelerTache });
    budget.ajouter("modeles", res.coutUsd ?? 0);
    entry.redaction = res.valeur;
    ecrireRegistre(dataDir, registre);
    // réécrit le lot entier depuis le registre (autres scripts inchangés)
    const duLot = registre.filter((r) => r.lot === entry.lot).map((r) => scriptDepuisEntree(r, pp));
    const faux = { scripts: duLot, notes: [], repartition: { parSousNiche: {}, parCategorie: {} } };
    const chemin = join(dossierLots(), `lot-${entry.lot}.md`);
    writeFileSync(chemin, rendreLotMd(faux, entry.lot));
    return { id, statut: entry.redaction.statut, chemin };
  };
}
