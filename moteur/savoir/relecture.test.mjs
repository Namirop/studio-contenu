import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { cheminsCompte } from "../lib/chemins.mjs";
import { candidates, lireBase } from "../lib/scripts-matiere.mjs";
import { lireConsignes } from "../lib/veille-compte.mjs";
import { compterFiches } from "../sources/decouverte.mjs";
import { matiereParCible } from "../sources/hebdo.mjs";
import { comparer, demandeRegles, ecrireConsigne, ecrireRegles, erreursAExpliquer, eprouver, repondre, retenirRegles } from "./apprendre.mjs";
import { ajusterEtape, bilanAutonomie, lireEtat } from "./autonomie.mjs";
import { accordAvis, donnerAvis } from "./avis-comptes.mjs";
import { relectureDue, rendreRelecture, texteTaux } from "./bilan-relecture.mjs";
import { contenuDeCas, convient, ecrireCas, lireAvis, lireCas, poserCas, reconstruire } from "./cas-juges.mjs";
import { verifier } from "./check.mjs";
import { choisirControle, reponsesControle, taux } from "./controle.mjs";
import { annuler, juger, lireReponse, lireReponses } from "./corriger.mjs";
import { ecrireContenu, ecrireSerie } from "./ecrire.mjs";
import { lireFiche, rendreCorps } from "./fiche.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { lireJournal } from "./journal-relectures.mjs";
import { consigneRelecture, trancher } from "./lecteur-fiche.mjs";
import { apparitions } from "./perennite.mjs";
import { rangerFiche } from "./ranger.mjs";
import { relireFiches } from "./relire.mjs";
import { ajouterALaSerie } from "./serie.mjs";

const cpt = { marque: { nom: "Marque", langues: ["fr"] }, cibles: { memoire: { public: { fr: "p" }, geste: { fr: "g" } }, "culture-g": { public: { fr: "p" }, geste: { fr: "g" } } } };
const connues = ["langues", "lecteurs", "enregistreurs", "memoire", "etudiants", "culture-g", "aucune"];
const lecture = (cible, certitude = "sur", reprendre = { quoi: "rien", phrase: null }) => ({ cible, certitude, raison: `Parle de ${cible}.`, reprendre });

const donnees = (id, o = {}) => ({
  type: "contenu", id: `tiktok-${id}`, plateforme: "tiktok", format: "video", url: `https://www.tiktok.com/@prof/video/${id}`, createur: "prof", langue: "fr", domaine: "apprentissage", cible: "memoire",
  publie_le: `2026-11-0${id.at(-1)}`, vu_le: "2026-12-17", gagnant: { type: "portee", statut: "confirme", ratio: 6, base: 1000, critere: 3 }, releves: [{ le: "2026-12-17", vues: 9000, likes: 1, partages: 1, enregistrements: 1, abonnes: 1 }],
  patterns: { hook: null, structure: null, format: null, traits: [], public: null, promesse: null, ouverture: null }, etiquettes: { hook: "Question", structure: "Liste", format: "Face caméra" }, hook: "accroche", texte_ecran: null, decouvert_par: "mot-cle", ...o,
});
const corps = rendreCorps({ "Pourquoi il gagne": "x", "Déroulé": "x", "Ce qu'on en tire": "x", "Paroles de spectateurs": "x" });

