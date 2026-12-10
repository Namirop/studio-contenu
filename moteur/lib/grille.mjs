// moteur/lib/grille.mjs
// Grille de classement — passe 1 (fiche §6). À partir des descriptions libres des niveaux 1 à 3
// (hook, sujet, structure, gabarit, hypothèse) des contenus dans la niche, un seul appel Sonnet 5.5
// propose une LISTE FERMÉE sur quatre axes séparés (type de hook, sujet, structure, format), 6 à 15
// catégories par axe plus « autre ». Sortie versionnée (sorties/grille-v1.json) + rendu Markdown
// lisible (comptes/<nom>/banc/rapports/grille-<version>.md) pour l'Arrêt B.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerModele } from "./openrouter.mjs";
import { chargerNiveau1, chargerPiloteCompte, createursRetenus } from "./pilote.mjs";
import { enNicheN1 } from "./arret-a.mjs";

const RENDU = "Réponds UNIQUEMENT par un objet JSON conforme au schéma, sans texte autour ni Markdown.";

const categorie = z.object({
  nom: z.string(),
  definition: z.string(),
  exemples: z.array(z.object({ id: z.string() })),
  nb: z.number().int(),
});

export const schemaGrille = z.object({
  hook: z.array(categorie),
  sujet: z.array(categorie),
  structure: z.array(categorie),
  format: z.array(categorie),
});

export function promptGrille(niche) {
  return (
    `Tu construis une GRILLE DE CLASSEMENT fermée pour des contenus courts (TikTok) de la niche ` +
    `« ${niche.description} », à partir de descriptions libres (hook, sujet, structure, gabarit, ` +
    `hypothèse) d'environ 150 contenus.\n\n` +
    `Propose des catégories sur QUATRE axes SÉPARÉS :\n` +
    `- hook : la FORME de l'accroche, indépendante du sujet (« N techniques illégales pour X » est un TYPE de hook) ;\n` +
    `- sujet : DE QUOI parle le contenu (le « X ») — ne JAMAIS le mélanger avec le hook ;\n` +
    `- structure : la structure du script (liste/étapes, avant-après, storytelling…) ;\n` +
    `- format : face caméra, texte à l'écran, carrousel, animation, screen-recording…\n\n` +
    `L'échantillon couvre PLUSIEURS sous-niches (mémorisation, révision, langues, lecture, ` +
    `autoformation, culture générale — chaque ligne porte son \`sous_niche:\`). Tes catégories ` +
    `doivent couvrir CHAQUE sous-niche : vise MOINS DE 10 % de contenus en « autre » sur hook, sujet ` +
    `et structure. Si une sous-niche a des formes récurrentes sans catégorie dédiée (ex. culture ` +
    `générale : anecdotes « le saviez-vous », quiz, faits surprenants ; autoformation : tutoriels, ` +
    `démonstrations), CRÉE la catégorie correspondante plutôt que de la laisser en « autre ».\n\n` +
    `Pour CHAQUE axe : entre 6 et 15 catégories, PLUS une catégorie « autre ». Pour chaque catégorie : ` +
    `un nom court, une définition en UNE phrase, exactement 2 exemples (ids de contenus tirés de la liste ` +
    `fournie), et nb = nombre de contenus concernés.\n${RENDU}`
  );
}

const mapDossier = (dir, champ = "valeur") => {
  const m = {};
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
      const o = JSON.parse(readFileSync(join(dir, f), "utf8"));
      m[o.id] = champ ? o[champ] : o;
    }
  }
  return m;
};

/** Échantillon régulier de k éléments (répartis dans l'ordre), ou tout si k ≤ 0 ou tableau ≤ k. */
function echantillonnerRegulier(arr, k) {
  if (k <= 0 || arr.length <= k) return arr;
  const pas = arr.length / k;
  const out = [];
  for (let i = 0; i < k; i++) out.push(arr[Math.floor(i * pas)]);
  return out;
}

/** Une ligne de digest (signaux courts niveaux 1 à 3) pour un contenu. */
function ligneDigest(c, niveau1, n2, n3, sousNiche) {
  const t1 = niveau1[c.id] ?? {};
  const t2 = n2[c.id]?.valeur;
  const t3 = n3[c.id];
  const parts = [
    `${c.id}`,
    `sous_niche: ${sousNiche}`,
    `hook: ${t1.hook ?? ""}`,
    `sujet: ${t1.sujet ?? ""}`,
    `structure: ${(t1.structure ?? []).join(" > ")}`,
    t2 ? `format: ${t2.cadrage ?? ""} ; hook_visuel: ${t2.hook_visuel ?? ""}` : "",
    t3?.gabarit ? `gabarit: ${t3.gabarit.map((g) => g.role).join(" > ")}` : "",
    t3?.hypothese ? `hyp: ${t3.hypothese.slice(0, 140)}` : "",
  ].filter(Boolean);
  // Cap par contenu : signaux courts, pas les descriptions entières (l'entrée totale tient le budget
  // reasoning de Sonnet 5.5).
  return parts.join(" | ").slice(0, 380);
}

/**
 * Digest pour la passe 1, et l'index id → lien. Échantillon ÉQUILIBRÉ : au plus
 * `pilote.grille.parCreateurMax` contenus DANS LA NICHE par créateur RETENU (toutes sous-niches
 * couvertes), pour que Sonnet voie la diversité (culture G, autoformation…) et non seulement
 * révision/langues — d'où « autre » réduit à la passe 2.
 */
