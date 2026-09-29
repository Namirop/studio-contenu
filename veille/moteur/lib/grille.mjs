// moteur/lib/grille.mjs
// Grille de classement — passe 1 (fiche §6). À partir des descriptions libres des niveaux 1 à 3
// (hook, sujet, structure, gabarit, hypothèse) des contenus dans la niche, un seul appel Sonnet 5.5
// propose une LISTE FERMÉE sur quatre axes séparés (type de hook, sujet, structure, format), 6 à 15
// catégories par axe plus « autre ». Sortie versionnée (sorties/grille-v1.json) + rendu Markdown
// lisible (docs/grille-v1.md) pour l'Arrêt B.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

import { appelerModele } from "./openrouter.mjs";
import { chargerNiveau1, tousLesContenus } from "./pilote.mjs";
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

/** Digest par contenu (niveaux 1 à 3) pour la passe 1, et l'index id → lien pour le rendu. */
export function digestPourGrille(dataDir, config) {
  const niveau1 = chargerNiveau1(dataDir);
  const n2 = mapDossier(join(dataDir, "sorties", "t2"), null); // {id, valeur, ...}
  const n3 = mapDossier(join(dataDir, "sorties", "niveau3"), null); // {id, chronologie, gabarit, hypothese}
  const contenus = tousLesContenus(dataDir, config).filter((c) => enNicheN1(niveau1[c.id]));
  const lienParId = {};
  const lignes = contenus.map((c) => {
    lienParId[c.id] = c.lien;
    const t1 = niveau1[c.id] ?? {};
    const t2 = n2[c.id]?.valeur;
    const t3 = n3[c.id];
    const parts = [
      `${c.id}`,
      `hook: ${t1.hook ?? ""}`,
      `sujet: ${t1.sujet ?? ""}`,
      `structure: ${(t1.structure ?? []).join(" > ")}`,
      t2 ? `format: ${t2.cadrage ?? ""} ; hook_visuel: ${t2.hook_visuel ?? ""}` : "",
      t3?.gabarit ? `gabarit: ${t3.gabarit.map((g) => g.role).join(" > ")}` : "",
      t3?.hypothese ? `hyp: ${t3.hypothese.slice(0, 140)}` : "",
    ].filter(Boolean);
    // Cap par contenu : la grille se construit sur des signaux courts, pas sur des descriptions
    // entières (l'entrée totale reste sous ~15k tokens, le reasoning de Sonnet 5.5 tient le budget).
    return parts.join(" | ").slice(0, 360);
  });
  return { texte: lignes.join("\n"), lienParId, nContenus: contenus.length };
}

/** Passe 1 : un appel Sonnet 5.5 → grille sur 4 axes. Sauve sorties/grille-v1.json. */
export async function executerGrillePasse1({ dataDir, config, cle, budget }) {
  const { texte, lienParId, nContenus } = digestPourGrille(dataDir, config);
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
  writeFileSync(join(dataDir, "sorties", "grille-v1.json"), JSON.stringify({ grille: r.valeur, lienParId, nContenus, coutUsd: r.coutUsd, modele: r.modele }, null, 1));
  return { grille: r.valeur, lienParId, nContenus, coutUsd: r.coutUsd ?? 0 };
}

const AXES = { hook: "Type de hook", sujet: "Sujet", structure: "Structure de script", format: "Format" };

/** Rendu Markdown lisible de la grille (docs/grille-v1.md) + part de « autre » par axe. */
export function formaterGrille({ grille, lienParId, nContenus }, config) {
  const L = [`# Grille de classement — v1 (pilote)`, ""];
  L.push(`Passe 1 construite par ${config.pilote.grille.modele} sur ${nContenus} contenus dans la niche (fiche §6). **Arrêt B : à valider, renommer, fusionner ou scinder.**`, "");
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