/** Base jetable : une fiche et sa matière par id. */
function atelier(ids, o = {}) {
  const d = mkdtempSync(join(tmpdir(), "relecture-"));
  const racine = join(d, "savoir");
  const dossiers = { dossierMatieres: join(d, "matieres"), dataDir: d };
  mkdirSync(dossiers.dossierMatieres);
  for (const id of ids) {
    ecrireContenu({ donnees: donnees(id, o[id]), corps }, racine);
    writeFileSync(join(dossiers.dossierMatieres, `${id}.json`), JSON.stringify({ id, createur: "prof", langue: "fr", contenu: { texte: `légende ${id}`, format: "video", hashtags: [] }, transcription: [{ start: 0, end: 1, text: `paroles ${id}` }] }));
  }
  cpSync(join(cheminsCompte("kairn").compte, "..", "..", "..", "savoir", "domaines", "apprentissage", "grille.yaml"), join(racine, "domaines", "apprentissage", "grille.yaml"));
  ecrireIndex(racine);
  const fichiers = { journal: join(d, "relectures.jsonl"), reprendre: join(d, "a-reprendre.jsonl"), cas: join(d, "cas.jsonl") };
  const fiche = (id) => listerFiches(racine).find((f) => f.donnees.id === `tiktok-${id}`);
  return { d, racine, fichiers, fiche, options: { racine, dossiers, fichiers, log: () => {} }, sain: () => assert.deepEqual(verifier(racine), []) };
}

test("lecteur : la consigne porte les définitions, pas la cible choisie ; « rien » y est une réponse normale", () => {
  const c = consigneRelecture({ compte: cpt, veille: { pertinence: { consigne: "x\n- les enfants" }, decouverte: { consignes_cibles: { memoire: "ceux qui veulent retenir" } } }, produit: "une app" });
  assert.match(c, /- memoire : ceux qui veulent retenir/);
  assert.match(c, /« rien » est une réponse normale/);
  assert.match(c, /Un appel à l'action n'est jamais le sujet/);
});

test("issue d'une relecture : accord, seconde lecture, correction seulement si deux lectures concordent et sont sûres", () => {
  assert.equal(trancher("memoire", [lecture("memoire", "limite")]).issue, "accord");
  assert.equal(trancher("memoire", [lecture("aucune")]).issue, null);
  assert.deepEqual(trancher("memoire", [lecture("aucune"), lecture("aucune")]), { issue: "corrigee", cible: "aucune", raison: "Parle de aucune." });
  for (const seconde of [lecture("aucune", "limite"), lecture("memoire"), lecture("langues")]) assert.deepEqual([trancher("memoire", [lecture("aucune"), seconde]).issue, trancher("memoire", [lecture("aucune"), seconde]).cible], ["a-verifier", "memoire"]);
});

test("relire : accord sans effet, correction rangée et notée, désaccord en attente, idées à part ; jamais deux fois", async () => {
  const a = atelier(["1", "2", "3", "4"], { 4: { vu_le: "2026-12-01" } });
  const prevues = { 1: [lecture("memoire", "sur", { quoi: "accroche", phrase: "Commencer par la question." })], 2: [lecture("culture-g"), lecture("culture-g")], 3: [lecture("aucune"), lecture("memoire")] };
  const appel = async ({ consigne, systeme }) => {
    assert.doesNotMatch(`${consigne}${systeme}`, /rangée en|raison_cible/);
    const l = prevues[consigne.match(/légende (\d)/)[1]].shift();
    return { resultat: l };
  };
  const copie = structuredClone(prevues);
  const sec = await relireFiches({ ...a.options, depuis: "2026-12-17", appel });
  assert.deepEqual([sec.relues, sec.accords, sec.corrigees.length, sec.aVerifier.length, existsSync(a.fichiers.journal), a.fiche("2").donnees.cible], [3, 1, 1, 1, false, "memoire"]);
  Object.assign(prevues, copie);
  const r = await relireFiches({ ...a.options, depuis: "2026-12-17", ecrire: true, appel });
  assert.deepEqual([r.corrigees.map((x) => [x.id, x.de, x.vers]), r.aVerifier.map((x) => x.id), r.reprendre], [[["tiktok-2", "memoire", "culture-g"]], ["tiktok-3"], 1]);
  const [f1, f2, f3] = ["1", "2", "3"].map((id) => a.fiche(id).donnees);
  assert.deepEqual([f1.cible_par, f2.cible, f2.cible_par, f2.raison_cible, f3.cible], [undefined, "culture-g", "relecteur", "Parle de culture-g.", "memoire"]);
  assert.match(f3.a_verifier, /le relecteur dit aucune, puis memoire/);
  assert.deepEqual(lireJournal("kairn", a.fichiers.journal).map((l) => [l.id, l.issue, l.de, l.vers]), [["1", "accord", "memoire", "memoire"], ["2", "corrigee", "memoire", "culture-g"], ["3", "a-verifier", "memoire", "memoire"]]);
  assert.deepEqual(lireCas("kairn", a.fichiers.cas).map((c) => [c.id, c.cible, c.par, c.contenu.paroles]), [["2", "culture-g", "relecteur", "paroles 2"]]);
  assert.equal(JSON.parse(readFileSync(a.fichiers.reprendre, "utf8")).phrase, "Commencer par la question.");
  a.sain();
  assert.equal((await relireFiches({ ...a.options, depuis: "2026-12-17", ecrire: true, appel })).relues, 0);
});

