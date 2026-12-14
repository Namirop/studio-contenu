// Tests : langue en paramètre, gabarit science, contrôles de rigueur, licences Commons.
//   npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { lireLangue, verifierType } from "./langue.mjs";
import { validerCarrousel, sansImage } from "./gabarit.mjs";
import { controlerScience, chargerReferences } from "./references.mjs";
import { licenceAcceptee, versCandidate } from "./commons.mjs";
import { ajouterEtudes, avecPosition, consigneDescription, consigneVoixCible, gabaritScience, nombreSlides } from "./redaction.mjs";
import { slideProduit } from "../lib/produit.mjs";
import { largeurEcran } from "./telephone.mjs";
import { TYPO_SCIENCE } from "./da-science.mjs";
import { cibleDuCompte, hashtagsCible } from "../lib/compte.mjs";
import { spawnSync } from "node:child_process";
import { souligner, htmlSlideScience } from "./rendu-science.mjs";
import { slug, dossierSortie } from "./sortie.mjs";
import { cheminsCompte } from "../lib/chemins.mjs";

const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..");

const science = (milieu, fin = {}) => ({
  sujet: "test", gabarit: "science", langue: "en",
  slides: [
    { type: "couverture", titre: ["How your brain forgets"] },
    ...milieu,
    { type: "fin", titre: "One idea.", paragraphe: "Kairn asks you again at the right time.", ...fin },
  ],
});
const meca = (n, extra = {}) => ({
  type: "mecanisme", numero: n, nom: "The testing effect", titre: "Pulling it out beats putting it back in",
  corps: "Students who tried to recall a text kept more of it *a week later*.", refs: ["roediger-karpicke-2006"], ...extra,
});

test("langues : fr et en se chargent, avec leurs liens et règles", () => {
  const fr = lireLangue(RACINE, "fr");
  const en = lireLangue(RACINE, "en");
  assert.equal(fr.lien, "kairn.me");
  assert.equal(en.lien, "kairn.me/en");
  assert.match(fr.texteRegles, /Tutoiement/);
  assert.match(en.texteRegles, /Never translate from French/);
  assert.equal(en.description.hashtags, undefined, "les hashtags viennent de la cible (compte.yaml)");
  assert.throws(() => lireLangue(RACINE, "de"), /langue inconnue/);
  assert.equal(verifierType("SCIENCE"), "science");
  assert.throws(() => verifierType("dopamine"), /type inconnu/);
});

test("gabarit memo inchangé : les exemples de référence restent valides (fr par défaut)", () => {
  for (const nom of ["séries", "lecture", "vocabulaire-anglais"]) {
    const c = validerCarrousel(JSON.parse(readFileSync(join(cheminsCompte("kairn").exemplesMemo, `${nom}.json`), "utf8")));
    assert.equal(c.gabarit, "memo");
    assert.equal(c.langue, "fr");
  }
});

test("gabarit science : 3 à 5 mécanismes, refs obligatoires", () => {
  const ok = validerCarrousel(science([meca(1), meca(2), meca(3)]));
  assert.equal(ok.slides.length, 5);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2)])), /3 à 5/);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2), meca(3, { refs: [] })])), /refs/);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2), { type: "technique", numero: 3 }])));
});

const kairnSlide = (renvoi = 2, extra = {}) => ({
  type: "kairn", renvoi, titre: "Kairn does #2 for you.", depot: "You paste your notes.",
  question: "It quizzes you on them.", rate: "Miss it: it comes back sooner.", reussi: "Get it right: it comes back later.", ...extra,
});

test("gabarit science : slide Kairn après un mécanisme, renvoi à un mécanisme déjà lu, 7 slides max", () => {
  const ok = validerCarrousel(science([meca(1), meca(2), kairnSlide(2), meca(3)]));
  assert.equal(ok.slides[3].type, "kairn");
  assert.equal(validerCarrousel(science([meca(1), meca(2), kairnSlide(1), meca(3)])).slides[3].renvoi, 1);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2), kairnSlide(3), meca(3)])), /#3 doit être déjà lu/);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2), kairnSlide(2), meca(3), meca(4), meca(5)])), /7 slides au maximum/);
  assert.throws(() => validerCarrousel(science([meca(1), meca(2), kairnSlide(2), kairnSlide(2)])), /une seule slide/);
});

