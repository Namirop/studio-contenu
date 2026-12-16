import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { cheminsCompte, RACINE_STUDIO } from "../../../moteur/lib/chemins.mjs";
import { cadrerCarte, calerEdl, capturesDuPlan, enMots, erreursDuPlan, ligneMontee, lireMarques, motCle, nu, proposerEtapes, proposerPlan, proposerTitre, resoudre, sonsDuMontage, suivreLeDerush, trouverMot, zoneCommune } from "./plan.mjs";

const { parse } = createRequire(join(RACINE_STUDIO, "moteur", "package.json"))("yaml");
const lire = (...p) => JSON.parse(readFileSync(join(RACINE_STUDIO, ...p), "utf8"));
const compte = cheminsCompte("kairn");
const config = parse(readFileSync(compte.montage, "utf8"));
const da = JSON.parse(readFileSync(join(compte.daMontage, `${config.da}.json`), "utf8"));
const edl = lire("kairn", "videos", "1", "derush", "edl.json");
const cale = calerEdl(edl);
const proposer = () => proposerPlan(edl, cale, { compte: "kairn", config, da });
const mots = (texte) => enMots(texte).map((mot, k) => ({ mot, debut: k * 0.3, fin: k * 0.3 + 0.25 }));
const visage = { haut: 404, x: 482, largeur: 363 };

test("calerEdl : segments en images entières, jointifs, sans dérive sur la vidéo 1", () => {
  let t = 0;
  for (const s of cale.sequence) { assert.equal(s.depart, t); assert.ok(Number.isInteger(s.images)); t += s.images; }
  assert.equal(cale.images, t);
  assert.ok(Math.abs(cale.images / 30 - edl.dureeMontee) < 0.1);
});

test("ligneMontee : une correction de transcription en deux mots donne deux mots datés", () => {
  const l = ligneMontee(edl, cale, 5);
  const k = l.mots.findIndex((m) => m.mot === "Kairn.");
  assert.equal(l.mots[k - 1].mot, "dans");
  assert.ok(l.mots[k - 1].debut < l.mots[k].debut);
});

test("plan proposé sur la vidéo 1 : titre, captures sur les phrases produit, adresse derrière la tête", () => {
  const plan = proposer();
  assert.deepEqual(erreursDuPlan(plan, edl, cale, { config, da }), []);
  assert.deepEqual(plan.lignes[0].visuel.mots.map((m) => m.texte), ["Arrête", "d'enregistrer", "tes TikToks"]);
  assert.deepEqual(plan.lignes[4].visuel, { type: "capture", captures: [{ ecran: "depot", sur: "colles" }] });
  assert.equal(plan.lignes[5].visuel.type, "ecran-coupe");
  assert.equal(plan.lignes[8].visuel.texte, "kairn.me");
  assert.deepEqual(capturesDuPlan(plan, config).map((c) => c.fichier), ["lecteurs-fr-depot-mobile.png", "lecteurs-fr-concepts-mobile.png", "lecteurs-fr-question-cadree-mobile.png"]);
});

test("mot-clé : le gras du script gagne, puis la marque, puis la dernière phrase affirmée", () => {
  const l = mots("C'est revoir l'info au bon moment. Pas de la stocker.");
  assert.equal(motCle(l), "moment");
  assert.equal(motCle(l, { gras: ["revoir"] }), "revoir");
  assert.equal(motCle(mots("Tu colles ton cours dans Kairn. Une phrase suffit."), { marque: "Kairn", premiereMention: true }), "kairn");
  assert.deepEqual(lireMarques("Tu la **retiens** vraiment."), { texte: "Tu la retiens vraiment.", gras: ["retiens"] });
});

test("titre : accroche longue coupée à sa première phrase, jamais plus de lignes que la DA", () => {
  const t = proposerTitre(mots("Tu relis tes cours et tu ne retiens rien ? Voilà la méthode de rappel actif, sur une vraie fiche."), da.titre);
  assert.ok(t.length <= da.titre.maxLignes);
  assert.equal(nu(t.at(-1).texte), "rien");
  assert.equal(t.at(-1).accent, true);
});

