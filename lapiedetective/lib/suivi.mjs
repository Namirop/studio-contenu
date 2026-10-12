// Suivi des vidéos publiées : comparaison des lots de hook (v1 = vidéos 1 à 5, v2 = hook du 08/10/2026 à partir de la vidéo 6).
// Fonctions pures (suivi.test.mjs). Source : moteur/projets/lapiedetective/donnees/mes-posts.json.

export const mediane = (valeurs) => {
  const v = valeurs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

const INDICATEURS = [
  ["vues", (v) => v.vues],
  ["restant_1s", (v) => v.restant_1s],
  ["restant_2s", (v) => v.restant_2s],
  ["restant_3s", (v) => v.restant_3s],
  ["regardeMoyenPct", (v) => v.regardeMoyenPct],
];

/** Par version de hook : nombre de vidéos et, pour chaque indicateur, médiane et nombre de valeurs renseignées. */
export function comparerVersions(videos) {
  const versions = [...new Set(videos.map((v) => v.version_hook ?? "?"))].sort();
  return versions.map((version) => {
    const lot = videos.filter((v) => (v.version_hook ?? "?") === version);
    const o = { version, n: lot.length, videos: lot.map((v) => v.numero) };
    for (const [nom, f] of INDICATEURS) {
      const vals = lot.map(f).filter((x) => typeof x === "number");
      o[nom] = { mediane: mediane(vals), n: vals.length };
    }
    return o;
  });
}

const fmt = (c, suffixe = "") => (c.mediane == null ? "—" : `${Math.round(c.mediane * 10) / 10}${suffixe}${c.n < 3 ? ` (n=${c.n})` : ""}`);

/** Tableau texte (Markdown) v1 / v2. */
export function tableau(videos) {
  const lignes = comparerVersions(videos);
  const e = ["Hook", "Vidéos", "Vues (médiane)", "Restants à 1 s", "Restants à 2 s", "Restants à 3 s", "Regardé en moyenne"];
  return [
    `| ${e.join(" | ")} |`,
    `|${e.map(() => "---").join("|")}|`,
    ...lignes.map((l) => `| ${l.version} | ${l.n} (${l.videos.join(", ")}) | ${fmt(l.vues)} | ${fmt(l.restant_1s, " %")} | ${fmt(l.restant_2s, " %")} | ${fmt(l.restant_3s, " %")} | ${fmt(l.regardeMoyenPct, " %")} |`),
  ].join("\n");
}
