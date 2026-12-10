import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PROJET_DEFAUT, listerProjets, nomProjet, resoudreProjet, sansOptionProjet } from "./projet.mjs";

test("nomProjet : --projet <nom>, sinon kairn ; valeur manquante refusée", () => {
  assert.equal(PROJET_DEFAUT, "kairn");
  assert.equal(nomProjet(["grille", "--emettre"]), "kairn");
  assert.equal(nomProjet(["grille", "--projet", "autre"]), "autre");
  assert.throws(() => nomProjet(["grille", "--projet"]), /attend un nom/);
  assert.throws(() => nomProjet(["--projet", "--emettre"]), /attend un nom/);
});

test("sansOptionProjet : la valeur de --projet n'est pas prise pour la commande", () => {
  assert.deepEqual(sansOptionProjet(["--projet", "autre", "grille", "--emettre"]), ["grille", "--emettre"]);
  assert.deepEqual(sansOptionProjet(["grille"]), ["grille"]);
});

test("resoudreProjet : chemins sous projets/<nom>/ ; projet absent ou nom invalide refusé", () => {
  const racine = mkdtempSync(join(tmpdir(), "projet-"));
  try {
    mkdirSync(join(racine, "projets", "kairn"), { recursive: true });
    writeFileSync(join(racine, "projets", "kairn", "config.json"), "{}");
    mkdirSync(join(racine, "projets", "brouillon"), { recursive: true }); // sans config.json : pas un projet
    const p = resoudreProjet(racine);
    assert.equal(p.nom, "kairn");
    assert.equal(p.dataDir, join(racine, "projets", "kairn", "donnees"));
    assert.equal(p.rapportsDir, join(racine, "projets", "kairn", "rapports"));
    assert.deepEqual(listerProjets(racine), ["kairn"]);
    assert.throws(() => resoudreProjet(racine, "absent"), /introuvable.*Projets : kairn/s);
    assert.throws(() => resoudreProjet(racine, "../kairn"), /invalide/);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
});

test("le projet kairn du dépôt se résout et sa config se valide", async () => {
  const { lireConfig } = await import("./config-projet.mjs");
  const racineVeille = join(import.meta.dirname, "..");
  const p = resoudreProjet(racineVeille, "kairn");
  const c = lireConfig(p.dir);
  assert.equal(c.niche.langue, "fr");
});
