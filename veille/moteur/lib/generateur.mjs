// moteur/lib/generateur.mjs
// Phase 4 (docs/phase-4-generateur.md) : générateur de scripts par lots de 5. La COMPOSITION du lot
// (quels patterns, quelle sous-niche, quelle catégorie) est déterministe et faite en code AVANT tout
// appel modèle. La RÉDACTION (Sonnet 5.5, un appel par script) ne fait que le texte. Garde-fous en
// code après la réponse : plagiat (8 mots), statistique inventée, promesse hors liste (mots interdits
// + contrôle Luna oui/non), longueur ±15 %. Sorties : contenu/scripts/lot-AAAA-MM-JJ.md (lisible,
// traçable) + donnees/scripts/registre.json (base de la phase 5). Aucun Apify, aucun modèle d'analyse.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerModele } from "./openrouter.mjs";
import { creerCache } from "./cache.mjs";
import { usd } from "./budget.mjs";
import { mediane } from "./performance.mjs";

const SONNET = "anthropic/claude-sonnet-5.5";
const LUNA = "openai/gpt-5.6-luna";
const SOUS_NICHES_DEFAUT = ["revision", "revision", "langues", "langues", "memoire"];
const TAG_SOUS_NICHE = { "révision": "revision", révision: "revision", langues: "langues", mémoire: "memoire", mémoire: "memoire" };
const FORTS = new Set(["replique", "tendance", "signature"]);
const INGREDIENTS_AXES = new Set(["chiffre_hook", "adresse_tu", "promesse", "ouverture", "public", "format"]);
const cleP = (p) => `${p.axe}:${p.valeur}`;
const parClePatterns = (patterns) => Object.fromEntries(patterns.map((p) => [cleP(p), p]));

// ---------------------------------------------------------------------------------------------
// Chargement
// ---------------------------------------------------------------------------------------------

export const chargerKairn = (racineVeille) => JSON.parse(readFileSync(join(racineVeille, "config", "kairn.json"), "utf8"));

