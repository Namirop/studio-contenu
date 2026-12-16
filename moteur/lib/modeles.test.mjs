import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { test } from "node:test";
import { z } from "zod";

import { RACINE_STUDIO } from "./chemins.mjs";
import { appelerTache, bilanTaches, conversation, enJsonSchema, estPayante, ligneAppel, lireTable, prixUsage, reglageTache, validerTable, versAnthropic, versOpenRouter } from "./modeles.mjs";

const table = validerTable({ _lire: "x", taches: { cli: { canal: "claude-cli", modele: "claude-haiku-4-5" }, api: { canal: "api-anthropic", modele: "claude-haiku-4-5" }, libre: { canal: "openrouter", modele: "appelant" } }, prixUsdParMTok: { "claude-haiku-4-5": { entree: 1, sortie: 5 } } });

test("table : la vraie est valide ; canal et forme du modèle vont ensemble ; une tâche inconnue est une erreur", () => {
  assert.equal(reglageTache("tri", lireTable()).canal, "claude-cli");
  assert.deepEqual([estPayante("cli", table), estPayante("api", table)], [false, true]);
  // Aucune tâche de la commande quotidienne ne se paie (Whisper à part, qui n'est pas dans la table).
  for (const t of ["tri", "fiche-classement", "fiche-deroule", "hebdo", "pertinence", "analyse", "paroles"]) assert.equal(estPayante(t), false, t);
  assert.throws(() => reglageTache("inconnue", table), /absente de moteur\/modeles\.json/);
  const avec = (tache) => () => validerTable({ _lire: "x", taches: { t: tache }, prixUsdParMTok: {} });
  assert.throws(avec({ canal: "claude-cli", modele: "anthropic/claude-x" }), /pas un modèle du canal/);
  assert.throws(avec({ canal: "openrouter", modele: "claude-x" }), /pas un modèle du canal/);
  assert.throws(avec({ canal: "api-anthropic", modele: "claude-x" }), /prix manquant/);
});

test("modeles.json : aucune tâche de la CLI sous la version 5.5, ni d'alias sans version", () => {
  const anciens = Object.entries(lireTable().taches).filter(([, r]) => r.canal === "claude-cli").filter(([, r]) => {
    const m = r.modele.match(/^claude-[a-z]+-(\d+)(?:-(\d+))?$/);
    return !m || Number(m[1]) * 100 + Number(m[2] ?? 0) < 505;
  });
  assert.deepEqual(anciens.map(([tache, r]) => `${tache} : ${r.modele}`), []);
});

test("un seul point d'entrée : aucun autre module n'appelle la CLI, l'API ou OpenRouter", () => {
  const moteur = join(RACINE_STUDIO, "moteur");
  const permis = new Set(["lib/modeles.mjs", "lib/claude-cli.mjs", "lib/openrouter.mjs"]);
  const fautifs = [];
  const parcourir = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      // Code archivé ou en attente d'intégration : hors du moteur en service.
      if (["node_modules", "a-integrer", "ancien", "fixtures", "donnees", "archives"].includes(e.name)) continue;
      const f = join(d, e.name);
      if (e.isDirectory()) { parcourir(f); continue; }
      const nom = relative(moteur, f).replace(/\\/g, "/");
      if (!/\.mjs$/.test(e.name) || /\.test\.mjs$/.test(e.name) || permis.has(nom)) continue;
      if (/@anthropic-ai\/sdk|\bappelCli\(|\bappelerModele\b|openrouter\.ai\/api\/v1\/chat/.test(readFileSync(f, "utf8"))) fautifs.push(nom);
    }
  };
  parcourir(moteur);
  assert.deepEqual(fautifs, []);
});

test("CLI : images en blocs posées sur disque et citées, système extrait des messages, sortie validée par zod", async () => {
  let vu;
  const simuler = async (o) => { vu = { ...o, fichiers: readdirSync(o.cwd) }; return { resultat: { ok: true }, coutListeUsd: 0.01 }; };
  const messages = [{ role: "system", content: "règles" }, { role: "user", content: [{ type: "text", text: "regarde" }, { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } }] }];
  const r = await appelerTache("cli", { messages, schema: z.object({ ok: z.boolean() }) }, { simuler, table });
  assert.deepEqual([r.resultat, r.valeur, r.coutUsd, r.coutListeUsd, r.canal], [{ ok: true }, { ok: true }, 0, 0.01, "claude-cli"]);
  assert.deepEqual([vu.systeme, vu.modele, vu.outils, vu.fichiers], ["règles", "claude-haiku-4-5", ["Read"], ["image-01.png"]]);
  assert.match(vu.consigne, /regarde\n\[image image-01\.png\]/);
  assert.equal(existsSync(vu.cwd), false);
  await assert.rejects(appelerTache("cli", { consigne: "x", schema: z.object({ ok: z.string() }) }, { simuler: async () => ({ resultat: { ok: 1 } }), table }));
});

test("CLI : un schéma zod part sans `$schema`, que la CLI refuse ; l'effort et le délai sont transmis", async () => {
  assert.deepEqual(Object.keys(enJsonSchema(z.object({ ok: z.boolean() }))).includes("$schema"), false);
  assert.deepEqual(enJsonSchema({ type: "object" }), { type: "object" });
  let vu;
  await appelerTache("cli", { consigne: "x", schema: z.object({ ok: z.boolean() }), effort: "medium", delaiMs: 5 }, { table, simuler: async (o) => { vu = o; return { resultat: { ok: true } }; } });
  assert.deepEqual([vu.effort, vu.delaiMs, "$schema" in vu.schema], ["medium", 5, false]);
});

