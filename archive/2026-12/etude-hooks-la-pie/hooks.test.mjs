import { test } from "node:test";
import assert from "node:assert/strict";
import { fisher, contraste, confiance } from "./hooks-stats.mjs";
import { lisibiliteHook, premierSousTitreS } from "./hooks-grille.mjs";
import { contientChiffre, premierePhrase, mesuresHookAudio } from "./hooks-audio.mjs";
import { niveauMusique } from "./hooks-table.mjs";

test("fisher : tableau connu (thé / lait, p = 0,0286 bilatéral)", () => {
  assert.ok(Math.abs(fisher(3, 1, 1, 3) - 0.4857) < 1e-3);
  assert.ok(Math.abs(fisher(10, 0, 0, 10) - 1.08e-5) < 1e-6);
  assert.equal(fisher(5, 5, 5, 5), 1);
});

test("contraste : parts, sens par compte, bornes", () => {
  const lignes = [];
  for (const c of ["a", "b", "c", "d"]) {
    for (let i = 0; i < 4; i++) lignes.push({ compte: c, statut: "haut", t: i < 3 });
    for (let i = 0; i < 4; i++) lignes.push({ compte: c, statut: "bas", t: i < 1 });
  }
  const r = contraste(lignes, (l) => l.t);
  assert.equal(r.shareR, 0.75); assert.equal(r.shareF, 0.25); assert.equal(r.ratio, 3);
  assert.equal(r.haut, 4); assert.equal(r.bas, 0);
  assert.ok(r.p < 0.05);
  assert.equal(confiance(r), "moyenne"); // 4 comptes comparables : pas assez pour « élevée »
});

test("lisibilité : phrase courte lisible, phrase longue en fragments non", () => {
  const sous = ["", "SI TON", "SI TON AVION", "AVION", "A EU", "DU RETARD", "", "", ""];
  const c = lisibiliteHook({ phrase: "Si ton avion a eu du retard.", texteParImage: sous });
  assert.equal(c.lisible_entier, false);
  assert.equal(c.mots_max_simultanes, 3);
  const court = lisibiliteHook({ phrase: "Ton avion est en retard.", texteParImage: ["", "TON AVION", "TON AVION EST", "EN RETARD", "", "", "", "", ""], titre: "TON AVION EST EN RETARD" });
  assert.equal(court.lisible_entier, true);
  assert.equal(court.lisible_a_s, 0); // le titre fixe est visible dès 0 s
  assert.equal(premierSousTitreS(["", "", "SI"]), 0.67);
  assert.equal(premierSousTitreS(["", ""]), null);
});

test("chiffre : chiffres, devises, nombres en lettres ; « un/une » exclus", () => {
  assert.equal(contientChiffre("Ton vélo à 800 euros"), true);
  assert.equal(contientChiffre("trois astuces"), true);
  assert.equal(contientChiffre("Un droit que tu as"), false);
  assert.equal(contientChiffre("100 % remboursé"), true);
});

test("hook audio : premier mot, 1re phrase, chiffre dans les 3 s", () => {
  const mots = [{ mot: "Si", debut: 0.02, fin: 0.2 }, { mot: "ton", debut: 0.2, fin: 0.4 }, { mot: "vélo", debut: 0.4, fin: 0.8 }, { mot: "coûte", debut: 0.8, fin: 1.1 }, { mot: "800", debut: 1.1, fin: 1.6 }, { mot: "euros.", debut: 1.6, fin: 2.1 }, { mot: "Voilà", debut: 3.4, fin: 3.8 }];
  const m = mesuresHookAudio({ mots });
  assert.equal(m.premier_mot_s, 0.02);
  assert.equal(m.phrase1, "Si ton vélo coûte 800 euros.");
  assert.equal(m.phrase1_mots, 6);
  assert.equal(m.phrase1_duree_s, 2.08);
  assert.equal(m.chiffre_verbal_3s, true);
  assert.equal(premierePhrase("Sans point").complete, false);
});

test("musique : présence absolue, volume relatif", () => {
  assert.equal(niveauMusique({ rel_db: -35.6, acc_db: -60, acc_actif: 0 }), "aucune");
  assert.equal(niveauMusique({ rel_db: -26, acc_db: -56, acc_actif: 0 }), "aucune"); // voix basse, pas de musique
  assert.equal(niveauMusique({ rel_db: -26, acc_db: -45.3, acc_actif: 0.37 }), "faible");
  assert.equal(niveauMusique({ rel_db: -15, acc_db: -32, acc_actif: 0.9 }), "moyenne");
  assert.equal(niveauMusique({ rel_db: -8, acc_db: -25, acc_actif: 1 }), "forte");
  assert.equal(niveauMusique(null), null);
});