test("essai appliqué : les lectures déjà faites servent telles quelles, sans appel", async () => {
  const a = atelier(["1", "2"]);
  const lues = { 1: [lecture("aucune"), lecture("aucune")] };
  const r = await relireFiches({ ...a.options, ids: ["1", "2"], ecrire: true, lecturesDe: (id) => lues[id], appel: () => assert.fail("aucun appel") });
  assert.deepEqual([r.relues, a.fiche("1").donnees.hors_sujet, a.fiche("2").donnees.hors_sujet], [1, "Parle de aucune.", undefined]);
});

test("hors sujet : la fiche reste sur le disque, hors des index, des comptes, de la pérennité et du générateur", () => {
  const a = atelier(["1", "2"]);
  rangerFiche(a.fiche("1").chemin, { cible: "aucune", raison: "Un remède.", par: "romain" }, a.racine);
  ecrireIndex(a.racine);
  const fiches = listerFiches(a.racine);
  const ds = fiches.map((f) => f.donnees);
  assert.equal(fiches.length, 2);
  assert.doesNotMatch(readFileSync(join(a.racine, "domaines", "apprentissage", "memoire", "index.md"), "utf8"), /tiktok-1/);
  assert.match(readFileSync(join(a.racine, "index.md"), "utf8"), /\| apprentissage \| 1 \|/);
  assert.deepEqual([compterFiches(ds).cibles.memoire, matiereParCible(ds, "memoire", "2026-12-01").fiches.total, apparitions(ds).map((x) => x.id), candidates({ fiches: lireBase(a.racine), cible: "memoire" }).map((x) => x.id)], [1, 1, ["tiktok-2"], ["tiktok-2"]]);
  a.sain();
  // Elle revient si on la range sous une cible.
  rangerFiche(a.fiche("1").chemin, { cible: "memoire", raison: null, par: "romain" }, a.racine);
  assert.equal(a.fiche("1").donnees.hors_sujet, undefined);
  ecrireIndex(a.racine);
  a.sain();
});

test("ranger : la série qui cite une fiche partie est recalculée ; sans fiche détaillée restante, elle la suit", () => {
  const a = atelier(["1", "2"]);
  ecrireSerie(ajouterALaSerie({ existante: null, fiches: ["tiktok-1", "tiktok-2"] }, { ...donnees("3"), couverture: null }), a.racine);
  const serie = () => listerFiches(a.racine).find((f) => f.donnees.type === "serie").donnees;
  rangerFiche(a.fiche("1").chemin, { cible: "culture-g", par: "romain" }, a.racine);
  assert.deepEqual([serie().cible, serie().fiches], ["memoire", ["tiktok-2"]]);
  rangerFiche(a.fiche("2").chemin, { cible: "culture-g", par: "romain" }, a.racine);
  assert.deepEqual([serie().cible, serie().fiches.sort()], ["culture-g", ["tiktok-1", "tiktok-2"]]);
  ecrireIndex(a.racine);
  a.sain();
});

