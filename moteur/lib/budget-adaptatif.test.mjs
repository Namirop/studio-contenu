import assert from "node:assert/strict";
import { test } from "node:test";

import { lireCredit, parRenouvellement } from "./apify-cles.mjs";
import { alerteCredit, budgetDuJour, clesAAjouter, clesIllisibles, joursRestants, rejouerCredit, repartir } from "./budget-adaptatif.mjs";

const maintenant = new Date("2026-12-14T07:00:00Z");
const fin = (j) => new Date(Date.UTC(2026, 11, 14 + j, 23, 59, 59, 999)).toISOString(); // fin de cycle dans j jours
const cle = (nom, reste, j, limite = 5) => ({ nom, reste, limite, fin: fin(j) });
const rien = Array.from({ length: 31 }, () => ({ nos_posts: 0, comptes_suivis: 0, pubs_meta: 0 }));
const calcul = (cles, charges = rien, o = {}) => budgetDuJour({ cles, charges, margeParCle: 0.5, plafondJour: 2, maintenant, ...o });
const couts = { coutSonde: 0.038, coutPhoto: 0.025, coutBase: 0.112, ficheParBase: 0.03, rereleves: 0, createursEnAttente: 100, createursParSonde: 6, socle: { sondes: 2, photos: 1 }, sondesDues: 20, photosDues: 20 };
const proche = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test("jours restants : aujourd'hui compris, un renouvellement cette nuit laisse un jour", () => {
  assert.deepEqual([joursRestants(fin(0), maintenant), joursRestants(fin(1), maintenant), joursRestants(fin(29), maintenant)], [1, 2, 30]);
});

test("budget : crédit moins marge, réparti sur les jours de chaque clé", () => {
  const b = calcul([cle("a", 5, 29), cle("b", 3.5, 9)]);
  assert.deepEqual(b.cles.map((c) => c.nom), ["b", "a"]);
  proche(b.brut, 3 / 10 + 4.5 / 30);
  assert.equal(b.budget, 0.45);
  assert.deepEqual([b.credit, b.marge, b.nonCouvert], [8.5, 1, 0]);
});

test("renouvellement le lendemain : tout le crédit de la clé est à dépenser, borné par le plafond du jour", () => {
  const b = calcul([cle("a", 5, 0), cle("b", 5, 29)]);
  proche(b.brut, 4.5 + 4.5 / 30);
  assert.equal(b.budget, 2);
  // À deux jours, la clé donne la moitié chaque jour.
  proche(calcul([cle("a", 2.5, 1)]).brut, 1);
});

test("crédit presque vide : rien sous la marge, jamais de budget négatif, les postes fixes passent avant", () => {
  const vide = calcul([cle("a", 0.3, 12), cle("b", 0, 3)]);
  assert.deepEqual([vide.budget, vide.marge], [0, 0.3]);
  const charges = rien.map((_, j) => ({ nos_posts: 0.1, comptes_suivis: 0, pubs_meta: j ? 0 : 1.5 }));
  const juste = calcul([cle("a", 1.2, 20)], charges);
  assert.equal(juste.budget, 0);
  proche(juste.reserves.pubs_meta + (juste.reserves.nos_posts ?? 0), 0.7);
  assert.ok(juste.nonCouvert > 0.8);
  assert.ok(juste.cles.every((c) => c.libre >= 0));
  const r = repartir({ ...couts, budget: 0 });
  assert.deepEqual([r.sondes, r.photos, r.bases, r.parts.plafond_usd], [0, 0, 0, 0]);
});

test("postes fixes : chaque clé paie sa part jusqu'à son renouvellement, puis son nouveau crédit prend le relais", () => {
  const charges = rien.map(() => ({ nos_posts: 0.1 }));
  const b = calcul([cle("a", 5, 29), cle("b", 5, 29)], charges);
  proche(b.reserves.nos_posts, 3);
  proche(b.cles[0].reserves.nos_posts, 1.5);
  // b se renouvelle dans 10 jours : elle ne réserve que sa part des 10 premiers, et a ne paie pas tout le reste.
  const c = calcul([cle("a", 5, 29), cle("b", 2, 9)], charges);
  const [kb, ka] = c.cles;
  proche(kb.reserves.nos_posts, 0.5);
  proche(ka.reserves.nos_posts, 1.5);
});

