import assert from "node:assert/strict";
import { test } from "node:test";

import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { planifierFiltre, estimerFiltreApify, proposerCreateur2, selectionnerEquilibre, collecterMediasPilote, collecterCommentairesReprenable } from "./pilote.mjs";
import { creerBudget } from "./budget-projet.mjs";
import { creerDisjoncteur, ErreurDisjoncteur } from "./disjoncteur.mjs";

const PRIX = { clockworks: { parRun: 0.001, parVideo: 0.0037 } };
const config = {
  pilote: { createur1: "robin.stud", candidatsCreateur2: ["a", "b", "robin.stud"], metadataParCompte: 50 },
};

test("planifierFiltre : dédoublonne createur1, garde l'ordre, estime l'Apify par compte", () => {
  const plan = planifierFiltre(config, PRIX);
  assert.deepEqual(plan.map((p) => p.compte), ["robin.stud", "a", "b"]); // robin dédoublonné
  assert.equal(plan[0].estCreateur1, true);
  assert.equal(plan[1].estCreateur1, false);
  assert.equal(plan[0].estimationApify, 0.001 + 50 * 0.0037);
  assert.ok(Math.abs(estimerFiltreApify(plan) - 3 * (0.001 + 50 * 0.0037)) < 1e-9);
});

// Même forme que l'enregistrement réel : la décision est SOUS profil (pas au niveau racine).
const profil = (compte, part, decision, sous = "langues") => ({
  compte,
  profil: { partDansNiche: part, sousNicheDominante: sous, decision },
});

test("proposerCreateur2 : meilleur retenu par part dans la niche, createur1 exclu", () => {
  const profils = [
    profil("robin.stud", 0.95, "retenu"),
    profil("a", 0.7, "retenu"),
    profil("b", 0.82, "retenu"),
    profil("c", 0.4, "a_regarder"),
  ];
  const r = proposerCreateur2(profils, "robin.stud");
  assert.equal(r.propose, "b"); // 0.82 > 0.70 ; robin (0.95) exclu car createur1
  assert.equal(r.classement[0].compte, "b");
});

test("proposerCreateur2 : aucun candidat retenu → propose null", () => {
  const profils = [profil("robin.stud", 0.9, "retenu"), profil("a", 0.5, "a_regarder"), profil("b", 0.2, "ecarte")];
  const r = proposerCreateur2(profils, "robin.stud");
  assert.equal(r.propose, null);
});

test("selectionnerEquilibre : tourniquet entre sous-niches, meilleurs d'abord, écarte les non-retenus", () => {
  const p = (compte, sn, part, decision = "retenu") => ({ compte, sousNicheDominante: sn, partDansNiche: part, decision });
  const profils = [
    p("l1", "langues", 0.9), p("l2", "langues", 0.8), p("l3", "langues", 0.7),
    p("r1", "revision", 0.95), p("r2", "revision", 0.6),
    p("x", "lecture", 0.5, "a_regarder"), // non retenu, exclu
  ];
  const r = selectionnerEquilibre(profils, 4);
  assert.equal(r.length, 4);
  assert.ok(!r.some((c) => c.compte === "x")); // les non-retenus exclus
  // tourniquet : 1 langues (meilleur), 1 revision, puis 2e langues, 2e revision.
  assert.deepEqual(r.map((c) => c.compte), ["l1", "r1", "l2", "r2"]);
});

// --- Disjoncteur sur l'étape médias (incident du 30/09 : apidojo à 0 → secours clockworks ~17× plus cher) ---

const veilleConfigMedias = { couts: { apifyTiktok: { apidojo: { parVideo: 0.0003 } } } };
const cinquanteVideos = () => ({ contenus: Array.from({ length: 50 }, (_, i) => ({ id: String(i), format: "video" })) });