test("réponses de Romain : numéros du contrôle, « ok » pour le reste, cas limites, cibles inconnues refusées", () => {
  assert.deepEqual(lireReponse("culture-g/langues?", connues), { cible: "culture-g", aussi: ["langues"], exclues: [], incertain: true });
  assert.deepEqual(lireReponse("pas-enregistreurs", connues), { cible: null, aussi: [], exclues: ["enregistreurs"], incertain: false });
  assert.throws(() => lireReponse("memoires", connues), /cible inconnue : memoires/);
  const controle = { semaine: "2026-S52", fiches: [{ n: 1, id: "1", motif: "hasard", cible: "memoire" }, { n: 2, id: "2", motif: "a-verifier", cible: "langues" }] };
  assert.deepEqual(lireReponses(["ok", "2=aucune"], { controle, connues }).map((r) => [r.id, r.jugement.cible, r.origine]), [["2", "aucune", "controle:2026-S52:a-verifier"], ["1", "memoire", "controle:2026-S52:hasard"]]);
  assert.equal(lireReponses(["7560731954727980310=culture-g"], { controle, connues })[0].origine, "commande");
  assert.throws(() => lireReponses(["9=aucune"], { controle, connues }), /pas de fiche n° 9/);
  assert.throws(() => lireReponses(["ok"], { controle: null, connues }), /aucun contrôle/);
});

test("Romain prime : sa cible range la fiche, n'est plus relue ni remplacée au registre ; annuler remet l'avant", async () => {
  const a = atelier(["1"]);
  const j = (cible) => [{ id: "1", jugement: lireReponse(cible, connues), origine: "commande" }];
  assert.deepEqual(juger(j("culture-g"), { ...a.options, raison: "capitales" }), [{ id: "1", de: "memoire", vers: "culture-g" }]);
  assert.deepEqual([a.fiche("1").donnees.cible, a.fiche("1").donnees.cible_par, a.fiche("1").donnees.raison_cible], ["culture-g", "romain", "capitales"]);
  assert.equal((await relireFiches({ ...a.options, ids: ["1"], ecrire: true, appel: () => assert.fail("déjà tranchée") })).relues, 0);
  const cas = lireCas("kairn", a.fichiers.cas);
  assert.deepEqual(poserCas(cas, { ...cas[0], cible: "langues", par: "relecteur" }), cas);
  assert.deepEqual(annuler("tiktok-1", a.options), { id: "1", de: "culture-g", vers: "memoire" });
  assert.deepEqual([a.fiche("1").donnees.cible, lireCas("kairn", a.fichiers.cas)[0].cible, lireJournal("kairn", a.fichiers.journal).at(-1).issue], ["memoire", "memoire", "annulee"]);
  assert.throws(() => annuler("2", a.options), /aucun changement/);
  // « Pas là », sans dire où : la fiche garde sa cible et attend.
  juger(j("pas-memoire"), a.options);
  assert.match(a.fiche("1").donnees.a_verifier, /Romain : pas memoire/);
  a.sain();
});

test("Romain revient sur un cas du banc sans fiche : journal et registre changent, et le registre refait le retrouve", () => {
  const a = atelier(["1"]);
  const banc = [{ ...casTest("9", "aucune"), lien: "https://www.tiktok.com/@c/video/9" }];
  ecrireCas(banc, "kairn", a.fichiers.cas);
  assert.deepEqual(juger([{ id: "9", jugement: lireReponse("culture-g", connues), origine: "commande" }], { ...a.options, raison: "vulgarisation" }), [{ id: "9", de: "aucune", vers: "culture-g" }]);
  const [cas] = lireCas("kairn", a.fichiers.cas);
  assert.deepEqual([cas.cible, cas.raison, cas.contenu.texte], ["culture-g", "vulgarisation", "légende 9"]);
  const refait = reconstruire("kairn", { fiches: listerFiches(a.racine), ...a.options.dossiers, journal: lireJournal("kairn", a.fichiers.journal), banc });
  assert.deepEqual(refait.map((c) => [c.id, c.cible, c.lien]), [["9", "culture-g", banc[0].lien]]);
  assert.throws(() => juger([{ id: "8", jugement: lireReponse("aucune", connues), origine: "commande" }], a.options), /aucune fiche ni cas jugé 8/);
});

