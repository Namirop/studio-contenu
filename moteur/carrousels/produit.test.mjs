import assert from "node:assert/strict";
import { test } from "node:test";
import { validerCarrousel, estSlideProduit } from "./gabarit.mjs";
import { htmlSlideScience } from "./rendu-science.mjs";
import { lireLangue } from "./langue.mjs";
import { slideProduit, validerProduit, lireProduit } from "../lib/produit.mjs";
import { lireCompte } from "../lib/compte.mjs";

const meca = (n) => ({ type: "mecanisme", numero: n, nom: `m${n}`, titre: "t", corps: "c", refs: ["roediger-karpicke-2006"] });
const produit = (type, renvoi = 2) => ({ type, renvoi, titre: "Kairn does #2 for you.", depot: "You paste.", question: "It asks.", rate: "Miss: sooner.", reussi: "Right: later." });
const carrousel = (milieu) => ({ sujet: "s", gabarit: "science", langue: "en", slides: [{ type: "couverture", titre: "c" }, ...milieu, { type: "fin", titre: "f", paragraphe: "Kairn." }] });

test("type « produit » accepté, « kairn » gardé en alias, au même rendu", () => {
  const a = validerCarrousel(carrousel([meca(1), meca(2), produit("produit"), meca(3)]));
  const b = validerCarrousel(carrousel([meca(1), meca(2), produit("kairn"), meca(3)]));
  assert.ok(estSlideProduit(a.slides[3]) && estSlideProduit(b.slides[3]));
  const langue = lireLangue("x", "en");
  assert.equal(htmlSlideScience(a.slides[3], "tiktok", { langue }), htmlSlideScience(b.slides[3], "tiktok", { langue }));
  assert.match(htmlSlideScience(a.slides[3], "tiktok", { langue }), /Link in bio/);
});

test("slideProduit : réglages par langue, remplacés par cible (position, appel, captures)", () => {
  const p = structuredClone(lireProduit("kairn"));
  p.slide_produit.cibles.langues = { position: 3, fr: { appel: "Lien dans la bio", captures: { depot: "mobile/vocab.png" } } };
  const cibles = Object.keys(lireCompte("kairn").cibles);
  assert.doesNotThrow(() => validerProduit(p, cibles));
  p.slide_produit.cibles.inconnue = {};
  assert.throws(() => validerProduit(p, cibles), /slide_produit.cibles.inconnue/);
  const defaut = slideProduit("kairn", "fr", "pas-une-cible");
  assert.equal(defaut.cible, null);
  assert.equal(defaut.position, 4);
  assert.equal(defaut.renvoi, 2);
  const langues = slideProduit("kairn", "en", "langues");
  assert.match(langues.promesse, /vocab/);
  assert.match(langues.depot, /vocab list/);
});

test("dernière slide : le lien court suit le canal du format (tiktok /tt, instagram /ig), dans chaque langue", () => {
  const fin = { type: "fin", titre: ["f"], paragraphe: "Kairn." };
  const lien = (format, code) => htmlSlideScience(fin, format, { langue: lireLangue("x", code) }).match(/fn-domaine">([^<]+)</)[1];
  assert.equal(lien("tiktok", "fr"), "kairn.me/tt");
  assert.equal(lien("instagram", "fr"), "kairn.me/ig");
  assert.equal(lien("tiktok", "en"), "kairn.me/en/tt");
  assert.equal(lien("instagram", "en"), "kairn.me/en/ig");
});
