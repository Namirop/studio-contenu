import assert from "node:assert/strict";
import { test } from "node:test";

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  STATUTS, baseCreateur, classerPubs, lireCriteres, plancherDe, statutContenu, statutPub, statutsCreateur, versCriteres,
} from "./gagnants.mjs";

// Critères de test, fixés ici pour que les cas aux bornes ne bougent pas quand le compte change ses seuils.
const C = versCriteres({
  base: { taille: 30, min: 12, age_min_jours: 7 },
  age_confirme_jours: 7,
  portee: { ratio: 5 },
  percee: { ratio: 3, part_plancher: 0.5 },
  utilite: { ratio_min: 1, part_plancher: 0.5, enreg_min: 0.045, partages_min: 0.014, multiple_createur: 2 },
  flop: { ratio_max: 0.5 },
  planchers: { fr: 10_000, en: 25_000 },
  pubs: { jours_active: 60, jours_avec_variantes: 30, variantes_min: 3, jours_passee: 60, jours_permanente: 365, portee_forte: 100_000 },
});

const JOUR = 86_400_000;
const T0 = Date.UTC(2026, 8, 30);
const contenu = (id, jours, vues, extra = {}) => ({
  id, jours, dateMs: T0 - jours * JOUR, vues, enregistrements: 0, partages: 0, isPinned: false, ...extra,
});
/** Créateur régulier : `n` contenus de `vues` vues, un tous les 2 jours à partir de 10 jours. */
const regulier = (n, vues) => Array.from({ length: n }, (_, i) => contenu(`r${i}`, 10 + 2 * i, vues, { enregistrements: vues * 0.01, partages: vues * 0.002 }));
const baseOk = { n: 30, faible: false, mediane: 4_000, enregMedian: 0.01, partagesMedian: 0.002 };

test("plancher : par langue, et une langue inconnue est refusée", () => {
  assert.equal(plancherDe("fr", C), 10_000);
  assert.equal(plancherDe("en", C), 25_000);
  assert.throws(() => plancherDe("de", C), /aucun plancher/);
});

test("base : les `taille` plus proches, hors le contenu, hors épinglés, hors moins de 7 jours", () => {
  const cible = contenu("c", 40, 1);
  const tous = [cible, contenu("jeune", 3, 1e9), contenu("epingle", 41, 1e9, { isPinned: true }), ...regulier(40, 1_000)];
  const b = baseCreateur(cible, tous, C.base);
  assert.equal(b.n, 30);
  assert.equal(b.mediane, 1_000);
  assert.equal(b.faible, false);
  assert.equal(b.enregMedian, 0.01);
});

test("base : sous 12 voisins, faible ; un tel contenu n'est jamais gagnant ni flop", () => {
  const tous = [contenu("c", 30, 1e7), ...regulier(11, 100)];
  const b = baseCreateur(tous[0], tous, C.base);
  assert.equal(b.faible, true);
  assert.equal(statutContenu(tous[0], b, 10_000, C).statut, STATUTS.BASE_FAIBLE);
});

test("propriété : à base égale, plus de vues ne fait jamais descendre le statut de portée", () => {
  const rang = { flop: 0, neutre: 1, gagnant_utilite: 2, gagnant_portee: 3 };
  let precedent = -1;
  for (let vues = 0; vues <= 100_000; vues += 500) {
    const s = statutContenu(contenu("x", 20, vues), baseOk, 10_000, C).statut;
    assert.ok(rang[s] >= precedent || s === STATUTS.UTILITE, `${vues} vues → ${s}`);
    if (s !== STATUTS.UTILITE) precedent = rang[s];
  }
});

test("portée : ratio ≥ 5 et vues ≥ plancher, à 7 jours ou plus", () => {
  assert.equal(statutContenu(contenu("x", 7, 20_000), baseOk, 10_000, C).statut, STATUTS.PORTEE);
  assert.equal(statutContenu(contenu("x", 7, 19_999), baseOk, 10_000, C).statut, STATUTS.NEUTRE); // ratio 4,99
  const petit = { ...baseOk, mediane: 300 };
  assert.equal(statutContenu(contenu("x", 30, 9_999), petit, 10_000, C).statut, STATUTS.NEUTRE); // ×33 sous le plancher
  assert.equal(statutContenu(contenu("x", 30, 30_000), petit, 25_000, C).statut, STATUTS.PORTEE); // plancher anglais
});

test("percée : sous 7 jours, ratio ≥ 3 et la moitié du plancher ; sinon « jeune », jamais flop", () => {
  assert.equal(statutContenu(contenu("x", 6, 12_000), baseOk, 10_000, C).statut, STATUTS.PERCEE);
  assert.equal(statutContenu(contenu("x", 6, 11_999), baseOk, 10_000, C).statut, STATUTS.JEUNE);
  assert.equal(statutContenu(contenu("x", 2, 10), baseOk, 10_000, C).statut, STATUTS.JEUNE);
  const petit = { ...baseOk, mediane: 1_000 };
  assert.equal(statutContenu(contenu("x", 2, 4_999), petit, 10_000, C).statut, STATUTS.JEUNE); // ×5 sous la moitié
});

