// moteur/lib/format-rapport.mjs
// Rapport final des projets « format » (fiche projets/lapiedetective/fiche.md §8, ARRÊT 2). Assemble les
// sorties des étapes (passe 2, niveaux 2-3, commentaires, fiches, monétisation, sujets communs, rythme)
// et les calculs PURS (lift, réplication en deux moitiés, fraîcheur, cadence…). Aucun appel payant.
// Les lignes rédigées à la main (résumé, lectures) viennent de projets/<nom>/notes-arret2.json.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { mediane } from "./performance.mjs";
import { replication, ratioLift } from "./calcul.mjs";
import { cadence, hashtags, legendeCherchable, partieSerie, typeLienBio, contactsBio } from "./format-regles.mjs";
import { AXES_FORMAT } from "./format.mjs";
import { chargerProjet, performances, contrastesProjet, chargerDossier, lireAnalyse, sujetsDemandes, monetisationFinale, TRAITS_CLES, AXES } from "./format-suite.mjs";

const lireJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const lireSi = (f, def = null) => (existsSync(f) ? lireJson(f) : def);
export const MIN_EFFECTIF = 5; // comme Kairn : lift intra-créateur seulement si ≥ 5 des deux côtés

const fx = (r) => (r == null ? "—" : `×${r.toFixed(2).replace(".", ",")}`);
const p0 = (x) => (x == null ? "—" : `${(x * 100).toFixed(0)} %`);
const p2 = (x) => (x == null ? "—" : `${(x * 100).toFixed(2).replace(".", ",")} %`);
const n1d = (x, d = 1) => (x == null || Number.isNaN(x) ? "—" : x.toFixed(d).replace(".", ","));
const ent = (x) => (x == null ? "—" : Math.round(x).toLocaleString("fr-FR").replace(/ /g, " "));
const esc = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const quantile = (arr, q) => { const v = arr.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const i = (v.length - 1) * q; const lo = Math.floor(i); return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo); };
const fourchette = (arr, d = 1) => { const m = quantile(arr, 0.5); return m == null ? "—" : `${n1d(m, d)} (${n1d(quantile(arr, 0.1), d)}–${n1d(quantile(arr, 0.9), d)})`; };
const mode = (arr) => { const m = new Map(); for (const x of arr) if (x != null && x !== "") m.set(x, (m.get(x) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "—"; };
const part = (arr, f) => (arr.length ? arr.filter(f).length / arr.length : null);
const ratioPar = (a, b) => mediane(a.filter((c) => c.vues > 0).map((c) => c[b] / c.vues));
const BLOCS = "▁▂▃▄▅▆▇█";
/** Courbe en une ligne (échelle log) : un caractère par vidéo, dans l'ordre de publication. */
export const sparkline = (vues) => {
  const l = vues.map((v) => Math.log10(Math.max(1, v)));
  const lo = Math.min(...l), hi = Math.max(...l);
  return l.map((x) => BLOCS[hi > lo ? Math.round(((x - lo) / (hi - lo)) * 7) : 0]).join("");
};
const lienMd = (c) => (c?.lien ? `[${c.compte ?? ""} ×${n1d(c.lift, 1)}](${c.lien})` : "—");

/**
 * Données du rapport : items classés + performance par compte (comptes exclus du lift à part), contrastés,
 * sorties des niveaux. Pur sur disque (aucun appel).
 */
export function rassemblerFormat(dataDir, config) {
  const projet = chargerProjet(dataDir, config);
  const perf = performances(dataDir, config, projet);
  const passe2 = lireSi(join(dataDir, "sorties", "passe2.json"), { final: {} }).final;
  const exclus = new Set(projet.comptes.filter((x) => x.etat.exclusLift).map((x) => x.compte));
  const items = {};
  for (const x of projet.comptes) {
    items[x.compte] = perf[x.compte].map((e) => {
      const cl = passe2[e.id];
      const valeurs = cl ? { ...Object.fromEntries(AXES.map((a) => [a, cl[a]])), ...cl.traits } : {};
      return { ...e, compte: x.compte, lien: e.contenu.lien, classe: Boolean(cl), ...valeurs, traits: valeurs, duree: e.contenu.metriques?.duree ?? null };
    });
  }
  const parCreateur = Object.fromEntries(Object.entries(items).filter(([c]) => !exclus.has(c)).map(([c, arr]) => [c, arr.filter((i) => i.classe)]));
  return { projet, items, parCreateur, exclus, contrastes: contrastesProjet(dataDir, config) };
}

// ---------------------------------------------------------------------------------------------
// Tableaux de patterns (sujets, hooks, traits, structures, fins)
// ---------------------------------------------------------------------------------------------

const NIVEAU_LIB = { réplique: "**réplique**", tendance: "tendance", signature: "signature", sous_moyenne: "**sous la moyenne du créateur**", "non concluant": "non concluant" };

/** Lignes d'un axe : une par valeur, niveau de réplication, lift, ↑/↓, utilité, 3 exemples. */
export function lignesAxe(parCreateur, champ, { valeurs = null } = {}) {
  const rep = new Map(replication(parCreateur, champ, { minEffectif: MIN_EFFECTIF }).map((r) => [r.valeur, r]));
  const tous = Object.values(parCreateur).flat().filter((c) => c.lift != null);
  const vals = valeurs ?? [...new Set(tous.map((c) => c[champ]).filter((v) => v != null))];
  const base = vals.map((v) => {
    const arr = tous.filter((c) => c[champ] === v);
    const r = rep.get(v);
    return {
      valeur: v, n: arr.length, nComptes: new Set(arr.map((c) => c.compte)).size, r,
      niveau: r?.niveau ?? (arr.length ? "trop peu" : "—"), ratio: r?.ratioMedian ?? null,
      sup: r?.totalSup ?? 0, inf: r?.totalInf ?? 0, nCreateurs: r?.nCreateurs ?? 0,
      liftMedian: mediane(arr.map((c) => c.lift)), enreg: ratioPar(arr, "enregistrements"), partages: ratioPar(arr, "partages"),
      exemples: [...arr].sort((a, b) => b.lift - a.lift).slice(0, 3),
    };
  });
  const RANG = { réplique: 5, tendance: 4, signature: 3, "non concluant": 2, "trop peu": 1, sous_moyenne: 0, "—": -1 };
  return base.sort((a, b) => RANG[b.niveau] - RANG[a.niveau] || (b.ratio ?? 0) - (a.ratio ?? 0) || b.n - a.n);
}

function tableAxe(lignes, { titreValeur = "Catégorie", global }) {
  const L = [`| ${titreValeur} | Niveau | Lift (médian intra-créateur) | ↑ / ↓ créateurs | n (comptes) | Lift médian brut | Enreg./vues | Partages/vues | Exemples |`, "|---|---|---|---|---|---|---|---|---|"];
  for (const l of lignes) {
    L.push(`| ${esc(l.valeur)} | ${NIVEAU_LIB[l.niveau] ?? l.niveau} | ${fx(l.ratio)} | ${l.nCreateurs ? `${l.sup} ↑ / ${l.inf} ↓ (sur ${l.nCreateurs})` : "—"} | ${l.n} (${l.nComptes}) | ${fx(l.liftMedian)} | ${p2(l.enreg)} | ${p2(l.partages)} | ${l.exemples.map(lienMd).join(", ")} |`);
  }
  if (global) L.push(`| *toutes* | | | | ${global.n} | ${fx(global.lift)} | ${p2(global.enreg)} | ${p2(global.partages)} | |`);
  return L;
}

// ---------------------------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------------------------

export function rapportFinal({ dataDir, config, projetDir, aujourdhui = new Date(), incidents = [] }) {
  const notes = lireSi(join(projetDir, "notes-arret2.json"), { resume: [], lectures: {} });
  const D = rassemblerFormat(dataDir, config);
  const { projet, items, parCreateur, exclus } = D;
  const tousClasses = Object.values(parCreateur).flat();
  const global = { n: tousClasses.length, lift: mediane(tousClasses.map((c) => c.lift).filter((x) => x != null)), enreg: ratioPar(tousClasses, "enregistrements"), partages: ratioPar(tousClasses, "partages") };
  const grille = lireSi(join(dataDir, "grille-validee.json")).grille;
  const L = [`# Projet « ${config.niche.nom} » — rapport final (Arrêt 2)`, ""];
  const nVideos = projet.comptes.reduce((s, x) => s + x.contenus.length, 0);
  L.push(`${projet.comptes.length} comptes, ${nVideos} vidéos au format (${tousClasses.length} dans le calcul de lift : ${Object.keys(parCreateur).length} comptes, ${[...exclus].join(", ") || "aucun"} exclu). Lift = vues / médiane glissante des ${config.pilote.medianeGlissanteN} vidéos voisines du même compte ; réplication en deux moitiés de comptes (tri alphabétique), lift intra-créateur compté seulement si ≥ ${MIN_EFFECTIF} vidéos des deux côtés. Rédigé le ${aujourdhui.toISOString().slice(0, 10)}.`, "");
  L.push("**Niveaux** : *réplique* = dans chaque moitié, ≥ 2 comptes où la catégorie surperforme et plus de ↑ que de ↓, lift médian > 1 ; *tendance* = ≥ 4 comptes, ≥ 60 % ↑ ; *sous la moyenne du créateur* = ≥ 4 comptes, ≥ 60 % ↓ ; *signature* = un seul compte, lift ≥ ×2 ; *non concluant* sinon ; *trop peu* = aucun compte n'a 5 vidéos de chaque côté.", "");
  const etendues = projet.comptes.map((x) => { const t = x.contenus.map((c) => c.dateMs).sort((a, b) => a - b); return (t.at(-1) - t[0]) / 86_400_000; });
  L.push(`**Fraîcheur non mesurable** : les ${config.collecte.contenusParCompte} dernières vidéos d'un compte couvrent ${n1d(mediane(etendues), 0)} jours en médiane (de ${n1d(Math.min(...etendues), 0)} à ${n1d(Math.max(...etendues), 0)}), alors que les fenêtres de fraîcheur de Kairn sont 0–30, 30–90 et 90–365 jours. Colonne retirée plutôt que publiée vide de sens. Le lift médian brut d'ensemble est sous ×1 (${fx(global.lift)}) : les vidéos de moins de 7 jours, encore en croissance, tirent la médiane vers le bas ; c'est pourquoi on lit le lift intra-créateur (catégorie contre reste du même compte), pas le lift brut.`, "");

  // 1. Résumé
  L.push("## 1. Résumé", "", ...(notes.resume?.length ? notes.resume.map((x) => `- ${x}`) : ["*(à rédiger après lecture : projets/lapiedetective/notes-arret2.json)*"]), "");

  // 2. Sujets (+ angles)
  L.push("## 2. Sujets", "", ...tableAxe(lignesAxe(parCreateur, "sujet"), { titreValeur: "Famille de sujet", global }), "");
  if (notes.lectures?.sujets) L.push(...notes.lectures.sujets.map((x) => `- ${x}`), "");
  L.push("### Angles", "", ...tableAxe(lignesAxe(parCreateur, "angle"), { titreValeur: "Angle" }), "");

  // 3. Hooks et traits
  L.push("## 3. Hooks et traits", "", "### Hook verbal (première phrase)", "", ...tableAxe(lignesAxe(parCreateur, "hook_verbal"), { titreValeur: "Hook verbal" }), "");
  L.push("### Hook visuel (première image)", "", ...tableAxe(lignesAxe(parCreateur, "hook_visuel"), { titreValeur: "Hook visuel" }), "");
  L.push("### Traits (vidéos AVEC le trait, comparées à celles sans, chez le même compte)", "");
  const lignesTraits = Object.entries(TRAITS_CLES).map(([k, lib]) => {
    const l = lignesAxe(parCreateur, k, { valeurs: [true] })[0];
    const part = tousClasses.length ? tousClasses.filter((c) => c[k] === true).length / tousClasses.length : null;
    return { ...l, valeur: `${lib} (${p0(part)} des vidéos)` };
  });
  L.push(...tableAxe(lignesTraits, { titreValeur: "Trait" }), "");
  if (notes.lectures?.hooks) L.push(...notes.lectures.hooks.map((x) => `- ${x}`), "");

  // 4. Structures et fins
  L.push("## 4. Structures et fins", "", "### Structure narrative", "", ...tableAxe(lignesAxe(parCreateur, "structure"), { titreValeur: "Structure" }), "");
  L.push("### Fin", "", ...tableAxe(lignesAxe(parCreateur, "fin"), { titreValeur: "Fin" }), "");
  const autres = AXES.map((a) => { const n = tousClasses.filter((c) => /^autre$/i.test(c[a] ?? "")).length; return `${a} ${p0(tousClasses.length ? n / tousClasses.length : null)}`; });
  L.push(`*Part de « autre » au classement (passe 2) : ${autres.join(", ")}.*`, "");
  if (notes.lectures?.structures) L.push(...notes.lectures.structures.map((x) => `- ${x}`), "");

  // 5. Sujets demandés en commentaires
  const t4 = chargerDossier(dataDir, "t4");
  const nComs = Object.values(t4).reduce((s, o) => s + (o.nCommentaires ?? 0), 0);
  const cats = {};
  for (const o of Object.values(t4)) for (const c of o.commentaires ?? []) cats[c.categorie] = (cats[c.categorie] ?? 0) + 1;
  const sd = sujetsDemandes(dataDir);
  L.push("## 5. Sujets demandés en commentaires", "", `${Object.keys(t4).length} vidéos contrastées avec commentaires classés (${nComs} commentaires, les plus likés d'abord). Répartition : ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${p0(v / Math.max(1, nComs))}`).join(", ")}.`, "");
  const coteDe = (id) => { for (const [c, v] of Object.entries(D.contrastes)) { if (v.hauts.includes(id)) return "haut"; if (v.bas.includes(id)) return "bas"; } return null; };
  const partDemande = (cote) => { let d = 0, t = 0; for (const o of Object.values(t4)) if (coteDe(o.id) === cote) { t += o.commentaires?.length ?? 0; d += (o.commentaires ?? []).filter((c) => c.categorie === "demande_sujet").length; } return t ? d / t : null; };
  L.push(`Part de demandes de sujet : réussites (20 % du haut) ${p0(partDemande("haut"))}, flops (20 % du bas) ${p0(partDemande("bas"))}.`, "");
  if (sd.length) {
    L.push("| Sujet demandé | Demandes | Comptes d'origine |", "|---|---|---|");
    for (const s of sd.slice(0, 40)) L.push(`| ${esc(s.sujet)} | ${s.n} | ${s.comptes.join(", ")} |`);
    if (sd.length > 40) L.push(`| *… ${sd.length - 40} autres sujets demandés une fois* | | |`);
  } else L.push("*Aucun sujet demandé relevé.*");
  L.push("");
  if (notes.lectures?.commentaires) L.push(...notes.lectures.commentaires.map((x) => `- ${x}`), "");

  // 6. Recette technique
  L.push(...recetteTechnique(dataDir, config, D, notes), "");

  // 7. Trajectoires
  L.push(...trajectoires(dataDir, config, D, notes), "");

  // 8. Fiches d'identité
  L.push("## 8. Fiches d'identité", "", "Descriptions (Sonnet 5.5, 6 images de 4 vidéos — 2 réussites, 2 flops —, avatar, bio, transcription d'une réussite). Pas des prompts de copie.", "");
  const fichesO = chargerDossier(dataDir, "fiches");
  for (const x of projet.comptes) {
    const f = fichesO[x.compte]?.valeur;
    const a = x.bruts.values().next().value?.authorMeta ?? {};
    L.push(`### @${x.compte}${a.nickName ? ` — ${esc(a.nickName)}` : ""} (${ent(a.fans)} abonnés)`, "");
    if (!f) { L.push("*Fiche non produite.*", ""); continue; }
    L.push(`- **Personnage** : ${esc(f.personnage.qui)} — ${esc(f.personnage.trait_de_caractere)} ; tenue : ${esc(f.personnage.tenue)} ; éléments fixes : ${esc(f.personnage.elements_fixes)}`);
    L.push(`- **Style d'image** : ${esc(f.style_image)} **Palette** : ${esc(f.palette)}`);
    L.push(`- **Décors** : ${esc(f.decors)}`, `- **Voix et ton** : ${esc(f.voix_et_ton)}`, `- **Sous-titres** : ${esc(f.sous_titres)}`, `- **Musique** : ${esc(f.musique)}`);
    L.push(`- **Reconnaissable en une seconde** : ${esc(f.reconnaissable_en_une_seconde)}`, `- **Cohérence du personnage** : ${esc(f.coherence_du_personnage)}`);
    const da = x.etat.da?.changements ?? [];
    if (da.length) L.push(`- **Changements de DA** : ${da.map((c) => `${c.de} → ${c.vers} le ${c.date}`).join(" ; ")} (effet sur les vues : §7).`);
    L.push(`- *Sources : ${fichesO[x.compte].images} images${fichesO[x.compte].avatar ? " dont l'avatar" : " (avatar indisponible)"}.*`, "");
  }

  // 9. Monétisation
  L.push(...monetisationMd(dataDir, config, D, notes), "");

  // 10. Compléments
  L.push(...complements(dataDir, config, D, notes), "");

  // 11. Comptes écartés ou partiels
  L.push("## 11. Comptes écartés ou partiels", "");
  for (const x of projet.comptes) {
    const raisons = [];
    if (x.etat.exclusLift) raisons.push(`**trop_peu** (${x.etat.auFormat} vidéos au format < ${config.format.seuilTropPeu}) : exclu du lift et des contrastés, gardé dans les trajectoires, la recette, les fiches et la monétisation`);
    if (x.etat.periode.changement) raisons.push(`changement de format (${x.etat.periode.sens}), période gardée ${x.etat.periode.garde.length} vidéos`);
    if (x.historiqueComplet) raisons.push(`historique complet (${x.etat.total} vidéos)`);
    if (x.contenus.length < config.collecte.contenusParCompte && !x.historiqueComplet) raisons.push(`${x.contenus.length} vidéos au format sur ${config.collecte.contenusParCompte}`);
    if (raisons.length) L.push(`- **${x.compte}** : ${raisons.join(" ; ")}.`);
  }
  const nHors = projet.comptes.reduce((s, x) => s + x.etat.formats.hors_format, 0);
  const nVar = projet.comptes.reduce((s, x) => s + x.etat.formats.variante, 0);
  const comparables = projet.comptes.filter((x) => x.etat.variantesComparables).map((x) => x.compte);
  L.push(`- Vidéos hors format : ${nHors}. Variantes : ${nVar}, gardées avec leur étiquette ; ${comparables.length ? `comparées aux conformes chez ${comparables.join(", ")}` : `aucun compte n'en a ${config.format.variantesMin} (minimum pour les comparer aux conformes)`}.`);
  if (notes.lectures?.partiels) L.push(...notes.lectures.partiels.map((x) => `- ${x}`));
  if (incidents.length) L.push("", "Incidents de l'exécution :", ...incidents.map((i) => `- ${i}`));
  L.push("");

  // 12. Coût réel
  const couts = lireSi(join(dataDir, "couts.json"), []);
  const fam = couts.reduce((a, e) => ({ apify: a.apify + (e.apify ?? 0), modeles: a.modeles + (e.modeles ?? 0), groq: a.groq + (e.groq ?? 0) }), { apify: 0, modeles: 0, groq: 0 });
  const parEtape = {};
  for (const e of couts) { const k = e.etape ?? e.note ?? "collecte (avant journal par étape)"; parEtape[k] = (parEtape[k] ?? 0) + (e.apify ?? 0) + (e.modeles ?? 0) + (e.groq ?? 0); }
  L.push("## 12. Coût réel", "", `**Total ${n1d(fam.apify + fam.modeles + fam.groq, 2)} $** : Apify ${n1d(fam.apify, 2)} $ / plafond ${config.plafonds.apifyUsd} $ ; OpenRouter ${n1d(fam.modeles + fam.groq, 2)} $ / plafond ${config.plafonds.openrouterUsd} $ (modèles ${n1d(fam.modeles, 2)} $, transcription ${n1d(fam.groq, 2)} $).`, "", "| Étape | Coût |", "|---|---|");
  for (const [k, v] of Object.entries(parEtape).filter(([, v]) => v > 0.0005).sort((a, b) => b[1] - a[1])) L.push(`| ${esc(k)} | ${n1d(v, 3)} $ |`);
  L.push("");
  const resume = `Coût cumulé : Apify ${n1d(fam.apify, 2)} $ / ${config.plafonds.apifyUsd} $, OpenRouter ${n1d(fam.modeles + fam.groq, 2)} $ / ${config.plafonds.openrouterUsd} $.`;
  return { md: L.join("\n"), resume, donnees: D };
}

// ---------------------------------------------------------------------------------------------
// §6 Recette technique
// ---------------------------------------------------------------------------------------------

function recetteTechnique(dataDir, config, D, notes) {
  const { projet, items } = D;
  const n2 = chargerDossier(dataDir, "niveau2");
  const n3 = chargerDossier(dataDir, "niveau3");
  const phash = lireSi(join(dataDir, "rythme", "phash.json"), {});
  const eta = lireSi(join(dataDir, "rythme", "etalonnage.json"));
  const fiable = eta?.retenu?.methode && eta.retenu.methode !== "manuel";
  const lignes = [];
  for (const x of projet.comptes) for (const it of items[x.compte]) {
    const a = lireAnalyse(dataDir, it.id) ?? {};
    const b = x.bruts.get(it.id) ?? {};
    const s = n2[it.id]?.valeur;
    lignes.push({
      compte: x.compte, reussite: it.statut === "reussite", duree: a.duree_s ?? it.duree, mots: a.debit?.mots ?? null, debit: a.debit?.motsParSeconde ?? null,
      chgS: phash[it.id]?.parSeconde ?? null, intervalle: phash[it.id]?.intervalleMedianS ?? null,
      sonOriginal: b.musicMeta ? b.musicMeta.musicOriginal === true : null, son: b.musicMeta ? (b.musicMeta.musicOriginal ? "son original" : `${b.musicMeta.musicName} — ${b.musicMeta.musicAuthor}`) : null,
      st: s,
    });
  }
  const L = ["## 6. Recette technique", ""];
  const mesure = (titre, f, d = 1, note = "") => {
    const tous = lignes.map(f), reu = lignes.filter((l) => l.reussite).map(f);
    L.push(`| ${titre}${note} | ${fourchette(tous, d)} | ${fourchette(reu, d)} |`);
  };
  L.push(`Médiane (10e–90e centile) sur ${lignes.length} vidéos au format, et sur les ${lignes.filter((l) => l.reussite).length} réussites (au-dessus de la médiane glissante de leur compte).`, "");
  L.push("| Mesure | Toutes | Réussites |", "|---|---|---|");
  mesure("Durée (s)", (l) => l.duree, 0);
  mesure("Nombre de mots", (l) => l.mots, 0);
  mesure("Débit de la voix (mots/s)", (l) => l.debit, 2);
  mesure("Changements d'image par seconde", (l) => l.chgS, 2, fiable ? "" : " — **non fiable**");
  mesure("Intervalle médian entre deux images (s)", (l) => l.intervalle, 2, fiable ? "" : " — **non fiable**");
  mesure("Mots par écran de sous-titre", (l) => l.st?.mots_par_ecran ?? null, 0);
  L.push("", `- **Plus d'une minute** : ${p0(part(lignes, (l) => l.duree > 60))} des vidéos (${p0(part(lignes.filter((l) => l.reussite), (l) => l.duree > 60))} des réussites) ; effet sur le lift au §10.`);
  L.push(`- **Son** : « son original » du créateur sur ${p0(part(lignes.filter((l) => l.sonOriginal != null), (l) => l.sonOriginal))} des vidéos (réussites ${p0(part(lignes.filter((l) => l.reussite && l.sonOriginal != null), (l) => l.sonOriginal))}). Sons repris les plus fréquents : ${[...lignes.filter((l) => l.sonOriginal === false).reduce((m, l) => m.set(l.son, (m.get(l.son) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s, n]) => `${esc(s)} (${n})`).join(", ") || "—"}.`);
  const st = lignes.map((l) => l.st).filter(Boolean);
  L.push(`- **Sous-titres** (niveau 2, 3 images par vidéo) : présents sur ${p0(part(st, (s) => s.sous_titres_presents))} ; position ${mode(st.map((s) => s.position))} (${p0(part(st, (s) => s.position === "centre"))} au centre) ; police grasse ${p0(part(st, (s) => s.police_grasse))}, majuscules ${p0(part(st, (s) => s.majuscules))}, contour ou ombre ${p0(part(st, (s) => s.contour_ou_ombre))} ; mot mis en avant en couleur ${p0(part(st, (s) => s.couleur_mot_en_avant))} (couleur la plus fréquente : ${mode(st.map((s) => s.couleur_mot_en_avant?.toLowerCase()))}).`);
  // Rythme : étalonnage
  L.push("", "### Rythme des images : fiabilité", "");
  if (eta) {
    const man = eta.manuel;
    const ref = Object.entries(man).map(([id, m]) => m / eta.fenetreS);
    L.push(`Étalonnage sur 5 vidéos comptées à la main (0–${eta.fenetreS} s, 4 images/s ; règle : écart < 20 % sur les 5). **Hash perceptuel** : pire écart ${p0(eta.phash.pire)} (${Object.entries(eta.phash.parVideo).map(([id, v]) => `${v.n}/${man[id]}`).join(", ")}). **Méthode hybride** (planches numérotées + modèle vision, du moins cher au plus cher) : ${eta.vision.map((v) => `${v.id} ${v.pire == null ? "erreur" : p0(v.pire)}`).join(", ")}. Coût de l'étalonnage : ${n1d(eta.coutEtalonnage, 2)} $.`);
    if (!fiable) L.push("", `**Aucune méthode ne passe → comptages manuels comme référence, mesure automatique marquée « non fiable ».** Référence manuelle : ${fourchette(ref, 2)} changement/s (soit une nouvelle image toutes les ${n1d(1 / mediane(ref), 1)} s en médiane ; de ${n1d(Math.min(...ref), 2)} à ${n1d(Math.max(...ref), 2)}/s selon le compte). Les colonnes « non fiables » viennent du hash perceptuel (juste à ±20 % sur les montages à images franches et à fondus, il sous-compte de moitié un montage dynamique comme celui de monsieur_pourquoi).`);
    L.push("", "| Compte (vidéo de référence) | Manuel (20 s) | Changements/s |", "|---|---|---|");
    const compteDe = { "7688609797343612193": "loeil.du.hibou4", "7687188233620426017": "cacestle", "7669476992525339937": "tincelle.mentale", "7691983418027937056": "poorclean", "7685087901914238241": "monsieur_pourquoi" };
    for (const [id, m] of Object.entries(man)) L.push(`| ${compteDe[id] ?? id} | ${m} | ${n1d(m / eta.fenetreS, 2)} |`);
  }
  // Par compte
  L.push("", "### Par compte", "", `| Compte | Durée (s) | Débit (mots/s) | Changements/s${fiable ? "" : " (non fiable)"} | Son original | Sous-titres (mots/écran, position, mot en avant) |`, "|---|---|---|---|---|---|");
  for (const x of projet.comptes) {
    const l = lignes.filter((y) => y.compte === x.compte);
    const s = l.map((y) => y.st).filter(Boolean);
    L.push(`| ${x.compte} | ${n1d(mediane(l.map((y) => y.duree).filter(Boolean)), 0)} | ${n1d(mediane(l.map((y) => y.debit).filter(Boolean)), 2)} | ${n1d(mediane(l.map((y) => y.chgS).filter((v) => v != null)), 2)} | ${p0(part(l.filter((y) => y.sonOriginal != null), (y) => y.sonOriginal))} | ${n1d(mediane(s.map((y) => y.mots_par_ecran)), 0)}, ${mode(s.map((y) => y.position))}, ${mode(s.map((y) => y.couleur_mot_en_avant?.toLowerCase())) || "—"} |`);
  }
  // Niveau 3 (contrastés)
  const v3 = Object.values(n3);
  if (v3.length) {
    const cote = (c) => v3.filter((o) => o.cote === c);
    const stat = (arr) => {
      const segs = arr.flatMap((o) => o.chronologie ?? []);
      const liens = (k) => part(segs, (s) => s.lien === k);
      const dur = arr.map((o) => { const ch = o.chronologie ?? []; return ch.length ? Math.max(...ch.map((s) => s.fin_s)) : null; });
      return {
        n: arr.length, litt: liens("illustration_litterale"), meta: liens("metaphore"), comique: liens("decalage_comique"), perso: part(segs, (s) => s.personnage_present),
        relancesMin: mediane(arr.map((o, i) => (dur[i] ? (o.relances?.length ?? 0) / (dur[i] / 60) : null)).filter((v) => v != null)),
        synth: part(arr, (o) => o.voix?.type === "synthetique"), musique: part(arr, (o) => o.musique?.presente),
        premiereRelance: mediane(arr.map((o) => o.relances?.[0]?.seconde).filter((v) => v != null)),
      };
    };
    const h = stat(cote("haut")), b = stat(cote("bas"));
    L.push("", "### Décomposition des contrastés (niveau 3, qwen-omni sur la vidéo)", "", "| | Réussites (20 % du haut) | Flops (20 % du bas) |", "|---|---|---|");
    L.push(`| Vidéos | ${h.n} | ${b.n} |`, `| Image = illustration littérale de la phrase | ${p0(h.litt)} | ${p0(b.litt)} |`, `| Image = métaphore | ${p0(h.meta)} | ${p0(b.meta)} |`, `| Image = décalage comique | ${p0(h.comique)} | ${p0(b.comique)} |`);
    L.push(`| Personnage à l'image (part des plans) | ${p0(h.perso)} | ${p0(b.perso)} |`, `| Relances par minute (médiane) | ${n1d(h.relancesMin, 1)} | ${n1d(b.relancesMin, 1)} |`, `| Première relance (s, médiane) | ${n1d(h.premiereRelance, 0)} | ${n1d(b.premiereRelance, 0)} |`, `| Voix synthétique | ${p0(h.synth)} | ${p0(b.synth)} |`, `| Musique présente | ${p0(h.musique)} | ${p0(b.musique)} |`);
    const tons = mode(v3.map((o) => o.voix?.ton?.toLowerCase()));
    L.push("", `Ton de voix le plus fréquent : ${esc(tons)}. Types de relances : ${Object.entries(v3.flatMap((o) => o.relances ?? []).reduce((m, r) => ((m[r.type] = (m[r.type] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}.`);
  }
  if (notes.lectures?.recette) L.push("", ...notes.lectures.recette.map((x) => `- ${x}`));
  return L;
}

// ---------------------------------------------------------------------------------------------
// §7.4 Trajectoires
// ---------------------------------------------------------------------------------------------

function trajectoires(dataDir, config, D, notes) {
  const { projet, items } = D;
  const etiq = lireSi(join(dataDir, "sorties", "decollage-etiquettes.json"), {});
  const L = ["## 7. Trajectoires et démarrages rapides", ""];
  L.push(`Courbe = vues dans l'ordre de publication (échelle log, un caractère par vidéo) : 10 premières vidéos (métadonnées seules) pour les comptes à historique long, tout l'historique sinon. **Décollage** = première vidéo à ≥ ×${config.format.decollageRatio} la médiane de ses ${config.format.decollageVoisins} voisines de chaque côté. **Démarrage rapide** (règle durcie le 04/10) = une des ${config.format.demarrageRapidePremieres ?? 10} premières vidéos a fait au moins la médiane ACTUELLE du compte (ses ${config.collecte.contenusParCompte} dernières vidéos).`, "");
  L.push("| Compte | Source | Courbe | Décollage (rang, date, vues, ×) | Étiquettes du décollage | Démarrage rapide (rang, vues / médiane actuelle) |", "|---|---|---|---|---|---|");
  let nSignales = 0;
  for (const x of projet.comptes) {
    const t = x.etat.trajectoire;
    if (!t?.source) { L.push(`| ${x.compte} | — | — | — | — | — |`); continue; }
    const dec = t.decollage ? `[n° ${t.decollage.rang}](${t.decollage.lien}), ${t.decollage.date}, ${ent(t.decollage.vues)}, ×${n1d(t.decollage.rapport, 1)}` : "aucun";
    const e = etiq[x.compte];
    const et = e ? `${esc(e.sujet)} / ${esc(e.hook_verbal)} / ${esc(e.structure)}${e.source === "légende seule" ? " *(légende seule)*" : ""}` : "—";
    const dr = t.demarrage;
    if (t.demarrageRapide) nSignales++;
    const drTxt = dr?.signale ? `**oui** : [n° ${dr.rang}](${dr.lien}), ${ent(dr.vues)} vues / ${ent(dr.mediane)}` : `non (médiane ${ent(dr?.mediane)})`;
    L.push(`| ${x.compte} | ${t.source === "historique_complet" ? `historique complet (${t.n})` : `${t.n} premières`} | \`${sparkline(t.vues.map((v) => v.vues))}\` | ${dec} | ${et} | ${drTxt} |`);
  }
  L.push("", `**${nSignales} comptes sur ${projet.comptes.length} signalés en démarrage rapide.**`);
  // Ce qui a changé ensuite : cadence des premières vs récente, DA (expérience naturelle).
  L.push("", "### Ce qui a changé ensuite", "", "| Compte | Vidéos/sem. (10 premières → 30 dernières) | Vues médianes (10 premières → 30 dernières) | Versions de DA : lift médian par version |", "|---|---|---|---|");
  for (const x of projet.comptes) {
    const p = lireSi(join(dataDir, "premieres", `${x.compte}.json`));
    const premieres = x.historiqueComplet ? [...x.tous].sort((a, b) => a.dateMs - b.dateMs).slice(0, 10) : p?.contenus ?? [];
    const recentes = [...x.tous].sort((a, b) => b.dateMs - a.dateMs).slice(0, 30);
    const cP = cadence(premieres.map((c) => c.dateMs)), cR = cadence(recentes.map((c) => c.dateMs));
    const vers = x.etat.da?.versions ?? {};
    const parV = {};
    for (const it of items[x.compte]) { const v = vers[it.id]; if (v && it.lift != null) (parV[v] ??= []).push(it.lift); }
    const daTxt = Object.keys(parV).length > 1 ? Object.entries(parV).sort().map(([v, l]) => `${v} ${fx(mediane(l))} (n ${l.length})`).join(" → ") : "une seule version";
    L.push(`| ${x.compte} | ${n1d(cP.parSemaine, 1)} → ${n1d(cR.parSemaine, 1)} | ${ent(mediane(premieres.map((c) => c.metriques?.vues ?? 0)))} → ${ent(mediane(recentes.map((c) => c.metriques?.vues ?? 0)))} | ${daTxt} |`);
  }
  if (notes.lectures?.trajectoires) L.push("", ...notes.lectures.trajectoires.map((x) => `- ${x}`));
  return L;
}

// ---------------------------------------------------------------------------------------------
// §7.6 Monétisation
// ---------------------------------------------------------------------------------------------

function monetisationMd(dataDir, config, D, notes) {
  const { projet, items } = D;
  const mon = monetisationFinale(dataDir);
  const L = ["## 9. Monétisation", ""];
  const lignes = [];
  const parCompte = {};
  for (const x of projet.comptes) {
    const a = x.bruts.values().next().value?.authorMeta ?? {};
    const vids = x.tous.map((c) => ({ c, m: mon[c.id] ?? { type: "aucune" } }));
    const mon_ = vids.filter((v) => v.m.type !== "aucune");
    const types = mon_.reduce((m, v) => ((m[v.m.type] = (m[v.m.type] ?? 0) + 1), m), {});
    const marques = [...new Set(mon_.map((v) => v.m.marque).filter(Boolean))];
    const secteurs = [...new Set(mon_.map((v) => v.m.secteur).filter(Boolean))];
    // Effet sur les vues : lift médian des vidéos monétisées (hors aucune) / des autres, même compte.
    const it = items[x.compte].filter((i) => i.lift != null);
    const dans = it.filter((i) => (mon[i.id]?.type ?? "aucune") !== "aucune");
    const hors = it.filter((i) => (mon[i.id]?.type ?? "aucune") === "aucune");
    const effet = dans.length && hors.length ? ratioLift(dans, hors) : null;
    const cb = contactsBio(a.signature ?? "");
    parCompte[x.compte] = { a, n: vids.length, nMon: mon_.length, types, marques, secteurs, effet, nDans: dans.length, lienBio: a.bioLink ?? "", typeLien: typeLienBio(a.bioLink ?? ""), cb, exemples: mon_.slice(0, 3) };
    lignes.push(x.compte);
  }
  const avec = (t) => Object.entries(parCompte).filter(([, p]) => (p.types[t] ?? 0) > 0).map(([c]) => c);
  const declares = avec("partenariat_declare"), probables = avec("partenariat_probable"), affil = avec("affiliation_code_promo"), auto = avec("auto_promo");
  const sponsors = [...new Set([...declares, ...probables])];
  L.push(`Sur ${projet.comptes.length} comptes : **${sponsors.length} avec des sponsors** (partenariat déclaré : ${declares.length}, probable : ${probables.length}), **${affil.length} avec de l'affiliation ou un code promo**, **${auto.length} en auto-promotion** (produit, guide, formation ou autre compte du créateur). Sources : label commercial des métadonnées (isAd / isSponsored : ${projet.comptes.reduce((s, x) => s + x.tous.filter((c) => x.bruts.get(c.id)?.isAd || x.bruts.get(c.id)?.isSponsored).length, 0)} vidéos), légende, transcription, logos vus au niveau 2 ; vidéos avec indice vérifiées par Luna (marque, secteur, citation).`, "");
  L.push("| Compte | Vidéos monétisées | Types | Marques / produits | Secteurs | Effet sur les vues (lift médian monétisées / autres) | Bio : lien, contact |", "|---|---|---|---|---|---|---|");
  for (const c of lignes) {
    const p = parCompte[c];
    L.push(`| ${c} | ${p.nMon} / ${p.n} (${p0(p.nMon / Math.max(1, p.n))}) | ${Object.entries(p.types).map(([k, v]) => `${k} ${v}`).join(", ") || "—"} | ${esc(p.marques.join(", ")) || "—"} | ${esc(p.secteurs.join(", ")) || "—"} | ${p.nDans >= 3 ? `${fx(p.effet)} (n ${p.nDans})` : p.nDans ? `trop peu (n ${p.nDans})` : "—"} | ${p.lienBio ? `${p.typeLien} (${esc(p.lienBio.replace(/^https?:\/\//, "").slice(0, 50))})` : "aucun lien"}${p.cb.email ? ", e-mail" : ""}${p.cb.collab ? ", mention collab/pro" : ""} |`);
  }
  // Marques et secteurs, tous comptes
  const toutes = Object.entries(mon).filter(([, m]) => m.type !== "aucune");
  const marques = toutes.reduce((m, [, v]) => { if (v.marque) { const k = v.marque.trim(); (m[k] ??= { n: 0, comptes: new Set(), secteur: v.secteur }).n++; m[k].comptes.add(v.compte); } return m; }, {});
  L.push("", "### Marques et secteurs", "", "| Marque / produit | Vidéos | Comptes | Secteur |", "|---|---|---|---|");
  for (const [k, v] of Object.entries(marques).sort((a, b) => b[1].n - a[1].n)) L.push(`| ${esc(k)} | ${v.n} | ${[...v.comptes].join(", ")} | ${esc(v.secteur)} |`);
  const totalVids = projet.comptes.reduce((s, x) => s + x.tous.length, 0);
  L.push("", `**Fréquence** : ${toutes.length} vidéos monétisées sur ${totalVids} (${p0(toutes.length / Math.max(1, totalVids))}).`);
  const effets = Object.values(parCompte).filter((p) => p.nDans >= 3 && p.effet != null);
  L.push(`**Effet sur les vues** : sur les ${effets.length} comptes qui ont au moins 3 vidéos monétisées, lift médian des monétisées rapporté aux autres : ${effets.map((p) => fx(p.effet)).join(", ") || "—"} (médiane ${fx(mediane(effets.map((p) => p.effet)))}).`);
  // Réseau : même lien de bio (domaine + 1er segment), même marque.
  L.push("", "### Signes de réseau de comptes", "");
  const cleLien = (u) => { try { const x = new URL(u); return `${x.host}/${x.pathname.split("/").filter(Boolean)[0] ?? ""}`; } catch { return null; } };
  const parLien = {};
  for (const [c, p] of Object.entries(parCompte)) { const k = cleLien(p.lienBio); if (k) (parLien[k] ??= []).push(c); }
  const memeLien = Object.entries(parLien).filter(([, cs]) => cs.length > 1);
  const memeMarque = Object.entries(marques).filter(([, v]) => v.comptes.size > 1);
  L.push(memeLien.length ? memeLien.map(([k, cs]) => `- Même lien de bio \`${k}\` : ${cs.join(", ")}.`).join("\n") : "- Aucun lien de bio partagé entre deux comptes.");
  L.push(memeMarque.length ? memeMarque.map(([k, v]) => `- Même marque « ${k} » : ${[...v.comptes].join(", ")}.`).join("\n") : "- Aucune marque commune à deux comptes.");
  // Même modèle de légende : jeu de hashtags présents sur ≥ 80 % des vidéos du compte, identique d'un compte à l'autre.
  const parModele = {};
  for (const x of projet.comptes) {
    const freq = x.tous.flatMap((c) => [...new Set(hashtags(c.texte))]).reduce((m, h) => m.set(h, (m.get(h) ?? 0) + 1), new Map());
    const fixes = [...freq].filter(([, n]) => n >= 0.8 * x.tous.length).map(([h]) => `#${h}`).sort();
    if (fixes.length >= 2) (parModele[fixes.join(" ")] ??= []).push(`${x.compte} (légende médiane ${ent(mediane(x.tous.map((c) => (c.texte ?? "").length)))} car.)`);
  }
  const memesModeles = Object.entries(parModele).filter(([, cs]) => cs.length > 1);
  L.push(memesModeles.length ? memesModeles.map(([k, cs]) => `- Même modèle de légende (\`${k}\` sur ≥ 80 % des vidéos) : ${cs.join(", ")}.`).join("\n") : "- Aucun modèle de légende commun.");
  const boutiques = Object.entries(parCompte).filter(([, p]) => /beacons\.ai/.test(p.lienBio)).map(([c, p]) => `${c} (${cleLien(p.lienBio)})`);
  if (boutiques.length > 1) L.push(`- Même plateforme de boutique (Beacons) : ${boutiques.join(", ")}.`);
  L.push("- Liens de bio : " + Object.entries(parCompte).filter(([, p]) => p.lienBio).map(([c, p]) => `${c} → ${esc(p.lienBio.replace(/^https?:\/\//, "").slice(0, 60))}`).join(" ; ") + ".");
  if (notes.lectures?.monetisation) L.push("", ...notes.lectures.monetisation.map((x) => `- ${x}`));
  return L;
}

// ---------------------------------------------------------------------------------------------
// §7.7 Compléments
// ---------------------------------------------------------------------------------------------

/** Corrélation de rang (Spearman) entre deux séries de même longueur ; null si < 4 points. Pur. */
export function spearman(x, y) {
  const n = x.length;
  if (n < 4) return null;
  const rangs = (v) => { const o = v.map((val, i) => ({ val, i })).sort((a, b) => a.val - b.val); const r = []; o.forEach((e, k) => { r[e.i] = k + 1; }); return r; };
  const rx = rangs(x), ry = rangs(y);
  const d2 = rx.reduce((s, r, i) => s + (r - ry[i]) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}

function complements(dataDir, config, D, notes) {
  const { projet, items } = D;
  const L = ["## 10. Compléments", "", "### Cadence et croissance", ""];
  L.push("| Compte | Vidéos/sem. (30 dernières) | Régularité (CV des écarts) | Jour / heure les plus fréquents (Paris) | Abonnés | Âge du compte (j) | Abonnés / jour | Vues médianes (30 dernières) | Vidéos au total |", "|---|---|---|---|---|---|---|---|---|");
  const ser = [];
  for (const x of projet.comptes) {
    const a = x.bruts.values().next().value?.authorMeta ?? {};
    const recentes = [...x.tous].sort((p, q) => q.dateMs - p.dateMs).slice(0, 30);
    const cd = cadence(recentes.map((c) => c.dateMs));
    const age = a.createTime ? (Date.now() - a.createTime * 1000) / 86_400_000 : null;
    const vm = mediane(recentes.map((c) => c.metriques?.vues ?? 0));
    const jour = Object.entries(cd.jours).sort((p, q) => q[1] - p[1])[0]?.[0] ?? "—";
    const heure = Object.entries(cd.heures).sort((p, q) => q[1] - p[1])[0]?.[0];
    ser.push({ compte: x.compte, cad: cd.parSemaine, croiss: age ? a.fans / age : null, vm });
    L.push(`| ${x.compte} | ${n1d(cd.parSemaine, 1)} | ${n1d(cd.regularite, 2)} | ${jour} / ${heure ?? "—"} h | ${ent(a.fans)} | ${ent(age)} | ${ent(age ? a.fans / age : null)} | ${ent(vm)} | ${ent(a.video)} |`);
  }
  const ok = ser.filter((s) => s.cad != null && s.croiss != null);
  L.push("", `Corrélation de rang (Spearman, ${ok.length} comptes) entre la cadence et les abonnés gagnés par jour : ${n1d(spearman(ok.map((s) => s.cad), ok.map((s) => s.croiss)), 2)} ; entre la cadence et les vues médianes : ${n1d(spearman(ok.map((s) => s.cad), ok.map((s) => s.vm)), 2)}. (Âge du compte = date de création du compte TikTok, pas de la première vidéo ; 12 points : indicatif.)`);

  // Durée et seuil d'une minute
  L.push("", "### Durée et seuil d'une minute", "", "| Compte | Part > 60 s | Lift médian > 60 s / ≤ 60 s (même compte) |", "|---|---|---|");
  const ratios = [];
  for (const x of projet.comptes) {
    const it = items[x.compte].filter((i) => i.lift != null && i.duree != null);
    const longs = it.filter((i) => i.duree > 60), courts = it.filter((i) => i.duree <= 60);
    const r = longs.length >= MIN_EFFECTIF && courts.length >= MIN_EFFECTIF ? ratioLift(longs, courts) : null;
    if (r != null && !D.exclus.has(x.compte)) ratios.push(r);
    L.push(`| ${x.compte} | ${p0(part(it, (i) => i.duree > 60))} (${longs.length}/${it.length}) | ${r != null ? fx(r) : `trop peu (${longs.length} / ${courts.length})`} |`);
  }
  L.push("", `Sur les ${ratios.length} comptes comparables (≥ ${MIN_EFFECTIF} de chaque côté) : ${ratios.filter((r) => r > 1).length} ↑ / ${ratios.filter((r) => r < 1).length} ↓, médiane ${fx(mediane(ratios))}.`);

  // Label IA
  L.push("", "### Label « contenu généré par IA »", "", "Le label AIGC n'apparaît dans **aucun champ** renvoyé par l'acteur de collecte (clockworks : ni `aigc`, ni `aiGenerated` ; `aiVideoDescription` est toujours vide). **Non mesurable** avec cette collecte : il faudrait un acteur qui expose ce champ, ou une vérification à la main sur l'app.");

  // Séries
  L.push("", "### Séries", "");
  const parties = [];
  for (const x of projet.comptes) for (const it of items[x.compte]) {
    const p = partieSerie(`${it.contenu.texte ?? ""} ${(lireAnalyse(dataDir, it.id)?.texte_complet ?? "").slice(0, 120)}`);
    if (p != null) parties.push({ ...it, partie: p });
  }
  if (parties.length) {
    const un = parties.filter((p) => p.partie === 1), suiv = parties.filter((p) => p.partie > 1);
    L.push(`${parties.length} vidéos numérotées (« partie N », « épisode N », « la suite ») chez ${[...new Set(parties.map((p) => p.compte))].join(", ")} : parties 1 lift médian ${fx(mediane(un.map((p) => p.lift).filter((v) => v != null)))} (n ${un.length}), parties suivantes ${fx(mediane(suiv.map((p) => p.lift).filter((v) => v != null)))} (n ${suiv.length}). Effet sur les abonnés : non mesurable (une seule mesure d'abonnés par compte, pas de série temporelle).`);
    L.push("", ...parties.slice(0, 15).map((p) => `- ${p.compte}, partie ${p.partie} : [lift ×${n1d(p.lift, 1)}](${p.lien}) — ${esc((p.contenu.texte ?? "").slice(0, 80))}`));
  } else L.push("Aucune vidéo numérotée en parties (« partie 2 », « suite », « épisode ») dans la collecte. Les « séries » de ces comptes sont des rubriques (« Explication de… », « Les signes que… ») plutôt que des récits en plusieurs parties : voir le hook « Titre de série » au §3.");

  // Sujets communs
  const com = lireSi(join(dataDir, "sorties", "sujets-communs.json"), { groupes: [] });
  const tousItems = new Map(Object.values(items).flat().map((i) => [i.id, i]));
  L.push("", "### Sujets communs à plusieurs comptes", "", `${com.groupes.length} sujets précis traités par au moins deux comptes (repérés par Sonnet 5.5 sur les sujets du niveau 1, ids vérifiés).`, "");
  for (const g of com.groupes.sort((a, b) => b.ids.length - a.ids.length)) {
    const vids = g.ids.map((id) => tousItems.get(id)).filter(Boolean).sort((a, b) => (b.lift ?? 0) - (a.lift ?? 0));
    L.push(`- **${esc(g.sujet)}** (${g.comptes.length} comptes) : ${vids.map((v) => `[${v.compte} ×${n1d(v.lift, 1)}](${v.lien})`).join(", ")}`);
  }
  if (notes.lectures?.communs) L.push("", ...notes.lectures.communs.map((x) => `- ${x}`));

  // Hashtags et légende
  L.push("", "### Hashtags et légende", "", "| Compte | Hashtags / vidéo (médiane) | Hashtags récurrents | Longueur de légende (car., médiane) | Légendes « cherchables » |", "|---|---|---|---|---|");
  for (const x of projet.comptes) {
    const t = x.tous.map((c) => c.texte ?? "");
    const hs = t.map(hashtags);
    const freq = hs.flat().reduce((m, h) => m.set(h, (m.get(h) ?? 0) + 1), new Map());
    const rec = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, n]) => `#${h} (${n})`).join(" ");
    L.push(`| ${x.compte} | ${n1d(mediane(hs.map((h) => h.length)), 0)} | ${esc(rec) || "—"} | ${ent(mediane(t.map((s) => s.length)))} | ${p0(part(t, legendeCherchable))} |`);
  }
  if (notes.lectures?.complements) L.push("", ...notes.lectures.complements.map((x) => `- ${x}`));
  return L;
}

// ---------------------------------------------------------------------------------------------
// Export des transcriptions des réussites (référence pour écrire les scripts)
// ---------------------------------------------------------------------------------------------

/**
 * Les `n` vidéos au plus fort lift (au plus `parCompte` par compte, comptes exclus du lift mis de côté),
 * triées par lift décroissant. Pur. `items` : map compte → items classés (rassemblerFormat).
 */
export function meilleuresReussites(parCreateur, { n = 20, parCompte = 3 } = {}) {
  const tri = Object.values(parCreateur).flat().filter((c) => c.lift != null).sort((a, b) => b.lift - a.lift);
  const pris = [], parC = {};
  for (const c of tri) {
    if (pris.length >= n) break;
    if ((parC[c.compte] ?? 0) >= parCompte) continue;
    parC[c.compte] = (parC[c.compte] ?? 0) + 1;
    pris.push(c);
  }
  return pris;
}

export function exporterReussitesMd({ dataDir, config, aujourdhui = new Date() }) {
  const D = rassemblerFormat(dataDir, config);
  const n1 = chargerProjet(dataDir, config).n1;
  const top = meilleuresReussites(D.parCreateur);
  const L = [`# Projet « ${config.niche.nom} » — transcriptions des réussites`, ""];
  L.push(`Les ${top.length} vidéos au plus fort lift (vues / médiane glissante des ${config.pilote.medianeGlissanteN} vidéos voisines du même compte), au plus 3 par compte, ${[...D.exclus].join(", ") || "aucun compte"} exclu (trop peu de vidéos pour un lift). Référence pour écrire des scripts : transcription complète (Whisper), étiquettes de la passe 2. Extrait le ${aujourdhui.toISOString().slice(0, 10)}.`, "");
  L.push("| # | Compte | Lift | Vues | Angle | Hook verbal | Fin |", "|---|---|---|---|---|---|---|");
  top.forEach((c, i) => L.push(`| ${i + 1} | [${c.compte}](${c.lien}) | ${fx(c.lift)} | ${ent(c.vues)} | ${esc(c.angle)} | ${esc(c.hook_verbal)} | ${esc(c.fin)} |`));
  L.push("");
  top.forEach((c, i) => {
    const a = lireAnalyse(dataDir, c.id);
    L.push(`## ${i + 1}. @${c.compte} — lift ${fx(c.lift)}`, "");
    L.push(`- **Lien** : ${c.lien}`, `- **Vues** : ${ent(c.vues)} ; durée ${n1d(a?.duree_s, 0)} s ; publiée le ${new Date(c.dateMs).toISOString().slice(0, 10)}`);
    L.push(`- **Angle** : ${esc(c.angle)} ; **sujet** : ${esc(c.sujet)} (${esc(n1[c.id]?.sujet ?? "")})`);
    L.push(`- **Hook verbal** : ${esc(c.hook_verbal)} — « ${esc(n1[c.id]?.premiers_mots ?? "")} »`, `- **Fin** : ${esc(c.fin)}`, "");
    L.push("> " + (a?.texte_complet ?? "(transcription absente)").replace(/\s+/g, " ").trim(), "");
  });
  return { md: L.join("\n"), n: top.length };
}
