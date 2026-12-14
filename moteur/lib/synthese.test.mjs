import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { niveauNormalise, choisirExemples, verifierFiche, estARediger, redigerPatterns,
  rendreMarkdown, parOuCommencer, reprendreRedactions } from "./synthese.mjs";
import { creerBudget } from "./budget-projet.mjs";
import { creerDisjoncteur } from "./disjoncteur.mjs";

const ID = "7683497412253453601";
const ID2 = "7652432965426793760";
const ficheValide = (id = ID) => ({
  description: "Un pattern d'accroche sensationnaliste.",
  mecanisme: `Les exemples montrent une promesse forte dès l'ouverture [${id}].`,
  formule_hook: { forme: "N [techniques interdites] pour [résultat]", hooks: ["trois techniques interdites pour réviser"] },
  ce_qui_separe_reussi_rate: `Le rythme et la preuve diffèrent entre réussi et raté [${id}].`,
  gabarit: { s0_3: "accroche directe", s3_10: "promesse", corps: "liste développée", fin: "appel à s'abonner" },
  declinaisons_kairn: ["réviser le bac", "mémoriser du vocabulaire anglais", "fiches de mémorisation"],
});

test("niveauNormalise : forme fichier (sans accent ni espace ; la RÈGLE vit dans replication)", () => {
  assert.equal(niveauNormalise("réplique"), "replique");
  assert.equal(niveauNormalise("non concluant"), "non_concluant");
  assert.equal(niveauNormalise("tendance"), "tendance");
  assert.equal(niveauNormalise("signature"), "signature");
  assert.equal(niveauNormalise("sous_moyenne"), "sous_moyenne");
});

test("choisirExemples : au plus 2 par créateur, triés par lift", () => {
  const cont = [
    { id: "1", createur: "a", lift: 5 }, { id: "2", createur: "a", lift: 4 }, { id: "3", createur: "a", lift: 3 },
    { id: "4", createur: "b", lift: 2 },
  ];
  const ex = choisirExemples(cont, { ordre: "desc", max: 5 });
  assert.deepEqual(ex.map((e) => e.id), ["1", "2", "4"]); // a plafonné à 2 (ses deux meilleurs)
});

test("verifierFiche : accepte une fiche conforme", () => {
  assert.deepEqual(verifierFiche(ficheValide(), [ID]), { ok: true });
});

test("verifierFiche : rejette un id cité absent des exemples", () => {
  const f = { ...ficheValide(), mecanisme: "Une accroche forte [9999999999999999]." };
  assert.equal(verifierFiche(f, [ID]).ok, false);
});

test("verifierFiche : rejette un chiffre dans la prose (hors ids et hooks verbatim)", () => {
  const f = { ...ficheValide(), description: "Un pattern en 3 temps." };
  assert.equal(verifierFiche(f, [ID]).ok, false);
  // mais un chiffre dans un hook verbatim de formule_hook est toléré
  assert.equal(verifierFiche(ficheValide(), [ID]).ok, true);
});

test("verifierFiche : rejette un mécanisme sans citation d'id", () => {
  const f = { ...ficheValide(), mecanisme: "Une accroche forte, sans source." };
  assert.equal(verifierFiche(f, [ID]).ok, false);
});

test("estARediger : niveaux forts, ou hook à forte intention de niche", () => {
  assert.equal(estARediger({ niveau: "replique", axe: "format", qualite: {} }), true);
  assert.equal(estARediger({ niveau: "non_concluant", axe: "hook", qualite: { coms_niche: 0.6 } }), true);
  assert.equal(estARediger({ niveau: "non_concluant", axe: "sujet", qualite: { coms_niche: 0.9 } }), false);
  assert.equal(estARediger({ niveau: "sous_moyenne", axe: "hook", qualite: { coms_niche: 0.1 } }), false);
});

const patternRedigeable = () => ({
  axe: "hook", valeur: "Techniques illégales", niveau: "signature",
  lift_median: 3.5, dispersion: null, n_contenus: 34, n_createurs: 1,
  haut_bas: { total_haut: 1, total_bas: 0, moitieA: { haut: 1, bas: 0 }, moitieB: { haut: 0, bas: 0 } },
  fraicheur: { etiquette: "stable", f0_30: 3.5, f30_90: 3.1, f90_365: 3.6 },
  qualite: { enreg_vues: 0.057, partages_vues: 0.01, coms_niche: 0.52 },
  sous_niches: [{ sous_niche: "revision", n: 30, lift: 3.5 }], formats: [], declinabilite: { n_sujets: 2, sujets: ["maths", "langues"] },
  comptes: [{ createur: "robin.stud", sous_niche: "revision", lift: 3.5 }],
  exemples_reussis: [{ id: ID, url: `https://www.tiktok.com/@robin.stud/video/${ID}`, createur: "robin.stud", sous_niche: "revision", lift: 3.5, hook_verbatim: { paroles: "trois techniques", texte_ecran: null } }],
  exemples_rates: [], pertinence_kairn: { public: "cible", tournable: "oui", part_sous_niches_kairn: 1 },
});

