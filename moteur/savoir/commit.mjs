// moteur/savoir/commit.mjs
// Commit de ce qu'un passage de la commande quotidienne a écrit : les fiches de savoir/, les rapports datés des pubs Meta
// (moteur/rapports/AAAA-MM-JJ.md et .csv), les relevés de nos posts et leurs apparitions dans les recherches
// (comptes/<compte>/posts/), la relecture des fiches (comptes/<compte>/relecture/ et la consigne du tri), rien d'autre ; message fixe daté, jamais forcé. Le registre des posts n'en est pas : c'est
// une commande lancée à la main qui le change. Le dossier où tourne la tâche sert aussi à d'autres travaux, d'où les refus :
//   - pas sur main, fusion ou rebase en cours, fichiers déjà indexés par quelqu'un d'autre : rien n'est commité ;
//   - commits de quelqu'un d'autre pas encore poussés, ou qui touchent d'autres fichiers : le commit est fait, pas
//     le push, qui les publierait aussi. Seul le commit contrôlé est envoyé, pas ce qui arriverait entre-temps ;
//   - rebase en conflit : il est annulé, le commit reste local.
// Le commit précède `git pull --rebase` : git refuse de rebaser tant que les index de savoir/ sont modifiés. Le push est
// réglé par veille.yaml (quotidien.commit_fiches.pousser) ; un commit de fiches resté local repart au passage suivant.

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

/** Ce que le passage a le droit de commiter et de pousser, en motifs git et en test sur un chemin. */
const MOTIFS = ["savoir", "moteur/rapports/20*.md", "moteur/rapports/20*.csv", "comptes/*/posts/releves.jsonl", "comptes/*/posts/apparitions.jsonl", "comptes/*/relecture", "comptes/*/consignes-tri.yaml"];
const permis = (f) => f.startsWith("savoir/") || /^moteur\/rapports\/\d{4}-\d{2}-\d{2}\.(md|csv)$/.test(f) || /^comptes\/[^/]+\/(posts\/(releves|apparitions)\.jsonl$|relecture\/|consignes-tri\.yaml$)/.test(f);

const lignes = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean);

/** L'accès en écriture au dépôt distant, éprouvé sans rien envoyer. */
export function essayerPush(racine = RACINE_STUDIO) {
  const r = gitDans(racine)("push", "--dry-run", "origin", "HEAD:refs/heads/essai-acces-studio-quotidien");
  return { ok: r.ok, erreur: r.erreur };
}

/**
 * Commite les fiches, les rapports et les relevés du passage, puis pousse si `pousser`. Rend { lance, message, erreur } : `erreur` part dans l'alerte du Bureau.
 * `verifierSavoir` : contrôle de la base avant le commit (savoir:check), remplaçable en test.
 */
