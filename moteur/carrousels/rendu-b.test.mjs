import assert from "node:assert/strict";
import { test } from "node:test";
import { htmlSlideB } from "./rendu-science-b.mjs";
import { htmlConstruite } from "./construites.mjs";
import { lireLangue } from "./langue.mjs";
import { alignerJetons } from "./jetons-app.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cheminsCompte } from "../lib/chemins.mjs";

const fr = lireLangue(null, "fr");
const corps = (html) => html.slice(html.indexOf("<body>"));

test("DA b : pas de souligné, pas de pastille, pas de flèche ; le numéro est écrit dans le titre", () => {
  const h = corps(htmlSlideB({ type: "mecanisme", numero: 1, nom: "L'effet de test", titre: ["Tu relis ta liste."], corps: "Ça *marche* mal.", refs: ["x"] }, "tiktok", { langue: fr }));
  assert.doesNotMatch(h, /<u>|pastille|cv-fleche|\*/);
  assert.match(h, /<span class="n">1\.<\/span> Tu relis ta liste\./);
  assert.match(h, /Ça marche mal\./);
});

test("DA b : couverture affiche, un mot en couleur ; couverture titre sans", () => {
  const slide = { type: "couverture", titre: ["Pourquoi tu oublies un livre"], accent: "oublies" };
  assert.match(corps(htmlSlideB(slide, "tiktok", { langue: fr, variante: "affiche" })), /class="slide af".*<em>oublies<\/em>/s);
  assert.doesNotMatch(corps(htmlSlideB(slide, "tiktok", { langue: fr, variante: "titre" })), /<em>/);
});

test("DA b : slide produit au format des autres, deux captures, « lien en bio » en texte ; fin sans bouton", () => {
  const p = corps(htmlSlideB({ type: "produit", renvoi: 1, titre: ["Pour le #1, laisse une appli te reposer la question."], corps: "Tu colles ton texte." }, "tiktok", { langue: fr, captures: { depot: "data:a", concepts: "data:b" } }));
  assert.match(p, /class="slide m"/);
  assert.equal((p.match(/<figure>/g) || []).length, 2);
  assert.match(p, /<p class="bio">lien en bio<\/p>/);
  const f = corps(htmlSlideB({ type: "fin", titre: ["Ce soir, note trois idées."] }, "tiktok", { langue: fr }));
  assert.match(f, /<p class="bio">lien en bio<\/p>/);
  assert.doesNotMatch(f, /fn-lien|border-radius/);
});

test("images construites : conversation, liste, onglets ; un type inconnu est refusé", () => {
  const c = htmlConstruite({ type: "conversation", messages: [{ de: "toi", texte: "C'est quoi ?" }, { de: "ia", texte: "Une réponse." }] });
  assert.match(c, /bulle toi">C’est quoi \?<\/div><div class="bulle ia">/);
  assert.match(htmlConstruite({ type: "liste", titre: "Enregistrés", compte: 214, elements: ["a", "b"] }), /Enregistrés<span>214<\/span>.*ligne/s);
  assert.match(htmlConstruite({ type: "onglets", nombre: 47, titres: ["x"] }), /onglet actif/);
  assert.throws(() => htmlConstruite({ type: "logo" }), /type inconnu/);
});

test("aligner-jetons ne touche jamais la DA b", () => {
  const brut = JSON.parse(readFileSync(join(cheminsCompte("kairn").da, "jetons.json"), "utf8"));
  // Une feuille de l'app où chaque jeton cité par la table `source` vaut une autre couleur que dans jetons.json.
  const noms = Object.values(brut.source.couleurs).map((r) => (typeof r === "string" ? r : r.jeton));
  const css = `:root{${[...new Set(noms)].map((n) => `${n}:#123456;`).join("")}}`;
  const polices = `export const policeDisplay = Bricolage_Grotesque({ subsets: ["latin"] });
export const policeTexte = localFont({ src: [{ path: "./fonts/Satoshi-400.woff2", weight: "400" }] });
export const policeDonnees = Geist_Mono({ subsets: ["latin"] });`;
  const { jetons } = alignerJetons(structuredClone(brut), css, polices);
  assert.deepEqual(jetons.b, brut.b);
  assert.ok(!Object.keys(brut.source.couleurs).some((k) => k.startsWith("b.")), "aucun rôle de la DA b dans la table source");
});