test("CLI : un arrêt au démarrage se retente, une autre erreur non ; jamais un autre canal", async () => {
  let n = 0;
  const r = await appelerTache("cli", { consigne: "x" }, { table, simuler: async () => { if (++n < 3) throw new Error("claude -p (code 3221226505) : sortie non JSON"); return { resultat: "bon" }; } });
  assert.deepEqual([r.resultat, n], ["bon", 3]);
  n = 0;
  await assert.rejects(appelerTache("cli", { consigne: "x" }, { table, simuler: async () => { n++; throw new Error("limite atteinte"); } }), /limite atteinte/);
  assert.equal(n, 1);
});

test("tâche « appelant » : le modèle doit être donné", async () => {
  await assert.rejects(appelerTache("libre", { consigne: "x" }, { table, simuler: async () => ({}) }), /doit être donné par l'appelant/);
});

test("la même demande se traduit pour chaque canal", () => {
  const image = { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "QQ==" } };
  const url = { type: "image_url", image_url: { url: "data:image/jpeg;base64,QQ==" } };
  assert.deepEqual(versAnthropic([url]), [image]);
  assert.deepEqual(versOpenRouter([image]), [url]);
  assert.throws(() => versAnthropic([{ type: "video_url" }]), /openrouter/);
  const dossier = mkdtempSync(join(tmpdir(), "modeles-"));
  writeFileSync(join(dossier, "01.jpg"), "A");
  const c = conversation({ systeme: "s", consigne: "c", fichiers: { dossier, noms: ["01.jpg"] } });
  assert.deepEqual([c.systeme, c.messages[0].content.map((b) => b.type)], ["s", ["text", "text", "image"]]);
});

test("prix catalogue et bilan par tâche", () => {
  assert.equal(prixUsage({ input_tokens: 1e6, output_tokens: 1e6 }, "claude-haiku-4-5", table.prixUsdParMTok), 6);
  assert.equal(prixUsage(null, "claude-haiku-4-5", table.prixUsdParMTok), null);
  const a = (tache, o) => ligneAppel({ le: "2026-12-14T08:00:00Z", tache, canal: "claude-cli", modele: "m", dureeMs: 2000, coutUsd: 0, ...o });
  const b = bilanTaches([a("tri", { coutListeUsd: 0.1 }), a("tri", { coutListeUsd: 0.25 }), a("hebdo", { erreur: "x" })], 7);
  assert.deepEqual([b[0].tache, b[0].appels, b[0].duree_s, Math.round(b[0].projection * 100) / 100], ["tri", 2, 4, 1.5]);
  assert.deepEqual([b[1].tache, b[1].echecs, b[1].catalogue], ["hebdo", 1, 0]);
});

test("API Anthropic et OpenRouter : requête attendue, coût lu dans la réponse (réseau simulé)", async () => {
  const garde = { fetch: globalThis.fetch, a: process.env.ANTHROPIC_API_KEY, o: process.env.MOTEUR_OPENROUTER_API_KEY };
  Object.assign(process.env, { ANTHROPIC_API_KEY: "cle-a", MOTEUR_OPENROUTER_API_KEY: "cle-o" });
  const vus = [];
  globalThis.fetch = async (url, init) => {
    const corps = JSON.parse(init.body);
    vus.push({ url: String(url), corps, auth: new Headers(init.headers).get("x-api-key") ?? new Headers(init.headers).get("authorization") });
    const rep = String(url).includes("openrouter")
      ? { model: "e/m", usage: { cost: 0.002 }, choices: [{ message: { content: '{"ok":true}' } }] }
      : { id: "m", type: "message", role: "assistant", model: corps.model, stop_reason: "end_turn", content: [{ type: "text", text: '{"ok":true}' }], usage: { input_tokens: 1000, output_tokens: 200 } };
    return new Response(JSON.stringify(rep), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const schema = z.object({ ok: z.boolean() });
    const a = await appelerTache("api", { systeme: "s", consigne: "c", schema, maxSortie: 50, effort: "low" }, { table });
    assert.deepEqual([a.resultat, a.coutUsd, a.canal], [{ ok: true }, 0.002, "api-anthropic"]);
    assert.match(vus[0].url, /api\.anthropic\.com/);
    assert.deepEqual([vus[0].auth, vus[0].corps.model, vus[0].corps.system, vus[0].corps.max_tokens, vus[0].corps.output_config.effort, vus[0].corps.output_config.format.type], ["cle-a", "claude-haiku-4-5", "s", 50, "low", "json_schema"]);
    const json = await appelerTache("api", { consigne: "c", schema: z.toJSONSchema(schema) }, { table });
    assert.deepEqual(json.resultat, { ok: true });
    const o = await appelerTache("libre", { modele: "e/m", messages: [{ role: "system", content: "s" }, { role: "user", content: "c" }], schema: z.toJSONSchema(schema), reasoning: true }, { table });
    assert.deepEqual([o.resultat, o.coutUsd, o.canal], [{ ok: true }, 0.002, "openrouter"]);
    assert.deepEqual([vus[2].auth, vus[2].corps.model, vus[2].corps.messages[0], vus[2].corps.reasoning.enabled], ["Bearer cle-o", "e/m", { role: "system", content: "s" }, true]);
  } finally {
    globalThis.fetch = garde.fetch;
    for (const [k, v] of [["ANTHROPIC_API_KEY", garde.a], ["MOTEUR_OPENROUTER_API_KEY", garde.o]]) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
});
