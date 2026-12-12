import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentsCli, conversationEnConsigne, envAbonnement } from "./claude-cli.mjs";

test("envAbonnement : aucune clé ni route API Anthropic transmise à la CLI", () => {
  const env = envAbonnement({ PATH: "x", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "t", ANTHROPIC_BASE_URL: "u", CLAUDE_CODE_USE_BEDROCK: "1", AUTRE: "garde" });
  assert.deepEqual(Object.keys(env).sort(), ["AUTRE", "PATH"]);
});

test("argumentsCli : des consignes système longues passent par un fichier, jamais en argument", () => {
  const a = argumentsCli({ systeme: "x".repeat(50_000), fichierSysteme: "/tmp/s.md", modele: "m" });
  assert.equal(a[a.indexOf("--system-prompt-file") + 1], "/tmp/s.md");
  assert.ok(!a.includes("--system-prompt"));
  assert.ok(a.every((x) => x.length < 1000));
});

test("argumentsCli : sortie JSON, sans session, outils explicites, schéma passé tel quel", () => {
  const a = argumentsCli({ systeme: "s", modele: "claude-haiku-4-5", schema: { type: "object" }, outils: ["Read"] });
  assert.deepEqual(a.slice(0, 5), ["-p", "--output-format", "json", "--model", "claude-haiku-4-5"]);
  assert.ok(a.includes("--no-session-persistence") && a.includes("--safe-mode"));
  assert.deepEqual(a.slice(a.indexOf("--tools"), a.indexOf("--tools") + 4), ["--tools", "Read", "--allowedTools", "Read"]);
  assert.equal(a[a.indexOf("--json-schema") + 1], '{"type":"object"}');
  const b = argumentsCli({ modele: "m" });
  assert.equal(b[b.indexOf("--tools") + 1], "");
  assert.ok(!b.includes("--system-prompt"));
});

test("conversationEnConsigne : une demande seule passe telle quelle, une relance garde la réponse précédente", () => {
  assert.equal(conversationEnConsigne([{ role: "user", content: "a" }]), "a");
  const t = conversationEnConsigne([{ role: "user", content: "a" }, { role: "assistant", content: "b" }, { role: "user", content: [{ type: "text", text: "c" }] }]);
  assert.match(t, /DEMANDE :\na\n\nTA RÉPONSE PRÉCÉDENTE :\nb\n\nDEMANDE :\nc/);
});
