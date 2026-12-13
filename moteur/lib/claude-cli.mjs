// moteur/lib/claude-cli.mjs
// Appels à Claude par la CLI en mode headless (`claude -p`), sur l'abonnement : aucune clé API n'est transmise au
// processus enfant (sinon la CLI facturerait l'API). Repris de moteur/montage/a-integrer/images-voix/verification.mjs.
// Sortie JSON de la CLI ; `schema` impose une sortie structurée. Une image se lit avec l'outil Read, dans `cwd`.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

/** Environnement du processus enfant : jamais de clé ni de route API Anthropic, pour rester sur l'abonnement. */
export function envAbonnement(env = process.env) {
  const out = { ...env };
  for (const k of Object.keys(out)) {
    if (/^ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL)$/.test(k) || k === "CLAUDE_CODE_USE_BEDROCK" || k === "CLAUDE_CODE_USE_VERTEX") delete out[k];
  }
  return out;
}

let exe;
/** Chemin de la CLI : CLAUDE_EXE, sinon claude(.exe) trouvé dans le PATH ; null si absente. */
export function exeClaude() {
  if (exe !== undefined) return exe;
  if (process.env.CLAUDE_EXE) return (exe = process.env.CLAUDE_EXE);
  const noms = process.platform === "win32" ? ["claude.exe", join("node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe")] : ["claude"];
  for (const d of (process.env.PATH ?? "").split(delimiter)) for (const n of noms) if (d && existsSync(join(d, n))) return (exe = join(d, n));
  return (exe = null);
}

export const cliDisponible = () => Boolean(exeClaude());

/** Arguments de la CLI pour un appel. `fichierSysteme` remplace `systeme` quand il est trop long. `outils` : liste d'outils autorisés (Read pour une image), vide sinon. */
export function argumentsCli({ systeme, fichierSysteme = null, modele, schema = null, outils = [], effort = null }) {
  const args = ["-p", "--output-format", "json", "--model", modele, "--safe-mode", "--no-session-persistence", "--permission-prompts", "none"];
  if (effort) args.push("--effort", effort);
  if (fichierSysteme) args.push("--system-prompt-file", fichierSysteme);
  else if (systeme) args.push("--system-prompt", systeme);
  if (outils.length) args.push("--tools", ...outils, "--allowedTools", ...outils);
  else args.push("--tools", "");
  if (schema) args.push("--json-schema", JSON.stringify(schema));
  return args;
}

/**
 * Windows limite une ligne de commande à environ 32 000 caractères : au-delà, la CLI ne démarre pas et l'appel
 * partait sur l'API, payante. Les consignes système longues passent donc par un fichier temporaire.
 */
export const SYSTEME_MAX_EN_ARGUMENT = 8_000;

/**
 * Un appel `claude -p`. La consigne passe par l'entrée standard (aucune limite de longueur d'argument).
 * Rend { resultat, duree, coutListeUsd } : `resultat` = sortie structurée si `schema`, texte sinon.
 * `coutListeUsd` est le prix catalogue que la CLI affiche ; sur l'abonnement, rien n'est facturé.
 */
export function appelCli({ systeme, consigne, modele, schema = null, outils = [], cwd = process.cwd(), delaiMs = 240_000, effort = null }) {
  const chemin = exeClaude();
  if (!chemin) return Promise.reject(new Error("CLI claude introuvable dans le PATH (définir CLAUDE_EXE)"));
  const dossier = (systeme?.length ?? 0) > SYSTEME_MAX_EN_ARGUMENT ? mkdtempSync(join(tmpdir(), "claude-cli-")) : null;
  const fichierSysteme = dossier && join(dossier, "systeme.md");
  if (fichierSysteme) writeFileSync(fichierSysteme, systeme);
  const args = argumentsCli({ systeme, fichierSysteme, modele, schema, outils, effort });
  return new Promise((resolve, reject) => {
    const enfant = spawn(chemin, args, { cwd, env: envAbonnement() });
    let sortie = "";
    let erreurs = "";
    const minuteur = setTimeout(() => (enfant.kill(), reject(new Error(`claude -p : délai de ${delaiMs / 1000} s dépassé`))), delaiMs);
    enfant.stdout.on("data", (d) => (sortie += d));
    enfant.stderr.on("data", (d) => (erreurs += d));
    enfant.on("error", (e) => (clearTimeout(minuteur), reject(e)));
    enfant.on("close", (code) => {
      clearTimeout(minuteur);
      let j;
      try { j = JSON.parse(sortie); } catch { return reject(new Error(`claude -p (code ${code}) : sortie non JSON ${(sortie || erreurs).slice(0, 300)}`)); }
      if (j.is_error) return reject(new Error(`claude -p : ${String(j.result ?? j.subtype).slice(0, 300)}`));
      try {
        resolve({ resultat: schema ? (j.structured_output ?? JSON.parse(j.result)) : j.result, duree: j.duration_ms, coutListeUsd: j.total_cost_usd });
      } catch (e) {
        reject(new Error(`claude -p : sortie structurée illisible (${e.message})`));
      }
    });
    enfant.stdin.end(consigne);
  }).finally(() => dossier && rmSync(dossier, { recursive: true, force: true }));
}

/** Une conversation (messages user/assistant) remise à plat en une seule consigne pour `claude -p`. */
export function conversationEnConsigne(messages) {
  if (messages.length === 1) return contenuTexte(messages[0].content);
  return messages.map((m) => `${m.role === "assistant" ? "TA RÉPONSE PRÉCÉDENTE" : "DEMANDE"} :\n${contenuTexte(m.content)}`).join("\n\n");
}

const contenuTexte = (c) => (typeof c === "string" ? c : c.filter((b) => b.type === "text").map((b) => b.text).join("\n"));