export function chargerBibliotheque(dataDir) {
  const dir = join(dataDir, "bibliotheque");
  return {
    patterns: JSON.parse(readFileSync(join(dir, "patterns.json"), "utf8")),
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

/** Un pattern est-il utilisable comme base/ingrédient (face caméra, pas à éviter, pas usé sauf signature) ? */
export function utilisable(p) {
  if (p.pertinence_kairn?.tournable !== "oui") return false;
  if (p.niveau === "a_eviter") return false;
  if (["declinant", "saturé"].includes(p.fraicheur?.etiquette) && p.niveau !== "signature") return false;
  return true;
}

/** Catégorie d'une combinaison = niveau le plus fort entre la base et ses ingrédients. */
function categorie(base, ingredients) {
  const niveaux = [base.niveau, ...ingredients.map((i) => i.niveau)];
  if (niveaux.includes("replique")) return "replique";
  if (niveaux.includes("tendance")) return "tendance";
  return "signature";
}

/**
 * Compose un lot de `taille` scripts (défaut 5). Déterministe. Rend { scripts, notes } où chaque
 * script = { base, ingredients, sousNiche, sujet, categorie, patterns:[clés] }. Respecte autant que
 * possible la répartition (3 replique/tendance, 1 signature, 1 libre) et les sous-niches ; signale
 * tout assouplissement dans `notes` plutôt que d'échouer.
 */
export function composerLot({ patterns, registre = [], sousNiches = SOUS_NICHES_DEFAUT, forcePattern = null, taille = 5 }) {
  const cle = (p) => `${p.axe}:${p.valeur}`;
  const sujetsPris = new Set(registre.map((r) => (r.sujet ?? "").toLowerCase().trim()).filter(Boolean));
  const notes = [];
  const bases = patterns.filter((p) => ["hook", "structure"].includes(p.axe) && FORTS.has(p.niveau) && utilisable(p) && p.pertinence_kairn.public !== "divertissement");
  const ingredientsDispo = patterns.filter((p) => INGREDIENTS_AXES.has(p.axe) && ["replique", "tendance"].includes(p.niveau) && p.pertinence_kairn.tournable === "oui");

  // Par base : un sujet (déclinaison) disponible par sous-niche, hors sujets déjà pris. Une base peut
  // donc servir plusieurs sous-niches, mais ne sera utilisée qu'une fois (formule de hook unique).
  const rangBase = { replique: 3, tendance: 2, signature: 1 };
  const infos = bases.map((base) => {
    const parSn = {};
    for (const decl of base.redaction?.declinaisons_kairn ?? []) {
      const { sousNiche, sujet } = inferSousNiche(decl);
      if (!sujet || sujetsPris.has(sujet.toLowerCase().trim())) continue;
      if (!parSn[sousNiche]) parSn[sousNiche] = sujet;
    }
    return { base, parSn, cat: categorie(base, []) };
  }).filter((bi) => Object.keys(bi.parSn).length);
  // Forcer d'abord (si --pattern), puis combos forts, puis signature, puis le reste.
  infos.sort((a, b) => (Number(cle(b.base) === forcePattern || b.base.valeur === forcePattern) - Number(cle(a.base) === forcePattern || a.base.valeur === forcePattern))
    || (rangBase[b.cat] - rangBase[a.cat]) || ((b.base.lift_median ?? 0) - (a.base.lift_median ?? 0)) || cle(a.base).localeCompare(cle(b.base)));

  const quota = {}; for (const sn of sousNiches) quota[sn] = (quota[sn] ?? 0) + 1;
  const utilisees = new Set();
  const choisis = [];
  const prendreBase = (bi, sn) => { choisis.push({ base: bi.base, sousNiche: sn, sujet: bi.parSn[sn], cat: bi.cat }); utilisees.add(cle(bi.base)); quota[sn] = (quota[sn] ?? 0) - 1; };
  // 1) remplir le quota par correspondance exacte sous-niche.
  for (const sn of Object.keys(quota)) {
    while (quota[sn] > 0 && choisis.length < taille) {
      const bi = infos.find((b) => !utilisees.has(cle(b.base)) && b.parSn[sn]);
      if (!bi) break;
      prendreBase(bi, sn);
    }
  }
  // 2) repli : compléter jusqu'à `taille` avec n'importe quelle base/sous-niche restante.
  while (choisis.length < taille) {
    const bi = infos.find((b) => !utilisees.has(cle(b.base)));
    if (!bi) break;
    prendreBase(bi, Object.keys(bi.parSn)[0]);
  }

  // Catégories : UN script signature pur (base signature, sans ingrédient fort) pour tester le
  // pattern seul ; les autres reçoivent 1-2 ingrédients forts (variés) → replique/tendance.
  const pool = ingredientsDispo.filter((i) => i.pertinence_kairn.public !== "divertissement");
  const idxSig = choisis.findIndex((c) => c.base.niveau === "signature");
  const scripts = choisis.map((c, i) => {
    if (i === idxSig) return { ...c, ingredients: [], categorie: "signature", patterns: [cle(c.base)] };
    const ing = pool.length ? [pool[i % pool.length], pool[(i + 1) % pool.length]].filter((v, j, a) => a.indexOf(v) === j) : [];
    return { ...c, ingredients: ing, categorie: categorie(c.base, ing), patterns: [cle(c.base), ...ing.map(cle)] };
  });

  const nForts = scripts.filter((s) => ["replique", "tendance"].includes(s.categorie)).length;
  if (nForts < 3) notes.push(`seulement ${nForts} combo(s) replique/tendance (vivier mince).`);
  if (idxSig < 0) notes.push("aucune base signature distincte pour le script de test (remplacé par un combo fort).");
  if (scripts.length < taille) notes.push(`seulement ${scripts.length}/${taille} scripts composables (bases ou sujets épuisés) — vivier insuffisant.`);
  const nParSn = {}; for (const s of scripts) nParSn[s.sousNiche] = (nParSn[s.sousNiche] ?? 0) + 1;
  if (JSON.stringify(nParSn) !== JSON.stringify(Object.fromEntries(Object.entries({ revision: sousNiches.filter((x) => x === "revision").length, langues: sousNiches.filter((x) => x === "langues").length, memoire: sousNiches.filter((x) => x === "memoire").length }).filter(([, v]) => v))))
    notes.push(`répartition sous-niches ${JSON.stringify(nParSn)} au lieu de la cible (vivier mince).`);
  return { scripts, notes, repartition: { parSousNiche: nParSn, parCategorie: scripts.reduce((a, s) => ((a[s.categorie] = (a[s.categorie] ?? 0) + 1), a), {}) } };
}

// ---------------------------------------------------------------------------------------------
// Durée / longueur cible (débit des réussites du pattern)
// ---------------------------------------------------------------------------------------------

const lireAnalyse = (dataDir, id) => { const f = join(dataDir, "analyse", `${id}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };

/** Durée visée (médiane des réussites, bornée 25-60 s) et nombre de mots cible (durée × débit médian). */
export function dureeEtMots(dataDir, base) {
  const ids = (base.exemples_reussis ?? []).map((e) => e.id);
  const an = ids.map((id) => lireAnalyse(dataDir, id)).filter(Boolean);
  const duree = Math.max(25, Math.min(60, mediane(an.map((a) => a.duree_s).filter((x) => x > 0)) ?? 40));
  const mps = mediane(an.map((a) => a.debit?.motsParSeconde).filter((x) => x > 0)) ?? 2.8;
  return { dureeS: Math.round(duree), motsCible: Math.round(duree * mps), motsParSeconde: Number(mps.toFixed(2)) };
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

const texteParle = (s) => [s.hook, s.script, s.fin].filter(Boolean).join(" ");

/** Garde-fous §5 hors Luna (purs). Rend { ok, raison, mots }. */
export function verifierScript(sortie, { indexPlagiat, kairn, motsCible }) {
  const parle = texteParle(sortie);
  const tout = [parle, sortie.texte_ecran].filter(Boolean).join(" ");
  // plagiat : 8 mots consécutifs communs avec une transcription de la veille
  for (const g of ngrammes(parle, 8)) if (indexPlagiat.has(g)) return { ok: false, raison: `plagiat (8 mots) : « ${g} »` };
  // statistique inventée : % ou nombre à 2+ chiffres (les comptes et intervalles sont à 1 chiffre)
  if (/%/.test(tout) || /\d{2,}/.test(tout)) return { ok: false, raison: "statistique/chiffre à 2 chiffres (interdit)" };
  // promesse hors liste : mots interdits (sous-chaînes)
  const bas = tout.toLowerCase();
  const interdit = (kairn.mots_interdits ?? []).find((m) => bas.includes(m.toLowerCase()));
  if (interdit) return { ok: false, raison: `promesse hors liste : « ${interdit} »` };
  // longueur ±15 %
  const n = compterMots(parle);
  if (n < motsCible * 0.85 || n > motsCible * 1.15) return { ok: false, raison: `longueur ${n} mots hors ±15 % de ${motsCible}`, mots: n };
  return { ok: true, mots: n };
}

const schemaLuna = z.object({ hors_liste: z.boolean(), detail: z.string() });
/** Contrôle Luna oui/non : le script attribue-t-il à Kairn une promesse hors de la liste autorisée ? */
export async function controleProduitLuna({ sortie, kairn, cle, appeler }) {
  const prompt = `Voici un script vidéo. La SEULE chose qu'on a le droit d'affirmer au sujet de l'app « Kairn » est :\n« ${kairn.fait} »\n` +
    `Kairn n'est PAS : ${kairn.nest_pas.join(" ; ")}. Interdits : ${kairn.interdits.join(" ; ")}.\n\n` +
    `Script :\n${texteParle(sortie)}\n\nLe script attribue-t-il à Kairn une promesse ou une caractéristique HORS de cette liste ? Réponds en JSON {hors_liste, detail}.`;
  const r = await appeler({ cle, modele: LUNA, schema: schemaLuna, schemaNom: "controle_kairn", maxSortie: 300, temperature: 0, messages: [{ role: "user", content: prompt }] });
  return { horsListe: r.valeur.hors_liste === true, detail: r.valeur.detail, coutUsd: r.coutUsd ?? 0 };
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

export function promptScript({ combinaison, kairn, dureeS, motsCible }) {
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
    `Kairn — SEULES affirmations autorisées : « ${kairn.fait} ». Kairn n'est PAS : ${kairn.nest_pas.join(" ; ")}. Interdits : ${kairn.interdits.join(" ; ")}.`,
    `Voix : tutoiement, phrases simples, pas d'emoji, pas de point d'exclamation dans le texte à l'écran.`,
    ``,
    `Règles d'écriture :`,
    `- la valeur arrive avant 10 s, aucun préambule sur la douleur de l'étudiant ;`,
    `- tous les éléments annoncés sont donnés, chacun avec un exemple concret ;`,
    `- kairn apparaît comme l'OUTIL de la méthode, brièvement, dans le corps ou juste avant la fin, jamais comme une vente ;`,
    `- la fin est une action liée au contenu (question à laquelle répondre en commentaire, mini-quiz, « enregistre et reviens-y dans trois jours »), jamais « abonne-toi » ni un entonnoir ;`,
    `- AUCUNE statistique ni pourcentage ; les seuls nombres admis sont le nombre d'éléments annoncés et les intervalles de révision (demain, dans trois jours, une semaine). Écris les nombres en toutes lettres.`,
    ``,
    `Rends un JSON STRICT : hook (0-3 s), texte_ecran (titre affiché au début), script (texte complet à lire, paragraphes courts), fin (dernière phrase, séparée), indication_tournage (une ligne, ou vide).`,
  ].join("\n");
}

/** Rédige un script (jusqu'à 2 essais), garde-fous + Luna, rend { valeur:{...script, statut, mots}, coutUsd }. */
async function produireScript({ combinaison, kairn, dureeS, motsCible, indexPlagiat, cle, appeler }) {
  let cout = 0, derniere = null, raison = "";
  for (let essai = 0; essai < 2; essai++) {
    const rappel = essai === 0 ? "" : `\nESSAI PRÉCÉDENT REJETÉ (${raison}). Corrige : pas de chiffre à deux chiffres ni de %, longueur ~${motsCible} mots, et rien sur Kairn hors de la liste autorisée.`;
    const r = await appeler({ cle, modele: SONNET, schema: schemaScript, schemaNom: "script_kairn", reasoning: true, maxSortie: 6000, essaisMax: 2, temperature: 0.3, messages: [{ role: "user", content: promptScript({ combinaison, kairn, dureeS, motsCible }) + rappel }] });
    cout += r.coutUsd ?? 0;
    derniere = r.valeur;
    const v = verifierScript(r.valeur, { indexPlagiat, kairn, motsCible });
    if (!v.ok) { raison = v.raison; continue; }
    const luna = await controleProduitLuna({ sortie: r.valeur, kairn, cle, appeler });
    cout += luna.coutUsd;
    if (luna.horsListe) { raison = `promesse hors liste (Luna) : ${luna.detail}`; continue; }
    return { valeur: { ...r.valeur, statut: "ok", mots: v.mots }, coutUsd: cout };
  }
  return { valeur: { ...derniere, statut: "a_verifier", raison }, coutUsd: cout };
}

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
export async function executerGenerateur({ dataDir, racineVeille, config, cles, budget, dryRun, sousNiche, forcePattern, regenerer }) {
  const { patterns } = chargerBibliotheque(dataDir);
  const kairn = chargerKairn(racineVeille);
  const registre = chargerRegistre(dataDir);
  const racineScripts = join(racineVeille, "..", "scripts");

  const sousNiches = sousNiche ? Array(5).fill(sousNiche) : SOUS_NICHES_DEFAUT;
  const dejaToures = new Set(registre.filter((r) => r.statut !== "a_tourner").flatMap((r) => r.patterns ?? []));
  const lot = composerLot({ patterns, registre, sousNiches, forcePattern });
  // pour chaque script, durée/mots cible
  for (const s of lot.scripts) Object.assign(s, dureeEtMots(dataDir, s.base));
  // « un seul pattern nouveau vs déjà tournés » : note indicative (registre vide au 1er lot)
  for (const s of lot.scripts) s.nouveaux = s.patterns.filter((p) => !dejaToures.has(p)).length;

  const estParScript = config.pilote?.generateur?.estimationUsdParScript ?? 0.09;
  if (dryRun) {
    return { lot, estimationUsd: lot.scripts.length * estParScript, estParScript, registreVide: registre.length === 0 };
  }
  if (!cles.openrouter) throw new Error("MOTEUR_OPENROUTER_API_KEY absente");
  const indexPlagiat = construireIndexPlagiat(dataDir);
  const cache = creerCache(dataDir);
  const appeler = (a) => appelerModele(a);
  const date = dateDuJour();
  const n0 = registre.filter((r) => r.lot === date).length;

  for (const [i, s] of lot.scripts.entries()) {
    s.id = `S-${date.replace(/-/g, "")}-${n0 + i + 1}`;
    if (!budget.peut(estParScript)) { s.redaction = { statut: "a_verifier", raison: "budget du lot épuisé" }; continue; }
    const avant = budget.lignes.modeles;
    const res = await produireScript({ combinaison: s, kairn, dureeS: s.dureeS, motsCible: s.motsCible, indexPlagiat, cle: cles.openrouter, appeler });
    budget.ajouter("modeles", res.coutUsd ?? 0);
    s.redaction = res.valeur;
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
  mkdirSync(racineScripts, { recursive: true });
  const cheminMd = join(racineScripts, `lot-${date}.md`);
  writeFileSync(cheminMd, rendreLotMd(lot, date));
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
export async function regenererUnScript({ dataDir, racineVeille, cles, budget }) {
  return async (id) => {
    const { patterns } = chargerBibliotheque(dataDir);
    const pp = parClePatterns(patterns);
    const kairn = chargerKairn(racineVeille);
    const registre = chargerRegistre(dataDir);
    const entry = registre.find((r) => r.id === id);
    if (!entry) throw new Error(`script ${id} introuvable`);
    const s = scriptDepuisEntree(entry, pp);
    const indexPlagiat = construireIndexPlagiat(dataDir);
    const res = await produireScript({ combinaison: s, kairn, dureeS: s.dureeS, motsCible: s.motsCible, indexPlagiat, cle: cles.openrouter, appeler: (a) => appelerModele(a) });
    budget.ajouter("modeles", res.coutUsd ?? 0);
    entry.redaction = res.valeur;
    ecrireRegistre(dataDir, registre);
    // réécrit le lot entier depuis le registre (autres scripts inchangés)
    const duLot = registre.filter((r) => r.lot === entry.lot).map((r) => scriptDepuisEntree(r, pp));
    const faux = { scripts: duLot, notes: [], repartition: { parSousNiche: {}, parCategorie: {} } };
    const chemin = join(racineVeille, "..", "scripts", `lot-${entry.lot}.md`);
    writeFileSync(chemin, rendreLotMd(faux, entry.lot));
    return { id, statut: entry.redaction.statut, chemin };
  };
}
