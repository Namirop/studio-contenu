import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { cheminsCompte, RACINE_STUDIO } from "../../../moteur/lib/chemins.mjs";
import { cadrerCarte, calerEdl, decrire, dureeDite, edlPrevu, enMots, erreursDuPlan, ligneMontee, lireMarques, motCle, nu, proposerEtapes, proposerPlan, proposerTitre, reservesDuPlan, resoudre, sonsDuMontage, suivreLeDerush, trouverMot, zoneCommune } from "./plan.mjs";

const { parse } = createRequire(join(RACINE_STUDIO, "moteur", "package.json"))("yaml");
const lire = (...p) => JSON.parse(readFileSync(join(RACINE_STUDIO, ...p), "utf8"));
const compte = cheminsCompte("kairn");
const config = parse(readFileSync(compte.montage, "utf8"));
const da = JSON.parse(readFileSync(join(compte.daMontage, `${config.da}.json`), "utf8"));
const edl = lire("kairn", "videos", "1", "derush", "edl.json");
const cale = calerEdl(edl);
const EXEMPLE = "« I'm rooting for you » veut dire « je te soutiens ».";
const proposer = (exemple = EXEMPLE) => proposerPlan(edl, cale, { compte: "kairn", config, da, exemple });
/** Plan d'un script jamais tourné. */
const prevoir = (...lignes) => { const e = edlPrevu(lignes); return proposerPlan(e, calerEdl(e), { compte: "kairn", config, da, exemple: EXEMPLE }).lignes.map((l) => l.visuel); };
const ecran = { largeur: 1170, hauteur: 2532 };
const fiche = {
  phrase: EXEMPLE, langue: "fr", delais: { juste: 7, rate: 1 },
  questions: [{ format: "CLOZE", texte: "x", payload: { sentence: "« I'm ___ for you »" } }, { format: "TRUE_FALSE", texte: "Vrai ?" }],
  depot: { fichier: "depot.mp4", ...ecran, haut: 836, bas: 2069, colle: 0.5, appui: 4.5, fin: 8.6 },
  resultat: { fichier: "resultat.png", ...ecran, haut: 999, bas: 1963 },
  quiz: { ...ecran, pose: { fichier: "a.png", haut: 823, bas: 1831 }, repondu: { fichier: "b.png", haut: 680, bas: 1690 }, reponse: { x: 370, haut: 1600, bas: 1790 } },
};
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

test("plan proposé sur la vidéo 1 : le même exemple du dépôt au retour, accroché aux mots qui le disent", () => {
  const plan = proposer();
  assert.deepEqual(erreursDuPlan(plan, edl, cale, { config, da }), []);
  assert.deepEqual(reservesDuPlan(plan), []);
  const v = plan.lignes.map((l) => l.visuel);
  assert.deepEqual(v[0].mots.map((m) => m.texte), ["Arrête", "d'enregistrer", "tes TikToks"]);
  assert.deepEqual(v[0].icone, { sur: "d'enregistrer" });
  assert.deepEqual(v[4], { type: "depot", sur: "colles", depose: "kairn", resultat: "une", bulle: { sur: "t'apprend", titre: "« I'm rooting for you »", sous: "= je te soutiens" } });
  assert.deepEqual([v[5].type, v[5].transforme, v[5].repose], ["questions", "questions", "repose"]);
  assert.deepEqual(v[6], { type: "ligne-du-temps", sur: "longtemps", pres: "plantes" });
  assert.deepEqual([v[7].type, v[7].minutes], ["chronometre", 5]);
  // Rien dans ces lignes ne nomme une image : le visage seul, et jamais une capture de la banque
  for (const k of [1, 3, 8]) assert.equal(v[k], null);
  assert.ok(v.every((x) => x?.type !== "capture"));
});

test("plan proposé : sans exemple, l'app n'est pas montrée ; avant d'être nommée non plus", () => {
  assert.ok(proposer(null).lignes.every((l) => !["depot", "questions", "ligne-du-temps"].includes(l.visuel?.type)));
  const v = prevoir("Tu oublies tout ?", "Ferme ton cours et réponds à une question.", "Tu colles ton cours dans Kairn, il te pose des questions dessus et te les repose au bon moment.", "Lien dans la bio.");
  assert.equal(v[1], null);
  assert.equal(v[2].type, "questions");
  assert.equal(v[2].sur, "colles");
  assert.equal(v[3], null);
});

test("plan proposé : icône si on parle d'enregistrer, chronomètre si une durée est dite, un tiers de lignes sans image", () => {
  const v = prevoir("Tu révises mal.", "Arrête d'enregistrer des vidéos que tu ne revois jamais.", "Trente secondes par mot, pas plus.", "Deux jours après, tout a disparu.", "Voilà.", "Fin.");
  assert.equal(v[1].type, "icone-enregistrer");
  assert.deepEqual([v[2].type, v[2].minutes], ["chronometre", 0.5]);
  assert.equal(v[3], null);
  const charge = prevoir("Titre.", "Enregistre ça maintenant, vraiment.", "Cinq minutes par jour, promis.", "Recommence demain, dans trois jours, puis dans une semaine.");
  assert.equal(charge.filter(Boolean).length, 2);
});

