import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { accroche, ajouterReleveFiche, completerMatiere, consigneClassement, demandeClassement, derouleCarrousel, deroulePlans, ecrireFichesEnAttente, fichesExistantes, incompletes, lireFile, lireGagnants, mettreEnFile, schemaClassement } from "./depuis-veille.mjs";
import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { lireSousTitres, lireVtt } from "../lib/sous-titres.mjs";
import { verifier } from "./check.mjs";
import { annoter, ecrireContenu, marquerDouteuse } from "./ecrire.mjs";
import { lireFiche } from "./fiche.mjs";
import { ecrireIndex, listerFiches } from "./index.mjs";
import { rafraichirNiveaux } from "./niveaux.mjs";
import { FICHES_PAR_RECETTE_COMMUNE, effetPlafond } from "./recette.mjs";
import { prevoirSeries, regrouper } from "./regrouper.mjs";
import { aConfirmer, ciblesApresTri, refaireFiches } from "./refaire.mjs";

const VTT = "WEBVTT\n\n\n00:00:00.200 --> 00:00:01.800\ntu révises sûrement très mal\n\n00:00:02.500 --> 00:00:04.000\nvoilà ce que tu fais\n\n00:01:05.000 --> 00:01:06.000\n<c>à la fin</c>\n";
const contenu = (o = {}) => ({ id: "42", annonceur: "@prof", texte: "Réviser #revision", debut: "2026-12-01", jours: 13, format: "video", lien: "https://www.tiktok.com/@prof/video/42", hashtags: ["revision"], images: [], imageUrl: null, sousTitres: "https://x/vtt", metriques: { vues: 90000, likes: 10, partages: 5, enregistrements: 4000, abonnes: 100, duree: 66 }, ...o });
const gagnant = (o = {}) => ({ id: "42", createur: "prof", langue: "fr", cible: "etudiants", decouvert_par: "mot-cle", le: "2026-12-14T07:00:00.000Z", jugement: { statut: "gagnant_portee", aussiUtilite: true, ratio: 9, base: 10000, nBase: 19, enreg: 0.044, partages: 0.0001 }, contenu: contenu(), commentaires: [{ texte: "merci ça m'aide vraiment pour le bac", likes: 12 }], ...o });
const grille = { axes: { hook: { question: ["Question directe problème ou bénéfice"] }, structure: { liste: ["Classement ou comparatif"] }, format: { "face-camera": ["Face caméra gros plan"] } }, traits: { public: { large: ["large"], cible: ["cible"] } } };
const axe = (nom) => [{ nom, definition: "d" }, { nom: "autre", definition: "d" }];
const grilleFine = { axes: { hook: axe("Question directe problème ou bénéfice"), structure: axe("Classement ou comparatif"), format: axe("Face caméra gros plan") }, traits: { public: { valeurs: ["large", "cible"], desc: "" }, promesse: { valeurs: ["aucune"], desc: "" }, ouverture: { valeurs: ["affirmation"], desc: "" }, chiffre_hook: { desc: "" }, adresse_tu: { desc: "" } } };
const classement = { hook: "Question directe problème ou bénéfice", structure: "Classement ou comparatif", format: "autre", public: "large", promesse: "aucune", ouverture: "affirmation", chiffre_hook: false, adresse_tu: true, texte_couverture: null };
const etapes = { etapes: [{ debut_s: 0, description: "Elle dit que l'on révise mal." }, { debut_s: 2.5, description: "Elle montre ce que l'on fait." }] };
/** Appel du contrôle de la matière (lib/matiere-douteuse.mjs) : il demande un verdict, le tri demande une cible. */
const estMatiere = (schema) => Boolean(schema.properties.resultats?.items.properties.verdict);
/** Second tri d'un gagnant, sur son contenu entier. */
const estTri = (schema) => Boolean(schema.properties.resultats?.items.properties.cible);
const trie = (cible = "etudiants", langue = "fr") => ({ resultat: { resultats: [{ n: 1, raison: "Parle de réviser.", cible, langue }] } });
const fiable = { resultat: { resultats: [{ n: 1, verdict: "fiable", motif: "on comprend tout" }] } };
const dossier = () => mkdtempSync(join(tmpdir(), "savoir-veille-"));
const reponse = (texte) => async () => ({ ok: true, text: async () => texte, arrayBuffer: async () => new ArrayBuffer(0) });

test("WebVTT : segments en secondes, balises retirées ; accroche des 3 premières secondes", async () => {
  const s = lireVtt(VTT);
  assert.deepEqual(s.map((x) => x.start), [0.2, 2.5, 65]);
  assert.equal(s[2].text, "à la fin");
  assert.equal(accroche(s), "tu révises sûrement très mal voilà ce que tu fais");
  assert.equal(await lireSousTitres(contenu({ sousTitres: null })), null);
  assert.equal(await lireSousTitres(contenu(), async () => ({ ok: false })), null);
});

