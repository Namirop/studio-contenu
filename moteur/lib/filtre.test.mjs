import assert from "node:assert/strict";
import { test } from "node:test";

import { profilCompte, decider, typeCategorie } from "./filtre.mjs";

const CATS = {
  memoire: { type: "coeur", desc: "" },
  revision: { type: "niche", desc: "" },
  langues: { type: "niche", desc: "" },
  adjacent_productivite: { type: "adjacent", desc: "" },
  hors_niche: { type: "hors", desc: "" },
  indetermine: { type: "indetermine", desc: "" },
};
const SEUILS = { seuilRetenu: 0.6, seuilAregarder: 0.3, indetermineMax: 0.3 };
const cl = (categorie, n) => Array.from({ length: n }, () => ({ categorie, confiance: 0.9 }));

test("typeCategorie : catégorie inconnue traitée comme indéterminée", () => {
  assert.equal(typeCategorie("langues", CATS), "niche");
  assert.equal(typeCategorie("inexistante", CATS), "indetermine");
});

test("part dans la niche : indéterminés exclus du pourcentage", () => {
  // 6 langues + 2 hors + 2 indéterminés → 6/(6+2) = 75 %, pas 6/10.
  const p = profilCompte([...cl("langues", 6), ...cl("hors_niche", 2), ...cl("indetermine", 2)], CATS, SEUILS);
  assert.equal(p.denom, 8);
  assert.equal(p.partDansNiche, 0.75);
  assert.equal(p.partIndetermine, 0.2);
  assert.equal(p.decision, "retenu");
});

test("règle 60 / 30 : retenu, à regarder, écarté", () => {
  assert.equal(profilCompte([...cl("langues", 6), ...cl("hors_niche", 4)], CATS, SEUILS).decision, "retenu"); // 60 %
  assert.equal(profilCompte([...cl("langues", 4), ...cl("hors_niche", 6)], CATS, SEUILS).decision, "a_regarder"); // 40 %
  assert.equal(profilCompte([...cl("langues", 2), ...cl("hors_niche", 8)], CATS, SEUILS).decision, "ecarte"); // 20 %
});

test("dominé par l'adjacent (productivité) : jamais retenu", () => {
  // 5 adjacent + 4 mémoire + 1 hors → dansNiche 4/10=40 %, adjacent 50 % domine.
  const p = profilCompte([...cl("adjacent_productivite", 5), ...cl("memoire", 4), ...cl("hors_niche", 1)], CATS, SEUILS);
  assert.equal(p.adjacentDomine, true);
  assert.equal(p.decision, "a_regarder");
  // même si la part dans la niche passe 60 %, l'adjacent dominant l'empêche d'être retenu.
  assert.equal(decider({ partDansNiche: 0.7, partIndetermine: 0, adjacentDomine: true }, SEUILS), "a_regarder");
});

test("trop d'indéterminés : à regarder quelle que soit la part", () => {
  // 4 indéterminés / 10 = 40 % > 30 % → a_regarder, et deuxième regard requis.
  const p = profilCompte([...cl("langues", 5), ...cl("hors_niche", 1), ...cl("indetermine", 4)], CATS, SEUILS);
  assert.equal(p.deuxiemeRegardRequis, true);
  assert.equal(p.decision, "a_regarder");
});

test("sous-niche dominante et autres sous-niches présentes", () => {
  const p = profilCompte([...cl("langues", 5), ...cl("revision", 3), ...cl("memoire", 1), ...cl("hors_niche", 1)], CATS, SEUILS);
  assert.equal(p.sousNicheDominante, "langues");
  assert.deepEqual(p.autresSousNiches, [{ categorie: "revision", n: 3 }, { categorie: "memoire", n: 1 }]);
});

test("compte vide : aucune division par zéro", () => {
  const p = profilCompte([], CATS, SEUILS);
  assert.equal(p.partDansNiche, 0);
  assert.equal(p.decision, "ecarte");
});
