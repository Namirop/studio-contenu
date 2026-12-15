import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { lireCompte, nosComptes } from "./compte.mjs";
import { createursExclus, estExclu, fusionnerConfig, horsCollecte, lireVeilleCompte, sansExclus } from "./veille-compte.mjs";
import { lireConfig } from "./config-veille.mjs";
import { RACINE_STUDIO } from "./chemins.mjs";

test("veille du compte : niche, pertinence, angles, Meta et TikTok lus depuis veille.yaml", () => {
  const v = lireVeilleCompte("kairn");
  assert.ok(v.pertinence.consigne.includes("pertinente"));
  assert.ok("autre" in v.angles);
  assert.ok(v.meta.annonceurs.length > 0);
  assert.ok(v.tiktok.comptes.length > 0);
});

test("config de veille : config.json + données du compte, aux noms qu'attendent les sources", () => {
  const c = lireConfig(join(RACINE_STUDIO, "moteur"), "kairn");
  const v = lireVeilleCompte("kairn");
  assert.deepEqual(c.annonceurs, v.meta.annonceurs);
  assert.deepEqual(c.tiktok.motsCles, v.tiktok.mots_cles);
  assert.equal(typeof c.tiktok.videosParCompte, "number");
  const f = fusionnerConfig({ tiktok: { pays: "FR" } }, v);
  assert.equal(f.tiktok.pays, "FR");
});

test("veille du compte : section manquante ou angle « autre » absent refusés", () => {
  const f = join(mkdtempSync(join(tmpdir(), "veille-")), "veille.yaml");
  writeFileSync(f, "niche: { domaine: x, sujet_commentaires: y, exemples_douleurs: z }\n");
  assert.throws(() => lireVeilleCompte("x", f), /pertinence/);
  writeFileSync(f, [
    "niche: { domaine: x, sujet_commentaires: y, exemples_douleurs: z }",
    "pertinence: { version: 1, consigne: c }",
    "angles: { douleur: { libelle: D, exemple: e } }",
    "meta: { annonceurs: [], mots_cles: {} }",
    "tiktok: { hashtags: [], mots_cles: [], comptes: [] }",
  ].join("\n"));
  assert.throws(() => lireVeilleCompte("x", f), /autre/);
});

test("créateurs exclus : reconnus avec ou sans @, sans casse, et retirés des calculs du banc", () => {
  const veille = { tiktok: { createurs_exclus: [{ createur: "Bambara.Pro", motif: "x" }] } };
  const exclus = createursExclus(veille);
  assert.deepEqual([estExclu(exclus, "@bambara.pro"), estExclu(exclus, "Bambara.Pro"), estExclu(exclus, "@autre"), estExclu(exclus, null)], [true, true, false, false]);
  const config = { niche: 1, pilote: { createurs: ["a", "bambara.pro", "b"], comptesExclus: ["b"] } };
  assert.deepEqual(sansExclus(config, veille), { niche: 1, pilote: { createurs: ["a", "bambara.pro", "b"], comptesExclus: ["b", "bambara.pro"] } });
  assert.deepEqual(config.pilote.comptesExclus, ["b"]);
});

test("nos comptes : lus dans compte.yaml, hors de toute collecte ; un canal sans nom n'y est pas", () => {
  const nous = nosComptes();
  const canaux = Object.values(lireCompte("kairn").canaux).filter((c) => c.compte);
  assert.equal(nous.size, new Set(canaux.map((c) => c.compte.toLowerCase())).size);
  const hors = horsCollecte({ tiktok: { createurs_exclus: [{ createur: "Autre", motif: "x" }] } });
  for (const c of canaux) assert.equal(estExclu(hors, c.compte), true);
  // Un même nom sur deux plateformes garde ses deux canaux.
  assert.deepEqual(nous.get("jretiensrien"), { compte: "kairn", canaux: { tiktok: "tiktok-fr", instagram: "instagram-fr" } });
  assert.deepEqual([estExclu(hors, "@autre"), estExclu(hors, "@inconnu")], [true, false]);
});
