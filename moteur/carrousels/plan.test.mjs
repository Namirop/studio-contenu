// Tests : rediger --plan (sujet validé lu dans le plan, réglages du calendrier, contrôle mot pour mot).
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { analyserSujet, consignePlan, controlerPlan, lireCycle, mentionSuite, lireSujet, postDuCycle, reglagesDuPlan } from "./plan.mjs";
import { redigerCarrousel } from "./redaction.mjs";
import { lireLangue } from "./langue.mjs";
import { lireCompte } from "../lib/compte.mjs";
import { RACINE_STUDIO } from "../lib/chemins.mjs";

const MOTEUR = join(dirname(fileURLToPath(import.meta.url)), "..");

test("plan du cycle 1 : chaque sujet a sa cible, ses deux couvertures typées et 4 points avec références", () => {
  const cal = lireCycle("1");
  const md = readFileSync(join(RACINE_STUDIO, cal.sujets), "utf8");
  const ids = [...md.matchAll(/^### (\S+)/gm)].map((m) => m[1]);
  assert.equal(ids.length, 31);
  const cibles = Object.keys(lireCompte("kairn").cibles);
  for (const id of ids) {
    const s = analyserSujet(md, id);
    assert.ok(cibles.includes(s.cible), id);
    assert.equal(s.points.length, 4, id);
    for (const l of ["fr", "en"]) assert.match(s.couvertures[l].type, /^(promesse|scene)$/, id);
    for (const p of s.points) assert.ok(p.fr && p.en && p.refs.length, `${id} point ${p.numero}`);
  }
  // Chaque post du calendrier porte le type de couverture et la cible du sujet dans sa langue.
  for (const j of cal.jours) for (const p of j.posts) {
    const s = analyserSujet(md, p.sujet);
    assert.equal(p.cible, s.cible, `${j.date} ${p.sujet}`);
    assert.equal(p.couverture_type, s.couvertures[p.langue].type, `${j.date} ${p.sujet} ${p.langue}`);
  }
});

test("L1 : couvertures mot pour mot, sans guillemets, points dans l'ordre avec leurs références", () => {
  const s = lireSujet("L1");
  assert.equal(s.cible, "langues");
  assert.deepEqual(s.couvertures.fr, { texte: "Pourquoi tu oublies les mots d'anglais que tu viens d'apprendre", type: "scene", hook: "question" });
  assert.deepEqual(s.couvertures.en, { texte: "4 habits that make you lose new words", type: "promesse", hook: "promesse" });
  assert.deepEqual(s.points.map((p) => p.refs), [["karpicke-roediger-2008"], ["kornell-2009", "cepeda-2006"], ["tinkham-1993", "waring-1997"], ["rawson-dunlosky-2011"]]);
  assert.match(s.points[0].fr, /^Relire ta liste/);
  assert.equal(lireSujet("L10").suite, "L1");
  assert.deepEqual([mentionSuite(lireSujet("L10")), mentionSuite(s)], ["Pt. 2", undefined]);
  assert.throws(() => lireSujet("Z9"), /Z9 absent du plan/);
});

test("calendrier : date + canal donnent langue, cible, type de couverture et position produit", () => {
  const cal = lireCycle("1");
  const fr = postDuCycle(cal, { id: "L1", date: "2026-12-14", canal: "tiktok-fr" });
  assert.deepEqual([fr.langue, fr.cible, fr.couverture_type, fr.produit], ["fr", "langues", "scene", 4]);
  const en = postDuCycle(cal, { id: "L1", date: "2026-12-24", canal: "instagram-en" });
  assert.deepEqual([en.langue, en.couverture_type], ["en", "promesse"]);
  assert.throws(() => postDuCycle(cal, { id: "L1", date: "2026-12-14", canal: "tiktok-en" }), /ne porte pas L1 \(il porte : R1, R2\)/);
  assert.throws(() => postDuCycle(cal, { id: "L1", date: "2027-01-01", canal: "tiktok-fr" }), /aucun jour/);
});

test("réglages : calendrier prioritaire, options sinon, contradictions refusées", () => {
  const s = lireSujet("L1");
  const post = { langue: "en", cible: "langues", couverture_type: "promesse", produit: 3 };
  assert.deepEqual(reglagesDuPlan(s, {}, post), { langue: "en", cible: "langues", positionProduit: 3, couvertureType: "promesse", couverture: "4 habits that make you lose new words" });
  assert.deepEqual(reglagesDuPlan(s, { produit: "4" }), { langue: "fr", cible: "langues", positionProduit: 4, couvertureType: "scene", couverture: s.couvertures.fr.texte });
  assert.throws(() => reglagesDuPlan(s, { lang: "fr" }, post), /publie ce post en en/);
  assert.throws(() => reglagesDuPlan(s, { produit: "4" }, post), /slide produit en 3/);
  assert.throws(() => reglagesDuPlan(s, { cible: "lecteurs" }), /écrit pour la cible langues/);
  assert.throws(() => reglagesDuPlan(s, { type: "memo" }), /type science/);
  assert.throws(() => reglagesDuPlan(s, {}, { ...post, couverture_type: "scene" }), /scene au calendrier, promesse au plan/);
});

/** Carrousel conforme au plan L1 (FR), slide produit en 4 ; `couverture` en lignes libres. */
function carrouselL1(couverture = ["Pourquoi tu oublies", "les mots d'anglais", "que tu viens d'apprendre"], refs = null, renvoi = 1) {
  const s = lireSujet("L1");
  const meca = (i) => ({ type: "mecanisme", numero: i + 1, nom: `n${i + 1}`, titre: [`Point ${i + 1}`], corps: "Une *étude* a vu ça.", refs: refs?.[i] ?? s.points[i].refs });
  return {
    sujet: "s", cible: "langues", slides: [
      { type: "couverture", titre: couverture },
      meca(0), meca(1),
      { type: "produit", renvoi, titre: [`kairn fait le #${renvoi} à ta place.`], depot: "d", question: "q", rate: "r", reussi: "j" },
      meca(2), meca(3),
      { type: "fin", titre: ["Fin"], paragraphe: "p", lien: "x" },
    ],
    description: "Quel mot ? Moi, c'est… #apprendreunelangue #vocabulaire #anglais",
  };
}

test("controlerPlan : retours à la ligne libres ; un mot, une apostrophe ou une référence changés font une erreur", () => {
  const s = lireSujet("L1");
  assert.deepEqual(controlerPlan(carrouselL1(), s, "fr"), []);
  assert.deepEqual(controlerPlan(carrouselL1(["Pourquoi tu oublies les mots d'anglais que tu viens d'apprendre"]), s, "fr"), []);
  assert.match(controlerPlan(carrouselL1(["Pourquoi tu oublies", "les mots d’anglais que tu viens d’apprendre"]), s, "fr")[0], /couverture différente du plan L1/);
  assert.match(controlerPlan(carrouselL1(["Pourquoi tu oublies vite les mots d'anglais que tu viens d'apprendre"]), s, "fr")[0], /couverture différente/);
  const refs = controlerPlan(carrouselL1(undefined, [null, ["kornell-2009"]]), s, "fr");
  assert.equal(refs.length, 1);
  assert.match(refs[0], /mécanisme #2 : références kornell-2009 au lieu de kornell-2009, cepeda-2006/);
  assert.match(controlerPlan(carrouselL1(undefined, null, 2), s, "fr")[0], /slide produit : elle renvoie au #1/);
  assert.match(consignePlan(s, "en"), /MOT POUR MOT : « 4 habits that make you lose new words »/);
  assert.match(consignePlan(s, "en"), /1\. Rereading your list[^\n]*\n   refs imposées : karpicke-roediger-2008/);
});

test("rediger --plan : la consigne porte le plan ; une couverture changée après relance fait échouer", async () => {
  const s = lireSujet("L1");
  const langue = lireLangue(MOTEUR, "fr");
  const config = { moteur: { redaction: "cli", secours: "api" }, modeles: { redaction: "m" } };
  const vues = [];
  // Les réponses du modèle, dans l'ordre ; la dernière se répète (relance due aux contrôles de rigueur).
  const reponses = (liste) => async (o) => { vues.push(o.consigne); return { resultat: JSON.stringify(liste.length > 1 ? liste.shift() : liste[0]) }; };
  const args = { sujet: s.couvertures.fr.texte, cible: "langues", langue, type: "science", positionProduit: 4, plan: s };

  const ok = await redigerCarrousel(args, { racine: MOTEUR, config, client: null, appelCli: reponses([carrouselL1()]) });
  assert.equal(ok.carrousel.plan, "L1");
  assert.equal(ok.carrousel.couverture_type, "scene");
  assert.deepEqual(ok.controle.plan, []);
  assert.match(vues[0], /COUVERTURE, MOT POUR MOT : « Pourquoi tu oublies les mots d'anglais que tu viens d'apprendre »/);
  assert.match(vues[0], /2\. Tout revoir la veille, en une fois\.\n   refs imposées : kornell-2009, cepeda-2006/);
  assert.doesNotMatch(vues[0], /SUJETS DÉJÀ TRAITÉS/);

  const faux = carrouselL1(["Pourquoi tu perds", "tes mots d'anglais"]);
  await assert.rejects(
    redigerCarrousel(args, { racine: MOTEUR, config, client: null, appelCli: reponses([faux, faux]) }),
    /non conforme au plan L1 après relance :\ncouverture différente/,
  );
  assert.match(vues.at(-1), /couverture différente du plan L1/); // la relance a nommé l'écart

  const corrige = await redigerCarrousel(args, { racine: MOTEUR, config, client: null, appelCli: reponses([faux, carrouselL1()]) });
  assert.deepEqual(corrige.controle.plan, []);
});