export function digestPourGrille(dataDir, config) {
  const niveau1 = chargerNiveau1(dataDir);
  const n2 = mapDossier(join(dataDir, "sorties", "t2"), null); // {id, valeur, ...}
  const n3 = mapDossier(join(dataDir, "sorties", "niveau3"), null); // {id, chronologie, gabarit, hypothese}
  const cap = config.pilote.grille?.parCreateurMax ?? 0;
  const lienParId = {};
  const lignes = [];
  const parSousNiche = {};
  const parCreateur = {};
  for (const compte of createursRetenus(config)) {
    let jeu;
    try { jeu = chargerPiloteCompte(dataDir, compte); } catch { continue; }
    const inNiche = jeu.contenus.filter((c) => enNicheN1(niveau1[c.id]));
    const echantillon = echantillonnerRegulier(inNiche, cap);
    parCreateur[compte] = echantillon.length;
    for (const c of echantillon) {
      lienParId[c.id] = c.lien;
      const sn = niveau1[c.id]?.sous_niche ?? "?";
      parSousNiche[sn] = (parSousNiche[sn] ?? 0) + 1;
      lignes.push(ligneDigest(c, niveau1, n2, n3, sn));
    }
  }
  return { texte: lignes.join("\n"), lienParId, nContenus: lignes.length, parSousNiche, parCreateur };
}

/** Passe 1 : un appel Sonnet 5.5 → grille sur 4 axes. Sauve sorties/grille-v1.json. */
export async function executerGrillePasse1({ dataDir, config, cle, budget }) {
  const { texte, lienParId, nContenus, parSousNiche, parCreateur } = digestPourGrille(dataDir, config);
  const r = await appelerModele({
    cle,
    modele: config.pilote.grille.modele,
    messages: [
      { role: "system", content: promptGrille(config.niche) },
      { role: "user", content: `Contenus (un par ligne) :\n${texte}` },
    ],
    schema: schemaGrille,
    schemaNom: "grille",
    // Sonnet 5.5 sur OpenRouter EXIGE le reasoning (comme Gemini 3) : on l'active et on élargit le
    // budget de sortie pour couvrir les tokens de raisonnement + la grille JSON.
    reasoning: true,
    maxSortie: 16000, // reasoning + grille JSON ; une sortie vide = budget épuisé par le raisonnement
    essaisMax: 2, // évite de rebrûler du reasoning 4 fois si la sortie revient vide
    retryFormat: 2,
  });
  budget.ajouter("modeles", r.coutUsd ?? 0);
  mkdirSync(join(dataDir, "sorties"), { recursive: true });
  const version = config.pilote.grille?.version ?? "v1";
  writeFileSync(join(dataDir, "sorties", `grille-${version}.json`), JSON.stringify({ grille: r.valeur, lienParId, nContenus, parSousNiche, parCreateur, coutUsd: r.coutUsd, modele: r.modele }, null, 1));
  return { grille: r.valeur, lienParId, nContenus, parSousNiche, parCreateur, coutUsd: r.coutUsd ?? 0 };
}

const AXES = { hook: "Type de hook", sujet: "Sujet", structure: "Structure de script", format: "Format" };

/** Rendu Markdown lisible de la grille (comptes/<nom>/banc/rapports/grille-<version>.md) + part de « autre » par axe. */
export function formaterGrille({ grille, lienParId, nContenus, parSousNiche, parCreateur }, config) {
  const version = config.pilote.grille?.version ?? "v1";
  const L = [`# Grille de classement — ${version}`, ""];
  const snTxt = parSousNiche ? Object.entries(parSousNiche).map(([k, v]) => `${k} ${v}`).join(", ") : "";
  const nCr = parCreateur ? Object.keys(parCreateur).length : 0;
  L.push(`Passe 1 construite par ${config.pilote.grille.modele} sur ${nContenus} contenus dans la niche` +
    `${nCr ? `, échantillon équilibré de ${nCr} créateurs` : ""} (fiche §6). **Arrêt B : à valider, renommer, fusionner ou scinder.**`, "");
  if (snTxt) L.push(`Sous-niches de l'échantillon : ${snTxt}.`, "");
  const alertes = [];
  for (const [axe, titre] of Object.entries(AXES)) {
    const cats = grille[axe] ?? [];
    const total = cats.reduce((s, c) => s + (c.nb ?? 0), 0) || 1;
    const autre = cats.find((c) => /autre/i.test(c.nom));
    const partAutre = autre ? (autre.nb ?? 0) / total : 0;
    if (partAutre > 0.1) alertes.push(`${titre} : « autre » à ${(partAutre * 100).toFixed(0)} % (> 10 % ⇒ réviser)`);
    L.push(`## ${titre} — ${cats.length} catégories${partAutre > 0.1 ? ` ⚠️ « autre » ${(partAutre * 100).toFixed(0)} %` : ""}`, "");
    L.push("| Catégorie | Définition | n | Exemples |", "|---|---|---|---|");
    for (const c of cats) {
      const ex = (c.exemples ?? []).slice(0, 2).map((e) => (lienParId[e.id] ? `[${e.id}](${lienParId[e.id]})` : e.id)).join(", ");
      L.push(`| ${c.nom} | ${(c.definition ?? "").replace(/\|/g, "\\|")} | ${c.nb ?? 0} | ${ex} |`);
    }
    L.push("");
  }
  if (alertes.length) L.push("## À revoir", "", ...alertes.map((a) => `- ⚠️ ${a}`), "");
  return L.join("\n");
}