test("redigerPatterns : une 2ᵉ exécution sans changement ne rappelle pas le modèle (cache)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "synth-"));
  try {
    let appels = 0;
    const appeler = async () => { appels++; return { valeur: ficheValide(), coutUsd: 0.1 }; };
    const commun = () => ({
      dataDir: dir, config: { pilote: { synthese: {} } }, cle: "x",
      budget: creerBudget({ usdParExecution: 10, usdParJour: 10, plafondBancUsd: 100 }),
      disjoncteur: creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 }),
      estimationParAppel: 0.1, appeler,
    });
    const p1 = [patternRedigeable()];
    await redigerPatterns({ ...commun(), patterns: p1 });
    assert.equal(appels, 1);
    assert.equal(p1[0].redaction.statut, "ok");
    const p2 = [patternRedigeable()];
    await redigerPatterns({ ...commun(), patterns: p2 });
    assert.equal(appels, 1); // cache : aucun nouvel appel
    assert.equal(p2[0].redaction.statut, "ok");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("redigerPatterns : fiche rejetée deux fois → statut a_verifier (pas de boucle)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "synth-"));
  try {
    let appels = 0;
    const appeler = async () => { appels++; return { valeur: { ...ficheValide(), description: "pattern en 3 temps" }, coutUsd: 0.05 }; };
    const p = [patternRedigeable()];
    await redigerPatterns({
      dataDir: dir, config: { pilote: { synthese: {} } }, cle: "x",
      budget: creerBudget({ usdParExecution: 10, usdParJour: 10, plafondBancUsd: 100 }),
      disjoncteur: creerDisjoncteur({ seuilDepassement: 0.5, echecsMax: 3 }),
      patterns: p, estimationParAppel: 0.05, appeler,
    });
    assert.equal(appels, 2); // un essai + une relance
    assert.equal(p[0].redaction.statut, "a_verifier");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rendreMarkdown : régénéré depuis le JSON, chiffres identiques", () => {
  const p = patternRedigeable();
  p.redaction = { ...ficheValide(), statut: "ok" };
  const autre = { ...patternRedigeable(), axe: "sujet", valeur: "Langue russe", niveau: "non_concluant", lift_median: 0.7, redaction: undefined };
  const md = rendreMarkdown({
    patterns: [p, autre], nContenus: 582, carrousels: [],
    sousNiches: [{ sousNiche: "revision", nContenus: 162, nCreateurs: 7, partReussites: 0.57, enregParVue: 0.026, partComsNiche: 0.49, nComs: 100 }],
  }, {});
  assert.ok(md.includes("Par où commencer"));
  assert.ok(md.includes("×3.5")); // lift du pattern (depuis le JSON)
  assert.ok(md.includes("52 %")); // coms niche
  assert.ok(md.includes("Techniques illégales"));
  assert.ok(md.includes("Langue russe")); // pattern non rédigé en ligne chiffrée
  assert.equal(parOuCommencer([p, autre]).length, 1); // seul le niveau fort entre dans « par où commencer »
});

test("prose reprise seulement si le niveau et les exemples n'ont pas bougé", () => {
  const p = (valeur, o = {}) => ({ axe: "hook", valeur, niveau: "tendance", qualite: {}, exemples_reussis: [{ id: "1" }], exemples_rates: [], ...o });
  const ok = { statut: "ok", description: "d" };
  const anciens = [p("a", { redaction: ok }), p("b", { redaction: ok }), p("c", { redaction: ok }), p("d", { redaction: { statut: "a_verifier" } })];
  const neufs = [p("a"), p("b", { niveau: "replique" }), p("c", { exemples_reussis: [{ id: "2" }] }), p("d")];
  assert.equal(reprendreRedactions(neufs, anciens), 1);
  assert.deepEqual(neufs.map((x) => x.redaction), [ok, undefined, undefined, undefined]);
});
