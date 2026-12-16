import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { depenseDuJour, noterDepense } from "../lib/depenses.mjs";
import { prendreVerrou } from "../lib/verrou.mjs";
import { commiterFiches } from "./commit.mjs";

/** Dépôt distant nu et deux clones, pour éprouver les vrais gestes de git. */
function depots() {
  const d = mkdtempSync(join(tmpdir(), "commit-"));
  const git = (cwd, ...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...a], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git(d, "init", "-q", "--bare", "-b", "main", "distant.git");
  const cloner = (nom) => {
    git(d, "clone", "-q", "distant.git", nom);
    const c = join(d, nom);
    for (const [k, v] of [["user.name", "t"], ["user.email", "t@t"], ["core.autocrlf", "false"], ["commit.gpgsign", "false"]]) git(c, "config", k, v);
    return c;
  };
  const a = cloner("a");
  git(a, "checkout", "-q", "-b", "main");
  mkdirSync(join(a, "savoir"));
  writeFileSync(join(a, "savoir", "index.md"), "0\n");
  writeFileSync(join(a, "autre.txt"), "0\n");
  git(a, "add", "."); git(a, "commit", "-q", "-m", "départ"); git(a, "push", "-q", "origin", "main");
  return { a, b: cloner("b"), git };
}
const commit = (racine, o = {}) => commiterFiches({ jour: "2026-12-15", pousser: true, racine, verifierSavoir: () => [], ...o });
const fiche = (d, nom = "f.md", t = "x\n") => writeFileSync(join(d, "savoir", nom), t);

test("commit des fiches : savoir/ seulement, message daté, poussé ; main a avancé entre-temps", () => {
  const { a, b, git } = depots();
  assert.deepEqual([commit(a).lance, commit(a).message], [false, "aucune fiche, aucun relevé nouveau."]);
  writeFileSync(join(b, "ailleurs.txt"), "b\n"); git(b, "add", "."); git(b, "commit", "-q", "-m", "ailleurs"); git(b, "push", "-q", "origin", "main");
  fiche(a); fiche(a, "index.md", "1\n"); writeFileSync(join(a, "brouillon.txt"), "pas suivi\n");
  assert.match(commit(a, { dryRun: true }).message, /2 fichier\(s\) de savoir\/ seraient commités et poussés/);
  const r = commit(a);
  assert.equal(r.erreur, undefined, r.message);
  assert.deepEqual(git(a, "log", "--format=%s", "-2", "origin/main").split("\n"), ["chore(savoir): fiches du passage du 2026-12-15", "ailleurs"]);
  assert.deepEqual(git(a, "show", "--name-only", "--format=", "HEAD").split("\n"), ["savoir/f.md", "savoir/index.md"]);
  assert.equal(git(a, "status", "--porcelain"), "?? brouillon.txt");
});

