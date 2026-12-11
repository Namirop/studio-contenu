import assert from "node:assert/strict";
import { test } from "node:test";

import { lireCriteres } from "../sources/gagnants.mjs";
import {
  aleatoire, caseGrille, criteresCase, croiser, ecartTaux, evaluable, exemplesParSens, motifBascule, regrouper, rejouerPubs, tirer,
} from "./rejouer-criteres.mjs";

const JOUR = 86_400_000;
const T0 = Date.UTC(2026, 8, 30);
const K = lireCriteres("kairn");
const contenu = (id, jours, vues) => ({ id, jours, dateMs: T0 - jours * JOUR, vues, enregistrements: 0, partages: 0, isPinned: false });

test("aléatoire à graine : même graine, même suite ; valeurs dans [0, 1[", () => {
  const a = aleatoire(7), b = aleatoire(7), c = aleatoire(8);
  const sa = Array.from({ length: 50 }, a);
  assert.deepEqual(sa, Array.from({ length: 50 }, b));
  assert.notDeepEqual(sa, Array.from({ length: 50 }, c));
  assert.ok(sa.every((x) => x >= 0 && x < 1));
});

test("tirage : sans remise, au plus k, rejouable", () => {
  const items = Array.from({ length: 100 }, (_, i) => i);
  const t = tirer(items, 20, aleatoire(1));
  assert.equal(t.length, 20);
  assert.equal(new Set(t).size, 20);
  assert.deepEqual(t, tirer(items, 20, aleatoire(1)));
  assert.equal(tirer([1, 2], 20, aleatoire(1)).length, 2);
});

test("case de grille : le minimum de base suit une taille plus petite", () => {
  const c = criteresCase({ ratio: 8, plancher: 25_000, taille: 10 }, K);
  assert.equal(c.base.min, 10);
  assert.equal(c.portee.ratio, 8);
  assert.equal(c.planchers.fr, 25_000);
  assert.equal(criteresCase({ ratio: 5, plancher: 10_000, taille: 30 }, K).base.min, 12);
});

test("case de grille : gagnants, part des deux premiers, créateurs sans gagnant", () => {
  const regulier = (p, n) => Array.from({ length: n }, (_, i) => contenu(`${p}${i}`, 10 + i, 1_000));
  const par = {
    a: [...regulier("a", 20), contenu("a-star", 15, 50_000), contenu("a-star2", 16, 60_000)],
    b: [...regulier("b", 20), contenu("b-star", 15, 50_000)],
    c: regulier("c", 20),
  };
  const r = caseGrille(par, criteresCase({ ratio: 5, plancher: 10_000, taille: 30 }, K));
  assert.deepEqual(r, { gagnants: 3, partTop2: 1, createursSans: 1, createurs: 3 });
});

test("croisement et exemples par sens : les diagonales ne sont pas des bascules", () => {
  const items = [{ a: "x", b: "x" }, { a: "x", b: "y" }, { a: "x", b: "y" }, { a: "z", b: "y" }];
  const t = croiser(items, (i) => i.a, (i) => i.b);
  assert.deepEqual(t.cellules, { x: { x: 1, y: 2 }, z: { y: 1 } });
  const ex = exemplesParSens(items, (i) => i.a, (i) => i.b, 1, aleatoire(3));
  assert.deepEqual(ex.map((e) => [e.sens, e.total, e.exemples.length]), [["x → y", 2, 1], ["z → y", 1, 1]]);
});

test("écart de taux de gagnants et contenus évaluables", () => {
  const g = (statut) => ({ statut });
  assert.equal(ecartTaux([g("gagnant_portee"), g("neutre")], [g("flop"), g("neutre")]), 0.5);
  assert.equal(ecartTaux([], [g("flop")]), null);
  assert.equal(evaluable(g("jeune")), false);
  assert.equal(evaluable(g("base_faible")), false);
  assert.equal(evaluable(g("flop")), true);
});

test("regroupement : familles, public réduit, trait retiré, étiquette inconnue sans famille", () => {
  const grille = {
    axes: { hook: { question: ["Q"] }, structure: { liste: ["L"] }, format: { ecran: ["S"], "voix-sur-images": ["V"], carrousel: ["C"] } },
    traits: { retires: ["mot_transgressif"], public: { large: ["large"], cible: ["cible", "tres_etroit"] } },
  };
  const r = regrouper({ hook: "Q", structure: "autre", format: "S", traits: { public: "tres_etroit", mot_transgressif: true, adresse_tu: true } }, grille);
  assert.equal(r.hook, "question");
  assert.equal(r.structure, null);
  assert.equal(r.format, "ecran");
  assert.deepEqual(r.traits, { public: "cible", adresse_tu: true });
});

test("motif de bascule : la première condition v3 qui manque, ou la raison du gain", () => {
  const c = (liftAncien, statut, vues = 50_000) => ({ liftAncien, statut, vues });
  assert.equal(motifBascule(c(6, "gagnant_portee"), 10_000), null);
  assert.equal(motifBascule(c(2, "neutre"), 10_000), null);
  assert.equal(motifBascule(c(6, "jeune"), 10_000), "perte : moins de 7 jours");
  assert.equal(motifBascule(c(6, "neutre", 8_000), 10_000), "perte : sous le plancher");
  assert.equal(motifBascule(c(6, "neutre"), 10_000), "perte : ratio sous le seuil sur la base v3");
  assert.equal(motifBascule(c(1.2, "gagnant_utilite"), 10_000), "gain : utilité");
  assert.equal(motifBascule(c(3, "gagnant_portee"), 10_000), "gain : ratio ≥ seuil sur la base v3");
});

test("pubs : une campagne arrêtée entre 30 et 59 jours avec variantes perd son statut ; arrêtée après 60 jours, passée", () => {
  const pub = (id, texte, jours, actif, collation = 1) => ({ id, source: "apify", annonceur: "A", pageId: "p", pays: "US", texte, jours, actif, collation, plateformes: [], portee: null, debut: "2026-01-01", format: "video" });
  const selection = { joursMin: 60, joursMinAvecVariantes: 30, variantesMin: 3, exigerActive: false, joursPermanente: 365, porteeForte: 100_000 };
  const r = rejouerPubs([pub("1", "un", 40, false, 5), pub("2", "deux", 70, false), pub("3", "trois", 35, true, 4)], selection, K.pubs);
  assert.deepEqual(r.map((g) => [g.ancien, g.statut]), [["gagnante", "non_gagnante"], ["gagnante", "gagnante_passee"], ["gagnante", "gagnante_active"]]);
});
