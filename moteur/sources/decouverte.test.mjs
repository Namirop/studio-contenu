import { test } from "node:test";
import assert from "node:assert/strict";

import { STATUTS } from "./gagnants.mjs";
import { motsSansBanc, appliquerExclus, apresSonde, avecPhotos, apparitionsDeNosPosts, choisirBases, compterFiches, createursEnFile, lignesBases, ordreDesBases, poursuit, bilanSonde, crediterMots, fusionnerValides, planDecouverte, prochaineSonde, rendement, statuerPertinents, statutApresSonde } from "./decouverte.mjs";

const JOUR = 86_400_000;
const rotation = { fort: 2, moyen: 4, nul: 7, surveille: 7 };
const seuils = { actif: { part_cible_min: 0.3, nouveaux_createurs_min: 2 }, part_surveille_min: 0.1, surveillance_seule: { enregistreurs: { max: 3 } } };

test("fusion des mots-clés validés : statut du banc, sonde « banc », état existant gardé", () => {
  const valides = { fr: { langues: [{ requete: "a", type: "motcle", statut: "actif", part_cible: 0.9 }, { requete: "b", statut: "retire" }] }, en: { lecteurs: [{ requete: "c" }] } };
  const e = fusionnerValides({ mots: { "fr|a": { statut: "surveille", sondes: [] } } }, valides, "2026-12-11T00:00:00Z");
  assert.equal(e.mots["fr|a"].statut, "surveille");
  assert.deepEqual(e.mots["fr|b"].sondes, [{ le: "2026-12-11T00:00:00Z", origine: "banc", part: null }]);
  assert.equal(e.mots["en|c"].statut, "candidat");
  assert.deepEqual(e.mots["en|c"].sondes, []);
});

test("mots-clés sans banc : seuls ceux marqués entrent, comme candidats, avec leur case", () => {
  const manuelle = { fr: { memoire: [{ requete: "répétition espacée", sans_banc: true }], langues: [{ requete: "jamais sondé" }] }, exclus: [{ langue: "fr", requete: "x" }] };
  const e = fusionnerValides({ mots: {} }, motsSansBanc(manuelle), "2026-12-11T00:00:00Z");
  assert.deepEqual(Object.entries(e.mots).map(([k, m]) => [k, m.cible, m.statut, m.type, m.sondes]), [["fr|répétition espacée", "memoire", "candidat", "motcle", []]]);
  assert.deepEqual(motsSansBanc({}), {});
});

test("rendement et prochaine sonde selon la rotation", () => {
  assert.equal(rendement([{ origine: "banc" }]), "moyen");
  assert.equal(rendement([{ nouveauxGagnants: 1 }, { nouveauxPertinents: 0, nouveauxGagnants: 0 }]), "fort");
  assert.equal(rendement([{ nouveauxPertinents: 0 }, { nouveauxPertinents: 0 }]), "nul");
  const le = "2026-12-01T00:00:00Z";
  assert.equal(prochaineSonde({ statut: "actif", sondes: [{ le, nouveauxGagnants: 1 }] }, rotation), Date.parse(le) + 2 * JOUR);
  assert.equal(prochaineSonde({ statut: "surveille", sondes: [{ le }] }, rotation), Date.parse(le) + 7 * JOUR);
  assert.equal(prochaineSonde({ statut: "retire", sondes: [{ le }] }, rotation), null);
  assert.equal(prochaineSonde({ statut: "candidat", sondes: [] }, rotation), 0);
});

test("plan du jour : une sonde par case, ses candidats d'abord, puis rendement, sous le budget", () => {
  const vieux = "2026-11-01T00:00:00Z";
  const m = (langue, cible, requete, statut, sondes = [{ le: vieux, nouveauxPertinents: 1 }]) => ({ langue, cible, requete, statut, sondes });
  const etat = { mots: {
    1: m("fr", "langues", "a", "actif", [{ le: vieux, nouveauxGagnants: 1 }]),
    2: m("fr", "langues", "b", "actif"),
    3: m("fr", "lecteurs", "c", "actif", [{ le: vieux, nouveauxPertinents: 0 }, { le: vieux, nouveauxPertinents: 0 }]),
    4: m("en", "langues", "d", "candidat", []),
    5: m("en", "langues", "e", "candidat", []),
    6: m("en", "langues", "f", "candidat", []),
    7: m("fr", "langues", "g", "retire"),
    8: m("fr", "langues", "h", "actif", [{ le: new Date(Date.parse("2026-12-11")).toISOString(), nouveauxPertinents: 1 }]),
  } };
  const p = planDecouverte({ etat, maintenant: Date.parse("2026-12-11T12:00:00Z"), coutSonde: 0.05, budget: 0.2, candidatsMax: 2, rotation });
  // fr/langues a déjà été sondée cette semaine (« h ») : elle passe après les cases qui ne l'ont pas été.
  assert.deepEqual(p.sondes.map((x) => x.requete), ["d", "c", "e", "a"]);
  assert.deepEqual(p.reportes.map((x) => x.requete), ["b"]);
  assert.ok(Math.abs(p.cout - 0.2) < 1e-9);
});