test("un gagnant en file devient une fiche avec déroulé, index régénérés, file vidée", async () => {
  const d = dossier();
  const fichier = join(d, "file.json");
  const racine = join(d, "savoir");
  assert.equal(await mettreEnFile([gagnant()], { fichier, dossierImages: join(d, "img"), lire: reponse(VTT) }), 1);
  assert.equal(await mettreEnFile([gagnant()], { fichier, dossierImages: join(d, "img"), lire: reponse(VTT) }), 0);
  const appel = async ({ schema }) => (estMatiere(schema) ? fiable : estTri(schema) ? trie() : { resultat: schema.properties.etapes ? etapes : classement });
  const base = { fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "gagnants.jsonl"), racine, grille, grilleFine, familles: {}, log: () => {} };
  const r = await ecrireFichesEnAttente({ ...base, appel });
  assert.equal(r.ecrites.length, 1, JSON.stringify(r.echecs));
  assert.deepEqual(lireFile(fichier), {});
  const f = lireFiche(readFileSync(r.ecrites[0], "utf8"));
  assert.deepEqual([f.donnees.cible, f.donnees.decouvert_par, f.donnees.patterns.hook, f.donnees.patterns.format, f.donnees.gagnant.type], ["etudiants", "mot-cle", "question", null, "portee"]);
  assert.match(f.sections["Déroulé"], /^- 0 s : Elle dit/);
  assert.match(f.sections["Paroles de spectateurs"], /merci ça m'aide/);
  assert.match(readFileSync(join(racine, "domaines", "apprentissage", "etudiants", "index.md"), "utf8"), /tiktok-42/);

  // Revu plus tard : un relevé de plus, le corps intact.
  const chemin = fichesExistantes(racine).get("42");
  ajouterReleveFiche(chemin, contenu({ metriques: { ...contenu().metriques, vues: 120000 } }), "2026-12-18T07:00:00.000Z", racine);
  const g = lireFiche(readFileSync(chemin, "utf8"));
  assert.deepEqual(g.donnees.releves.map((x) => x.vues), [90000, 120000]);
  assert.equal(g.corps, f.corps);
});

