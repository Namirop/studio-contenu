// moteur/savoir/commit.mjs
// Commit des fiches écrites par un passage de la commande quotidienne : seulement savoir/, message fixe daté, jamais
// forcé. Le dossier où tourne la tâche sert aussi à d'autres travaux, d'où les refus :
//   - pas sur main, fusion ou rebase en cours, fichiers déjà indexés par quelqu'un d'autre : rien n'est commité ;
//   - commits de quelqu'un d'autre pas encore poussés : le commit est fait, pas le push, qui les publierait aussi ;
//   - rebase en conflit : il est annulé, le commit reste local.
// Le commit précède `git pull --rebase` : git refuse de rebaser tant que les index de savoir/ sont modifiés. Le push est
// réglé par veille.yaml (quotidien.commit_fiches.pousser).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { verifier } from "./check.mjs";

const PREFIXE = "chore(savoir): fiches du passage du ";
// Sans session ouverte, personne ne peut répondre à une demande de mot de passe : git doit échouer, pas attendre.
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never", GIT_EDITOR: "true" };

/** Exécute git dans `racine`. Rend { ok, sortie, erreur }. */
function gitDans(racine) {
  return (...args) => {
    const r = spawnSync("git", args, { cwd: racine, env: ENV, encoding: "utf8", timeout: 120_000 });
    return { ok: r.status === 0, sortie: (r.stdout ?? "").trim(), erreur: (r.stderr || r.error?.message || "").trim().split("\n").slice(-2).join(" ").slice(0, 200) };
  };
}

const lignes = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean);

/** L'accès en écriture au dépôt distant, éprouvé sans rien envoyer. */
export function essayerPush(racine = RACINE_STUDIO) {
  const r = gitDans(racine)("push", "--dry-run", "origin", "HEAD:refs/heads/essai-acces-studio-quotidien");
  return { ok: r.ok, erreur: r.erreur };
}

/**
 * Commite savoir/, puis pousse si `pousser`. Rend { lance, message, erreur } : `erreur` part dans l'alerte du Bureau.
 * `verifierSavoir` : contrôle de la base avant le commit (savoir:check), remplaçable en test.
 */
export function commiterFiches({ jour, pousser = false, dryRun = false, racine = RACINE_STUDIO, verifierSavoir = () => verifier(join(racine, "savoir"), racine) }) {
  const git = gitDans(racine);
  const refus = (erreur) => ({ lance: true, message: `rien n'est ${/push/.test(erreur) ? "poussé" : "commité"} : ${erreur}`, erreur: `commit des fiches : ${erreur}` });
  const modifies = lignes(git("status", "--porcelain", "--", "savoir").sortie);
  if (!modifies.length) return { lance: false, message: "aucune fiche nouvelle ou modifiée." };
  if (dryRun) return { lance: false, message: `${modifies.length} fichier(s) de savoir/ seraient commités${pousser ? " et poussés" : ", sans push"}.` };

  const branche = git("rev-parse", "--abbrev-ref", "HEAD").sortie;
  if (branche !== "main") return refus(`le dossier est sur la branche « ${branche} », pas sur main`);
  const dossierGit = resolve(racine, git("rev-parse", "--git-dir").sortie);
  if (["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"].some((f) => existsSync(join(dossierGit, f)))) return refus("une fusion ou un rebase est en cours dans le dossier");
  const indexes = lignes(git("diff", "--cached", "--name-only").sortie).filter((f) => !f.startsWith("savoir/"));
  if (indexes.length) return refus(`des fichiers hors de savoir/ sont déjà indexés (${indexes.slice(0, 3).join(", ")})`);
  const ecarts = verifierSavoir();
  if (ecarts.length) return refus(`savoir:check signale ${ecarts.length} écart(s), dont ${ecarts[0].fichier} : ${ecarts[0].ecart}`);

  git("add", "--", "savoir");
  const c = git("commit", "-m", `${PREFIXE}${jour}`, "--", "savoir");
  if (!c.ok) return refus(`git commit a échoué (${c.erreur})`);
  const fait = `${modifies.length} fichier(s) de savoir/ commités`;
  if (!pousser) return { lance: true, message: `${fait} en local (push désactivé, veille.yaml quotidien.commit_fiches).` };

  const pasPousse = (raison) => ({ lance: true, message: `${fait}, push non fait : ${raison}`, erreur: `push des fiches non fait : ${raison}` });
  for (let essai = 1; essai <= 2; essai++) {
    const f = git("fetch", "origin", "main");
    if (!f.ok) return pasPousse(`git fetch a échoué (${f.erreur})`);
    const autres = lignes(git("log", "--format=%s", "origin/main..HEAD").sortie).filter((m) => !m.startsWith(PREFIXE));
    if (autres.length) return pasPousse(`${autres.length} autre(s) commit(s) de main ne sont pas encore poussés (« ${autres[0].slice(0, 60)} »)`);
    if (git("rev-list", "--count", "HEAD..origin/main").sortie !== "0") {
      if (lignes(git("diff", "--name-only").sortie).length) return pasPousse("des fichiers suivis sont modifiés dans le dossier, git ne peut pas rebaser");
      const r = git("pull", "--rebase", "origin", "main");
      if (!r.ok) { git("rebase", "--abort"); return pasPousse(`git pull --rebase a échoué et a été annulé (${r.erreur})`); }
    }
    const p = git("push", "origin", "HEAD:main");
    if (p.ok) return { lance: true, message: `${fait} et poussés sur main.` };
    if (essai === 2 || !/rejected|fetch first|non-fast-forward/.test(p.erreur)) return pasPousse(`git push a échoué (${p.erreur})`);
  }
  return pasPousse("git push a échoué deux fois");
}
