import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  chargerBibliotheque,
  composerLot, inferSousNiche, verifierScript, utilisable, compterMots,
  chargerRegistre, ecrireRegistre, marquerScript, texteParle, phraseKairn, accesPour, consigneBase, promptScript,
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

test("utilisable : face caméra, pas sous la moyenne du créateur, pas déclinant/saturé sauf signature", () => {
  assert.equal(utilisable(base("hook", "A", "tendance")), true);
  assert.equal(utilisable(base("hook", "B", "tendance", { tournable: "non" })), false);
  assert.equal(utilisable(base("hook", "C", "sous_moyenne")), false);
  assert.equal(utilisable(base("hook", "D", "tendance", { fraicheur: "saturé" })), false);
  assert.equal(utilisable(base("hook", "E", "signature", { fraicheur: "saturé" })), true); // signature exempté
});

test("composerLot : catégorie = niveau de la base, exclusions, formules distinctes, ingrédients obligatoires", () => {
  const patterns = [
    base("structure", "S1", "tendance", { decl: ["réviser le bac (révision)", "vocabulaire anglais (langues)", "mémoriser un cours (mémoire)"] }),
    base("hook", "H1", "signature", { decl: ["fiches de révision", "liste de verbes anglais", "retenir des dates"] }),
    base("hook", "Hdiv", "tendance", { public: "divertissement", decl: ["un fait sur l'espace"] }),
    base("hook", "Hbad", "tendance", { tournable: "non", decl: ["x"] }),
    base("hook", "Hev", "sous_moyenne", { decl: ["y"] }),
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
  const s = { ...scriptBase, script: "Colle ton cours dans kairn, ton chatbot de révision, et c'est tout" };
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

test("texteParle : hook et fin déjà dans le script ne sont pas comptés deux fois", () => {
  const s = { hook: "Trois mots que tu dis mal.", script: "Trois mots que tu dis mal.\n\nUn : comfortable.\n\nDis-moi lequel.", fin: "Dis-moi lequel." };
  assert.equal(compterMots(texteParle(s)), 11);
  const separe = { hook: "Salut toi.", script: "Le corps.", fin: "Au revoir." }; // hors du script : ajoutés
  assert.equal(compterMots(texteParle(separe)), 6);
});

test("accesPour : essai sans compte un script sur deux, sinon la bio", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(accesPour), ["essai", "bio", "essai", "bio", "essai"]);
});

const avecKairn = (p) => ({ hook: "un deux", texte_ecran: "t", script: `un deux\n${p}`, fin: "" });
const kairnAcces = { ...kairn, acces: { essai: "essai sans compte sur kairn.me", bio: "lien dans la bio" } };

test("verifierScript : mention d'accès alternée (essai / bio)", () => {
  const essai = avecKairn("Colle ta liste dans kairn, essai sans compte sur kairn.me.");
  const bio = avecKairn("Colle ta liste dans kairn, lien dans la bio.");
  const opts = (acces) => ({ indexPlagiat: new Set(), kairn: kairnAcces, motsCible: compterMots(texteParle(essai)), acces });
  assert.equal(verifierScript(essai, opts("essai")).ok, true);
  assert.match(verifierScript(essai, opts("bio")).raison, /bio/);
  assert.equal(verifierScript(bio, { ...opts("bio"), motsCible: compterMots(texteParle(bio)) }).ok, true);
  assert.match(verifierScript(bio, { ...opts("essai"), motsCible: compterMots(texteParle(bio)) }).raison, /kairn\.me/);
});

test("verifierScript : phrase kairn reprise d'un autre script du lot rejetée", () => {
  const s = avecKairn("Tu colles ton cours dans kairn, il en tire les concepts et te pose des questions dessus, lien dans la bio.");
  const opts = { indexPlagiat: new Set(), kairn: kairnAcces, motsCible: compterMots(texteParle(s)), acces: "bio" };
  assert.match(verifierScript(s, { ...opts, phrasesKairnAvant: ["Mets ta fiche dans kairn : il en tire les concepts et te pose des questions dessus."] }).raison, /reprise/);
  assert.equal(verifierScript(s, { ...opts, phrasesKairnAvant: ["Kairn te repose chaque notion au bon moment, quelques minutes par jour."] }).ok, true);
  assert.match(phraseKairn(s), /^Tu colles ton cours dans kairn/);
});

test("consigneBase : Luna juge le hook pour une base hook, la structure pour une base structure", () => {
  assert.match(consigneBase({ axe: "hook", valeur: "Techniques illégales", redaction: {} }), /HOOK.*« Techniques illégales »/);
  assert.match(consigneBase({ axe: "structure", valeur: "Paires", redaction: {} }), /structure « Paires »/);
});

test("promptScript : mention d'accès et phrases kairn déjà utilisées transmises au modèle", () => {
  const combinaison = { base: { axe: "hook", valeur: "H", redaction: {}, exemples_reussis: [] }, ingredients: [], sousNiche: "langues", sujet: "x" };
  const p = promptScript({ combinaison, kairn: { ...kairnAcces, nest_pas: [], interdits: [] }, dureeS: 60, motsCible: 156, acces: "bio", phrasesKairnAvant: ["phrase A"] });
  assert.match(p, /« lien dans la bio »/);
  assert.match(p, /ne parle PAS de kairn\.me/);
  assert.match(p, /"phrase A"/);
  assert.match(p, /~156 mots/);
});

test("verifierScript : mots interdits cherchés seulement dans la phrase kairn (script langues)", () => {
  const k = { ...kairn, mots_interdits: ["en anglais", "utilisateurs", "prise de notes"] };
  const corps = "Comment on dit ça en anglais ? On dit it rings a bell.";
  const ok = { hook: "Comment on dit ça en anglais ?", texte_ecran: "t", script: `${corps}\n\nTu le dis en anglais sans réfléchir. Mets l'expression dans kairn, il te la redemande au bon moment. Lien dans la bio.`, fin: "" };
  const n = compterMots(texteParle(ok));
  assert.equal(verifierScript(ok, { indexPlagiat: new Set(), kairn: k, motsCible: n }).ok, true);
  const ko = { ...ok, script: `${corps}\n\nMets l'expression dans kairn, il te répond en anglais. Lien dans la bio.` };
  const r = verifierScript(ko, { indexPlagiat: new Set(), kairn: k, motsCible: compterMots(texteParle(ko)) });
  assert.equal(r.ok, false);
  assert.match(r.raison, /« en anglais »/);
});

test("verifierScript : variété kairn — mention d'accès ignorée, reformulations de Romain acceptées", () => {
  const s1 = avecKairn("Tu colles ton cours dans kairn, il te pose des questions dessus et te les repose au bon moment. Essai sans compte sur kairn.me.");
  const s3 = avecKairn("Pour te tester sans rien préparer, colle ton cours ou une capture dans kairn : il repère les notions clés, t'interroge dessus et te les repose au bon moment. Essai sans compte sur kairn.me.");
  const s5 = avecKairn("Je colle ce genre de liste dans kairn, il m'interroge dessus et me les fait revoir au bon moment. Essai sans compte sur kairn.me.");
  const opts = (x, autres) => ({ indexPlagiat: new Set(), kairn: kairnAcces, motsCible: compterMots(texteParle(x)), acces: "essai", phrasesKairnAvant: autres.map(phraseKairn) });
  assert.equal(verifierScript(s3, opts(s3, [s1, s5])).ok, true);
  assert.equal(verifierScript(s5, opts(s5, [s1, s3])).ok, true);
  assert.match(verifierScript(s1, opts(s1, [s1])).raison, /reprise/); // copie conforme : rejetée
});

test("bibliothèque : un exemple à la matière douteuse est retiré des exemples réussis", () => {
  const d = mkdtempSync(join(tmpdir(), "biblio-"));
  const ecrire = (f, x) => { mkdirSync(join(d, f, ".."), { recursive: true }); writeFileSync(join(d, f), JSON.stringify(x)); };
  ecrire("bibliotheque/patterns.json", [{ valeur: "x", exemples_reussis: [{ id: "1" }, { id: "2" }, { id: "3" }] }, { valeur: "y" }]);
  ecrire("bibliotheque/gabarits.json", []);
  ecrire("analyse/1.json", { duree_s: 30, matiere_douteuse: "inventée" });
  ecrire("analyse/2.json", { duree_s: 30 });
  assert.deepEqual(chargerBibliotheque(d).patterns.map((p) => p.exemples_reussis.map((e) => e.id)), [["2", "3"], []]);
});