export function commiterFiches({ jour, pousser = false, dryRun = false, racine = RACINE_STUDIO, verifierSavoir = () => verifier(join(racine, "savoir"), racine) }) {
  const git = gitDans(racine);
  const refus = (erreur) => ({ lance: true, message: `rien n'est ${/push/.test(erreur) ? "poussé" : "commité"} : ${erreur}`, erreur: `commit des fiches : ${erreur}` });
  // Un motif sans fichier ferait échouer git add : seuls servent ceux qui ont du nouveau.
  const parMotif = MOTIFS.map((m) => [m, lignes(git("status", "--porcelain", "--", m).sortie)]).filter(([, l]) => l.length);
  const chemins = parMotif.map(([m]) => m);
  const modifies = parMotif.flatMap(([, l]) => l);
  const quoi = [["savoir/", /^savoir/], ["rapports de veille", /^moteur/], ["relevés de nos posts", /^comptes.*posts/], ["relecture des fiches", /^comptes.*(relecture|consignes)/]].filter(([, m]) => chemins.some((c) => m.test(c))).map(([nom]) => nom).join(", ");
  // Commits de fiches qu'un passage précédent n'a pas pu pousser.
  const enRetard = pousser ? lignes(git("log", "--format=%s", "origin/main..HEAD").sortie).filter((m) => m.startsWith(PREFIXE)).length : 0;
  if (!modifies.length && !enRetard) return { lance: false, message: "aucune fiche, aucun relevé nouveau." };
  const reste = enRetard ? `${enRetard} commit(s) de fiches en attente de push` : "";
  if (dryRun) return { lance: false, message: [modifies.length ? `${modifies.length} fichier(s) de ${quoi} seraient commités${pousser ? " et poussés" : ", sans push"}` : "", reste].filter(Boolean).join(" ; ") + "." };

  const branche = git("rev-parse", "--abbrev-ref", "HEAD").sortie;
  if (branche !== "main") return refus(`le dossier est sur la branche « ${branche} », pas sur main`);
  const dossierGit = resolve(racine, git("rev-parse", "--git-dir").sortie);
  if (["MERGE_HEAD", "rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"].some((f) => existsSync(join(dossierGit, f)))) return refus("une fusion ou un rebase est en cours dans le dossier");
  const indexes = lignes(git("diff", "--cached", "--name-only").sortie).filter((f) => !permis(f));
  if (indexes.length) return refus(`des fichiers hors de savoir/, des rapports, des relevés et de la relecture sont déjà indexés (${indexes.slice(0, 3).join(", ")})`);
  const ecarts = verifierSavoir();
  if (ecarts.length) return refus(`savoir:check signale ${ecarts.length} écart(s), dont ${ecarts[0].fichier} : ${ecarts[0].ecart}`);

  if (modifies.length) {
    git("add", "--", ...chemins);
    const c = git("commit", "-m", `${PREFIXE}${jour}`, "--", ...chemins);
    if (!c.ok) return refus(`git commit a échoué (${c.erreur})`);
  }
  const fait = modifies.length ? `${modifies.length} fichier(s) de ${quoi} commités` : reste;
  if (!pousser) return { lance: true, message: `${fait} en local (push désactivé, veille.yaml quotidien.commit_fiches).` };

  const pasPousse = (raison) => ({ lance: true, message: `${fait}, push non fait : ${raison}`, erreur: `push des fiches non fait : ${raison}` });
  /** Pourquoi pousser `ref` publierait autre chose que des fiches ; null sinon. */
  const duTravailDAutrui = (ref) => {
    const autres = lignes(git("log", "--format=%s", `origin/main..${ref}`).sortie).filter((m) => !m.startsWith(PREFIXE));
    if (autres.length) return `${autres.length} autre(s) commit(s) de main ne sont pas encore poussés (« ${autres[0].slice(0, 60)} »)`;
    const ailleurs = lignes(git("diff", "--name-only", `origin/main...${ref}`).sortie).filter((f) => !permis(f));
    return ailleurs.length ? `des commits locaux touchent autre chose que savoir/, les rapports, les relevés et la relecture (${ailleurs.slice(0, 3).join(", ")})` : null;
  };
  for (let essai = 1; essai <= 2; essai++) {
    const f = git("fetch", "origin", "main");
    if (!f.ok) return pasPousse(`git fetch a échoué (${f.erreur})`);
    const avant = duTravailDAutrui("HEAD");
    if (avant) return pasPousse(avant);
    if (git("rev-list", "--count", "HEAD..origin/main").sortie !== "0") {
      if (lignes(git("diff", "--name-only").sortie).length) return pasPousse("des fichiers suivis sont modifiés dans le dossier, git ne peut pas rebaser");
      const r = git("pull", "--rebase", "origin", "main");
      if (!r.ok) { git("rebase", "--abort"); return pasPousse(`git pull --rebase a échoué et a été annulé (${r.erreur})`); }
    }
    const tete = git("rev-parse", "HEAD").sortie;
    const apres = duTravailDAutrui(tete);
    if (apres) return pasPousse(apres);
    const p = git("push", "origin", `${tete}:refs/heads/main`);
    if (p.ok) return { lance: true, message: `${fait} ${modifies.length ? "et poussés sur main" : ": poussés sur main"}.` };
    if (essai === 2 || !/rejected|fetch first|non-fast-forward/.test(p.erreur)) return pasPousse(`git push a échoué (${p.erreur})`);
  }
  return pasPousse("git push a échoué deux fois");
}
