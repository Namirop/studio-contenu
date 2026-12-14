// moteur/lib/synthese.mjs
// Phase 3 (archive/2026-10/moteur-docs/phase-3-synthese.md) : la bibliothèque de patterns. Deux parties STRICTEMENT séparées.
//  - Calcul (ici, pur, gratuit, déterministe) : tous les chiffres d'un pattern viennent du code.
//  - Rédaction (Sonnet 5.5) : UNIQUEMENT la prose (description, mécanisme, gabarit, déclinaisons),
//    jamais un chiffre. Garde-fous en code : chaque id cité existe parmi les exemples fournis, et
//    aucun chiffre (hors ids cités) dans la prose, sinon la fiche est relancée une fois puis marquée
//    « à vérifier ». Cache par empreinte des entrées : relancer sans changement ne coûte rien.
// Sorties : donnees/banc/<nom>/bibliotheque/{patterns,gabarits}.json + comptes/<nom>/banc/rapports/bibliotheque-patterns.md
// (ce dernier RÉGÉNÉRÉ depuis le JSON, jamais écrit à la main).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { mediane } from "./performance.mjs";
import { AXES, replication, liftParFenetre, etiquetteFraicheur } from "./calcul.mjs";
import {
  rassembler, comparatifSousNiches, enregParVue, partageParVue, partCommentairesNiche,
} from "./rapport-c.mjs";
import { appelerTache, estPayante, reglageTache } from "./modeles.mjs";
import { createursRetenus } from "./pilote.mjs";
import { creerCache } from "./cache.mjs";
import { usd } from "./budget-projet.mjs";
import { ErreurDisjoncteur } from "./disjoncteur.mjs";

const TRAITS = ["public", "promesse", "ouverture", "chiffre_hook", "mot_transgressif", "adresse_tu"];
const CHAMPS = [...AXES, ...TRAITS];
// Traits BINAIRES : une seule fiche, la valeur `true` (son lift est déjà true-vs-false chez le même
// créateur) ; la fiche « false » n'apporte rien et est supprimée (symétrique de true).
const TRAITS_BINAIRES = new Set(["chiffre_hook", "adresse_tu", "mot_transgressif"]);
const AXE_SET = new Set(AXES);
const valeurDe = (c, champ) => (AXE_SET.has(champ) ? c[champ] : c.traits?.[champ]);
const SOUS_NICHES_KAIRN = new Set(["revision", "langues", "memoire"]);
const FORMATS_NON_TOURNABLES = new Set(["Mise en scène ou sketch", "Split-screen", "Sketch humoristique court"]);
const TACHE = "banc-patterns";
const VERSION_PROMPT = "synthese-1";
const MIN_EFFECTIF = 5;
const urlTikTok = (createur, id) => `https://www.tiktok.com/@${createur}/video/${id}`;
// Fiche §3.1 : « les lifts plafonnés (×0,1 à ×10) sont ceux utilisés PARTOUT ». Les lifts par contenu
// (exemples, sous-niches, formats, fraîcheur) sont donc winsorisés comme les ratios de catégorie.
const plafonnerLift = (l) => (l == null ? null : Math.min(10, Math.max(0.1, l)));

// ---------------------------------------------------------------------------------------------
// Partie CALCUL (déterministe)
// ---------------------------------------------------------------------------------------------

/** Écart interquartile (Q3 − Q1) d'une série ; null si moins de 2 valeurs. */
export function ecartInterquartile(xs) {
  const v = xs.filter((x) => x != null).sort((a, b) => a - b);
  if (v.length < 2) return null;
  const q = (p) => { const i = p * (v.length - 1); const lo = Math.floor(i), hi = Math.ceil(i); return v[lo] + (v[hi] - v[lo]) * (i - lo); };
  return q(0.75) - q(0.25);
}

/** Niveau en forme « fichier » (sans accent ni espace). La RÈGLE de niveau vit dans replication(). */
export function niveauNormalise(niveau) {
  return { "réplique": "replique", "non concluant": "non_concluant" }[niveau] ?? niveau;
}

/** Hook verbatim (0-3 s) d'un contenu depuis sa décomposition niveau 3 : paroles + texte à l'écran. */
export function hookVerbatim(dataDir, id) {
  const f = join(dataDir, "sorties", "niveau3", `${id}.json`);
  if (!existsSync(f)) return null;
  const chr = JSON.parse(readFileSync(f, "utf8")).chronologie ?? [];
  const debut = chr.filter((s) => (s.debut_s ?? 0) < 3);
  const paroles = debut.map((s) => s.verbatim).filter(Boolean).join(" ").trim();
  const ecran = debut.map((s) => s.texte_ecran).filter(Boolean).join(" ").trim();
  return { paroles: paroles || null, texte_ecran: ecran || null };
}