test("utilité : ratio ≥ 1, moitié du plancher, enregistrements ou partages au-dessus du max(absolu, 2 × créateur)", () => {
  const enr = (taux) => contenu("x", 20, 6_000, { enregistrements: 6_000 * taux });
  assert.equal(statutContenu(enr(0.045), baseOk, 10_000, C).statut, STATUTS.UTILITE);
  assert.equal(statutContenu(enr(0.044), baseOk, 10_000, C).statut, STATUTS.NEUTRE);
  const createurFort = { ...baseOk, enregMedian: 0.03 }; // 2 × 3 % = 6 % > 4,5 %
  assert.equal(statutContenu(enr(0.05), createurFort, 10_000, C).statut, STATUTS.NEUTRE);
  assert.equal(statutContenu(enr(0.06), createurFort, 10_000, C).statut, STATUTS.UTILITE);
  const part = contenu("x", 20, 6_000, { partages: 6_000 * 0.014 });
  assert.equal(statutContenu(part, baseOk, 10_000, C).statut, STATUTS.UTILITE);
  assert.equal(statutContenu({ ...enr(0.1), vues: 4_999, enregistrements: 500 }, baseOk, 10_000, C).statut, STATUTS.NEUTRE); // sous la moitié du plancher
  assert.equal(statutContenu(enr(0.1), { ...baseOk, mediane: 7_000 }, 10_000, C).statut, STATUTS.NEUTRE); // ratio < 1
});

test("portée et utilité à la fois : le statut reste de portée, le drapeau garde l'utilité", () => {
  const s = statutContenu(contenu("x", 20, 50_000, { enregistrements: 5_000 }), baseOk, 10_000, C);
  assert.equal(s.statut, STATUTS.PORTEE);
  assert.equal(s.aussiUtilite, true);
});

test("flop : ratio ≤ 0,5 à 7 jours ou plus", () => {
  assert.equal(statutContenu(contenu("x", 7, 2_000), baseOk, 10_000, C).statut, STATUTS.FLOP);
  assert.equal(statutContenu(contenu("x", 7, 2_001), baseOk, 10_000, C).statut, STATUTS.NEUTRE);
});

test("statutsCreateur : chaque contenu jugé contre les autres, base et ratio rendus", () => {
  const tous = [...regulier(20, 1_000), contenu("star", 30, 50_000)];
  const out = statutsCreateur(tous, { langue: "fr", criteres: C });
  const star = out.find((c) => c.id === "star");
  assert.equal(star.statut, STATUTS.PORTEE);
  assert.equal(star.base, 1_000);
  assert.equal(star.nBase, 20);
  assert.ok(out.filter((c) => c.id !== "star").every((c) => c.statut === STATUTS.NEUTRE));
});

test("pubs : active ≥ 60 j, ou ≥ 30 j avec 3 variantes actives ; passée si arrêtée après 60 j", () => {
  assert.equal(statutPub({ jours: 60, actif: true, variantes: 1 }, C.pubs).statut, "gagnante_active");
  assert.equal(statutPub({ jours: 30, actif: true, variantes: 3 }, C.pubs).statut, "gagnante_active");
  assert.equal(statutPub({ jours: 30, actif: true, variantes: 5, variantesActives: 2 }, C.pubs).statut, "non_gagnante");
  assert.equal(statutPub({ jours: 59, actif: false, variantes: 9 }, C.pubs).statut, "non_gagnante");
  assert.equal(statutPub({ jours: 60, actif: false, variantes: 1 }, C.pubs).statut, "gagnante_passee");
  const permanente = statutPub({ jours: 400, actif: true, variantes: 1, portee: "50K" }, C.pubs);
  assert.deepEqual(permanente, { statut: "gagnante_active", signalFaible: true });
  assert.equal(statutPub({ jours: 400, actif: true, variantes: 1, portee: "2M" }, C.pubs).signalFaible, false);
});

test("pubs : classement actives, puis passées, signal faible après les fortes", () => {
  const g = [
    { id: "passee", jours: 90, actif: false, variantes: 1 },
    { id: "faible", jours: 500, actif: true, variantes: 1, portee: 1_000 },
    { id: "forte", jours: 70, actif: true, variantes: 1 },
  ];
  assert.deepEqual(classerPubs(g, C.pubs).map((x) => x.id), ["forte", "faible", "passee"]);
});

test("lireCriteres : la section gagnants de veille.yaml du compte, validée", () => {
  const c = lireCriteres("kairn");
  assert.equal(c.base.taille, 30);
  assert.equal(c.base.min, 12);
  assert.equal(c.portee.ratio, 5);
  assert.deepEqual(c.planchers, { fr: 10_000, en: 25_000 });
  assert.equal(c.utilite.enregMin, 0.035);
  assert.equal(c.utilite.multipleCreateur, 1.5);
});

test("lireCriteres : section absente ou clé inconnue refusées", () => {
  const dir = mkdtempSync(join(tmpdir(), "gagnants-"));
  const f = join(dir, "veille.yaml");
  writeFileSync(f, "carrousels: {}\n");
  assert.throws(() => lireCriteres("x", f), /section gagnants invalide/);
  writeFileSync(f, "gagnants:\n  portee: { ratio: 5, ration: 3 }\n");
  assert.throws(() => lireCriteres("x", f), /portee/);
});