test("bilan et statut d'un mot-clé après une sonde", () => {
  const mot = { langue: "fr", cible: "langues", statut: "actif", sondes: [] };
  const c = (id, annonceur) => ({ id, annonceur: `@${annonceur}` });
  const contenus = [c("1", "neuf"), c("2", "connu"), c("3", "autre"), c("4", "x")];
  const b = bilanSonde({ contenus, tri: { 1: { cible: "langues", langue: "fr" }, 2: { cible: "langues", langue: "fr" }, 3: { cible: "langues", langue: "fr" }, 4: { cible: "langues", langue: "en" } }, mot, vusAvant: new Set(["2"]), createursConnus: new Set(["connu"]) });
  assert.deepEqual(b, { n: 4, part: 0.75, pertinents: 3, incertaines: 0, autreLangue: 1, nouveauxPertinents: 2, nouveauxCreateurs: 2 });
  assert.equal(statutApresSonde(mot, b, seuils), "actif");
  assert.equal(statutApresSonde({ ...mot, cible: "enregistreurs" }, b, seuils), "surveille");
  // Sous le seuil : surveillé la première fois, retiré à la seconde ; un candidat est retiré tout de suite.
  const vide = { n: 10, part: 0, pertinents: 0, nouveauxPertinents: 0, nouveauxCreateurs: 0 };
  const une = apresSonde({ ...mot, sondes: [{ le: "x", part: 0.5 }] }, vide, { le: "y", cout: 0.05 }, seuils);
  assert.equal(une.statut, "surveille");
  assert.equal(apresSonde(une, vide, { le: "z", cout: 0.05 }, seuils).statut, "retire");
  assert.equal(statutApresSonde({ ...mot, statut: "candidat" }, vide, seuils), "retire");
});