/** Décomposition niveau 3 complète d'un contenu (pour la rédaction). null si absente. */
export function chargerNiveau3(dataDir, id) {
  const f = join(dataDir, "sorties", "niveau3", `${id}.json`);
  if (!existsSync(f)) return null;
  const j = JSON.parse(readFileSync(f, "utf8"));
  return { chronologie: j.chronologie ?? [], gabarit: j.gabarit ?? [], hypothese: j.hypothese ?? "" };
}

/** Sélection d'exemples : triés par lift, au plus `parCreateur` par créateur, `max` au total. */
export function choisirExemples(contenus, { ordre, max, parCreateur = 2 }) {
  const tri = [...contenus].sort((a, b) => (ordre === "asc" ? a.lift - b.lift : b.lift - a.lift));
  const comptes = {};
  const out = [];
  for (const c of tri) {
    if (out.length >= max) break;
    if ((comptes[c.createur] ?? 0) >= parCreateur) continue;
    comptes[c.createur] = (comptes[c.createur] ?? 0) + 1;
    out.push(c);
  }
  return out;
}

const exempleFiche = (dataDir, c) => ({
  id: c.id, url: urlTikTok(c.createur, c.id), createur: c.createur, sous_niche: c.sousNiche,
  lift: c.lift == null ? null : Number(c.lift.toFixed(2)), hook_verbatim: hookVerbatim(dataDir, c.id),
});

