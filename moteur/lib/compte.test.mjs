import assert from "node:assert/strict";
import { test } from "node:test";
import { ciblesPrioritaires, hashtagsCible, listesFermees, lireCompte, validerCompte } from "./compte.mjs";

test("compte kairn : 4 canaux, 3 cibles en test + etudiants pour l'historique", () => {
  const c = lireCompte("kairn");
  assert.deepEqual(Object.keys(c.canaux).sort(), ["instagram-en", "instagram-fr", "tiktok-en", "tiktok-fr"]);
  const enTest = Object.entries(c.cibles).filter(([, x]) => x.statut === "test").map(([id]) => id).sort();
  assert.deepEqual(enTest, ["enregistreurs", "langues", "lecteurs"]);
  assert.equal(c.cibles.etudiants.statut, "historique");
  assert.deepEqual(Object.values(c.canaux).map((x) => x.arrivee).sort(), ["ig-en", "ig-fr", "tt-en", "tt-fr"]);
});

test("listes fermées : cadres, familles de hook et variantes du registre", () => {
  const l = listesFermees(lireCompte("kairn"));
  assert.ok(l.cadres.includes("4-erreurs") && l.cadres.includes("tier-list"));
  assert.deepEqual(l.familles_hook, ["question", "promesse", "contradiction", "defi", "etiquette", "recit"]);
});

test("validerCompte refuse une langue de canal absente de la marque et deux arrivées identiques", () => {
  const c = structuredClone(lireCompte("kairn"));
  c.marque.langues = ["fr"];
  assert.throws(() => validerCompte(c), /langue en absente/);
  const d = structuredClone(lireCompte("kairn"));
  d.canaux["instagram-fr"].arrivee = "tt-fr";
  assert.throws(() => validerCompte(d), /même arrivée/);
});

test("hashtags par cible : #studytok réservé au témoin etudiants, nombre pris aux canaux de la langue", () => {
  const c = lireCompte("kairn");
  for (const [id, cible] of Object.entries(c.cibles)) {
    const tous = [...cible.hashtags.en.toujours, ...cible.hashtags.en.suggestions];
    assert.equal(tous.includes("#studytok"), id === "etudiants", id);
  }
  assert.deepEqual(hashtagsCible("kairn", "langues", "en").toujours, ["#languagelearning"]);
  assert.equal(hashtagsCible("kairn", "langues", "en").nombre, 4);
  assert.equal(hashtagsCible("kairn", "lecteurs", "fr").nombre, 3);
  assert.throws(() => hashtagsCible("kairn", "inconnue", "fr"), /cible inconnue.*langues/);
});

test("validerCompte refuse un hashtag réservé repris par une autre cible, et une voix sans lecteur", () => {
  const c = structuredClone(lireCompte("kairn"));
  c.cibles.langues.hashtags.en.suggestions.push("#studytok");
  assert.throws(() => validerCompte(c), /#studytok est réservé à la cible etudiants/);
  const d = structuredClone(lireCompte("kairn"));
  delete d.cibles.lecteurs.voix.fr.lecteur;
  assert.throws(() => validerCompte(d), /cibles\.lecteurs\.voix\.fr\.lecteur/);
});

test("cibles : images_a_eviter lue par cible, et une clé inconnue est refusée", () => {
  const c = lireCompte("kairn");
  assert.deepEqual(c.cibles.etudiants.images_a_eviter, []);
  assert.ok(c.cibles.langues.images_a_eviter.includes("cartes de vocabulaire"));
  const d = structuredClone(c);
  d.cibles.langues.image_a_eviter = ["salle de classe"];
  assert.throws(() => validerCompte(d), /cibles\.langues.*image_a_eviter/);
  const e = structuredClone(c);
  delete e.cibles.lecteurs.images_a_eviter;
  assert.deepEqual(validerCompte(e).cibles.lecteurs.images_a_eviter, []);
});

test("cible en observation : lue par le compte, absente des listes du registre des posts", async () => {
  const { lireCompte: lire, listesFermees: listes } = await import("./compte.mjs");
  const c = lire("kairn");
  assert.equal(c.cibles["culture-g"].statut, "observation");
  assert.ok(!listes(c).cibles.includes("culture-g"));
  // « memoire » ne se publie pas, mais la veille la sert au rang des cibles en test.
  assert.ok(!listes(c).cibles.includes("memoire"));
  assert.deepEqual([...ciblesPrioritaires(c)].sort(), ["enregistreurs", "langues", "lecteurs", "memoire"]);
  assert.ok(listes(c).cibles.includes("langues"));
});