test("rigueur : Kairn autorisé sur sa slide, sans chiffre ; alerte si mal placée ou absente", () => {
  const ok = validerCarrousel(science([meca(1), meca(2), kairnSlide(2), meca(3)]));
  assert.deepEqual(controlerScience(ok, RACINE), { erreurs: [], alertes: [] });
  const chiffre = validerCarrousel(science([meca(1), meca(2), kairnSlide(2, { reussi: "Get it right: back in 7 days." }), meca(3)]));
  assert.match(controlerScience(chiffre, RACINE).erreurs.join("\n"), /chiffre sur la slide Kairn/);
  const tard = validerCarrousel(science([meca(1), meca(2), meca(3), kairnSlide(3)]));
  assert.match(controlerScience(tard, RACINE).alertes.join("\n"), /4e position/);
  const sans = validerCarrousel(science([meca(1), meca(2), meca(3)]));
  assert.match(controlerScience(sans, RACINE).alertes.join("\n"), /pas de slide Kairn/);
});

test("rendu science : slide Kairn avec un seul téléphone, l'étiquette de la cible et « lien en bio » ; fin sans photo ni paragraphe", () => {
  const fr = lireLangue(RACINE, "fr");
  const html = htmlSlideScience(kairnSlide(1), "tiktok", { langue: fr, captures: { question: "data:,question" }, produit: slideProduit("kairn", "fr", "langues") });
  assert.equal(html.match(/class="tel"/g).length, 1);
  assert.match(html, /Tu colles ta liste de vocabulaire/);
  assert.match(html, /Lien en bio/);
  const fin = { type: "fin", titre: ["Une phrase."], paragraphe: "Kairn te le redemande.", image: { chemin: "x.jpg" } };
  const derniere = htmlSlideScience(fin, "instagram", { langue: fr, plateUrl: "data:,photo" });
  assert.match(derniere, /Lien en bio/);
  assert.match(derniere, /kairn\.me\/ig/);
  assert.doesNotMatch(derniere, /redemande|<img/);
  assert.ok(sansImage(fin));
  assert.ok(!sansImage({ type: "fin", titre: ["t"], ligne: "l", paragraphe: "p" }), "la fin du memo garde sa photo");
});

test("rigueur : un carrousel propre passe", () => {
  const c = validerCarrousel(science([meca(1), meca(2), meca(3)]));
  assert.deepEqual(controlerScience(c, RACINE).erreurs, []);
});

test("rigueur : référence inconnue, pourcentage, nombre hors source, neuromythe, Kairn hors fin", () => {
  const c = validerCarrousel(science([
    meca(1, { refs: ["inventee-2024"] }),
    meca(2, { corps: "You forget 70% of it in *24 hours*." }),
    meca(3, { corps: "Use your *learning style*, and Kairn will help." }),
  ]));
  const { erreurs } = controlerScience(c, RACINE);
  const texte = erreurs.join("\n");
  assert.match(texte, /slide 2 : référence\(s\) hors bibliographie : inventee-2024/);
  assert.match(texte, /slide 3 : pourcentage/);
  assert.match(texte, /slide 3 : nombre « 24 »/);
  assert.match(texte, /slide 4 : neuromythe/);
  assert.match(texte, /slide 4 : Kairn cité ailleurs/);
});

