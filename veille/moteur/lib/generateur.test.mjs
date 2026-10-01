import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  composerLot, inferSousNiche, verifierScript, utilisable, compterMots,
  chargerRegistre, ecrireRegistre, marquerScript,
} from "./generateur.mjs";

const base = (axe, valeur, niveau, o = {}) => ({
  axe, valeur, niveau, lift_median: o.lift ?? 2, haut_bas: { total_haut: 4, total_bas: 1 },
  fraicheur: { etiquette: o.fraicheur ?? "stable" }, qualite: { coms_niche: 0.5 },
  pertinence_kairn: { public: o.public ?? "cible", tournable: o.tournable ?? "oui" },
  exemples_reussis: [], sous_niches: [], redaction: { declinaisons_kairn: o.decl ?? [] },
});
const ing = (axe, valeur, niveau) => ({ axe, valeur, niveau, pertinence_kairn: { public: "cible", tournable: "oui" }, fraicheur: { etiquette: "stable" }, haut_bas: {}, redaction: {} });

test("inferSousNiche : tag explicite sinon mots-clés (mémoire > langues > révision)", () => {
  assert.equal(inferSousNiche("réviser le bac (révision)").sousNiche, "revision");
  assert.equal(inferSousNiche("une liste de verbes anglais").sousNiche, "langues");
  assert.equal(inferSousNiche("mémoriser un cours d'histoire").sousNiche, "memoire");
  assert.equal(inferSousNiche("préparer un oral blanc").sousNiche, "revision"); // défaut
  assert.equal(inferSousNiche("retenir du vocabulaire anglais").sousNiche, "memoire"); // mémoire prioritaire
});

test("utilisable : face caméra, pas à éviter, pas déclinant/saturé sauf signature", () => {
  assert.equal(utilisable(base("hook", "A", "tendance")), true);
  assert.equal(utilisable(base("hook", "B", "tendance", { tournable: "non" })), false);
  assert.equal(utilisable(base("hook", "C", "a_eviter")), false);
  assert.equal(utilisable(base("hook", "D", "tendance", { fraicheur: "saturé" })), false);
  assert.equal(utilisable(base("hook", "E", "signature", { fraicheur: "saturé" })), true); // signature exempté
});

test("composerLot : catégorie = niveau de la base, exclusions, formules distinctes, ingrédients obligatoires", () => {
  const patterns = [
    base("structure", "S1", "tendance", { decl: ["réviser le bac (révision)", "vocabulaire anglais (langues)", "mémoriser un cours (mémoire)"] }),
    base("hook", "H1", "signature", { decl: ["fiches de révision", "liste de verbes anglais", "retenir des dates"] }),
    base("hook", "Hdiv", "tendance", { public: "divertissement", decl: ["un fait sur l'espace"] }),
    base("hook", "Hbad", "tendance", { tournable: "non", decl: ["x"] }),
    base("hook", "Hev", "a_eviter", { decl: ["y"] }),
    base("hook", "Recommandation ou offre", "signature", { decl: ["un film à voir"] }), // exclu (§4c)
    base("structure", "Récit personnel", "signature", { decl: ["mon parcours de révision"] }), // exclu sans vecu.md
    ing("format", "Face caméra gros plan", "replique"),
    ing("promesse", "facilite", "replique"),
  ];
  const { scripts } = composerLot({ patterns, taille: 5 });
  const bases = scripts.map((s) => s.base.valeur);
  assert.equal(new Set(bases).size, bases.length); // formules de hook distinctes
  for (const x of ["Hdiv", "Hbad", "Hev", "Recommandation ou offre", "Récit personnel"]) assert.ok(!bases.includes(x));
  assert.deepEqual([...bases].sort(), ["H1", "S1"]); // seules 2 bases éligibles
  for (const s of scripts) { // catégorie = niveau de la base, ingrédients obligatoires présents
    assert.equal(s.categorie, s.base.niveau);
    assert.ok(s.ingredients.some((i) => i.axe === "format") && s.ingredients.some((i) => i.axe === "promesse"));
  }
  // Récit personnel réactivé si vecu.md fourni
  const avecVecu = composerLot({ patterns, taille: 5, avecVecu: true }).scripts.map((s) => s.base.valeur);
  assert.ok(avecVecu.includes("Récit personnel"));
});

test("composerLot : un sujet déjà au registre est exclu", () => {
  const patterns = [base("hook", "H1", "signature", { decl: ["réviser le bac", "vocabulaire anglais", "mémoriser un cours"] })];
  const registre = [{ sujet: "réviser le bac", statut: "poste" }];
  const { scripts } = composerLot({ patterns, registre, taille: 5 });
  assert.ok(!scripts.some((s) => s.sujet.toLowerCase() === "réviser le bac"));
});

const kairn = { fait: "…", nest_pas: [], interdits: [], mots_interdits: ["chatbot", "crée tes cartes"] };
const scriptBase = { hook: "Voici trois façons simples", texte_ecran: "trois façons", script: "La première façon aide beaucoup et la deuxième aussi beaucoup vraiment", fin: "Dis-moi en commentaire" };

test("verifierScript : plagiat (8 mots consécutifs d'une transcription)", () => {
  const index = new Set(["la premiere facon aide beaucoup et la deuxieme"]); // 8-gramme normalisé
  const r = verifierScript(scriptBase, { indexPlagiat: index, kairn, motsCible: 12 });
  assert.equal(r.ok, false);
  assert.match(r.raison, /plagiat/);
});

test("verifierScript : statistique inventée (% ou nombre à 2 chiffres)", () => {
  const s = { ...scriptBase, script: "Environ 80 % des gens oublient tout très vite forcément" };
  assert.equal(verifierScript(s, { indexPlagiat: new Set(), kairn, motsCible: 12 }).ok, false);
});

test("verifierScript : promesse hors liste (mot interdit)", () => {
  const s = { ...scriptBase, script: "Colle ton cours dans le chatbot et pose des questions ensuite" };
  const r = verifierScript(s, { indexPlagiat: new Set(), kairn, motsCible: 12 });
  assert.equal(r.ok, false);
  assert.match(r.raison, /hors liste/);
});

test("verifierScript : longueur hors ±15 % rejetée, dans la cible acceptée", () => {
  assert.equal(verifierScript(scriptBase, { indexPlagiat: new Set(), kairn, motsCible: 3 }).ok, false); // trop long
  const court = { hook: "un", texte_ecran: "t", script: "deux trois", fin: "quatre" };
  assert.equal(verifierScript(court, { indexPlagiat: new Set(), kairn, motsCible: 4 }).ok, true); // 4 mots, cible 4
});

test("compterMots : compte les mots du texte normalisé", () => {
  assert.equal(compterMots("Voici, trois façons simples !"), 4);
});

test("marquerScript : met à jour statut et url dans le registre", () => {
  const dir = mkdtempSync(join(tmpdir(), "gen-"));
  try {
    ecrireRegistre(dir, [{ id: "S-20261001-1", statut: "a_tourner", url: null }]);
    const r = marquerScript(dir, "S-20261001-1", "poste", "https://x/y");
    assert.equal(r.statut, "poste");
    assert.equal(r.url, "https://x/y");
    assert.equal(chargerRegistre(dir)[0].statut, "poste");
    assert.throws(() => marquerScript(dir, "inconnu", "poste"), /introuvable/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
