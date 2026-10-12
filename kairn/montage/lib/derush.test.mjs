import assert from "node:assert/strict";
import { test } from "node:test";
import { bornes, jetons, pausesInternes, segmenter, similarite, texteDit, trouverPrises } from "./derush.mjs";

const mots = (texte, debut = 0, pas = 0.3) => texte.split(" ").map((m, k) => ({ mot: m, debut: debut + k * pas, fin: debut + k * pas + 0.25 }));

test("jetons et similarité : accents, apostrophes, chiffres ; noms mal transcrits rapprochés", () => {
  assert.deepEqual(jetons("D'enregistrer,"), ["d", "enregistrer"]);
  assert.deepEqual(jetons("5"), ["cinq"]);
  assert.equal(similarite("kern", "kairn"), 0.8);
  assert.equal(similarite("n", "c"), 0);
  assert.equal(similarite("question", "questions"), 0.8);
});

test("trouverPrises : deux prises d'une même ligne, une incomplète puis une complète", () => {
  const lignes = ["Ce qui fait retenir, c'est de revoir l'info au bon moment.", "Donc à la place, tu fais ça."];
  const m = [...mots("Ce qui fait retenir, c'est de voir l'info.", 0), ...mots("Ce qui fait retenir, c'est de revoir l'info au bon moment.", 5), ...mots("Donc à la place, tu fais ça.", 10)];
  const p = trouverPrises(lignes, m);
  assert.equal(p[0].length, 2);
  assert.ok(p[0][0].couverture < 0.8 && p[0][1].couverture >= 0.8);
  assert.equal(p[1].length, 1);
});

test("bornes et segments : recalage sur le silence, pause interne longue raccourcie", () => {
  const m = mots("un deux trois", 1);
  const silences = [{ debut: 0, fin: 0.95 }, { debut: 1.7, fin: 3 }];
  assert.deepEqual(bornes(m, silences), { debut: 0.87, fin: 1.82 });
  const pauses = pausesInternes({ debut: 0, fin: 5 }, [{ debut: 2, fin: 2.8 }], []);
  const { segments, coupes } = segmenter({ debut: 0, fin: 5 }, pauses);
  assert.equal(coupes.length, 1);
  assert.deepEqual(segments, [{ debut: 0, fin: 2.1 }, { debut: 2.7, fin: 5 }]);
});

test("texteDit : la prise fait foi, orthographe et ponctuation du script, corrections de noms", () => {
  const dit = mots("Kern, il la transforme en question");
  const t = texteDit("Kairn la transforme en questions.", dit, { kern: "Kairn" }, ["Kairn"]);
  assert.equal(t.map((w) => w.mot).join(" "), "Kairn, il la transforme en questions.");
  assert.equal(texteDit("Donc tu fais ça.", mots("Donc tu vas faire ça.")).map((w) => w.mot).join(" "), "Donc tu vas faire ça.");
  assert.equal(texteDit("Tu réponds bien ? Il attend.", mots("Tu réponds bien, il attend.")).map((w) => w.mot).join(" "), "Tu réponds bien ? Il attend.");
});

test("coupe sur la voix : l'inspiration avant la phrase et la respiration entre deux phrases sont retirées", async () => {
  const { bornesVoix, pausesVoix, retirer } = await import("./derush.mjs");
  // 10 ms par valeur : plancher −65, inspiration −55 de 0,6 à 0,9 s, voix −25 de 1,0 à 2,0 s, respiration −55 de 2,2 à
  // 2,5 s, voix de 2,7 à 3,5 s puis traîne douce −48 jusqu'à 3,6 s
  const db = Array.from({ length: 450 }, (_, k) => {
    const t = k / 100;
    if (t >= 1 && t < 2) return -25;
    if (t >= 2.7 && t < 3.5) return -25;
    if (t >= 3.5 && t < 3.6) return -48;
    if ((t >= 0.6 && t < 0.9) || (t >= 2.2 && t < 2.5)) return -55;
    return -65;
  });
  const mots = [{ mot: "a", debut: 0.95, fin: 2 }, { mot: "b", debut: 2.7, fin: 3.5 }];
  const b = bornesVoix(db, mots);
  assert.equal(b.debut, 0.94); // 0,06 s avant la voix : l'inspiration (0,6–0,9) est hors champ
  assert.ok(b.fin >= 3.8); // traîne douce gardée + 0,22 s
  const coupes = pausesVoix(db, b);
  assert.equal(coupes.length, 1);
  assert.deepEqual(retirer(b, coupes).map((s) => [s.debut, s.fin]), [[0.94, 2.14], [2.62, b.fin]]);
});