test("rigueur : une slide tenue seulement par une enquête ou une synthèse est refusée", () => {
  const c = validerCarrousel(science([meca(1, { refs: ["karpicke-butler-roediger-2009"] }), meca(2), meca(3)]));
  assert.match(controlerScience(c, RACINE).erreurs.join("\n"), /slide 2 : seulement des références d'appui/);
  const appuyee = validerCarrousel(science([meca(1, { refs: ["roediger-karpicke-2006", "dunlosky-2013"] }), meca(2), meca(3)]));
  assert.deepEqual(controlerScience(appuyee, RACINE).erreurs, []);
});

test("rigueur : une tournure causale remonte en alerte", () => {
  const c = validerCarrousel(science([meca(1, { corps: "C’est pour ça que tu *oublies*." }), meca(2), meca(3)]));
  assert.match(controlerScience(c, RACINE).alertes.join("\n"), /slide 2 : tournure causale/);
});

test("rigueur : un mythe peut être nommé pour être démonté, avec une étude de démontage", () => {
  const corps = "People who call themselves *visual learners* didn't learn better from visuals.";
  const avec = validerCarrousel(science([meca(1, { corps, refs: ["rogowsky-2015", "pashler-2008"] }), meca(2), meca(3)]));
  assert.deepEqual(controlerScience(avec, RACINE).erreurs, []);
  const sans = validerCarrousel(science([meca(1, { corps, refs: ["roediger-karpicke-2006"] }), meca(2), meca(3)]));
  assert.match(controlerScience(sans, RACINE).erreurs.join("\n"), /slide 2 : neuromythe/);
});

test("rigueur : un chiffre présent dans la bibliographie est admis", () => {
  const c = validerCarrousel(science([
    meca(1, { corps: "People who slept still remembered more *6 months* later.", refs: ["mazza-2016"] }),
    meca(2), meca(3),
  ]));
  assert.deepEqual(controlerScience(c, RACINE).erreurs, []);
});

test("bibliographie : ids uniques, champs complets", () => {
  const biblio = chargerReferences(RACINE);
  assert.ok(biblio.size >= 20);
  for (const r of biblio.values()) {
    for (const champ of ["court", "citation", "etabli", "limites"]) assert.ok(r[champ], `${r.id}.${champ}`);
    assert.ok(Array.isArray(r.chiffres));
  }
});

test("Commons : licences sans partage à l'identique uniquement", () => {
  for (const ok of ["Public domain", "CC0", "No restrictions", "CC BY 4.0", "CC BY 2.5", "Attribution"]) assert.ok(licenceAcceptee(ok), ok);
  for (const ko of ["CC BY-SA 3.0", "CC BY-SA 4.0", "CC BY-NC 4.0", "GFDL", "", "Fair use"]) assert.ok(!licenceAcceptee(ko), ko);
});

test("Commons : pathologies, petites images et licences SA écartées", () => {
  const page = (titre, licence, largeur = 1500) => ({
    title: `File:${titre}`,
    imageinfo: [{ width: largeur, height: 1000, thumburl: "https://x/y.jpg", descriptionurl: "https://c/f",
      extmetadata: { LicenseShortName: { value: licence }, Credit: { value: "Wellcome Collection gallery" } } }],
  });
  assert.equal(versCandidate(page("Brain engraving.jpg", "CC BY 4.0"), "q").auteur, "Wellcome Collection");
  assert.equal(versCandidate(page("MRI of patient with Chiari malformation.jpg", "CC BY 4.0"), "q"), null);
  assert.equal(versCandidate(page("Brain.jpg", "CC BY-SA 3.0"), "q"), null);
  assert.equal(versCandidate(page("Brain.jpg", "Public domain", 400), "q"), null);
  assert.equal(versCandidate(page("Lobes of the brain UKR.png", "Public domain"), "q"), null);
  assert.equal(versCandidate(page("Brain diagram ja.svg", "Public domain"), "q"), null);
  assert.ok(versCandidate(page("Brain lateral view.jpg", "Public domain"), "q"));
});

test("description : la ligne des études s'insère avant les hashtags", () => {
  const en = lireLangue(RACINE, "en");
  const d = ajouterEtudes("Question?\n\nMine is X.\n\n#studytok #memory", [{ court: "A, 2006" }, { court: "B, 2010" }], en);
  assert.equal(d, "Question?\n\nMine is X.\n\nStudies cited: A, 2006; B, 2010.\n\n#studytok #memory");
  const enLigne = ajouterEtudes("Question? Mine is X. #studytok #memory", [{ court: "A, 2006" }], en);
  assert.equal(enLigne, "Question? Mine is X.\n\nStudies cited: A, 2006.\n\n#studytok #memory");
});

test("rendu science : soulignés échappés, lien et mention de la langue, aucune référence sur les slides", () => {
  assert.equal(souligner("a *b & c* d <x>"), "a <u>b &amp; c</u> d &lt;x&gt;");
  assert.equal(souligner("demande-toi *bien*"), '<span style="white-space:nowrap">demande-toi</span> <u>bien</u>');
  const en = lireLangue(RACINE, "en");
  const c = validerCarrousel(science([meca(1), meca(2), meca(3)]));
  const fin = htmlSlideScience(c.slides.at(-1), "tiktok", { langue: en });
  assert.match(fin, /kairn\.me\/en/);
  assert.match(fin, /lang="en"/);
  const cover = htmlSlideScience(c.slides[0], "instagram", { langue: en });
  assert.match(cover, /with the studies behind it/);
  const m = htmlSlideScience(c.slides[1], "tiktok", { langue: en });
  assert.ok(c.slides[1].refs.length, "les références restent dans le JSON");
  assert.doesNotMatch(m, /Roediger|Karpicke|2006|SOURCE/);
});

test("sorties : rangées par langue, slug sans accents", () => {
  assert.equal(slug("Réviser à l'été"), "reviser-a-l-ete");
  assert.equal(slug("ce qui arrive à un souvenir quand tu fermes le cours"), "ce-qui-arrive-a-un-souvenir-quand-tu-fermes-le-cours");
  assert.equal(slug("un sujet vraiment très long qui dépasse largement la limite des soixante caractères"), "un-sujet-vraiment-tres-long-qui-depasse-largement-la-limite");
  assert.equal(dossierSortie(RACINE, "en", "2026-10-09", "Why you forget"), join(cheminsCompte("kairn").sorties, "en", "2026-10-09-why-you-forget"));
});

test("couverture animée : plan des fondus (offsets cumulés, boucle comprise)", async () => {
  const { planDuFondu } = await import("./animation.mjs");
  assert.deepEqual(planDuFondu(3, { tenue: 0.4, fondu: 0.3 }), { offsets: [0.4, 1.1], duree: 1.8 });
  assert.equal(planDuFondu(6, { tenue: 0.4, fondu: 0.3 }).duree, 3.9);
});

test("nombre de slides : science = points + couverture + produit + fin ; memo = points + couverture + fin", () => {
  assert.equal(nombreSlides("science", 4), 7);
  assert.equal(nombreSlides("science", 3), 6);
  assert.equal(nombreSlides("memo", 4), 6);
});

test("dry-run de rediger : 7 slides annoncées pour un carrousel science de 4 points", () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL("../carrousel.mjs", import.meta.url)), "rediger", "--sujet", "test", "--cible", "langues", "--type", "science", "--nb", "4", "--dry-run"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\(7 slides\)/);
});

