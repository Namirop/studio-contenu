import assert from "node:assert/strict";
import { test } from "node:test";

import { planCompte, periodeFormat, versionsDa, contrastesFormat } from "./format-regles.mjs";

test("planCompte : 40 contenus ou moins au total → tous, historique_complet ; sinon les 30 récents", () => {
  assert.deepEqual(planCompte({ total: 40, contenusParCompte: 30, seuil: 40 }), { historiqueComplet: true, nombre: 40 });
  assert.deepEqual(planCompte({ total: 12, contenusParCompte: 30, seuil: 40 }), { historiqueComplet: true, nombre: 12 });
  assert.deepEqual(planCompte({ total: 41, contenusParCompte: 30, seuil: 40 }), { historiqueComplet: false, nombre: 30 });
  assert.deepEqual(planCompte({ total: 0, contenusParCompte: 30, seuil: 40 }), { historiqueComplet: false, nombre: 30 }); // inconnu
});

const seq = (motif) => [...motif].map((ch, i) => ({ id: `v${i}`, format: { C: "conforme", V: "variante", H: "hors_format" }[ch] }));

test("periodeFormat : passage hors_format → conforme, on ne garde que la période conforme", () => {
  const r = periodeFormat(seq("HHHHHH" + "C".repeat(20)), { blocMin: 3, seuilTropPeu: 15 });
  assert.equal(r.changement, true);
  assert.equal(r.sens, "vers_format");
  assert.equal(r.garde.length, 20);
  assert.equal(r.debut, "v6");
  assert.equal(r.tropPeu, false);
});

test("periodeFormat : l'inverse (conforme puis abandon), et moins de 15 conformes → trop_peu", () => {
  const r = periodeFormat(seq("C".repeat(10) + "HHHHHHHH"), { blocMin: 3, seuilTropPeu: 15 });
  assert.equal(r.sens, "hors_du_format");
  assert.equal(r.nAnalysables, 10);
  assert.equal(r.tropPeu, true);
});

test("periodeFormat : une vidéo hors format isolée ne coupe pas ; elle reste dans la période", () => {
  const r = periodeFormat(seq("CCCCCCCCHCCCCCCCCVCC"), { blocMin: 3, seuilTropPeu: 15 });
  assert.equal(r.changement, false);
  assert.equal(r.garde.length, 20);
  assert.equal(r.nAnalysables, 19); // le H isolé est gardé (médiane) mais pas compté comme analysable
});

test("periodeFormat : compte jamais au format → aucune période, trop_peu", () => {
  const r = periodeFormat(seq("HHHHH"), { blocMin: 3 });
  assert.equal(r.garde.length, 0);
  assert.equal(r.tropPeu, true);
});

test("versionsDa : nouvelle version seulement si le nouveau groupe tient 3 vidéos d'affilée", () => {
  const r = versionsDa([..."AAAABAAAABBBBB"], { persistanceMin: 3 });
  assert.deepEqual(r.versions, ["v1", "v1", "v1", "v1", "v1", "v1", "v1", "v1", "v1", "v2", "v2", "v2", "v2", "v2"]);
  assert.deepEqual(r.changements, [{ index: 9, de: "v1", vers: "v2" }]);
  assert.deepEqual(versionsDa([..."AAAA"]).versions, ["v1", "v1", "v1", "v1"]);
});

test("contrastesFormat : 20 % du haut et 20 % du bas (6 sur 30)", () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ id: `c${i}`, lift: i + 0.5, statut: i >= 15 ? "reussite" : "flop" }));
  const c = contrastesFormat(items);
  assert.equal(c.hauts.length, 6);
  assert.equal(c.bas.length, 6);
  assert.equal(c.hauts[0], "c29");
  assert.equal(c.bas[0], "c0");
});

test("cache : deux clés DA (ou grille) de comptes différents ne se recouvrent pas (identifiant dans `contenu`)", async () => {
  const { mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { creerCache } = await import("./cache.mjs");
  const dir = mkdtempSync(join(tmpdir(), "cache-"));
  try {
    const cache = creerCache(dir);
    const cle = (compte) => ({ contenu: `da:${compte}:1,2,3`, modele: "luna", mode: "version-da", versionPrompt: "1" });
    cache.ecrire(cle("a"), { groupes: ["A"] });
    assert.equal(cache.lire(cle("b")), null);
    assert.deepEqual(cache.lire(cle("a")), { groupes: ["A"] });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("premierDecollage : première vidéo à ≥ ×3 de ses voisines ; démarrage rapide si parmi les 5 premières", async () => {
  const { premierDecollage } = await import("./format-regles.mjs");
  assert.deepEqual(premierDecollage([100, 120, 900, 110, 100, 5000]), { index: 2, rapport: 900 / 110, demarrageRapide: true });
  const tard = premierDecollage([100, 100, 100, 100, 100, 100, 100, 1000, 100]);
  assert.equal(tard.index, 7);
  assert.equal(tard.demarrageRapide, false);
  assert.equal(premierDecollage([100, 150, 120, 200]), null); // rien ne décolle
  assert.equal(premierDecollage([5000]), null); // pas assez de voisines
});
