import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import { creditsManquants, dossierPost, ecarts, legendeAvecTitre, postsDuBloc, variantesDuPost } from "./livrer.mjs";
import { lireCycle } from "../carrousels/plan.mjs";

test("postsDuBloc : un post par canal, position produit du jour, condition gardée", () => {
  const cal = lireCycle("1");
  const b1 = postsDuBloc(cal, 1);
  assert.equal(b1.length, 40); // 5 jours × 4 posts × 2 canaux
  const p = b1.find((x) => x.sujet === "L1");
  assert.deepEqual([p.date, p.canal, p.heure, p.produit, p.plateforme], ["2026-12-14", "tiktok-fr", "14:00", 4, "tiktok"]);
  assert.equal(dossierPost(p), join("2026-12-14", "tiktok-fr-14h00"));
  assert.deepEqual([...new Set(b1.filter((x) => x.si).map((x) => x.sujet))], ["R9"]);
});

test("ecarts : couverture, position produit, cible et nombre d'images comparés au calendrier", () => {
  const c = { cible: "langues", slides: [{ type: "couverture", titre: ["Un", "titre"] }, { type: "mecanisme" }, { type: "produit" }, { type: "fin" }] };
  const post = { plateforme: "tiktok", cible: "langues", produit: 3 };
  assert.deepEqual(ecarts(c, post, "Un titre", 4), []);
  const e = ecarts(c, { ...post, produit: 4, cible: "lecteurs" }, "Autre titre", 3).join("\n");
  for (const motif of [/au lieu de « Autre titre »/, /slide produit en 3/, /cible langues/, /3 image\(s\) tiktok pour 4 slides/]) assert.match(e, motif);
  const aRevoir = { ...c, slides: [{ ...c.slides[0], image: { aRevoir: "meilleure note 5/10" } }, ...c.slides.slice(1)] };
  assert.match(ecarts(aRevoir, post, "Un titre", 4).join("\n"), /slide 1 à revoir : meilleure note 5\/10/);
});

test("DA b : DA et variante de couverture comparées au calendrier, variantes du registre, titre en tête de légende", () => {
  const c = { cible: "langues", da: "b", couverture: "titre", slides: [{ type: "couverture", titre: ["Un titre"] }, { type: "fin" }] };
  const post = { plateforme: "tiktok", cible: "langues", produit: 0, da: "b", styleCouverture: "affiche" };
  const e = ecarts(c, post, "Un titre", 2).join("\n");
  assert.match(e, /couverture « titre » au lieu de « affiche »/);
  assert.match(ecarts({ ...c, da: undefined }, { ...post, styleCouverture: "titre" }, "Un titre", 2).join("\n"), /DA 2026-10 au lieu de b/);
  assert.deepEqual(variantesDuPost(post), ["da-b", "couverture-affiche"]);
  assert.deepEqual(variantesDuPost({ couverture_type: "scene" }), ["couverture-scene"]);
  assert.equal(legendeAvecTitre("Un titre", "\nUne question ?\n"), "Un titre\n\nUne question ?\n");
});

test("creditsManquants : une image CC BY doit être créditée dans la légende, pas une image du domaine public", () => {
  const c = (licence) => ({ slides: [{ image: { choisie: "a", candidates: [{ id: "a", auteur: "Wellcome Collection", licence }] } }, { type: "fin" }] });
  assert.deepEqual(creditsManquants(c("CC BY 4.0"), "Une question ?"), ["Wellcome Collection"]);
  assert.deepEqual(creditsManquants(c("CC BY 4.0"), "Illustrations : Wellcome Collection (CC BY 4.0)."), []);
  assert.deepEqual(creditsManquants(c("Public domain"), "Une question ?"), []);
});