/** Sous-niche principale d'un créateur = la plus fréquente parmi ses contenus classés. */
function sousNichePrincipale(contenus) {
  const n = {};
  for (const c of contenus) if (c.sousNiche) n[c.sousNiche] = (n[c.sousNiche] ?? 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Format dominant d'un lot + sa part. */
function formatDominant(contenus) {
  const n = {};
  for (const c of contenus) if (c.format) n[c.format] = (n[c.format] ?? 0) + 1;
  const tri = Object.entries(n).sort((a, b) => b[1] - a[1]);
  const total = contenus.length || 1;
  return tri[0] ? { format: tri[0][0], part: tri[0][1] / total } : { format: null, part: 0 };
}

/** pertinence_kairn (§5) : champ CALCULÉ et transparent, jamais un jugement du modèle. */
export function pertinenceKairn(pattern, contenus) {
  const total = contenus.length || 1;
  const partKairn = contenus.filter((c) => SOUS_NICHES_KAIRN.has(c.sousNiche)).length / total;
  const coms = pattern.qualite.coms_niche;
  let pub;
  if (coms != null && coms < 0.15) pub = "divertissement";
  else if (partKairn >= 0.5 && coms != null && coms >= 0.35) pub = "cible";
  else pub = "mixte";
  const dom = pattern.axe === "format" ? { format: pattern.valeur, part: 1 } : formatDominant(contenus);
  const tournable = dom.format && FORMATS_NON_TOURNABLES.has(dom.format) && dom.part >= 0.5 ? "non" : "oui";
  return { public: pub, tournable, part_sous_niches_kairn: Number(partKairn.toFixed(2)) };
}

/** Construit toutes les fiches chiffrées (calcul pur). Rend { patterns, sousNiches, carrousels }. */
/** Date du jeu : sa dernière collecte. La fraîcheur se compte depuis elle : recalculer plus tard ne vieillit pas les patterns. */
function dateDuJeu(dataDir, config) {
  const dates = createursRetenus(config).map((c) => join(dataDir, "pilote", `${c}.json`)).filter(existsSync).map((f) => Date.parse(JSON.parse(readFileSync(f, "utf8")).collecteLe));
  return Math.max(...dates.filter(Number.isFinite), 0) || Date.now();
}

/** Contenus dont la transcription est inexploitable (savoir/marquer.mjs) : ils comptent dans les chiffres, jamais en exemple. */
function idsDouteux(dataDir, contenus) {
  const douteux = (id) => { const f = join(dataDir, "analyse", `${id}.json`); return existsSync(f) && Boolean(JSON.parse(readFileSync(f, "utf8")).matiere_douteuse); };
  return new Set(contenus.map((c) => c.id).filter(douteux));
}

export function construireFiches(dataDir, config) {
  const { parCreateur, nContenus } = rassembler(dataDir, config);
  const tous = Object.values(parCreateur).flat();
  const aujourdhuiMs = dateDuJeu(dataDir, config);
  const douteux = idsDouteux(dataDir, tous);
  const sousNichePrincipaleParCompte = Object.fromEntries(
    Object.entries(parCreateur).map(([compte, cs]) => [compte, sousNichePrincipale(cs)]),
  );
  const patterns = [];
  for (const champ of CHAMPS) {
    let reps = replication(parCreateur, champ, { minEffectif: MIN_EFFECTIF });
    if (TRAITS_BINAIRES.has(champ)) reps = reps.filter((r) => r.valeur === true); // garde la seule fiche « true »
    // « très répandu récemment » relatif aux catégories du même champ (comme le rapport §6).
    const recentParVal = {};
    for (const rep of reps) {
      const cont = tous.filter((c) => valeurDe(c, champ) === rep.valeur);
      const fen = liftParFenetre(cont, aujourdhuiMs);
      recentParVal[rep.valeur] = fen[0].n + fen[1].n;
    }
    const medRecent = mediane(Object.values(recentParVal)) ?? 0;

    for (const rep of reps) {
      const cont = tous.filter((c) => valeurDe(c, champ) === rep.valeur);
      const contCap = cont.map((c) => ({ ...c, lift: plafonnerLift(c.lift) })); // lifts winsorisés (§3.1)
      const sains = contCap.filter((c) => !douteux.has(c.id));
      const fen = liftParFenetre(contCap, aujourdhuiMs);
      const repanduRecent = recentParVal[rep.valeur] > medRecent;
      // sous-niches (n ≥ 5)
      const parSN = {};
      for (const c of contCap) (parSN[c.sousNiche] ??= []).push(c);
      const sous_niches = Object.entries(parSN).map(([sn, cs]) => ({
        sous_niche: sn, n: cs.length, lift: cs.length >= MIN_EFFECTIF ? arr2(mediane(cs.map((c) => c.lift))) : null,
      })).sort((a, b) => b.n - a.n);
      // formats (n ≥ 5), hors axe format
      const parFmt = {};
      if (champ !== "format") for (const c of contCap) (parFmt[c.format] ??= []).push(c);
      const formats = Object.entries(parFmt).filter(([, cs]) => cs.length >= MIN_EFFECTIF)
        .map(([fmt, cs]) => ({ format: fmt, n: cs.length, lift: arr2(mediane(cs.map((c) => c.lift))) }))
        .sort((a, b) => (b.lift ?? 0) - (a.lift ?? 0));
      // déclinabilité : sujets distincts où le pattern a réussi (lift > 1)
      const sujetsReussis = [...new Set(contCap.filter((c) => c.lift != null && c.lift > 1).map((c) => c.sujet))];
      // comptes
      const comptes = rep.observations.map((o) => ({
        createur: o.createur, sous_niche: sousNichePrincipaleParCompte[o.createur], lift: arr2(o.ratio),
      })).sort((a, b) => (b.lift ?? 0) - (a.lift ?? 0));

      const pattern = {
        axe: champ, valeur: String(rep.valeur), niveau: niveauNormalise(rep.niveau),
        lift_median: arr2(rep.ratioMedian), dispersion: arr2(ecartInterquartile(rep.observations.map((o) => o.ratio))),
        n_contenus: cont.length, n_createurs: rep.nCreateurs,
        haut_bas: { total_haut: rep.totalSup, total_bas: rep.totalInf, moitieA: { haut: rep.moitieA.nSup, bas: rep.moitieA.nInf }, moitieB: { haut: rep.moitieB.nSup, bas: rep.moitieB.nInf } },
        fraicheur: { etiquette: etiquetteFraicheur(fen, { repanduRecent }), f0_30: arr2(fen[0].lift), f30_90: arr2(fen[1].lift), f90_365: arr2(fen[2].lift) },
        qualite: { enreg_vues: arr4(enregParVue(cont)), partages_vues: arr4(partageParVue(cont)), coms_niche: arr2(partCommentairesNiche(cont).part) },
        sous_niches, formats, declinabilite: { n_sujets: sujetsReussis.length, sujets: sujetsReussis },
        comptes,
        exemples_reussis: choisirExemples(sains, { ordre: "desc", max: 5 }).map((c) => exempleFiche(dataDir, c)),
        exemples_rates: choisirExemples(sains.filter((c) => c.statut === "flop"), { ordre: "asc", max: 3 }).map((c) => exempleFiche(dataDir, c)),
      };
      pattern.pertinence_kairn = pertinenceKairn(pattern, cont);
      patterns.push(pattern);
    }
  }
  const carrousels = tous.filter((c) => c.format === "Carrousel")
    .map((c) => ({ id: c.id, url: urlTikTok(c.createur, c.id), createur: c.createur, sous_niche: c.sousNiche, lift: arr2(plafonnerLift(c.lift)) }));
  return { patterns, sousNiches: comparatifSousNiches(parCreateur), carrousels, nContenus };
}

const arr2 = (x) => (x == null ? null : Number(x.toFixed(2)));
const arr4 = (x) => (x == null ? null : Number(x.toFixed(4)));

// ---------------------------------------------------------------------------------------------
// Partie RÉDACTION (Sonnet 5.5) + garde-fous
// ---------------------------------------------------------------------------------------------

export const schemaRedaction = z.object({
  description: z.string(),
  mecanisme: z.string(),
  formule_hook: z.object({ forme: z.string(), hooks: z.array(z.string()) }),
  ce_qui_separe_reussi_rate: z.string(),
  gabarit: z.object({ s0_3: z.string(), s3_10: z.string(), corps: z.string(), fin: z.string() }),
  declinaisons_kairn: z.array(z.string()),
});

/** Un pattern est-il rédigé ? (§3.2) niveaux forts, ou hook à forte intention de niche. */
export function estARediger(p) {
  return ["replique", "tendance", "signature"].includes(p.niveau) || (p.axe === "hook" && (p.qualite.coms_niche ?? 0) >= 0.5);
}

/** Textes ANALYTIQUES (sans chiffre toléré) ; la formule et les hooks verbatim sont exclus (chiffres légitimes). */
const textesAnalytiques = (s) => [s.description, s.mecanisme, s.ce_qui_separe_reussi_rate, s.gabarit.s0_3, s.gabarit.s3_10, s.gabarit.corps, s.gabarit.fin, ...s.declinaisons_kairn];

/** Garde-fous (§3.2) : ids cités existants, mécanisme cité, aucun chiffre (hors ids) dans la prose. */
export function verifierFiche(sortie, idsFournis) {
  const ids = new Set(idsFournis.map(String));
  const citeDe = (t) => [...String(t).matchAll(/\[(\d{6,})\]/g)].map((m) => m[1]);
  const cites = [sortie.mecanisme, sortie.ce_qui_separe_reussi_rate, sortie.description].flatMap(citeDe);
  if (!citeDe(sortie.mecanisme).length) return { ok: false, raison: "mécanisme sans citation d'id" };
  for (const c of cites) if (!ids.has(c)) return { ok: false, raison: `id cité absent des exemples : ${c}` };
  for (const txt of textesAnalytiques(sortie)) {
    let net = String(txt).replace(/\[\d{6,}\]/g, " ");
    for (const id of idsFournis) net = net.split(String(id)).join(" ");
    if (/\d/.test(net)) return { ok: false, raison: `chiffre dans la prose : « ${String(txt).slice(0, 70)} »` };
  }
  return { ok: true };
}

const RENDU = "\nRéponds en JSON STRICT conforme au schéma. Cite chaque contenu par son id entre crochets, ex. [7683497412253453601]. " +
  "N'écris AUCUN chiffre dans description, mecanisme, ce_qui_separe_reussi_rate, gabarit ni declinaisons_kairn (les chiffres sont injectés par le code) ; " +
  "les seuls chiffres tolérés sont les ids entre crochets et les hooks verbatim de formule_hook. Écris les nombres en toutes lettres (« trois », « premier »).";

/** Prompt de rédaction d'un pattern (contexte chiffré + décompositions des exemples). */
export function promptRedaction(pattern, exemplesDecompo) {
  const fiche = {
    axe: pattern.axe, valeur: pattern.valeur, niveau: pattern.niveau,
    sous_niches: pattern.sous_niches, pertinence_kairn: pattern.pertinence_kairn,
  };
  const ex = exemplesDecompo.map((e) => ({
    id: e.id, type: e.type, createur: e.createur, sous_niche: e.sous_niche,
    hook_verbatim: e.hook_verbatim, texte_ecran: e.texte_ecran, chronologie: e.chronologie, gabarit: e.gabarit, hypothese: e.hypothese,
  }));
  return [
    `Tu analyses un PATTERN de contenus courts (TikTok) d'une niche apprentissage/mémorisation, pour une bibliothèque réutilisable.`,
    `Axe « ${pattern.axe} », catégorie « ${pattern.valeur} ». Fiche chiffrée (CONTEXTE, ne recopie aucun chiffre) :`,
    JSON.stringify(fiche),
    ``,
    `Exemples (décompositions seconde par seconde). "type": "reussi" = forte performance, "rate" = flop du même créateur et du même pattern :`,
    JSON.stringify(ex),
    ``,
    `Produis : description (1-2 phrases) ; mecanisme (pourquoi ça marche, CHAQUE affirmation cite au moins un id) ; `,
    `formule_hook { forme abstraite avec des emplacements (ex. « N [techniques interdites] pour [résultat] sans [effort] »), hooks = 3 à 5 hooks VERBATIM tirés des exemples } ; `,
    `ce_qui_separe_reussi_rate (la différence OBSERVABLE entre réussis et ratés du même pattern — rythme, preuve, longueur, chute — avec ids) ; `,
    `gabarit { s0_3, s3_10, corps, fin : le déroulé type déduit des réussis } ; `,
    `declinaisons_kairn = 3 sujets possibles pour Kairn, pris dans révision / langues / mémoire, SANS écrire le script.`,
    RENDU,
  ].join("\n");
}

/** Rédige un pattern (jusqu'à 2 essais), vérifie, rend { valeur: {...fiche, statut}, coutUsd }. */
async function produireFiche({ pattern, exemplesDecompo, cle, appeler }) {
  const idsFournis = exemplesDecompo.map((e) => e.id);
  let cout = 0;
  let derniere = null;
  let raison = "";
  for (let essai = 0; essai < 2; essai++) {
    const rappel = essai === 0 ? "" : `\nATTENTION essai précédent rejeté (${raison}). Respecte : citations [id] d'exemples fournis uniquement, et AUCUN chiffre hors ids/hooks verbatim.`;
    const r = await appeler(TACHE, {
      schema: schemaRedaction, schemaNom: "synthese_pattern",
      // Sonnet 5.5 sur OpenRouter EXIGE le reasoning (comme la grille) ; la sortie doit couvrir
      // le raisonnement + le JSON, sinon elle revient vide (budget épuisé par le raisonnement).
      maxSortie: 8000, essaisMax: 2, temperature: 0,
      messages: [{ role: "user", content: promptRedaction(pattern, exemplesDecompo) + rappel }],
    });
    cout += r.coutUsd ?? 0;
    derniere = r.valeur;
    const v = verifierFiche(r.valeur, idsFournis);
    if (v.ok) return { valeur: { ...r.valeur, statut: "ok" }, coutUsd: cout };
    raison = v.raison;
  }
  return { valeur: { ...derniere, statut: "a_verifier", raison }, coutUsd: cout };
}

/**
 * Empreinte des ENTRÉES de rédaction d'un pattern. Volontairement INDÉPENDANTE des lifts et métriques
 * (qui évoluent à la recollecte J+7) : seules comptent les décompositions et les exemples retenus.
 * Ainsi, après J+7, seuls les patterns dont les entrées ont réellement changé sont re-rédigés (§8).
 */
function empreinteEntrees(pattern, exemplesDecompo) {
  const proj = exemplesDecompo.map((e) => ({ id: e.id, type: e.type, hook_verbatim: e.hook_verbatim, texte_ecran: e.texte_ecran, chronologie: e.chronologie, gabarit: e.gabarit, hypothese: e.hypothese }));
  return createHash("sha256").update(JSON.stringify([pattern.axe, pattern.valeur, pattern.niveau, proj])).digest("hex").slice(0, 32);
}

const entrees = (p) => JSON.stringify([p.axe, p.valeur, p.niveau, p.exemples_reussis.map((e) => e.id), p.exemples_rates.map((e) => e.id)]);
/** Reprend la prose des patterns dont ni le niveau ni les exemples n'ont changé. Mute `patterns` ; rend le nombre de reprises. Pur. */
export function reprendreRedactions(patterns, anciens) {
  const prose = new Map(anciens.filter((p) => p.redaction?.statut === "ok").map((p) => [entrees(p), p.redaction]));
  let n = 0;
  for (const p of patterns) if (estARediger(p) && prose.has(entrees(p))) { p.redaction = prose.get(entrees(p)); n++; }
  return n;
}

/** Rédige tous les patterns éligibles. Mute `patterns` (ajoute `.redaction`). Rend { rédigés, aVerifier }. */
export async function redigerPatterns({ dataDir, config, cle, budget, disjoncteur, patterns, estimationParAppel, appeler = appelerTache }) {
  const cache = creerCache(dataDir);
  const aRediger = patterns.filter((p) => estARediger(p) && !p.redaction);
  let rédigés = 0, aVerifier = 0;
  for (const p of aRediger) {
    const exemples = [
      ...p.exemples_reussis.map((e) => ({ ...e, type: "reussi" })),
      ...p.exemples_rates.map((e) => ({ ...e, type: "rate" })),
    ];
    const exemplesDecompo = exemples.map((e) => ({ ...e, texte_ecran: e.hook_verbatim?.texte_ecran ?? null, ...(chargerNiveau3(dataDir, e.id) ?? {}) }));
    if (!budget.peut(estimationParAppel)) { console.error(`[synthèse] budget (${usd(budget.reste())}) insuffisant — arrêt, reprise au prochain passage.`); break; }
    const cleCache = { contenu: `${p.axe}:${p.valeur}`, modele: reglageTache(TACHE).modele, mode: empreinteEntrees(p, exemplesDecompo), versionPrompt: VERSION_PROMPT };
    const avant = budget.lignes.modeles;
    try {
      const res = await cache.obtenir(cleCache, () => produireFiche({ pattern: p, exemplesDecompo, cle, appeler }));
      if (!res.cache) budget.ajouter("modeles", res.valeur ? res.coutUsd ?? 0 : 0);
      p.redaction = res.valeur;
      if (p.redaction.statut === "a_verifier") aVerifier++; else rédigés++;
      console.log(`[synthèse] ${p.axe} « ${p.valeur} » (${p.niveau}) → ${p.redaction.statut}${res.cache ? " (cache)" : ` ${usd(budget.lignes.modeles - avant)}`}`);
    } catch (e) {
      p.redaction = { statut: "a_verifier", raison: e.message.slice(0, 120) };
      aVerifier++;
      console.error(`[synthèse] ${p.axe} « ${p.valeur} » échec : ${e.message.slice(0, 120)}`);
      disjoncteur.noterEchec("synthese"); // coupe sur une boucle d'échecs durs (réseau/modèle)
    }
  }
  return { rédigés, aVerifier, nEligibles: aRediger.length };
}

// ---------------------------------------------------------------------------------------------
// Rendu Markdown (RÉGÉNÉRÉ depuis le JSON ; tous les chiffres viennent du JSON)
// ---------------------------------------------------------------------------------------------

const RANG_NIVEAU = { replique: 3, tendance: 2, signature: 1, non_concluant: 0, sous_moyenne: -1 };
const RANG_PUBLIC = { cible: 2, mixte: 1, divertissement: 0 };
const x1 = (r) => (r == null ? "—" : "×" + r.toFixed(1));
const pc = (p) => (p == null ? "—" : `${(p * 100).toFixed(0)} %`);
const pc1 = (p) => (p == null ? "—" : `${(p * 100).toFixed(1)} %`);

/** Rang de priorité « par où commencer » (§5) : niveau, décalé d'un cran si déclinant/saturé. */
export function rangDepart(p) {
  let r = RANG_NIVEAU[p.niveau] ?? 0;
  if (["déclinant", "saturé"].includes(p.fraicheur.etiquette)) r -= 1;
  return r;
}

/** Les 6 à 8 patterns de tête (niveaux forts), triés §5. */
export function parOuCommencer(patterns) {
  return patterns
    .filter((p) => ["replique", "tendance", "signature"].includes(p.niveau))
    .sort((a, b) =>
      rangDepart(b) - rangDepart(a) ||
      (RANG_PUBLIC[b.pertinence_kairn.public] ?? 0) - (RANG_PUBLIC[a.pertinence_kairn.public] ?? 0) ||
      (b.qualite.coms_niche ?? 0) - (a.qualite.coms_niche ?? 0) ||
      (b.qualite.enreg_vues ?? 0) - (a.qualite.enreg_vues ?? 0))
    .slice(0, 8);
}

const ancre = (p) => `${p.axe}-${p.valeur}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ligneChiffres = (p) =>
  `${p.niveau} · lift ${x1(p.lift_median)} · ↑${p.haut_bas.total_haut}/↓${p.haut_bas.total_bas} (${p.n_createurs} créat.) · ${p.fraicheur.etiquette} · coms niche ${pc(p.qualite.coms_niche)} · enreg/vues ${pc1(p.qualite.enreg_vues)} · ${p.pertinence_kairn.public} · tournable ${p.pertinence_kairn.tournable}`;

/** Rend comptes/<nom>/banc/rapports/bibliotheque-patterns.md depuis le JSON (patterns + sous-niches + carrousels). */
export function rendreMarkdown({ patterns, sousNiches, carrousels, nContenus }, config) {
  const L = [];
  const rédigés = patterns.filter((p) => p.redaction);
  const sousMoyenne = patterns.filter((p) => p.niveau === "sous_moyenne");
  const aVerifier = patterns.filter((p) => p.redaction?.statut === "a_verifier");

  L.push("# Bibliothèque de patterns — moteur de hooks (grosse passe)", "");
  L.push(`Généré depuis \`donnees/bibliotheque/patterns.json\` du projet (tous les chiffres viennent du code ; la prose vient de Sonnet 5.5, sans chiffre). ` +
    `${patterns.length} patterns calculés sur ${nContenus} contenus, ${rédigés.length} rédigés${aVerifier.length ? `, ${aVerifier.length} à vérifier` : ""}.`, "");

  // Par où commencer
  L.push("## Par où commencer", "");
  L.push("Patterns de tête (niveaux forts), classés par niveau (déclinant/saturé décalés d'un cran), puis public, part de commentaires de niche, enregistrements.", "");
  L.push("| # | Pattern | niveau | lift | ↑/↓ | fraîcheur | coms niche | enreg/vues | public | fiche |", "|---|---|---|---|---|---|---|---|---|---|");
  parOuCommencer(patterns).forEach((p, i) => {
    L.push(`| ${i + 1} | ${p.axe} « ${p.valeur} » | ${p.niveau} | ${x1(p.lift_median)} | ↑${p.haut_bas.total_haut}/↓${p.haut_bas.total_bas} | ${p.fraicheur.etiquette} | ${pc(p.qualite.coms_niche)} | ${pc1(p.qualite.enreg_vues)} | ${p.pertinence_kairn.public} | [→](#${ancre(p)}) |`);
  });
  L.push("");

  // Fiches rédigées
  L.push("## Fiches", "");
  for (const p of rédigés.sort((a, b) => rangDepart(b) - rangDepart(a) || (b.lift_median ?? 0) - (a.lift_median ?? 0))) {
    const r = p.redaction;
    L.push(`### <a id="${ancre(p)}"></a>${p.axe} — « ${p.valeur} »`, "");
    L.push(ligneChiffres(p) + (r.statut === "a_verifier" ? "  \n> ⚠️ **À VÉRIFIER** (rédaction rejetée par les garde-fous : " + (r.raison ?? "") + ")" : ""), "");
    if (r.description) L.push(r.description, "");
    if (r.mecanisme) L.push(`**Mécanisme.** ${r.mecanisme}`, "");
    if (r.formule_hook) {
      L.push(`**Formule.** ${r.formule_hook.forme}`, "");
      for (const h of r.formule_hook.hooks ?? []) L.push(`- « ${h} »`);
      L.push("");
    }
    if (r.ce_qui_separe_reussi_rate) L.push(`**Réussi vs raté.** ${r.ce_qui_separe_reussi_rate}`, "");
    if (r.gabarit) L.push(`**Gabarit.** 0-3 s : ${r.gabarit.s0_3} — 3-10 s : ${r.gabarit.s3_10} — corps : ${r.gabarit.corps} — fin : ${r.gabarit.fin}`, "");
    if (r.declinaisons_kairn?.length) { L.push("**Déclinaisons Kairn :**"); for (const d of r.declinaisons_kairn) L.push(`- ${d}`); L.push(""); }
    if (p.exemples_reussis.length) {
      L.push("Exemples réussis : " + p.exemples_reussis.map((e) => `[${e.id}](${e.url}) (@${e.createur}, ${x1(e.lift)})`).join(" · "), "");
    }
  }

  // Patterns non rédigés (ligne chiffrée seule), par axe
  L.push("## Autres patterns (ligne chiffrée seule)", "");
  for (const axe of CHAMPS) {
    const liste = patterns.filter((p) => p.axe === axe && !p.redaction && p.niveau !== "sous_moyenne");
    if (!liste.length) continue;
    L.push(`**${axe}**`, "");
    for (const p of liste.sort((a, b) => (b.lift_median ?? 0) - (a.lift_median ?? 0))) L.push(`- « ${p.valeur} » — ${ligneChiffres(p)}`);
    L.push("");
  }

  // Carrousels
  L.push("## Carrousels : données insuffisantes", "");
  L.push(`${carrousels.length} carrousels classés dans la niche — trop peu pour conclure (aucun pattern ni rédaction ; une passe dédiée viendra plus tard).`, "");
  if (carrousels.length) {
    L.push("| id | créateur | sous-niche | lift |", "|---|---|---|---|");
    for (const c of carrousels) L.push(`| [${c.id}](${c.url}) | @${c.createur} | ${c.sous_niche ?? "—"} | ${x1(c.lift)} |`);
    L.push("");
  }

  // Sous la moyenne du créateur
  L.push("## Sous la moyenne du créateur", "");
  if (!sousMoyenne.length) L.push("_Aucun pattern classé « sous la moyenne du créateur »._", "");
  else { L.push("| Pattern | créat. | ↑/↓ | lift | coms niche |", "|---|---|---|---|---|"); for (const p of sousMoyenne.sort((a, b) => (a.lift_median ?? 0) - (b.lift_median ?? 0))) L.push(`| ${p.axe} « ${p.valeur} » | ${p.n_createurs} | ↑${p.haut_bas.total_haut}/↓${p.haut_bas.total_bas} | ${x1(p.lift_median)} | ${pc(p.qualite.coms_niche)} |`); L.push(""); }

  // Comparatif des sous-niches (repris du rapport)
  L.push("## Comparatif des sous-niches (niveau vidéo)", "");
  L.push("| Sous-niche | contenus | créat. | part de réussites | enreg./vues méd. | coms niche |", "|---|---|---|---|---|---|");
  for (const s of sousNiches) L.push(`| ${s.sousNiche} | ${s.nContenus} | ${s.nCreateurs} | ${pc(s.partReussites)} | ${pc1(s.enregParVue)} | ${s.nComs ? pc(s.partComsNiche) : "—"} |`);
  L.push("");
  return L.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------------------------

/** gabarits.json : les gabarits seconde par seconde des patterns rédigés (structures réutilisables). */
function gabaritsDepuisPatterns(patterns) {
  const out = {};
  for (const p of patterns) if (p.redaction?.gabarit) out[`${p.axe}:${p.valeur}`] = { niveau: p.niveau, gabarit: p.redaction.gabarit };
  return out;
}

/**
 * Exécute la synthèse (§3) : calcul, puis rédaction (sauf dry-run), puis écrit les 3 sorties. En
 * dry-run : aucun appel modèle, seulement le compte des patterns à rédiger et le coût estimé.
 */
export async function executerSynthese({ dataDir, config, cles, budget, disjoncteur, docsDir, dryRun }) {
  const fiches = construireFiches(dataDir, config);
  const dir = join(dataDir, "bibliotheque");
  const ancien = join(dir, "patterns.json");
  const reprises = existsSync(ancien) ? reprendreRedactions(fiches.patterns, JSON.parse(readFileSync(ancien, "utf8"))) : 0;
  fiches.reprises = reprises;
  const aRediger = fiches.patterns.filter((p) => estARediger(p) && !p.redaction);
  const estimationParAppel = estPayante(TACHE) ? config.pilote.synthese?.estimationUsdParPattern ?? 0.12 : 0;
  if (dryRun) {
    return { ...fiches, nEligibles: aRediger.length, estimationUsd: aRediger.length * estimationParAppel, estimationParAppel };
  }
  // Le disjoncteur peut couper en cours de route ; on écrit quand même ce qui a abouti (le cache
  // garde chaque fiche réussie : une reprise repart de là, sans repayer).
  try {
    await redigerPatterns({ dataDir, config, cle: cles.openrouter, budget, disjoncteur, patterns: fiches.patterns, estimationParAppel });
  } catch (e) {
    if (!(e instanceof ErreurDisjoncteur)) throw e;
    console.error(`[synthèse] ${e.message}`);
  }
  const rédigés = fiches.patterns.filter((p) => p.redaction?.statut === "ok").length;
  const aVerifier = fiches.patterns.filter((p) => p.redaction?.statut === "a_verifier").length;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "patterns.json"), JSON.stringify(fiches.patterns, null, 1));
  writeFileSync(join(dir, "gabarits.json"), JSON.stringify(gabaritsDepuisPatterns(fiches.patterns), null, 1));
  mkdirSync(docsDir, { recursive: true });
  const cheminMd = join(docsDir, "bibliotheque-patterns.md");
  writeFileSync(cheminMd, rendreMarkdown(fiches, config));
  return { ...fiches, rédigés, aVerifier, nEligibles: aRediger.length, cheminMd, parDepart: parOuCommencer(fiches.patterns) };
}