test("contrôle : à vérifier puis cibles rares d'abord, cinq au moins au hasard parmi les jamais jugées, sans relecteur", () => {
  const ids = Array.from({ length: 40 }, (_, i) => String(100 + i));
  const fiches = ids.map((id, i) => ({ type: "contenu", id: `tiktok-${id}`, cible: i < 4 ? "enregistreurs" : i < 8 ? "lecteurs" : "langues" }));
  const o = { fiches, journal: [], semaine: "2026-S52", total: 10, hasardMin: 5, ciblesRares: ["enregistreurs", "lecteurs"] };
  const c = choisirControle(o);
  assert.deepEqual([c.fiches.length, c.enAttente, c.fiches.map((f) => f.n).join()], [10, 0, "1,2,3,4,5,6,7,8,9,10"]);
  const hasard = c.fiches.filter((f) => f.motif === "hasard");
  assert.ok(hasard.length >= 5);
  // Une cible à chaque tour, et jamais deux fois la même fiche.
  assert.deepEqual(c.fiches.slice(0, 2).map((f) => [f.motif, f.cible]), [["cible-rare", "enregistreurs"], ["cible-rare", "lecteurs"]]);
  assert.equal(new Set(c.fiches.map((f) => f.id)).size, 10);
  assert.deepEqual(choisirControle(o), c);
  // Le tirage au hasard ne dépend pas des cibles rares : il porte sur toute la base.
  const sansRares = choisirControle({ ...o, ciblesRares: [] });
  assert.equal(sansRares.fiches.every((f) => f.motif === "hasard"), true);
  assert.deepEqual(sansRares.fiches.slice(0, 5).map((f) => f.id), hasard.slice(0, 5).map((f) => f.id));
  // Ce que Romain a déjà jugé, au journal ou au registre, ne revient pas.
  const journal = ids.slice(0, 4).map((id) => ({ id, par: "romain", jugement: {} }));
  const reste = choisirControle({ ...o, journal, juges: new Set(ids.slice(4, 30)) });
  assert.deepEqual([reste.fiches.length, reste.fiches.every((f) => Number(f.id) >= 130)], [10, true]);
  // Une fiche à vérifier passe devant les cibles rares, sans entamer le tirage au hasard.
  const avecAttente = choisirControle({ ...o, fiches: fiches.map((d, i) => (i >= 8 && i < 30 ? { ...d, a_verifier: "désaccord" } : d)) });
  assert.deepEqual([avecAttente.enAttente, avecAttente.fiches.map((f) => f.motif).join()], [22, [...Array(5).fill("a-verifier"), ...Array(5).fill("hasard")].join()]);
});

test("taux : réponses de Romain au tirage au hasard seulement, cas limites à part, rien sous le minimum", () => {
  const l = (id, de, jugement, motif = "hasard") => ({ id, par: "romain", le: "2026-12-21T08:00:00Z", origine: `controle:2026-S52:${motif}`, de, jugement: { cible: null, aussi: [], exclues: [], incertain: false, ...jugement } });
  const r = reponsesControle([l("1", "memoire", { cible: "memoire" }), l("2", "memoire", { cible: "aucune" }), l("3", "langues", { cible: "aucune", incertain: true }), l("4", "langues", { cible: "etudiants", aussi: ["langues"] }), l("5", "langues", { cible: "aucune" }, "a-verifier")]);
  assert.deepEqual(taux(r), { total: { n: 4, justes: 2, nettes: 1 }, parCible: [{ cible: "langues", n: 2, justes: 1, nettes: 0 }, { cible: "memoire", n: 2, justes: 1, nettes: 1 }] });
  assert.equal(texteTaux({ n: 4, justes: 2 }, 20), "pas assez de cas (4)");
  assert.equal(texteTaux({ n: 20, justes: 19 }, 20), "95 % (19 sur 20)");
});

const casTest = (id, cible, par = "romain") => ({ id, lien: null, createur: "c", cible, aussi: [], exclues: [], raison: null, par, le: "2026-12-16", origine: "x", incertain: false, contenu: { format: null, texte: `légende ${id}`, hashtags: [], paroles: "", ecrits: "" } });