test("bases à demander et statut v3 avec la base du créateur", () => {
  const criteres = {
    planchers: { fr: 10000 }, ageConfirmeJours: 7,
    base: { taille: 30, min: 3, ageMinJours: 7 }, percee: { ratio: 5, partPlancher: 0.5 },
    portee: { ratio: 5 }, utilite: { ratioMin: 1, partPlancher: 0.5, enregMin: 0.035, partagesMin: 0.01, multipleCreateur: 1.5 }, flop: { ratioMax: 0.5 },
  };
  const c = (id, annonceur, vues, jours = 20) => ({ id, annonceur: `@${annonceur}`, langue: "fr", debut: new Date(Date.parse("2026-12-11") - jours * JOUR).toISOString().slice(0, 10), jours, metriques: { vues, enregistrements: 0, partages: 0 } });
  const pertinents = [c("1", "a", 200000), c("2", "a", 40000), c("3", "b", 5000), c("4", "c", 90000)];
  const maintenant = Date.parse("2026-12-11");
  const enFile = (pertinents, bases = {}, o = {}) => createursEnFile({ pertinents, bases, maintenant, criteres, validiteJours: 30, ...o });
  // Une fois par créateur, au-dessus du plancher, sans base encore valide.
  assert.deepEqual(enFile(pertinents, { c: { le: "2026-12-01T00:00:00Z" } }), [{ createur: "a", langue: "fr", cible: undefined, vues: 200000 }]);
  const de = (cible, x) => ({ ...x, cible });
  const o = { prioritaires: new Set(["langues", "lecteurs", "memoire"]), fiches: { langues: 60, lecteurs: 2, etudiants: 30 } };
  const file = [
    de("etudiants", c("20", "temoin", 900000)), de("incertaine", c("21", "doute", 400000)), de("langues", c("22", "l1", 500000)), de("langues", c("23", "l2", 60000)), de("langues", c("24", "l3", 20000)),
    de("lecteurs", c("25", "lecteur", 15000)), de("memoire", c("26", "m1", 12000)), de("memoire", c("27", "m2", 11000)), de("lecteurs", c("28", "petit", 9000)),
    // Vu pour deux cibles prioritaires : compte pour la moins fournie, même moins vu.
    de("langues", c("29", "double", 800000)), de("lecteurs", c("30", "double", 14000)),
  ];
  const ordonnes = ordreDesBases(enFile(file, {}, o), o);
  // À tour de rôle, la cible la moins fournie d'abord (memoire 0, lecteurs 2, langues 60) ; une file vide est sautée ; puis
  // incertaine, puis le témoin, pourtant le plus vu.
  assert.deepEqual(ordonnes.map((x) => x.createur), ["m1", "lecteur", "l1", "m2", "double", "l2", "l3", "doute", "temoin"]);
  const noms = (r) => choisirBases(ordonnes, { prioritaires: o.prioritaires, ...r }).map((x) => x.createur);
  assert.deepEqual(noms({ max: 3 }), ["m1", "lecteur", "l1"]);
  // Au-delà du rythme, seulement les prioritaires ; au rythme, les autres prennent ce qui reste.
  assert.equal(noms({ max: 3, maxPrioritaires: 20 }).length, 7);
  assert.equal(noms({ max: 3, maxPrioritaires: 5 }).length, 5);
  assert.equal(noms({ max: 8, maxPrioritaires: 20 }).at(-1), "doute");
  const L = lignesBases(ordonnes, { basesMax: 3, basesPrioritairesMax: 10 }, o.prioritaires);
  assert.match(L[0], /memoire 2 sur 2, .*langues 3 sur 3/);
  assert.match(L[0], /etudiants 0 sur 1/);
  assert.match(L.at(-1), /passeront avant les autres cibles, jusqu'à 10 bases en tout/);
  const bases = { a: { contenus: [c("10", "a", 10000, 30), c("11", "a", 12000, 40), c("12", "a", 8000, 50)] } };
  const s = statuerPertinents(pertinents, bases, criteres);
  assert.deepEqual(s.map((x) => [x.contenu.id, x.statut]), [["1", STATUTS.PORTEE], ["2", STATUTS.NEUTRE]]);
});

test("une sonde due le même jour part, même quelques minutes avant l'heure de la précédente", () => {
  const etat = { mots: { 1: { langue: "fr", cible: "langues", requete: "a", statut: "actif", sondes: [{ le: "2026-12-14T07:05:00Z", nouveauxGagnants: 1 }] } } };
  const plan = (quand) => planDecouverte({ etat, maintenant: Date.parse(quand), coutSonde: 0.05, budget: 0.2, candidatsMax: 2, rotation }).sondes.length;
  assert.equal(plan("2026-12-16T07:00:00Z"), 1);
  assert.equal(plan("2026-12-15T07:10:00Z"), 0);
});

test("exclus retirés, et gagnant crédité à la dernière sonde de son mot-clé", () => {
  const m = (requete) => ({ langue: "fr", cible: "langues", requete, statut: "actif", sondes: [{ le: "x", nouveauxPertinents: 1 }] });
  const e = appliquerExclus({ mots: { "fr|Quiz": m("Quiz"), "fr|b": m("b") } }, [{ langue: "fr", requete: "#quiz" }, { langue: "en", requete: "b" }]);
  assert.deepEqual(Object.values(e.mots).map((x) => x.statut), ["retire", "actif"]);
  const c = crediterMots(e, [{ langue: "fr", motcle: "b", le: "2026-12-14T07:00:00Z" }, { langue: "fr", motcle: null }]);
  assert.deepEqual([c.mots["fr|b"].sondes[0].nouveauxGagnants, c.mots["fr|b"].dernier_gagnant, rendement(c.mots["fr|b"].sondes)], [1, "2026-12-14T07:00:00Z", "fort"]);
});

test("les candidats entrent dans le budget des sondes, jamais en plus, et tournent entre les cases", () => {
  const c = (langue, cible, requete) => ({ langue, cible, requete, statut: "candidat", sondes: [] });
  const du = { langue: "fr", cible: "langues", requete: "actif", statut: "actif", sondes: [{ le: "2026-11-01T00:00:00Z", nouveauxPertinents: 1 }] };
  const etat = { mots: { 1: c("fr", "langues", "a"), 2: c("fr", "langues", "b"), 3: c("fr", "lecteurs", "c"), 4: c("en", "langues", "d"), 5: du } };
  const p = (budget, candidatsMax, fiches) => planDecouverte({ etat, maintenant: Date.parse("2026-12-11T12:00:00Z"), coutSonde: 0.05, budget, candidatsMax, rotation, fiches });
  assert.deepEqual(p(0.2, Infinity).sondes.map((m) => m.requete), ["c", "d", "a", "b"]);
  assert.deepEqual(p(0.15, 1).sondes.map((m) => m.requete), ["c", "actif"]); // un seul candidat par jour
  assert.ok(p(0.1, 10).cout <= 0.1 + 1e-9);
  // La case la moins fournie en fiches passe d'abord.
  assert.deepEqual(p(0.1, Infinity, { "fr|lecteurs": 33, "en|langues": 2 }).sondes.map((m) => m.requete), ["a", "d"]);
});

test("sondes : le tour des cases tient sur la semaine, une case pauvre ne passe pas seule chaque jour", () => {
  const m = (langue, cible, requete, le) => ({ langue, cible, requete, statut: "actif", sondes: [{ le, nouveauxGagnants: 1 }] });
  const vieux = "2026-11-01T00:00:00Z";
  const etat = { mots: { 1: m("fr", "lecteurs", "pauvre", vieux), 2: m("fr", "lecteurs", "sondé", "2026-12-10T07:00:00Z"), 3: m("fr", "langues", "riche", vieux) } };
  const r = planDecouverte({ etat, maintenant: Date.parse("2026-12-11T12:00:00Z"), coutSonde: 0.05, budget: 0.05, candidatsMax: 2, rotation, fiches: { "fr|langues": 60 } });
  assert.deepEqual(r.sondes.map((x) => x.requete), ["riche"]);
});

test("fiches comptées par cible et par case : les complètes seulement, hors matière douteuse", () => {
  const f = (o) => ({ type: "contenu", langue: "fr", cible: "langues", ...o });
  assert.deepEqual(compterFiches([f(), f({ langue: "en" }), f({ matiere_douteuse: "x" }), f({ type: "serie" }), f({ cible: "lecteurs" })]), { cibles: { langues: 2, lecteurs: 1 }, cases: { "fr|langues": 1, "en|langues": 1, "fr|lecteurs": 1 } });
});

test("nos posts dans une recherche : position dans tous les résultats, sans tenir compte de la casse", () => {
  const c = (id, annonceur) => ({ id, annonceur, lien: `https://www.tiktok.com/${annonceur}/photo/${id}`, metriques: { vues: 653 } });
  const nous = new Map([["nous.fr", { compte: "kairn", canaux: { instagram: "instagram-fr", tiktok: "tiktok-fr" } }]]);
  const r = apparitionsDeNosPosts([c("1", "@a"), c("2", "@b"), c("3", "@Nous.FR")], { langue: "fr", requete: "retenir", type: "photo" }, { le: "2026-12-15T10:00:00.000Z", nous, postDe: (compte, id) => `${compte}-${id}` });
  assert.deepEqual(r, [{ proprietaire: "kairn", apparition: { le: "2026-12-15T10:00:00.000Z", post: "kairn-3", id_plateforme: "3", url: "https://www.tiktok.com/@Nous.FR/photo/3", canal: "tiktok-fr", motcle: "retenir", langue: "fr", recherche: "photo", position: 3, resultats: 3, vues: 653 } }]);
});

test("recherches de photos : une par mot-clé actif ou surveillé, avec son propre état", () => {
  const m = (requete, statut, type = "motcle") => ({ langue: "fr", cible: "langues", requete, type, statut, sondes: [{ le: "x" }] });
  const e = avecPhotos({ mots: { "fr|a": m("a", "actif"), "fr|b": m("b", "retire"), "fr|h": m("h", "actif", "hashtag"), "fr|c": m("c", "surveille"), "fr|c|photo": { ...m("c", "retire", "photo") } } });
  assert.deepEqual(Object.keys(e.mots).filter((k) => k.endsWith("|photo")), ["fr|c|photo", "fr|a|photo"]);
  assert.deepEqual([e.mots["fr|a|photo"].statut, e.mots["fr|c|photo"].statut], ["candidat", "retire"]);
});

test("seules « aucune » et une autre langue arrêtent un contenu", () => {
  assert.deepEqual([{ cible: "langues", langue: "en" }, { cible: "incertaine", langue: "fr" }, { cible: "aucune", langue: "fr" }, { cible: "langues", langue: "autre" }, undefined].map(poursuit), [true, true, false, false, false]);
});

test("photos : une cible « en premier » passe devant à tour égal, sans resonder deux fois avant les autres", () => {
  const mot = (cible, requete) => [`fr|${requete}|photo`, { langue: "fr", cible, requete, type: "photo", statut: "candidat", sondes: [] }];
  const etat = { mots: Object.fromEntries([mot("langues", "a"), mot("memoire", "b"), mot("memoire", "c"), mot("lecteurs", "d")]) };
  const plan = (enPremier, budget = 1) => planDecouverte({ etat, maintenant: Date.parse("2026-12-17T08:00:00Z"), coutSonde: 0.1, budget, candidatsMax: Infinity, rotation: { fort: 2, moyen: 4, nul: 7, surveille: 7 }, fiches: { "fr|memoire": 50, "fr|langues": 9 }, enPremier }).sondes.map((m) => m.requete);
  assert.deepEqual(plan([]), ["d", "a", "b", "c"]);
  assert.deepEqual(plan(["memoire"]), ["b", "d", "a", "c"]);
  assert.equal(plan(["memoire"], 0.1).length, 1);
});
