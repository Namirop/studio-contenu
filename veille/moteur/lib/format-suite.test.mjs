import assert from "node:assert/strict";
import { test } from "node:test";

import { detecterMonetisation, dedoublonnerSujets, cleSujet, partieSerie, cadence, typeLienBio, contactsBio, hashtags, legendeCherchable } from "./format-regles.mjs";
import { decouperPlanches, compterVerdicts, plateaux, compterChangements } from "./rythme.mjs";

test("monétisation : code promo (légende ou transcription) → affiliation_code_promo", () => {
  assert.equal(detecterMonetisation({ texte: "Réduction de 20 % avec START26 !" }).type, "affiliation_code_promo");
  assert.equal(detecterMonetisation({ transcription: "utilise le code HIBOU10 sur le site" }).type, "affiliation_code_promo");
  assert.equal(detecterMonetisation({ texte: "Mon code promo en bio" }).type, "affiliation_code_promo");
});

test("monétisation : #sponso, mention de partenariat ou label des métadonnées → partenariat_declare (prioritaire)", () => {
  assert.equal(detecterMonetisation({ texte: "Les arnaques au loyer #sponso #droit" }).type, "partenariat_declare");
  assert.equal(detecterMonetisation({ transcription: "Cette vidéo est réalisée en partenariat avec Qonto" }).type, "partenariat_declare");
  assert.equal(detecterMonetisation({ texte: "rien", meta: { isAd: true } }).type, "partenariat_declare");
  assert.equal(detecterMonetisation({ texte: "#partenariat code PROMO20" }).type, "partenariat_declare");
});

test("monétisation : marque seule sans indice → aucune ; « lien en bio » seul = indice faible à vérifier", () => {
  const r = detecterMonetisation({ texte: "Pourquoi Free est moins cher que Orange", transcription: "chez Free, la box coûte moins cher qu'Orange" });
  assert.equal(r.type, "aucune");
  assert.equal(r.aVerifier, false);
  const f = detecterMonetisation({ texte: "Le guide complet, lien en bio" });
  assert.equal(f.type, "aucune");
  assert.equal(f.aVerifier, true);
  assert.equal(detecterMonetisation({ transcription: "mon guide est disponible, il t'explique tout" }).type, "auto_promo");
  // Un chiffre ou un pourcentage sans réduction n'est pas une promo.
  assert.equal(detecterMonetisation({ transcription: "90 % des gens ignorent ce droit" }).type, "aucune");
});

test("sujets demandés : dédoublonnage (accents, pluriels, mots vides), comptes et vidéos d'origine", () => {
  const r = dedoublonnerSujets([
    { sujet: "les impôts", compte: "a", id: "1" },
    { sujet: "Impot", compte: "b", id: "2" },
    { sujet: "les impôts", compte: "a", id: "3" },
    { sujet: "la photo de classe", compte: "c", id: "4" },
    { sujet: "  ", compte: "c", id: "5" },
  ]);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { sujet: "les impôts", n: 3, comptes: ["a", "b"], ids: ["1", "2", "3"] });
  assert.equal(r[1].sujet, "la photo de classe");
  assert.equal(cleSujet("Fais une vidéo sur les chats !"), cleSujet("les chats"));
});

test("séries : numéro de partie depuis la légende", () => {
  assert.equal(partieSerie("Partie 2 : la suite de l'affaire"), 2);
  assert.equal(partieSerie("PART 3 #histoire"), 3);
  assert.equal(partieSerie("Épisode 4"), 4);
  assert.equal(partieSerie("La suite de l'histoire"), 2);
  assert.equal(partieSerie("Explication de la PDA"), null);
});

test("cadence : vidéos par semaine, intervalle médian, régularité, jours et heures (Paris)", () => {
  const j = 86_400_000, t0 = Date.parse("2026-09-01T16:00:00Z");
  const r = cadence([t0, t0 + j, t0 + 2 * j, t0 + 3 * j]);
  assert.equal(Math.round(r.parSemaine), 7);
  assert.equal(r.intervalleMedianJ, 1);
  assert.equal(r.regularite, 0);
  assert.equal(r.heures[18], 4); // 16 h UTC = 18 h à Paris en septembre
  assert.equal(cadence([t0]).parSemaine, null);
});

test("bio, hashtags, légende cherchable", () => {
  assert.equal(typeLienBio("https://shop.beacons.ai/ecureuilfinance/x"), "boutique (agrégateur)");
  assert.equal(typeLienBio("https://linktr.ee/compte"), "agrégateur de liens");
  assert.equal(typeLienBio(""), null);
  assert.deepEqual(contactsBio("Collab : contact@exemple.fr"), { email: true, collab: true });
  assert.deepEqual(hashtags("Texte #Droit #astuce_du_jour"), ["droit", "astuce_du_jour"]);
  assert.equal(legendeCherchable("Comment récupérer sa caution ? #droit"), true);
  assert.equal(legendeCherchable("Le serveur a été surpris 😂"), false);
});

test("rythme hybride : planches de 24 avec recouvrement d'une image, image 0 jamais jugée", () => {
  const p = decouperPlanches(50);
  assert.deepEqual(p.map((x) => [x.debut, x.fin]), [[0, 23], [23, 46], [46, 49]]);
  assert.equal(p.flatMap((x) => x.aJuger).length, 49); // chaque image 1..49 jugée une fois
  const verdicts = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [i, i % 10 === 0 ? "nouvelle" : "meme"]));
  assert.equal(compterVerdicts(p, verdicts).n, 4); // 10, 20, 30, 40 (0 exclue)
  assert.deepEqual(decouperPlanches(1), []);
});

test("rythme pHash : un fondu (images isolées) entre deux plateaux ne compte qu'un changement", () => {
  const A = 0n, B = (1n << 40n) - 1n; // 40 bits d'écart
  const fondu = (1n << 20n) - 1n; // à mi-chemin (20 bits de chaque côté)
  const h = [A, A, A, fondu, B, B, B];
  assert.equal(plateaux(h).length, 2);
  assert.equal(compterChangements(h).n, 1);
  assert.equal(compterChangements([A, A, A, A]).n, 0);
});

test("rapport : courbe en une ligne (échelle log) et corrélation de rang", async () => {
  const { sparkline, spearman } = await import("./format-rapport.mjs");
  assert.equal(sparkline([10, 100, 1000]), "▁▅█");
  assert.equal(sparkline([5, 5]), "▁▁");
  assert.equal(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  assert.equal(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.equal(spearman([1, 2, 3], [1, 2, 3]), null);
});

test("réussites à exporter : plus forts lifts, au plus 3 par compte, sans lift nul", async () => {
  const { meilleuresReussites } = await import("./format-rapport.mjs");
  const mk = (compte, lifts) => lifts.map((lift, i) => ({ id: `${compte}${i}`, compte, lift }));
  const top = meilleuresReussites({ a: mk("a", [9, 8, 7, 6]), b: mk("b", [5, null]), c: mk("c", [1]) }, { n: 5, parCompte: 3 });
  assert.deepEqual(top.map((x) => x.id), ["a0", "a1", "a2", "b0", "c0"]);
});
