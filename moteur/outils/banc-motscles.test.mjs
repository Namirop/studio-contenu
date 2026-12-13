import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AUCUNE, accord, candidatsDepuisGagnants, coutSonde, echantillonStratifie, estSolide, expressionsDe,
  fusionnerListes, hashtagsDe, planSondage, statsMotCle, statutMotCle, appliquerSurveillanceSeule, rattacher,
} from "./banc-motscles.mjs";
import { aleatoire } from "./rejouer-criteres.mjs";

test("hashtags et expressions d'une légende : élisions détachées, mots vides en bord écartés", () => {
  assert.deepEqual(hashtagsDe("Ma méthode #Revision #bac #revision"), ["revision", "bac"]);
  const e = expressionsDe("J’ai mis ma fiche de révision ici #bac");
  assert.ok(e.includes("fiche de révision"));
  assert.ok(!e.some((x) => x.startsWith("ai ") || x.includes("#")));
});

test("candidats tirés des gagnants : au moins 3 créateurs d'une cible, hashtags vides écartés", () => {
  const g = (createur, texte, cible = "langues") => ({ createur, texte, cible });
  const gagnants = [g("a", "vocabulaire anglais #anglais #fyp"), g("b", "vocabulaire anglais #anglais #fyp"), g("c", "vocabulaire anglais #anglais"), g("d", "#anglais", "etudiants")];
  const c = candidatsDepuisGagnants(gagnants);
  assert.deepEqual(c.langues.map((x) => [x.requete, x.type ?? "motcle", x.createurs]), [["anglais", "hashtag", 3], ["vocabulaire anglais", "motcle", 3]]);
  assert.deepEqual(c.etudiants, []);
});

test("liste : manuelle d'abord, doublon (langue, requête) écarté", () => {
  const l = fusionnerListes({ fr: { langues: [{ requete: "Anki", origine: "plan" }] } }, { fr: { etudiants: [{ requete: "anki", origine: "legende-gagnants" }, { requete: "bac", type: "hashtag", origine: "hashtag-gagnants" }] } });
  assert.deepEqual(l.map((m) => [m.cible, m.requete, m.type]), [["langues", "Anki", "motcle"], ["etudiants", "bac", "hashtag"]]);
});

test("liste : une requête exclue n'entre pas, même tirée des gagnants", () => {
  const l = fusionnerListes({ exclus: [{ langue: "fr", requete: "#droit", raison: "hors de nos cibles" }], fr: { langues: [{ requete: "anki", origine: "plan" }] } }, { fr: { lecteurs: [{ requete: "Droit", type: "hashtag" }] } });
  assert.deepEqual(l.map((m) => m.requete), ["anki"]);
});

test("plan de sondage : chaque case à tour de rôle, coupé au plafond, au vrai prix", () => {
  const prix = { parVideo: 0.005, parRun: 0.001 };
  assert.equal(coutSonde(20, prix), 0.101);
  const liste = [
    ...["a1", "a2", "a3"].map((r) => ({ langue: "fr", cible: "a", requete: r })),
    ...["b1"].map((r) => ({ langue: "fr", cible: "b", requete: r })),
    ...["c1", "c2"].map((r) => ({ langue: "en", cible: "c", requete: r })),
  ];
  const p = planSondage(liste, { resultats: 20, prix, plafond: 0.41 });
  assert.deepEqual(p.retenus.map((m) => m.requete), ["a1", "b1", "c1", "a2"]);
  assert.deepEqual(p.coupes.map((m) => m.requete), ["c2", "a3"]);
  assert.ok(p.cout <= 0.41);
});

test("échantillon réparti sur les cibles du tri, rejouable", () => {
  const r = Array.from({ length: 30 }, (_, i) => ({ id: String(i) }));
  const tri = Object.fromEntries(r.map((x, i) => [x.id, { cible: i < 20 ? "langues" : i < 27 ? AUCUNE : "lecteurs" }]));
  const e = echantillonStratifie(r, tri, 9, aleatoire(1));
  const parCible = Map.groupBy(e, (x) => tri[x.id].cible);
  assert.deepEqual([...parCible.keys()].sort(), [AUCUNE, "langues", "lecteurs"]);
  assert.equal(parCible.get("lecteurs").length, 3);
  assert.deepEqual(e, echantillonStratifie(r, tri, 9, aleatoire(1)));
});

test("accord : global, rappel par cible, confusion", () => {
  const a = accord({ 1: "langues", 2: "langues", 3: AUCUNE, 4: "lecteurs" }, { 1: "langues", 2: AUCUNE, 3: AUCUNE, 4: "lecteurs" });
  assert.equal(a.global, 0.75);
  assert.equal(a.parCible.langues.rappel, 0.5);
  assert.deepEqual(a.confusion.langues, { langues: 1, [AUCUNE]: 1 });
});