test("avis du banc : cibles en toutes lettres comprises, hésitation gardée ; un cas sans bonne cible dit où il ne va pas", () => {
  assert.deepEqual(lireAvis({ cibles: ["lecteurs", "j'ajoute memoire car c plus general"], incertain: true }, connues), { cible: "lecteurs", aussi: ["memoire"], incertain: true });
  assert.deepEqual([convient({ cible: null, aussi: [], exclues: ["memoire"] }, "memoire"), convient({ cible: null, aussi: [], exclues: ["memoire"] }, "aucune")], [false, true]);
  assert.equal(contenuDeCas(casTest("1", "memoire")).annonceur, "@c");
});

test("apprentissage : erreurs encore sans règle, règle à partir de trois cas, corriger avant d'ajouter, longueur tenue", () => {
  const registre = ["1", "2", "3", "4"].map((id) => casTest(id, "aucune"));
  const journal = [...registre.map((c) => ({ id: c.id, de: "memoire", jugement: {} })), { id: "4", de: "aucune", jugement: {} }];
  const erreurs = erreursAExpliquer(journal, [], registre);
  assert.deepEqual(erreurs.map((e) => e.cas.id), ["1", "2", "3"]);
  assert.deepEqual(erreursAExpliquer(journal, [{ statut: "proposee", cas: ["1", "2", "3"] }], registre), []);
  const consignes = { longueur_max: 60, cibles: { memoire: "ancien texte de memoire", langues: "ancien texte de langues", "culture-g": "ancien" } };
  assert.match(demandeRegles({ consignes, erreurs, regles: [] }), /cas 1 : rangé en memoire, aurait dû être aucune/);
  const cause = (cible, action, texte, cas = ["1", "2", "3"]) => ({ cause: `cause ${cible}`, cas, regle: { cible, action, texte } });
  const r = retenirRegles([cause("langues", "ajouter", "nouveau texte de langues"), cause("memoire", "corriger", "nouveau texte de memoire"), cause("culture-g", "corriger", "x".repeat(61)), cause("culture-g", "corriger", "deux cas seulement", ["1", "2", "2", "99"])], { erreurs, consignes, casMin: 3, max: 2 });
  assert.deepEqual(r.retenues.map((x) => [x.cible, x.action]), [["memoire", "corriger"], ["langues", "ajouter"]]);
  assert.deepEqual(r.causes.at(-1).cas, ["1", "2"]);
});

test("règle éprouvée : cassée ou réparée seulement si les deux tris s'accordent ; un cas de Romain cassé la rejette", async () => {
  const registre = [casTest("1", "aucune"), casTest("2", "memoire"), casTest("3", "langues", "relecteur")];
  const tris = (o) => new Map(Object.entries(o));
  const avant = tris({ 1: ["memoire", "memoire"], 2: ["memoire", "memoire"], 3: ["langues", "langues"] });
  assert.equal(comparer(registre, avant, tris({ 1: ["aucune", "aucune"], 2: ["memoire", "aucune"], 3: ["langues", "langues"] })).passe, true);
  assert.match(comparer(registre, avant, tris({ 1: ["aucune", "aucune"], 2: ["aucune", "aucune"], 3: ["langues", "langues"] })).motif, /casse 1 cas jugé par Romain/);
  assert.match(comparer(registre, avant, avant).motif, /ne répare pas plus/);
  // De bout en bout, avec un tri simulé qui suit la consigne qu'on lui donne.
  const consignes = { longueur_max: 500, cibles: { memoire: "ancien" } };
  const appel = async ({ systeme, consigne }) => ({ resultat: { resultats: [{ n: 1, raison: "raison", langue: "fr", cible: /légende 1/.test(consigne) ? (/NOUVEAU/.test(systeme) ? "aucune" : "memoire") : /légende 2/.test(consigne) ? "memoire" : "langues" }] } });
  const [r] = await eprouver([{ cible: "memoire", avant: "ancien", apres: "NOUVEAU", cas: ["1"] }], { registre, consignes, appel });
  assert.deepEqual([r.test.passe, r.test.repares, r.test.avant, r.test.apres], [true, ["1"], 2, 3]);
});