test("commit des fiches : push désactivé, ou refusé quand il publierait le travail d'un autre", () => {
  const { a, git } = depots();
  fiche(a);
  assert.match(commit(a, { pousser: false }).message, /commités en local \(push désactivé/);
  writeFileSync(join(a, "autre.txt"), "1\n"); git(a, "commit", "-q", "-am", "travail en cours");
  fiche(a, "g.md");
  const r = commit(a);
  assert.match(r.erreur, /push des fiches non fait : 1 autre\(s\) commit\(s\) de main ne sont pas encore poussés/);
  assert.equal(git(a, "log", "--format=%s", "-1"), "chore(savoir): fiches du passage du 2026-12-15");
});

test("commit des fiches : resté local, il part au passage suivant ; un commit au bon titre mais hors de savoir/ bloque", () => {
  const { a, git } = depots();
  fiche(a);
  commit(a, { pousser: false });
  assert.match(commit(a, { dryRun: true }).message, /^1 commit\(s\) de fiches en attente de push\.$/);
  assert.equal(commit(a, { pousser: false }).lance, false);
  const r = commit(a);
  assert.equal(r.erreur, undefined, r.message);
  assert.equal(git(a, "log", "--format=%s", "-1", "origin/main"), "chore(savoir): fiches du passage du 2026-12-15");
  writeFileSync(join(a, "autre.txt"), "9\n"); git(a, "commit", "-q", "-am", "chore(savoir): fiches du passage du 2026-12-16");
  fiche(a, "g.md");
  assert.match(commit(a).erreur, /touchent autre chose que savoir\/, les rapports, les relevés et la relecture \(autre\.txt\)/);
});

test("commit du passage : le rapport daté des pubs part avec les fiches, seul s'il le faut ; un autre fichier du dossier reste", () => {
  const { a, git } = depots();
  mkdirSync(join(a, "moteur", "rapports"), { recursive: true });
  const rapport = (nom) => writeFileSync(join(a, "moteur", "rapports", nom), "r\n");
  rapport("2026-12-28.md"); rapport("2026-12-28.csv"); rapport("notes.md"); fiche(a);
  const r = commit(a);
  assert.equal(r.erreur, undefined, r.message);
  assert.match(r.message, /^3 fichier\(s\) de savoir\/, rapports de veille commités et poussés/);
  assert.deepEqual(git(a, "show", "--name-only", "--format=", "origin/main").split("\n"), ["moteur/rapports/2026-12-28.csv", "moteur/rapports/2026-12-28.md", "savoir/f.md"]);
  assert.equal(git(a, "status", "--porcelain"), "?? moteur/rapports/notes.md");
  rapport("2026-12-29.md");
  assert.equal(commit(a).erreur, undefined);
  assert.equal(git(a, "show", "--name-only", "--format=", "origin/main"), "moteur/rapports/2026-12-29.md");
});

test("commit du passage : relevés et apparitions de nos posts partent, pas le registre ; ils ne bloquent plus le rebase", () => {
  const { a, b, git } = depots();
  const posts = join(a, "comptes", "kairn", "posts");
  mkdirSync(posts, { recursive: true });
  for (const f of ["releves", "apparitions", "registre"]) writeFileSync(join(posts, `${f}.jsonl`), "1\n");
  git(a, "add", "."); git(a, "commit", "-q", "-m", "posts"); git(a, "push", "-q", "origin", "main");
  git(b, "pull", "-q"); writeFileSync(join(b, "autre.txt"), "b\n"); git(b, "commit", "-q", "-am", "main avance"); git(b, "push", "-q", "origin", "main");
  for (const f of ["releves", "apparitions"]) writeFileSync(join(posts, `${f}.jsonl`), "1\n2\n");
  const r = commit(a);
  assert.equal(r.erreur, undefined, r.message);
  assert.match(r.message, /^2 fichier\(s\) de relevés de nos posts commités et poussés/);
  assert.deepEqual(git(a, "show", "--name-only", "--format=", "origin/main").split("\n"), ["comptes/kairn/posts/apparitions.jsonl", "comptes/kairn/posts/releves.jsonl"]);
  writeFileSync(join(posts, "registre.jsonl"), "1\n2\n");
  assert.equal(commit(a).lance, false);
});

test("commit des fiches : conflit annulé, rien de forcé ; branche, index et contrôle du savoir vérifiés avant", () => {
  const { a, b, git } = depots();
  fiche(b, "index.md", "b\n"); git(b, "commit", "-q", "-am", "index de b"); git(b, "push", "-q", "origin", "main");
  fiche(a, "index.md", "a\n");
  const r = commit(a);
  assert.match(r.erreur, /pull --rebase a échoué et a été annulé/);
  assert.equal(git(a, "status", "--porcelain"), "");
  assert.equal(git(a, "log", "--format=%s", "-1", "origin/main"), "index de b");
  fiche(a, "h.md");
  assert.match(commit(a, { verifierSavoir: () => [{ fichier: "h.md", ecart: "vide" }] }).erreur, /savoir:check signale 1 écart/);
  writeFileSync(join(a, "autre.txt"), "2\n"); git(a, "add", "autre.txt");
  assert.match(commit(a).erreur, /hors de savoir\/, des rapports, des relevés et de la relecture sont déjà indexés \(autre\.txt\)/);
  git(a, "checkout", "-q", "-b", "essai");
  assert.match(commit(a).erreur, /sur la branche « essai »/);
});

test("verrou : un seul passage à la fois ; celui d'un processus mort est repris et signalé", () => {
  const f = join(mkdtempSync(join(tmpdir(), "verrou-")), "v");
  const v = prendreVerrou(f, () => true);
  assert.equal(v.interrompu, null);
  assert.throws(() => prendreVerrou(f, () => true), /un passage tourne déjà/);
  assert.match(prendreVerrou(f, () => false).interrompu, /^\d{4}-/);
  v.rendre();
  assert.equal(prendreVerrou(f, () => true).interrompu, null);
});

test("dépenses du jour : par poste et par nature, celles d'hier ne comptent pas", () => {
  const f = join(mkdtempSync(join(tmpdir(), "dep-")), "d.jsonl");
  const n = (le, poste, quoi, cout) => noterDepense({ le, poste, quoi, cout }, f);
  n("2026-12-14T10:00:00", "decouverte", "sonde", 0.04); n("2026-12-14T10:01:00", "decouverte", "sonde", 0.04); n("2026-12-14T10:02:00", "decouverte", "base", 0.11);
  n("2026-12-13T10:00:00", "decouverte", "sonde", 9); n("2026-12-14T10:00:00", "comptes_suivis", "profil", 9); n("2026-12-14T10:00:00", "decouverte", "sonde", 0);
  const d = depenseDuJour("decouverte", new Date("2026-12-14T18:00:00"), f);
  assert.deepEqual([d.sonde.toFixed(2), d.base.toFixed(2), d.total.toFixed(2)], ["0.08", "0.11", "0.19"]);
});