test("le budget ne tombe jamais à sec : 90 jours rejoués avec les vrais soldes, marge intacte", () => {
  const depart = [[4.988, 14], [0.147, 8], [3.722, 7], [4.914, 26], [4.8, 26], [5, 27], [2.823, 19], [4.897, 28], [5, 29], [5, 29]];
  const cles = depart.map(([reste, j], i) => ({ nom: `k${i}`, reste, limite: 5, jourFin: j }));
  const charge = (j) => ({ nos_posts: 0.06, comptes_suivis: [1, 4].includes(j % 7) ? 0.5 : 0, pubs_meta: j % 14 === 0 ? 1.5 : 0 });
  let mini = Infinity, depense = 0, perdu = 0;
  for (let j = 0; j < 90; j++) {
    for (const c of cles) if (c.jourFin < j) { perdu += c.reste; c.reste = c.limite; c.jourFin += 30; }
    const t = new Date(maintenant.getTime() + j * 86_400_000);
    const b = calcul(cles.map((c) => ({ ...c, fin: fin(c.jourFin) })), rien.map((_, k) => charge(j + k)), { maintenant: t });
    assert.ok(b.nonCouvert < 1e-9 && b.budget <= 2, `jour ${j}`);
    let du = b.budget + Object.values(charge(j)).reduce((s, x) => s + x, 0);
    depense += du;
    // Les runs partent sur la clé la plus proche de son renouvellement, comme en service.
    for (const c of parRenouvellement(cles.map((x) => Object.assign(x, { fin: fin(x.jourFin) })), 0.5).map((x) => cles.find((y) => y.nom === x.nom))) { const p = Math.min(du, c.reste); c.reste -= p; du -= p; }
    assert.ok(du < 1e-9, `à sec le jour ${j}`);
    mini = Math.min(mini, cles.reduce((s, c) => s + c.reste, 0));
  }
  assert.ok(mini > 5, `crédit le plus bas : ${mini.toFixed(2)} $`);
  assert.ok(depense / 90 > 1.2, `dépense moyenne : ${(depense / 90).toFixed(2)} $ par jour`);
  assert.ok(perdu < 0.2 * depense, `perdu au renouvellement : ${perdu.toFixed(2)} $`);
});

test("une clé illisible, sans date ou au cycle passé empêche le calcul", () => {
  const k = [cle("a", 5, 3), { nom: "b", reste: null, fin: fin(3) }, { nom: "c", reste: 5, fin: null }, cle("d", 5, -2)];
  assert.deepEqual(clesIllisibles(k, maintenant), ["b", "c", "d"]);
});

test("répartition : socle, puis bases des créateurs en attente, puis d'autres sondes quand il n'en manque plus", () => {
  const r = repartir({ ...couts, budget: 1.4 });
  assert.deepEqual([r.sondes, r.photos, r.bases], [2, 1, 9]);
  proche(r.parts.sondes_usd + r.parts.photos_usd + r.parts.bases_usd + r.parts.fiches_usd + r.inutilise, 1.4);
  assert.equal(repartir({ ...couts, budget: 2, basesMax: 4 }).bases, 4);
  const peu = repartir({ ...couts, budget: 2, createursEnAttente: 0, createursParSonde: 2 });
  assert.ok(peu.sondes > 4 && peu.bases <= peu.sondes * 2 && peu.bases > 4);
  // Budget trop court pour le socle et une base : la base d'abord, si un créateur attend.
  assert.deepEqual((({ sondes, photos, bases }) => [sondes, photos, bases])(repartir({ ...couts, budget: 0.2 })), [0, 0, 1]);
  assert.deepEqual((({ sondes, photos, bases }) => [sondes, photos, bases])(repartir({ ...couts, budget: 0.2, createursEnAttente: 0 })), [2, 1, 0]);
  // Plus aucun mot-clé dû : le reste n'est pas affecté.
  const fini = repartir({ ...couts, budget: 2, createursEnAttente: 1, sondesDues: 0, photosDues: 0 });
  assert.deepEqual([fini.bases, fini.sondes], [1, 0]);
  proche(fini.inutilise, 2 - 0.142);
});