test("durée dite : minutes et secondes, en lettres ou en chiffres ; pas les jours", () => {
  assert.equal(dureeDite(mots("Cinq minutes par jour, et c'est tout.")).minutes, 5);
  assert.equal(dureeDite(mots("En 30 secondes.")).minutes, 0.5);
  assert.equal(dureeDite(mots("Deux jours après.")), null);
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
  plan.lignes[4].visuel.depose = "absent";
  plan.lignes[6].visuel.pres = "réponds";
  plan.lignes[1].texte += " en trop";
  const e = erreursDuPlan(plan, edl, cale, { config, da });
  assert.equal(e.length, 3);
  assert.match(e[0], /ligne 2 .* mots/);
  assert.match(e[1], /absent/);
  assert.match(e[2], /ordre de la voix/);
  assert.match(erreursDuPlan({ ...proposer(), exemple: null }, edl, cale, { config, da })[0], /exemple/);
});

test("nouveau dérush : un texte non retouché suit, un texte corrigé à la main reste", () => {
  const plan = { lignes: [{ ligne: 1, texte: "ancien" }, { ligne: 2, texte: "corrigé" }] };
  const neuf = { lignes: [{ numero: 1, texte: "nouveau" }, { numero: 2, texte: "autre" }] };
  assert.deepEqual(suivreLeDerush(plan, neuf, { 1: "ancien", 2: "proposé" }), [1]);
  assert.deepEqual(plan.lignes.map((l) => l.texte), ["nouveau", "corrigé"]);
});

test("montage résolu : temps dans la ligne et dans l'ordre, cartes dans leur boîte, masques dans la ligne", () => {
  const m = resoudre(proposer(), edl, cale, { config, da, visage, fiche, source: "prise.mp4" });
  assert.equal(m.lignes.reduce((a, l) => a + l.images, 0), m.images);
  const [, , , , l5, l6, l7, l8] = m.lignes;
  const d = l5.visuel;
  assert.ok(d.bulle.sortie < d.bulle.vol && d.bulle.arrivee === d.sons.colle && d.sons.colle < d.sons.appui && d.sons.appui < d.resultat.debut);
  for (const c of [d.depot, d.resultat]) assert.ok(c.x >= da.capture.x && c.y >= da.capture.y - 1 && c.y + (c.bas - c.haut) * (c.largeur / c.largeurSource) <= da.capture.y + da.capture.hauteur + 1);
  // La bande filmée n'est jamais rognée : c'est elle qui évite de couper un texte
  assert.deepEqual([d.depot.haut, d.depot.bas], [fiche.depot.haut, fiche.depot.bas]);
  const q = l6.visuel;
  assert.ok(q.depot < q.transforme && q.transforme < q.repose && q.repose < q.appui && q.appui < l6.images / 30);
  assert.deepEqual([l7.visuel.joursLoin, l7.visuel.joursPres], [7, 1]);
  // Deux écrans coupés à la suite : la carte du visage ne remonte pas entre les deux
  assert.deepEqual([l6.coupe.ouvert, l6.coupe.reste, l7.coupe.ouvert, l7.coupe.reste], [false, true, true, false]);
  for (const l of [m.lignes[0], l5, l8]) assert.ok(l.masque.debut >= 0 && l.masque.images > 0 && l.masque.debut + l.masque.images <= l.images);
  assert.ok(sonsDuMontage(m).reperes.every((r) => r.t >= 0 && r.t < m.images / 30));
});

test("decrire : tout visuel proposé se lit en une phrase", () => {
  for (const l of proposer().lignes) assert.ok(decrire(l.visuel).length > 5);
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
    // Écran coupé : sous-titres au-dessus de la carte du visage, sans la toucher, et contenu au-dessus des sous-titres
    assert.ok(d.sousTitres.yCoupe + demi <= d.ecranCoupe.haut, `${f} : les sous-titres passent sous la carte`);
    assert.ok(d.ecranCoupe.etapes.haut >= y0, `${f} : étapes`);
    for (const c of ["etapes", "questions"]) assert.ok(d.ecranCoupe[c].bas <= d.sousTitres.yCoupe - demi, `${f} : ${c} sur les sous-titres`);
    assert.ok(d.ecranCoupe.ligneDuTemps.y + 80 <= d.sousTitres.yCoupe - demi, `${f} : ligne du temps`);
    assert.ok(d.capture.y + d.capture.hauteur <= d.sousTitres.y - demi, `${f} : la capture couvre les sous-titres`);
  }
});