test("accord : deux cibles (la première prioritaire) et lignes incertaines", () => {
  const avis = {
    1: { cibles: ["lecteurs", "etudiants"], incertain: false },
    2: { cibles: ["langues"], incertain: true },
    3: { cibles: ["etudiants"], incertain: false },
  };
  const a = accord(avis, { 1: "etudiants", 2: "langues", 3: AUCUNE });
  assert.deepEqual([a.n, a.strict, a.souple], [3, 1 / 3, 2 / 3]);
  assert.deepEqual([a.surs.n, a.surs.strict, a.surs.souple], [2, 0, 0.5]);
  assert.equal(a.parCible.lecteurs.rappel, 0);
  assert.equal(a.jeteesATort, 1);
  const b = accord(avis, { 1: "incertaine", 2: "langues", 3: "etudiants" });
  assert.deepEqual([b.incertaines, b.strict, b.tranchees.n, b.tranchees.strict, b.jeteesATort], [1, 2 / 3, 2, 1, 0]);
});

test("stats : un résultat pour un autre public ne sert pas la case du mot-clé", () => {
  const rs = ["1", "2", "3"].map((id) => ({ id, debut: "2026-12-10", annonceur: `@${id}`, format: "video", langue: "fr" }));
  const st = statsMotCle(rs, { 1: { cible: "langues", langue: "fr" }, 2: { cible: "langues", langue: "en" }, 3: { cible: "incertaine", langue: "fr" } }, { maintenant: Date.parse("2026-12-15"), createursConnus: new Set() });
  assert.deepEqual(Object.keys(st.parCible).sort(), ["autre", "incertaine", "langues"]);
  assert.equal(Math.round(st.partPertinente * 3), 2);
});

test("stats d'un mot-clé et seuil d'activité", () => {
  const maintenant = Date.parse("2026-12-15");
  const r = (id, debut, annonceur, format = "video") => ({ id, debut, annonceur: `@${annonceur}`, format });
  const rs = [r("1", "2026-12-10", "neuf"), r("2", "2026-10-01", "connu", "carrousel"), r("3", "2026-12-01", "neuf"), r("4", "2026-12-12", "autre")];
  const tri = { 1: { cible: "langues" }, 2: { cible: "langues" }, 3: { cible: AUCUNE }, 4: { cible: "lecteurs" } };
  const s = statsMotCle(rs, tri, { maintenant, createursConnus: new Set(["connu"]) });
  assert.deepEqual([s.partPertinente, s.parCible.langues, s.partRecente, s.partCarrousels, s.nouveauxCreateurs], [0.75, 0.5, 0.75, 0.25, 2]);
  assert.deepEqual(s.nouveauxParCible, { langues: 1, [AUCUNE]: 1, lecteurs: 1 });
  const seuils = { actif: { part_cible_min: 0.3, nouveaux_createurs_min: 1 }, part_surveille_min: 0.1 };
  assert.equal(estSolide(s, "langues", seuils), true);
  assert.equal(statutMotCle(s, "lecteurs", { ...seuils, actif: { part_cible_min: 0.3, nouveaux_createurs_min: 2 } }), "surveille");
  assert.equal(statutMotCle(s, "culture-g", seuils), "retire");
});

test("rattachement : la cible où tombent les résultats, si elle rend le mot-clé actif", () => {
  const seuils = { actif: { part_cible_min: 0.3, nouveaux_createurs_min: 2 }, part_surveille_min: 0.1 };
  const s = { parCible: { etudiants: 0.9, lecteurs: 0.05, [AUCUNE]: 0.05 }, nouveauxParCible: { etudiants: 12 } };
  assert.deepEqual(rattacher(s, "lecteurs", seuils), { cible: "etudiants", statut: "actif", part: 0.9 });
  assert.deepEqual(rattacher({ ...s, nouveauxParCible: { etudiants: 1 } }, "lecteurs", seuils), { cible: "lecteurs", statut: "retire", part: 0.05 });
  assert.equal(rattacher(s, "lecteurs", seuils, new Set(["lecteurs", "langues"])).cible, "lecteurs");
});

test("surveillance seule : au plus `max` mots-clés, le meilleur de chaque langue d'abord", () => {
  const m = (langue, requete, part, statut = "actif") => ({ langue, cible: "enregistreurs", requete, part, statut });
  const out = appliquerSurveillanceSeule([m("en", "a", 0.5), m("en", "b", 0.45), m("en", "c", 0.25), m("fr", "d", 0.12, "surveille"), m("fr", "e", 0.05, "retire"), { langue: "fr", cible: "langues", requete: "x", part: 0.9, statut: "actif" }], { enregistreurs: { max: 3 } });
  assert.deepEqual(out.map((x) => `${x.requete}:${x.statut}`), ["a:surveille", "b:surveille", "c:retire", "d:surveille", "e:retire", "x:actif"]);
});