test("étapes : une énumération en fait, une suite de propositions non", () => {
  assert.equal(proposerEtapes(mots("Recommence demain, dans trois jours, puis dans une semaine.")).length, 3);
  assert.equal(proposerEtapes(mots("Cinq minutes par jour, et ce que t'as vu, tu le gardes.")), null);
});

test("ancres : début de mot accepté, rang avec #, erreurs dites en clair", () => {
  const l = mots("Tu réponds bien ? Tu te plantes ?");
  assert.equal(trouverMot(l, "tu#2"), 3);
  const plan = proposer();
  plan.lignes[4].visuel.captures[0].sur = "absent";
  plan.lignes[1].texte += " en trop";
  const e = erreursDuPlan(plan, edl, cale, { config, da });
  assert.equal(e.length, 2);
  assert.match(e[0], /ligne 2 .* mots/);
  assert.match(e[1], /absent/);
});

test("nouveau dérush : un texte non retouché suit, un texte corrigé à la main reste", () => {
  const plan = { lignes: [{ ligne: 1, texte: "ancien" }, { ligne: 2, texte: "corrigé" }] };
  const neuf = { lignes: [{ numero: 1, texte: "nouveau" }, { numero: 2, texte: "autre" }] };
  assert.deepEqual(suivreLeDerush(plan, neuf, { 1: "ancien", 2: "proposé" }), [1]);
  assert.deepEqual(plan.lignes.map((l) => l.texte), ["nouveau", "corrigé"]);
});

test("montage résolu : lignes jointives, captures dans leur boîte, sons dans la vidéo", () => {
  const plan = proposer();
  const tailles = Object.fromEntries(capturesDuPlan(plan, config).map((c) => [c.fichier, { largeur: 1170, hauteur: 1008 }]));
  const m = resoudre(plan, edl, cale, { config, da, visage, tailles, source: "prise.mp4" });
  assert.equal(m.lignes.reduce((a, l) => a + l.images, 0), m.images);
  for (const l of m.lignes) for (const c of l.visuel?.captures ?? []) {
    const boite = l.visuel.type === "capture" ? da.capture : da.ecranCoupe.capture;
    assert.ok(c.x >= boite.x && c.x + c.largeur <= boite.x + boite.largeur + 1 && c.fin > c.debut);
  }
  assert.ok(sonsDuMontage(m).reperes.every((r) => r.t >= 0 && r.t < m.images / 30));
});

test("carte de l'écran coupé : même cadrage que la vidéo 1 pour la même tête, plus serré si elle est plus petite", () => {
  assert.equal(cadrerCarte(visage).zoomCarte, 1.15);
  assert.ok(cadrerCarte({ ...visage, largeur: 280 }).zoomCarte > 1.4);
});

test("toutes les DA : titre, sous-titres et étapes dans la zone libre de YouTube, TikTok et Instagram", () => {
  const [x0, y0, x1, y1] = zoneCommune(lire("kairn", "montage", "plateformes.json"));
  for (const f of readdirSync(compte.daMontage)) {
    const d = JSON.parse(readFileSync(join(compte.daMontage, f), "utf8"));
    for (const [nom, z] of [["titre", d.titre], ["sousTitres", d.sousTitres]]) {
      assert.ok(z.centreX - z.largeur / 2 >= x0 && z.centreX + z.largeur / 2 <= x1, `${f} : ${nom} déborde en largeur`);
    }
    assert.ok(d.titre.y >= y0 && d.titre.bas <= y1, `${f} : titre`);
    const demi = d.sousTitres.tailleMax * 0.6;
    assert.ok(d.sousTitres.y - demi >= y0 && d.sousTitres.y + demi <= y1, `${f} : sous-titres`);
    assert.ok(d.ecranCoupe.etapes.haut >= y0, `${f} : étapes`);
    assert.ok(d.capture.y + d.capture.hauteur <= d.sousTitres.y - demi, `${f} : la capture couvre les sous-titres`);
  }
});