test("réponse à une règle : « oui » change la consigne et sa version, « non » la remet ; commentaires et autres cibles gardés", () => {
  const d = mkdtempSync(join(tmpdir(), "regles-"));
  const consignes = join(d, "consignes-tri.yaml");
  const fichier = join(d, "regles.json");
  cpSync(cheminsCompte("kairn").consignesTri, consignes);
  const initial = lireConsignes("kairn", consignes);
  const apres = `${initial.cibles.langues} Une chanson n'en est pas.`;
  ecrireRegles([{ id: "S-1", cible: "langues", avant: initial.cibles.langues, apres, statut: "proposee", cas: [], test: {} }, { id: "S-2", cible: "langues", statut: "rejetee", test: { motif: "casse" } }], "kairn", fichier);
  const o = { fichier, consignes };
  assert.equal(repondre("S-1", true, o).statut, "appliquee");
  const neuf = lireConsignes("kairn", consignes);
  assert.deepEqual([neuf.version, neuf.cibles.langues, neuf.cibles.memoire], [initial.version + 1, apres, initial.cibles.memoire]);
  assert.match(readFileSync(consignes, "utf8"), /^# Définition de chaque cible/);
  assert.equal(repondre("S-1", false, o).statut, "refusee");
  assert.equal(lireConsignes("kairn", consignes).cibles.langues, initial.cibles.langues);
  assert.throws(() => repondre("S-2", true, o), /rejetée au test/);
  assert.throws(() => ecrireConsigne("kairn", "langues", "x".repeat(initial.longueur_max + 1), consignes), /corriger ou retirer/);
  assert.equal(lireConsignes("kairn", consignes).cibles.langues, initial.cibles.langues);
});

test("autonomie : proposée après quatre semaines sans refus et sous 5 % d'erreurs nettes ; retour automatique au-dessus", () => {
  const maintenant = Date.parse("2027-01-25T08:00:00Z");
  const reglages = { taux_cas_min: 20, autonomie: { semaines: 4, erreurs_max: 0.05 } };
  const journal = (fausses) => Array.from({ length: 24 }, (_, i) => ({ id: String(i), par: "romain", le: new Date(maintenant - (1 + (i % 4) * 7) * 86_400_000).toISOString(), origine: `controle:S${i % 4}:hasard`, de: "memoire", jugement: { cible: i < fausses ? "aucune" : "memoire", aussi: [], exclues: [], incertain: false } }));
  const etat = { etape: 1, depuis: null };
  const b = (o) => bilanAutonomie({ etat, journal: journal(1), regles: [{ statut: "appliquee", par: "romain" }], reglages, maintenant, ...o });
  assert.deepEqual([b().proposer, b().manque], [true, []]);
  assert.equal(b({ journal: journal(2) }).proposer, false);
  assert.match(b({ regles: [{ statut: "appliquee", par: "romain" }, { statut: "refusee", par: "romain" }] }).manque.join(), /1 règle\(s\) refusée/);
  assert.match(b({ journal: journal(0).slice(0, 10) }).manque.join(), /10 réponses sur 20/);
  const fichier = join(mkdtempSync(join(tmpdir(), "etat-")), "etat.json");
  const deux = b({ etat: { etape: 2, depuis: "2026-12-30T00:00:00Z" }, journal: journal(3) });
  assert.equal(deux.revenir, true);
  assert.equal(ajusterEtape("kairn", deux, maintenant, fichier).etape, 1);
  assert.match(lireEtat("kairn", fichier).motif, /retour automatique : 3 erreur/);
});

test("comptes proposés : un avis par compte, comparé aux réponses de Romain", async () => {
  const fichier = join(mkdtempSync(join(tmpdir(), "avis-")), "avis.jsonl");
  const base = (nom) => (nom === "sans" ? null : { langue: "fr", contenus: [{ debut: "2026-12-10", texte: "vocabulaire", metriques: { vues: 10 } }] });
  const o = { fichier, base, log: () => {}, appel: async ({ consigne }) => ({ resultat: { avis: /@a,/.test(consigne) ? "oui" : "non", raison: "Parle de vocabulaire." } }) };
  assert.deepEqual((await donnerAvis(["a", "b", "sans"], o)).map((x) => [x.compte, x.avis]), [["a", "oui"], ["b", "non"]]);
  assert.deepEqual(await donnerAvis(["a"], o), []);
  assert.deepEqual(accordAvis([{ compte: "a", avis: "oui" }, { compte: "b", avis: "non" }, { compte: "c", avis: "oui" }], { tiktok: { comptes: ["a", "b"], comptes_refuses: [] } }), { n: 2, accords: 1, ecarts: [{ compte: "b", avis: "non", romain: "oui" }] });
});

test("bilan hebdomadaire : corrections avec leur annulation, contrôle numéroté, règles, étape", () => {
  const md = rendreRelecture({
    semaine: "2026-S52", controle: [{ n: 1, id: "1", motif: "a-verifier", cible: "memoire" }, { n: 2, id: "2", motif: "hasard", cible: "langues" }], enAttente: 3,
    fiches: [donnees("1", { a_verifier: "le relecteur dit aucune" }), donnees("2", { raison_cible: "Du vocabulaire." })], relectures: [{ id: "3", issue: "corrigee", de: "memoire", vers: "aucune", raison: "Un remède." }, { issue: "accord" }],
    reponses: [], regles: [{ id: "2026-S52-1", semaine: "2026-S52", cible: "memoire", action: "corriger", statut: "proposee", cause: "Les remèdes passent.", cas: ["1", "2", "3"], avant: "a", apres: "b", test: { cas: 100, repares: ["1"], casses: [] } }],
    autonomie: { proposer: false, manque: ["0 réponses sur 20"], nettes: { n: 0, erreurs: 0 } }, etat: { etape: 1, motif: null }, avis: [{ compte: "x", avis: "non", raison: "Hors sujet." }], accord: { n: 0, accords: 0 }, reglages: { taux_cas_min: 20, actif: true, controle: { actif: true }, regles: { actif: true } },
  });
  assert.match(md, /- 3 3 : memoire → aucune\. Un remède\./);
  assert.match(md, /\| 1 \| \[@prof\]\([^)]+\/1\) \| memoire \| le relecteur dit aucune \| désaccord \|/);
  assert.match(md, /\| 2 \|.*\| Du vocabulaire\. \| tirée au hasard \|/);
  assert.match(md, /npm run savoir:regle -- 2026-S52-1 oui/);
  assert.match(md, /pas assez de cas \(0\)/);
  assert.match(md, /@x : \*\*non\*\*/);
  assert.match(md, /3 fiches attendent en tout/);
});

test("bilan hebdomadaire : le contrôle seul, sans relecteur, ni règles, ni étape, ni avis", () => {
  const reglages = { taux_cas_min: 20, actif: false, controle: { actif: true }, regles: { actif: false } };
  const md = rendreRelecture({ reglages, semaine: "2026-S52", controle: [{ n: 1, id: "1", motif: "cible-rare", cible: "memoire" }, { n: 2, id: "2", motif: "hasard", cible: "langues" }], enAttente: 0, fiches: [donnees("1"), donnees("2")], relectures: [], reponses: [], regles: [], autonomie: {}, etat: {}, avis: [{ compte: "x", avis: "non", raison: "r" }], accord: { n: 2, accords: 1 } });
  assert.match(md, /\| 1 \|.*\| cible rare \|/);
  assert.match(md, /npm run savoir:juger -- ok 2=aucune/);
  assert.match(md, /### Fiches bien rangées/);
  assert.doesNotMatch(md, /relecteur|relues|### Règles|### Autonomie|Comptes proposés/);
  assert.deepEqual([relectureDue(reglages), relectureDue({ ...reglages, controle: { actif: false } }), relectureDue(undefined)], [true, false, false]);
});