const rediger = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL("../carrousel.mjs", import.meta.url)), "rediger", "--sujet", "test", "--dry-run", ...args], { encoding: "utf8" });

test("--produit : position 3 ou 4 en science, refusée en memo et hors liste ; --cible exigée parmi celles du compte", () => {
  const ok = rediger("--cible", "langues", "--type", "science", "--produit", "3");
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /produit en 3/);
  assert.notEqual(rediger("--cible", "langues", "--type", "memo", "--produit", "3").status, 0);
  assert.notEqual(rediger("--cible", "langues", "--type", "science", "--produit", "5").status, 0);
  const sans = rediger("--type", "science");
  assert.notEqual(sans.status, 0);
  assert.match(sans.stderr, /cible inconnue/);
});

test("slide produit en position 3 : elle suit le mécanisme 1 dans la structure imposée", () => {
  const fr = lireLangue(RACINE, "fr");
  const p = avecPosition(slideProduit("kairn", "fr", "langues"), 3);
  assert.equal(p.renvoi, 1);
  const g = gabaritScience(fr, 4, p);
  assert.match(g, /- slide 2 "mecanisme" #1/);
  assert.match(g, /- slide 3 "produit" : \{ "type":"produit", "renvoi":1/);
  assert.match(g, /- slides 4 à 6 "mecanisme" #2 à #4/);
  assert.throws(() => avecPosition(p, 5), /3 ou 4/);
  // Sujet du plan en position 4 : deux mécanismes avant la slide, qui renvoie quand même au #1.
  const g4 = gabaritScience(fr, 4, avecPosition(slideProduit("kairn", "fr", "langues"), 4, 1));
  assert.match(g4, /- slides 2 à 3 "mecanisme" #1 à #2/);
  assert.match(g4, /- slide 4 "produit" : \{ "type":"produit", "renvoi":1/);
  assert.match(g4, /- slides 5 à 6 "mecanisme" #3 à #4/);
});

test("voix de la cible : scènes, mots à éviter, question et hashtags de la cible dans la consigne", () => {
  const en = lireLangue(RACINE, "en");
  const voix = cibleDuCompte("kairn", "langues").voix.en;
  const v = consigneVoixCible(voix);
  assert.match(v, /high school Spanish/);
  assert.match(v, /À ne jamais écrire : .*flashcards/);
  const d = consigneDescription(en, hashtagsCible("kairn", "langues", "en"), voix);
  assert.match(d, /What's the one word you've learned ten times/);
  assert.match(d, /exactement 4 hashtags .*toujours #languagelearning/);
  assert.doesNotMatch(d, /#studytok/);
  assert.match(consigneDescription(en, hashtagsCible("kairn", "etudiants", "en"), cibleDuCompte("kairn", "etudiants").voix.en), /#studytok/);
});

test("contrôle : la slide produit est attendue à la position choisie pour le post (produit_position), sinon à celle de produit.yaml", () => {
  const avecProduitEn = (k) => { const m = [meca(1), meca(2), meca(3)]; m.splice(k - 2, 0, kairnSlide(k - 2)); return science(m); };
  const alerte = (c) => controlerScience(validerCarrousel(c), RACINE).alertes.filter((a) => /prévue en/.test(a));
  assert.equal(alerte({ ...avecProduitEn(3), produit_position: 3 }).length, 0);
  assert.match(alerte(avecProduitEn(3))[0], /4e position \(produit\.yaml/);
});

test("slide produit : le texte de l'app n'est jamais plus petit que le corps des autres slides", () => {
  // Corps de l'app : 16 px dans une capture de 390 px de large.
  assert.ok((largeurEcran(TYPO_SCIENCE.mecanisme.corps.taille) / 390) * 16 >= TYPO_SCIENCE.mecanisme.corps.taille);
  for (const l of ["fr", "en"]) for (const c of ["langues", "lecteurs", "enregistreurs", "etudiants"]) {
    const p = slideProduit("kairn", l, c);
    assert.ok(p.etiquette.length <= 34, `${c} ${l} : étiquette trop longue`);
    // Enregistreurs FR : le dépôt parle de git, la slide prend la question grand public des lecteurs (produit.yaml).
    const serie = c === "enregistreurs" && l === "fr" ? "lecteurs" : c;
    assert.equal(p.captures.question, `${serie}-${l}-question-cadree-mobile.png`);
  }
});

test("slide produit : un carrousel peut demander sa propre capture, gardée par le schéma", () => {
  const c = validerCarrousel(science([meca(1), kairnSlide(1, { capture: "enregistreurs-fr-question-cadree-mobile.png" }), meca(2), meca(3)]));
  assert.equal(c.slides[2].capture, "enregistreurs-fr-question-cadree-mobile.png");
});

test("contrôle : la conclusion ne nomme pas Kairn et signale une redite de la slide produit", () => {
  const c = (titre) => ({ gabarit: "science", langue: "fr", slides: [{ type: "fin", titre }] });
  assert.match(controlerScience(c(["Kairn le fait pour toi."]), RACINE).erreurs.join(), /Kairn cité ailleurs/);
  assert.match(controlerScience(c(["Le mot revient plus tard."]), RACINE).alertes.join(), /redit la slide produit/);
  const bonne = controlerScience(c(["Un mot que tu n'essaies jamais de retrouver, tu finis par le perdre."]), RACINE);
  assert.ok(![...bonne.erreurs, ...bonne.alertes].some((x) => /conclusion|Kairn cité/.test(x)));
});

test("slide produit : la règle sépare le cas de sa suite ; sans deux-points, le texte reste tel quel", () => {
  const fr = lireLangue(RACINE, "fr");
  const html = htmlSlideScience(kairnSlide(1, { rate: "Tu te trompes : le mot revient plus tôt.", reussi: "Il revient plus tard." }), "tiktok", { langue: fr });
  assert.match(html, /<strong>Tu te trompes<\/strong>le mot revient plus tôt\./);
  assert.match(html, /class="kn-regle reussi">Il revient plus tard\.</);
});