test("un échec garde le gagnant en file ; sans sous-titres, le déroulé dit « Non collecté »", async () => {
  const d = dossier();
  const fichier = join(d, "file.json");
  const base = { fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  await mettreEnFile([gagnant({ contenu: contenu({ sousTitres: null }) })], { fichier, dossierImages: join(d, "img"), lire: reponse("") });
  const r = await ecrireFichesEnAttente({ ...base, appel: async () => { throw new Error("limite atteinte"); } });
  assert.deepEqual([r.ecrites.length, r.echecs.length, r.enAttente, lireFile(fichier)["42"].essais], [0, 1, 1, 1]);
  const r2 = await ecrireFichesEnAttente({ ...base, appel: async ({ schema }) => (estTri(schema) ? trie() : { resultat: classement }) });
  assert.match(lireFiche(readFileSync(r2.ecrites[0], "utf8")).sections["Déroulé"], /^Non collecté/);
});

test("carrousel : le déroulé décrit chaque slide lue", async () => {
  const d = dossier();
  const fichier = join(d, "file.json");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const c = contenu({ format: "carrousel", slides: 2, sousTitres: null, images: ["https://x/1", "https://x/2"], lien: "https://www.tiktok.com/@prof/photo/42" });
  await mettreEnFile([gagnant({ contenu: c })], { fichier, dossierImages: join(d, "img"), lire: async () => ({ ok: true, arrayBuffer: async () => jpeg }) });
  let vu;
  const appel = async (a) => { if (estTri(a.schema)) return trie(); vu = a; return { resultat: { ...classement, slides: [{ n: 1, description: "Titre sur fond blanc." }, { n: 2, description: "Première méthode." }] } }; };
  const r = await ecrireFichesEnAttente({ fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {}, appel });
  assert.deepEqual(vu.outils, ["Read"]);
  assert.match(vu.consigne, /01\.jpg, 02\.jpg/);
  const f = lireFiche(readFileSync(r.ecrites[0], "utf8"));
  assert.equal(f.donnees.slides, 2);
  assert.equal(f.sections["Déroulé"], "- slide 1 : Titre sur fond blanc.\n- slide 2 : Première méthode.");
});

test("vidéo sans parole : le déroulé décrit ses plans, à leur seconde", async () => {
  const d = dossier();
  const fichier = join(d, "file.json");
  const plans = [{ t: 0, base64: "/9j/4AAA" }, { t: 4.26, base64: "/9j/4AAA" }];
  await mettreEnFile([gagnant({ contenu: contenu({ sousTitres: null }), plans })], { fichier, dossierImages: join(d, "img"), lire: reponse("") });
  let vu;
  const appel = async (a) => { if (estTri(a.schema)) return trie(); vu = a; return { resultat: { ...classement, slides: [{ n: 1, description: "Un cahier ouvert." }, { n: 2, description: "Le texte change." }, { n: 9, description: "Hors liste." }] } }; };
  const r = await ecrireFichesEnAttente({ fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {}, appel });
  assert.match(vu.consigne, /plan-01\.jpg, plan-02\.jpg/);
  assert.equal(lireFiche(readFileSync(r.ecrites[0], "utf8")).sections["Déroulé"], "- 0 s : Un cahier ouvert.\n- 4,3 s : Le texte change.");
});

test("file à trois temps : sans matière payante, le gagnant attend ; complété, il a sa fiche et entre dans l'archive", async () => {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const base = { ...o, dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "g.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  const { commentaires: _payants, ...sans } = gagnant();
  await mettreEnFile([sans, { ...sans, id: "43", le: "2026-12-13T07:00:00.000Z", contenu: contenu({ id: "43" }) }], { ...o, lire: reponse(VTT) });
  assert.deepEqual(incompletes(o.fichier).map((m) => m.id), ["43", "42"]); // les plus anciens d'abord
  const appel = async ({ schema }) => (estMatiere(schema) ? fiable : estTri(schema) ? trie() : { resultat: schema.properties.etapes ? etapes : classement });
  assert.deepEqual([(await ecrireFichesEnAttente({ ...base, appel })).ecrites.length, Object.keys(lireFile(o.fichier)).length], [0, 2]);
  completerMatiere("42", { commentaires: [{ texte: "merci ça m'aide vraiment pour le bac", likes: 12 }] }, o);
  assert.equal((await ecrireFichesEnAttente({ ...base, appel, echeance: 0 })).ecrites.length, 0); // durée du passage atteinte
  const r = await ecrireFichesEnAttente({ ...base, appel });
  assert.deepEqual([r.ecrites.length, r.enAttente, lireGagnants(base.archive).map((g) => [g.id, g.commentaires.length])], [1, 1, [["42", 1]]]);
});

test("incertaine : le second tri, sur le contenu complet, donne sa cible à la fiche ou l'écarte", async () => {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const base = { ...o, dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "g.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  const appelTri = (cible, langue) => { const vus = []; return { vus, appel: async (a) => { if (estMatiere(a.schema)) return fiable; if (a.schema.properties.resultats) { vus.push(a.consigne); return { resultat: { resultats: [{ n: 1, raison: "Parle de lire.", cible, langue }] } }; } return { resultat: a.schema.properties.etapes ? etapes : classement }; } }; };
  await mettreEnFile([gagnant({ cible: "incertaine" })], { ...o, lire: reponse(VTT) });
  const oui = appelTri("lecteurs", "en");
  const r = await ecrireFichesEnAttente({ ...base, appel: oui.appel });
  const f = lireFiche(readFileSync(r.ecrites[0], "utf8"));
  assert.deepEqual([f.donnees.cible, f.donnees.langue, r.resolus.length, oui.vus.length], ["lecteurs", "en", 1, 1]);
  assert.deepEqual([f.donnees.raison_cible, f.donnees.cible_par], ["Parle de lire.", "tri"]);
  assert.match(oui.vus[0], /à la fin/); // la parole entière, pas seulement l'accroche
  for (const [i, [cible, langue]] of [["aucune", "fr"], ["incertaine", "fr"], ["langues", "autre"]].entries()) {
    const id = `5${i}`;
    await mettreEnFile([gagnant({ id, cible: "incertaine", contenu: contenu({ id }) })], { ...o, lire: reponse(VTT) });
    const x = await ecrireFichesEnAttente({ ...base, appel: appelTri(cible, langue).appel });
    assert.deepEqual([x.ecrites.length, x.ecartes.length, Object.keys(lireFile(o.fichier)).length], [0, 1, 0]);
  }
});

test("second tri de tous les gagnants : il change la cible du premier ; « aucune » écarte une fois confirmée, « incertaine » laisse la cible", async () => {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const base = { ...o, dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "g.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  /** `avis` : ce que rendent le tri, puis le second avis demandé sur « aucune ». */
  const passer = async (id, ...avis) => {
    await mettreEnFile([gagnant({ id, contenu: contenu({ id }) })], { ...o, lire: reponse(VTT) });
    const r = await ecrireFichesEnAttente({ ...base, appel: async ({ schema }) => (estMatiere(schema) ? fiable : estTri(schema) ? trie(avis.shift()) : { resultat: schema.properties.etapes ? etapes : classement }) });
    return [r.ecrites[0] ? lireFiche(readFileSync(r.ecrites[0], "utf8")).donnees.cible : null, r.ecartes.map((x) => x.cible), r.resolus.length];
  };
  assert.deepEqual(await passer("60", "memoire"), ["memoire", [], 0]);
  assert.deepEqual(await passer("61", "aucune", "aucune"), [null, ["aucune"], 0]);
  assert.deepEqual(await passer("62", "aucune", "culture-g"), ["culture-g", [], 0]);
  assert.deepEqual(await passer("63", "incertaine"), ["etudiants", [], 0]);
});

test("accroche : première phrase quand Whisper rend un segment de plusieurs phrases ; sinon tout le début", () => {
  const long = (text) => accroche([{ start: 0, end: 30, text }]);
  assert.equal(long("Aujourd'hui, 4 techniques pour reprendre ton année. Si depuis la rentrée tu te dis « demain »,  le problème est ailleurs. Donc, commence."), "Aujourd'hui, 4 techniques pour reprendre ton année.");
  assert.equal(long("Stop ! Tu révises très mal. Voilà pourquoi."), "Stop ! Tu révises très mal.");
  assert.equal(long("Gagne 2.5 points au bac sans rien relire. Comment ?"), "Gagne 2.5 points au bac sans rien relire.");
  assert.ok(long("mot ".repeat(200)).length <= 200);
  assert.equal(accroche([{ start: 0, end: 2, text: "Tu lis." }, { start: 2, end: 4, text: "Tu oublies." }, { start: 4, end: 6, text: "Voilà." }]), "Tu lis. Tu oublies.");
  assert.equal(accroche([]), null);
});

test("classement : sous-titres incrustés et légende ne comptent ni pour la couverture ni pour le chiffre du hook", () => {
  const s = consigneClassement(grilleFine, false);
  assert.match(s, /chiffre_hook : .*couverture ou l'accroche parlée seulement/);
  assert.match(s, /Ignore les sous-titres incrustés/);
  assert.match(demandeClassement({ contenu: contenu(), langue: "fr", transcription: lireVtt(VTT) }, []), /Accroche parlée : tu révises sûrement très mal voilà/);
});

test("carrousel : rôle de chaque slide, gabarit répété non recopié, mécanique rendue par slide ou par plan", () => {
  const marque = { nom: "kairn", sujet: "les révisions" };
  assert.doesNotMatch(consigneClassement(grilleFine, false), /MÉCANIQUE/);
  const s = consigneClassement(grilleFine, true, marque);
  assert.match(s, /d'abord son rôle \(couverture, item/);
  assert.match(s, /cite deux exemples en tout/);
  assert.match(s, /garde l'ordre des fichiers et note la pagination lue/);
  assert.match(s, /pour les révisions .*concurrent de kairn/);
  assert.ok(schemaClassement(grilleFine, true).required.includes("mecanique"));
  assert.ok(!schemaClassement(grilleFine, false).properties.mecanique);

  const slides = [{ n: 1, description: "Couverture : titre." }, { n: 2, description: "Item : un mot." }];
  const mecanique = { gabarit_hook: "Les mots [thème] à ne plus confondre", appel_action: { slide: 2, type: "enregistrer", citation: "Enregistre ce post" }, placement: { slide: null, produit: "Appli X", role: "fait des quiz", amene_par: "la légende", concurrent: true } };
  assert.equal(derouleCarrousel(slides), "- slide 1 : Couverture : titre.\n- slide 2 : Item : un mot.");
  const md = derouleCarrousel(slides, mecanique, marque);
  assert.match(md, /### Mécanique\n\n- gabarit du hook : Les mots \[thème\]/);
  assert.match(md, /- appel à l'action, slide 2 \(enregistrer\) : « Enregistre ce post »/);
  assert.match(md, /- placement de produit, légende : Appli X, fait des quiz ; amené par : la légende ; concurrent de kairn\./);
  assert.match(deroulePlans(slides, [{ t: 0 }, { t: 7.5 }], mecanique, marque), /- 7,5 s : Item[^]*appel à l'action, 7,5 s/);
});

/** Environnement d'écriture jetable, avec un canal simulé qui compte ses appels. */
function atelier() {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const appels = { classement: 0, deroule: 0 };
  const etat = { classement, etapes, tri: { cible: "etudiants", langue: "fr" }, matiere: "fiable" };
  const appel = async ({ schema }) => { if (estMatiere(schema)) return { resultat: { resultats: [{ n: 1, verdict: etat.matiere, motif: "suite de syllabes" }] } }; if (schema.properties.resultats) return { resultat: { resultats: [{ n: 1, ...etat.tri }] } }; const deroule = Boolean(schema.properties.etapes); appels[deroule ? "deroule" : "classement"]++; return { resultat: deroule ? etat.etapes : etat.classement }; };
  const racine = join(d, "savoir");
  const base = { ...o, dossierCache: join(d, "cache"), dossierMatieres: join(d, "matieres"), archive: join(d, "g.jsonl"), racine, grille, grilleFine, familles: {}, log: () => {}, appel };
  const gagner = async (id, x = {}) => { etat.tri = { cible: x.cible ?? "etudiants", langue: x.langue ?? "fr" }; await mettreEnFile([gagnant({ id, contenu: contenu({ id, lien: `https://www.tiktok.com/@prof/video/${id}` }), ...x })], { ...o, lire: reponse(VTT) }); return ecrireFichesEnAttente(base); };
  return { d, base, appels, etat, racine, gagner };
}

test("recette commune : au-delà du plafond, tous créateurs confondus, un gagnant n'ajoute qu'une ligne", async () => {
  const a = atelier();
  const N = FICHES_PAR_RECETTE_COMMUNE;
  for (let i = 1; i <= N; i++) assert.equal((await a.gagner(String(i), { createur: `c${i}` })).ecrites.length, 1);
  const r = await a.gagner("100", { createur: "nouveau" });
  assert.deepEqual([r.ecrites.length, r.enSerie.length, a.appels.deroule], [0, 1, N], JSON.stringify(r.echecs));
  const f = lireFiche(readFileSync(r.enSerie[0], "utf8"));
  assert.deepEqual([f.donnees.type, f.donnees.fiches.length, f.donnees.contenus.map((c) => [c.id, c.createur])], ["recette", N, [["tiktok-100", "nouveau"]]]);
  assert.match(f.corps, /\| nouveau \| portée \| ×9,0 \| 90 000 \|/);
  assert.match(readFileSync(join(a.racine, "domaines", "apprentissage", "etudiants", "index.md"), "utf8"), /1 créateurs? \| recette de 1 \| ×9,0/);
  // La même recette dans une autre langue ou une autre cible, et une autre recette, gardent leur fiche complète.
  assert.equal((await a.gagner("101", { createur: "d1", cible: "langues" })).ecrites.length, 1);
  assert.equal((await a.gagner("102", { createur: "d2", langue: "en" })).ecrites.length, 1);
  a.etat.classement = { ...classement, structure: "autre" };
  assert.equal((await a.gagner("103", { createur: "d3" })).ecrites.length, 1);
  a.etat.classement = classement;
  assert.equal((await a.gagner("104", { createur: "nouveau" })).enSerie[0], r.enSerie[0]);
  // Revu plus tard : ses chiffres se mettent à jour dans la fiche recette.
  const chemin = fichesExistantes(a.racine).get("100");
  assert.equal(chemin, r.enSerie[0]);
  ajouterReleveFiche(chemin, contenu({ id: "100", metriques: { ...contenu().metriques, vues: 120000 } }), "2026-12-18T07:00:00.000Z", a.racine);
  const revue = lireFiche(readFileSync(chemin, "utf8")).donnees;
  assert.deepEqual(revue.contenus.map((c) => c.releves.map((x) => x.vues)), [[90000, 120000], [90000]]);
  cpSync(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"), join(a.racine, "domaines", "apprentissage", "grille.yaml"));
  ecrireIndex(a.racine); // la grille arrive après les fiches : sa page de pérennité manque encore
  assert.deepEqual(verifier(a.racine).filter((e) => !/famille de/.test(e.ecart)), []);
  const effet = effetPlafond(listerFiches(a.racine).map((x) => x.donnees), 5);
  assert.deepEqual([effet[0].completes, effet[0].enTrop, effet[0].createurs], [N, N - 5, N]);
});

test("série : le troisième gagnant d'une même recette rejoint une fiche série, sans déroulé", async () => {
  const a = atelier();
  await a.gagner("1");
  await a.gagner("2");
  const r = await a.gagner("3");
  assert.deepEqual([r.ecrites.length, r.enSerie.length, a.appels.deroule], [0, 1, 2], JSON.stringify(r.echecs));
  const s = lireFiche(readFileSync(r.enSerie[0], "utf8"));
  assert.deepEqual([s.donnees.type, s.donnees.fiches, s.donnees.contenus.map((c) => c.id)], ["serie", ["tiktok-1", "tiktok-2"], ["tiktok-3"]]);
  assert.match(s.corps, /\[tiktok-1\]\(tiktok-1\.md\)/);
  assert.match(readFileSync(join(a.racine, "domaines", "apprentissage", "etudiants", "index.md"), "utf8"), /série de 1 \| ×9,0/);

  // Le suivant s'y ajoute ; une autre cible, une autre recette ou une étiquette « autre » gardent leur propre fiche.
  assert.equal((await a.gagner("4", { jugement: { ...gagnant().jugement, ratio: 6 } })).enSerie.length, 1);
  assert.equal((await a.gagner("5", { cible: "langues" })).ecrites.length, 1);
  a.etat.classement = { ...classement, structure: "autre" };
  for (const id of ["6", "7", "8"]) assert.equal((await a.gagner(id)).ecrites.length, 1);

  // Revu plus tard, un contenu de la série y met ses chiffres à jour.
  const chemin = fichesExistantes(a.racine).get("3");
  assert.equal(chemin, r.enSerie[0]);
  ajouterReleveFiche(chemin, contenu({ id: "3", metriques: { ...contenu().metriques, vues: 120000 } }), "2026-12-18T07:00:00.000Z", a.racine);
  const revue = lireFiche(readFileSync(chemin, "utf8"));
  assert.deepEqual(revue.donnees.contenus.map((c) => c.releves.map((x) => x.vues)), [[90000, 120000], [90000]]);
  assert.match(revue.corps, /de ×6,0 à ×9,0/);
  cpSync(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"), join(a.racine, "domaines", "apprentissage", "grille.yaml"));
  ecrireIndex(a.racine); // la grille arrive après les fiches : sa page de pérennité manque encore
  assert.deepEqual(verifier(a.racine).filter((e) => !/famille de/.test(e.ecart)), []);
});

test("refaire : une fiche se réécrit depuis sa matière, sans appel si rien n'a changé, relevés gardés", async () => {
  const a = atelier();
  const chemin = (await a.gagner("1")).ecrites[0];
  const avant = readFileSync(chemin, "utf8");
  assert.equal(lireFiche(avant).donnees.legende, "Réviser #revision");
  ajouterReleveFiche(chemin, contenu({ id: "1", metriques: { ...contenu().metriques, vues: 120000 } }), "2026-12-18T07:00:00.000Z", a.racine);
  const { grille: g, grilleFine: gf, familles, racine, dossierMatieres, dossierImages, dossierCache, appel, log } = a.base;
  const o = { grilles: { grille: g, grilleFine: gf, familles }, racine, dossierMatieres, dossierImages, dossierCache, appel, log, dataDir: a.d };
  assert.deepEqual((await refaireFiches({ ...o, choix: { ids: ["tiktok-1"] } })).refaites, ["tiktok-1"]);
  assert.deepEqual(a.appels, { classement: 1, deroule: 1 });
  assert.equal(lireFiche(readFileSync(chemin, "utf8")).corps, lireFiche(avant).corps);

  // Une grille dont la consigne change fait relire la matière ; la cible et les relevés restent.
  a.etat.classement = { ...classement, texte_couverture: "RÉVISER MIEUX" };
  o.grilles.grilleFine = { ...gf, traits: { ...gf.traits, adresse_tu: { desc: "nouvelle définition" } } };
  await refaireFiches({ ...o, choix: { depuis: "2026-12-01" } });
  const f = lireFiche(readFileSync(chemin, "utf8")).donnees;
  assert.deepEqual([a.appels.classement, f.couverture, f.cible, f.releves.length], [2, "RÉVISER MIEUX", "etudiants", 2]);

  // Sans matière sur le disque, la fiche reste telle quelle et elle est signalée.
  const sans = await refaireFiches({ ...o, dossierMatieres: join(a.d, "vide"), choix: { tout: true } });
  assert.deepEqual([sans.refaites, sans.sansMatiere], [[], ["tiktok-1"]]);
  await assert.rejects(refaireFiches({ ...o, choix: {} }), /préciser/);
  await assert.rejects(refaireFiches({ ...o, choix: { ids: ["99"] } }), /aucune fiche pour : 99/);
});

test("refaire : le tri déplace la fiche sous sa nouvelle cible, relevés gardés ; sans verdict elle garde la sienne", async () => {
  const a = atelier();
  const chemin = (await a.gagner("1")).ecrites[0];
  ajouterReleveFiche(chemin, contenu({ id: "1", metriques: { ...contenu().metriques, vues: 120000 } }), "2026-12-18T07:00:00.000Z", a.racine);
  const { grille: g, grilleFine: gf, familles, racine, dossierMatieres, dossierImages, dossierCache, appel, log } = a.base;
  const o = { grilles: { grille: g, grilleFine: gf, familles }, racine, dossierMatieres, dossierImages, dossierCache, appel, log, dataDir: a.d, choix: { tout: true } };
  const cible = (nom) => join(racine, "domaines", "apprentissage", nom);

  // --dry-run fait le tri et liste le changement, sans rien écrire.
  a.etat.tri = { cible: "memoire", langue: "fr", raison: "Explique la mémoire." };
  const sec = await refaireFiches({ ...o, dryRun: true });
  assert.deepEqual([sec.deplacees, sec.refaites, existsSync(chemin)], [[{ id: "tiktok-1", de: "etudiants", vers: "memoire", raison: "Explique la mémoire." }], [], true]);

  const r = await refaireFiches(o);
  assert.deepEqual([r.refaites, existsSync(chemin), existsSync(join(cible("etudiants"), "index.md"))], [["tiktok-1"], false, false]);
  const f = lireFiche(readFileSync(join(cible("memoire"), "tiktok-1.md"), "utf8")).donnees;
  assert.deepEqual([f.cible, f.raison_cible, f.cible_par, f.releves.map((x) => x.vues)], ["memoire", "Explique la mémoire.", "tri", [90000, 120000]]);
  assert.equal(JSON.parse(readFileSync(join(dossierMatieres, "1.json"), "utf8")).cible, "memoire");
  assert.match(readFileSync(join(cible("memoire"), "index.md"), "utf8"), /\[tiktok-1\]\(tiktok-1\.md\)/);
  cpSync(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"), join(cible(".."), "apprentissage", "grille.yaml"));
  ecrireIndex(racine);
  assert.deepEqual(verifier(racine).filter((e) => !/famille de/.test(e.ecart)), []);

  // « incertaine » ou une autre langue : la fiche garde sa cible, et c'est signalé.
  a.etat.tri = { cible: "incertaine", langue: "fr" };
  const garde = await refaireFiches(o);
  assert.deepEqual([garde.deplacees, garde.gardees, garde.refaites], [[], [{ id: "tiktok-1", cible: "memoire", motif: "incertaine" }], ["tiktok-1"]]);

  // Deux fois « aucune » : hors sujet. La fiche reste sur le disque, hors des index, et n'est plus réécrite.
  a.etat.tri = { cible: "aucune", langue: "fr", raison: "Un remède." };
  const sortie = await refaireFiches(o);
  assert.deepEqual([sortie.deplacees[0].vers, sortie.refaites], ["aucune", []]);
  const hors = lireFiche(readFileSync(join(cible("memoire"), "tiktok-1.md"), "utf8")).donnees;
  assert.deepEqual([hors.cible, hors.hors_sujet], ["memoire", "Un remède."]);
  assert.equal(existsSync(join(cible("memoire"), "index.md")), false);
  assert.match(readFileSync(join(cible("hors-sujet.md")), "utf8"), /\[tiktok-1\]\(memoire\/tiktok-1\.md\) \(prof, était memoire\) : Un remède\./);
  assert.deepEqual(verifier(racine).filter((e) => !/famille de/.test(e.ecart)), []);

  // Le tri se ravise deux fois de suite : elle revient. Une cible donnée par le relecteur ou par Romain, elle, ne bouge plus.
  a.etat.tri = { cible: "memoire", langue: "fr", raison: "Explique la mémoire." };
  await refaireFiches(o);
  const revenue = join(cible("memoire"), "tiktok-1.md");
  assert.equal(lireFiche(readFileSync(revenue, "utf8")).donnees.hors_sujet, undefined);
  assert.equal(existsSync(cible("hors-sujet.md")), false);
  annoter(revenue, { cible_par: "romain" });
  a.etat.tri = { cible: "etudiants", langue: "fr" };
  assert.deepEqual((await refaireFiches(o)).deplacees, []);
});

test("cibles après le tri : autre langue et verdict manquant gardent la cible", () => {
  const fiches = [{ id: "a", cible: "etudiants" }, { id: "b", cible: "etudiants" }, { id: "c", cible: "langues" }, { id: "d", cible: "langues" }];
  const tri = { a: { cible: "memoire", langue: "fr" }, b: { cible: "etudiants", langue: "fr" }, c: { cible: "langues", langue: "autre" } };
  assert.deepEqual(aConfirmer(fiches, tri).map((d) => d.id), ["a"]);
  const r = ciblesApresTri(fiches, tri, { a: { cible: "memoire", langue: "fr" } });
  assert.deepEqual(r.deplacees, [{ id: "a", de: "etudiants", vers: "memoire", raison: null }]);
  assert.deepEqual(r.gardees, [{ id: "c", cible: "langues", motif: "autre langue" }, { id: "d", cible: "langues", motif: "non triée" }]);
  assert.deepEqual([...r.cibles], [["a", "memoire"], ["b", "etudiants"], ["c", "langues"], ["d", "langues"]]);
});

test("refaire : deux tris en désaccord ne déplacent pas la fiche, et c'est signalé", () => {
  const fiches = [{ id: "a", cible: "etudiants" }];
  const premier = { a: { cible: "memoire", langue: "fr" } };
  for (const [second, motif] of [[{ cible: "culture-g", langue: "fr" }, "memoire, puis culture-g"], [{ cible: "etudiants", langue: "fr" }, "memoire, puis etudiants"], [undefined, "memoire, puis non triée"]]) {
    const r = ciblesApresTri(fiches, premier, { a: second });
    assert.deepEqual([r.deplacees, r.gardees, r.cibles.get("a")], [[], [{ id: "a", cible: "etudiants", motif }], "etudiants"]);
  }
});

test("matière douteuse : fiche marquée, sans déroulé, hors série, à part dans l'index, laissée par refaire", async () => {
  const a = atelier();
  a.etat.matiere = "douteuse";
  for (const id of ["1", "2", "3"]) assert.deepEqual([(await a.gagner(id)).ecrites.length, a.appels.deroule], [1, 0]);
  const chemin = fichesExistantes(a.racine).get("1");
  const f = lireFiche(readFileSync(chemin, "utf8"));
  assert.equal(f.donnees.matiere_douteuse, "suite de syllabes");
  assert.match(f.sections["Déroulé"], /^Non écrit : matière douteuse\. suite de syllabes/);
  const index = readFileSync(join(a.racine, "domaines", "apprentissage", "etudiants", "index.md"), "utf8");
  assert.match(index.split("## Matière douteuse")[1], /\[tiktok-1\]/);
  assert.doesNotMatch(index.split("## Matière douteuse")[0], /\[tiktok-1\]/);
  a.etat.matiere = "fiable";
  assert.equal((await a.gagner("4")).ecrites.length, 1); // les douteuses ne comptent pas dans la recette
  const { grille: g, grilleFine: gf, familles, racine, dossierMatieres, dossierImages, dossierCache, appel, log } = a.base;
  const r = await refaireFiches({ grilles: { grille: g, grilleFine: gf, familles }, racine, dossierMatieres, dossierImages, dossierCache, appel, log, dataDir: a.d, choix: { tout: true } });
  assert.deepEqual([r.douteuses.sort(), r.refaites], [["tiktok-1", "tiktok-2", "tiktok-3"], ["tiktok-4"]]);
});

test("regrouper : les deux meilleurs ratios gardent leur fiche, les autres deviennent des lignes de série, dry-run d'abord", async () => {
  const a = atelier();
  const ratio = (r) => ({ jugement: { ...gagnant().jugement, ratio: r } });
  // Cinq fiches de la même recette, écrites sans passer par la règle des séries, comme celles de la grosse passe.
  a.etat.classement = { ...classement, structure: "autre" };
  for (const [id, r] of [["1", 3], ["2", 12], ["3", 7], ["4", 5], ["5", 90]]) await a.gagner(id, ratio(r));
  for (const f of fichesExistantes(a.racine).values()) {
    const { donnees, corps } = lireFiche(readFileSync(f, "utf8"));
    ecrireContenu({ donnees: { ...donnees, etiquettes: { ...donnees.etiquettes, structure: "Classement ou comparatif" } }, corps }, a.racine);
  }
  marquerDouteuse(fichesExistantes(a.racine).get("5"), "inventée"); // le meilleur ratio, mais hors jeu
  const ids = (xs) => xs.map((f) => f.donnees.id.slice(7));
  const [prevu, ...reste] = prevoirSeries(listerFiches(a.racine));
  assert.deepEqual([reste.length, ids(prevu.gardees), ids(prevu.regroupees)], [0, ["2", "3"], ["4", "1"]]);

  regrouper({ racine: a.racine, log: () => {} });
  assert.equal(listerFiches(a.racine).length, 5);
  regrouper({ racine: a.racine, log: () => {}, ecrire: true });
  const apres = listerFiches(a.racine).map((f) => f.donnees);
  const serie = apres.find((d) => d.type === "serie");
  assert.deepEqual([apres.length, serie.fiches, serie.contenus.map((c) => c.id), serie.contenus[0].releves[0].vues], [4, ["tiktok-2", "tiktok-3"], ["tiktok-4", "tiktok-1"], 90000]);
  assert.equal(fichesExistantes(a.racine).size, 5); // aucun gagnant perdu : la veille les reconnaît tous
  assert.equal(prevoirSeries(listerFiches(a.racine)).length, 0);
});

test("langue parlée étrangère : matière douteuse sans demander au modèle, sauf dans la cible qui enseigne une langue", async () => {
  const a = atelier();
  a.etat.matiere = "fiable";
  const r = await a.gagner("1", { langue_parlee: "sw" });
  const f = lireFiche(readFileSync(r.ecrites[0], "utf8")).donnees;
  assert.deepEqual([f.langue_parlee, f.matiere_douteuse, a.appels.deroule], ["sw", "langue parlée : swahili d'après Whisper, hors des langues du compte", 0]);
  const cours = lireFiche(readFileSync((await a.gagner("2", { cible: "langues", langue_parlee: "ru" })).ecrites[0], "utf8")).donnees;
  const francais = lireFiche(readFileSync((await a.gagner("3", { langue_parlee: "fr" })).ecrites[0], "utf8")).donnees;
  assert.deepEqual([cours.langue_parlee, cours.matiere_douteuse, francais.matiere_douteuse], ["ru", undefined, undefined]);
});

test("niveaux : seule la section des niveaux change, et seulement si un niveau a bougé", async () => {
  const a = atelier();
  const chemin = (await a.gagner("1")).ecrites[0];
  const avant = lireFiche(readFileSync(chemin, "utf8"));
  assert.deepEqual(rafraichirNiveaux({}, { racine: a.racine }), []);
  const nouveaux = { "hook|question": "tendance" };
  assert.deepEqual(rafraichirNiveaux(nouveaux, { racine: a.racine, dryRun: true }), ["tiktok-1"]);
  assert.equal(lireFiche(readFileSync(chemin, "utf8")).corps, avant.corps);
  rafraichirNiveaux(nouveaux, { racine: a.racine });
  const apres = lireFiche(readFileSync(chemin, "utf8"));
  assert.match(apres.sections["Ce qu'on en tire"], /hook `question` .*niveau « tendance »/);
  assert.deepEqual([apres.sections["Déroulé"], apres.donnees.releves], [avant.sections["Déroulé"], avant.donnees.releves]);
});