test("collecterMediasPilote : le disjoncteur coupe quand le secours fait déraper le coût de l'étape", async () => {
  const config = { pilote: { createurs: ["a", "b", "c"] }, disjoncteur: { seuilDepassement: 0.5, echecsMax: 3 } };
  const budget = creerBudget({ usdParExecution: 100, usdParJour: 100, plafondBancUsd: 100 });
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  // Estimation dry-run/compte = 50×0.0003 + 0.05 = 0.065 $ (apidojo). Le secours (apidojo à 0)
  // facture 0.31 $ : dès le 1er compte, réel (0.31) > estimation ×1.5 (0.0975) → coupe.
  const telecharger = async ({ budget }) => { budget.ajouter("apify", 0.31); return { videosOk: 50, apidojo: 0, secours: 50, videosEchec: 0, carrouselsOk: 0, images: 0 }; };
  await assert.rejects(
    () => collecterMediasPilote({ dataDir: ".", config, veilleConfig: veilleConfigMedias, cles: {}, budget, disjoncteur, telecharger, charger: cinquanteVideos }),
    ErreurDisjoncteur,
  );
  // Coupure au 1er compte : ~0.31 $ dépensé, pas les 3 comptes (~0.93 $).
  assert.ok(budget.lignes.apify < 0.62, `coupé tôt (dépensé ${budget.lignes.apify})`);
});

test("collecterMediasPilote : pas de coupure quand le coût réel suit l'estimation (apidojo nominal)", async () => {
  const config = { pilote: { createurs: ["a", "b"] }, disjoncteur: { seuilDepassement: 0.5, echecsMax: 3 } };
  const budget = creerBudget({ usdParExecution: 100, usdParJour: 100, plafondBancUsd: 100 });
  const disjoncteur = creerDisjoncteur(config.disjoncteur);
  const telecharger = async ({ budget }) => { budget.ajouter("apify", 0.015); return { videosOk: 50, apidojo: 50, secours: 0, videosEchec: 0, carrouselsOk: 0, images: 0 }; };
  const journal = await collecterMediasPilote({ dataDir: ".", config, veilleConfig: veilleConfigMedias, cles: {}, budget, disjoncteur, telecharger, charger: cinquanteVideos });
  assert.equal(journal.length, 2);
});

const veilleComs = { tiktok: { commentairesParVideo: 3 }, couts: { apifyTiktok: { commentaire: 0.001 } } };
const plafonds = { usdParExecution: 10, usdParJour: 10, plafondBancUsd: 100 };

test("collecterCommentairesReprenable : reprise par post, tranches, échec visible, zéro double paiement", async () => {
  const dir = mkdtempSync(join(tmpdir(), "coms-"));
  try {
    const contenus = ["1", "2", "3", "4", "5"].map((id) => ({ id, lien: `l${id}` }));
    // Post 1 déjà payé dans l'ancien fichier agrégé → doit être réamorcé et jamais recollecté.
    writeFileSync(join(dir, "commentaires-pilote.json"), JSON.stringify({ "1": { commentaires: [{ texte: "a", likes: 1 }] } }));

    // Collecteur factice, tranche de 2 : (2,3) rendent des commentaires ; (4,5) reviennent vides.
    const appels = [];
    const commenter = async ({ gagnants, budget }) => {
      appels.push(gagnants.map((g) => g.representante.id));
      const m = new Map();
      for (const g of gagnants) {
        const coms = ["4", "5"].includes(g.representante.id) ? [] : [{ text: `c${g.representante.id}`, diggCount: 2 }];
        m.set(g.representante.id, coms);
        budget.ajouter("apify", coms.length * 0.001);
      }
      return m;
    };
    const res = await collecterCommentairesReprenable({ dataDir: dir, contenus, veilleConfig: veilleComs, cles: {}, budget: creerBudget(plafonds), tailleTranche: 2, commenter });

    assert.deepEqual(appels, [["2", "3"], ["4", "5"]]); // post 1 sauté (réamorcé)
    assert.equal(existsSync(join(dir, "commentaires", "2.json")), true); // tranche réussie cachée
    assert.equal(existsSync(join(dir, "commentaires", "4.json")), false); // tranche vide = échec, non cachée
    assert.equal(res["1"].commentaires.length, 1); // réamorcé conservé
    assert.equal(res["4"].commentaires.length, 0); // agrégé mais vide

    // 2e passage : seuls les échecs (4,5) sont réessayés ; 1,2,3 ne repaient pas.
    appels.length = 0;
    const commenter2 = async ({ gagnants, budget }) => {
      appels.push(gagnants.map((g) => g.representante.id));
      const m = new Map();
      for (const g of gagnants) { m.set(g.representante.id, [{ text: "x", diggCount: 1 }]); budget.ajouter("apify", 0.001); }
      return m;
    };
    await collecterCommentairesReprenable({ dataDir: dir, contenus, veilleConfig: veilleComs, cles: {}, budget: creerBudget(plafonds), tailleTranche: 2, commenter: commenter2 });
    assert.deepEqual(appels, [["4", "5"]]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