test("crédit d'un compte : son plafond d'usage (10 $ pour l'un d'eux), date de fin de cycle", () => {
  const moi = { username: "x", plan: { maxMonthlyUsageUsd: 10, monthlyUsageCreditsUsd: 5 } };
  const limites = { limits: { maxMonthlyUsageUsd: 10 }, current: { monthlyUsageUsd: 0.4 }, monthlyUsageCycle: { endAt: fin(3) } };
  assert.deepEqual(lireCredit(moi, limites), { compte: "x", utilise: 0.4, limite: 10, renouvele: 5, reste: 9.6, fin: fin(3) }); // le bonus compte dans le solde, pas au cycle suivant
  assert.equal(lireCredit(moi, undefined).reste, null);
  assert.equal(lireCredit(undefined, undefined).compte, null);
});

test("ordre d'usage : renouvellement le plus proche d'abord, clés presque vides à la fin", () => {
  assert.deepEqual(parRenouvellement([cle("a", 5, 20), cle("b", 0.1, 1), cle("c", 4, 5), cle("d", 5, 5)], 0.5).map((c) => c.nom), ["d", "c", "a", "b"]);
});

test("cibles prioritaires : jugées le jour même au-delà du rythme, jusqu'au plafond de sécurité ; les autres non", () => {
  const r = repartir({ ...couts, budget: 1.4, plafondPrioritaire: 3, prioritairesEnAttente: 15 });
  assert.deepEqual([r.bases, r.basesPrevues], [9, 15]);
  assert.equal(r.basesPrioritaires, Math.floor((3 - 0.101) / 0.142));
  assert.deepEqual([r.parts.plafond_usd, r.parts.plafond_prioritaire_usd, r.parts.fiche_par_base_usd], [1.4, 3, 0.03]);
  // Sans file prioritaire, rien ne dépasse le rythme.
  assert.equal(repartir({ ...couts, budget: 1.4, plafondPrioritaire: 3 }).basesPrevues, 9);
});

test("crédit rejoué : date où la marge est entamée, clés à ajouter ; un renouvellement relance une clé", () => {
  const o = { margeParCle: 0.5, maintenant };
  // 4 $ au-dessus de la marge à 1 $ par jour : quatre jours payés (15 au 18), le 19 ne l'est plus.
  assert.deepEqual(rejouerCredit({ cles: [cle("a", 4.5, 29)], parJour: 1, ...o }), { sousMargeLe: "2026-12-19", renouvellement: "2027-01-13" });
  // Renouvelée le 18, elle repart avec 4,50 $.
  assert.equal(rejouerCredit({ cles: [cle("a", 4.5, 3)], parJour: 1, ...o }).sousMargeLe, "2026-12-22");
  assert.equal(rejouerCredit({ cles: [cle("a", 5, 29), cle("b", 5, 29)], parJour: 0.3, ...o }).sousMargeLe, null);
  assert.equal(clesAAjouter({ cles: [cle("a", 5, 29), cle("b", 5, 29)], parJour: 0.3, ...o }).cles, 0);
  const n = clesAAjouter({ cles: [cle("a", 5, 29), cle("b", 5, 29)], parJour: 1, ...o }).cles;
  assert.equal(n, 5); // 30 $ à payer, 4,50 $ utiles par clé : sept clés
  assert.equal(clesAAjouter({ cles: [], parJour: 1000, ...o }).cles, null);
});

test("alerte anticipée : seulement si la marge est entamée avant le prochain renouvellement", () => {
  const o = { margeParCle: 0.5, maintenant };
  assert.match(alerteCredit({ cles: [cle("a", 4.5, 29)], parJour: 1, ...o }), /1\.00 \$ par jour.*sous la marge le 2026-12-19, avant le prochain renouvellement d'une clé \(2027-01-13\).*30 jours : 6\.$/);
  assert.equal(alerteCredit({ cles: [cle("a", 4.5, 2)], parJour: 1, ...o }), null);
  assert.equal(alerteCredit({ cles: [cle("a", 4.5, 29)], parJour: 0, ...o }), null);
  assert.equal(alerteCredit({ cles: [], parJour: 1, ...o }), null);
});
