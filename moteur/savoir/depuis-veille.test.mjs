import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { accroche, ajouterReleveFiche, completerMatiere, ecrireFichesEnAttente, fichesExistantes, incompletes, lireFile, lireGagnants, mettreEnFile } from "./depuis-veille.mjs";
import { lireSousTitres, lireVtt } from "../lib/sous-titres.mjs";
import { lireFiche } from "./fiche.mjs";

const VTT = "WEBVTT\n\n\n00:00:00.200 --> 00:00:01.800\ntu révises sûrement très mal\n\n00:00:02.500 --> 00:00:04.000\nvoilà ce que tu fais\n\n00:01:05.000 --> 00:01:06.000\n<c>à la fin</c>\n";
const contenu = (o = {}) => ({ id: "42", annonceur: "@prof", texte: "Réviser #revision", debut: "2026-12-01", jours: 13, format: "video", lien: "https://www.tiktok.com/@prof/video/42", hashtags: ["revision"], images: [], imageUrl: null, sousTitres: "https://x/vtt", metriques: { vues: 90000, likes: 10, partages: 5, enregistrements: 4000, abonnes: 100, duree: 66 }, ...o });
const gagnant = (o = {}) => ({ id: "42", createur: "prof", langue: "fr", cible: "etudiants", decouvert_par: "mot-cle", le: "2026-12-14T07:00:00.000Z", jugement: { statut: "gagnant_portee", aussiUtilite: true, ratio: 9, base: 10000, nBase: 19, enreg: 0.044, partages: 0.0001 }, contenu: contenu(), commentaires: [{ texte: "merci ça m'aide vraiment pour le bac", likes: 12 }], ...o });
const grille = { axes: { hook: { question: ["Question directe problème ou bénéfice"] }, structure: { liste: ["Classement ou comparatif"] }, format: { "face-camera": ["Face caméra gros plan"] } }, traits: { public: { large: ["large"], cible: ["cible"] } } };
const axe = (nom) => [{ nom, definition: "d" }, { nom: "autre", definition: "d" }];
const grilleFine = { axes: { hook: axe("Question directe problème ou bénéfice"), structure: axe("Classement ou comparatif"), format: axe("Face caméra gros plan") }, traits: { public: { valeurs: ["large", "cible"], desc: "" }, promesse: { valeurs: ["aucune"], desc: "" }, ouverture: { valeurs: ["affirmation"], desc: "" }, chiffre_hook: { desc: "" }, adresse_tu: { desc: "" } } };
const classement = { hook: "Question directe problème ou bénéfice", structure: "Classement ou comparatif", format: "autre", public: "large", promesse: "aucune", ouverture: "affirmation", chiffre_hook: false, adresse_tu: true, texte_couverture: null };
const etapes = { etapes: [{ debut_s: 0, description: "Elle dit que l'on révise mal." }, { debut_s: 2.5, description: "Elle montre ce que l'on fait." }] };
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
  const appel = async ({ schema }) => ({ resultat: schema.properties.etapes ? etapes : classement });
  const base = { fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), archive: join(d, "gagnants.jsonl"), racine, grille, grilleFine, familles: {}, log: () => {} };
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
  const base = { fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  await mettreEnFile([gagnant({ contenu: contenu({ sousTitres: null }) })], { fichier, dossierImages: join(d, "img"), lire: reponse("") });
  const r = await ecrireFichesEnAttente({ ...base, appel: async () => { throw new Error("limite atteinte"); } });
  assert.deepEqual([r.ecrites.length, r.echecs.length, r.enAttente, lireFile(fichier)["42"].essais], [0, 1, 1, 1]);
  const r2 = await ecrireFichesEnAttente({ ...base, appel: async () => ({ resultat: classement }) });
  assert.match(lireFiche(readFileSync(r2.ecrites[0], "utf8")).sections["Déroulé"], /^Non collecté/);
});

test("carrousel : le déroulé décrit chaque slide lue", async () => {
  const d = dossier();
  const fichier = join(d, "file.json");
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const c = contenu({ format: "carrousel", slides: 2, sousTitres: null, images: ["https://x/1", "https://x/2"], lien: "https://www.tiktok.com/@prof/photo/42" });
  await mettreEnFile([gagnant({ contenu: c })], { fichier, dossierImages: join(d, "img"), lire: async () => ({ ok: true, arrayBuffer: async () => jpeg }) });
  let vu;
  const appel = async (a) => { vu = a; return { resultat: { ...classement, slides: [{ n: 1, description: "Titre sur fond blanc." }, { n: 2, description: "Première méthode." }] } }; };
  const r = await ecrireFichesEnAttente({ fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {}, appel });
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
  const appel = async (a) => { vu = a; return { resultat: { ...classement, slides: [{ n: 1, description: "Un cahier ouvert." }, { n: 2, description: "Le texte change." }, { n: 9, description: "Hors liste." }] } }; };
  const r = await ecrireFichesEnAttente({ fichier, dossierImages: join(d, "img"), dossierCache: join(d, "cache"), archive: join(d, "gagnants.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {}, appel });
  assert.match(vu.consigne, /plan-01\.jpg, plan-02\.jpg/);
  assert.equal(lireFiche(readFileSync(r.ecrites[0], "utf8")).sections["Déroulé"], "- 0 s : Un cahier ouvert.\n- 4,3 s : Le texte change.");
});

test("file à trois temps : sans matière payante, le gagnant attend ; complété, il a sa fiche et entre dans l'archive", async () => {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const base = { ...o, dossierCache: join(d, "cache"), archive: join(d, "g.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  const { commentaires: _payants, ...sans } = gagnant();
  await mettreEnFile([sans, { ...sans, id: "43", le: "2026-12-13T07:00:00.000Z", contenu: contenu({ id: "43" }) }], { ...o, lire: reponse(VTT) });
  assert.deepEqual(incompletes(o.fichier).map((m) => m.id), ["43", "42"]); // les plus anciens d'abord
  const appel = async ({ schema }) => ({ resultat: schema.properties.etapes ? etapes : classement });
  assert.deepEqual([(await ecrireFichesEnAttente({ ...base, appel })).ecrites.length, Object.keys(lireFile(o.fichier)).length], [0, 2]);
  completerMatiere("42", { commentaires: [{ texte: "merci ça m'aide vraiment pour le bac", likes: 12 }] }, o);
  assert.equal((await ecrireFichesEnAttente({ ...base, appel, echeance: 0 })).ecrites.length, 0); // durée du passage atteinte
  const r = await ecrireFichesEnAttente({ ...base, appel });
  assert.deepEqual([r.ecrites.length, r.enAttente, lireGagnants(base.archive).map((g) => [g.id, g.commentaires.length])], [1, 1, [["42", 1]]]);
});

test("incertaine : le second tri, sur le contenu complet, donne sa cible à la fiche ou l'écarte", async () => {
  const d = dossier();
  const o = { fichier: join(d, "file.json"), dossierImages: join(d, "img") };
  const base = { ...o, dossierCache: join(d, "cache"), archive: join(d, "g.jsonl"), racine: join(d, "savoir"), grille, grilleFine, familles: {}, log: () => {} };
  const appelTri = (cible, langue) => { const vus = []; return { vus, appel: async (a) => { if (a.schema.properties.resultats) { vus.push(a.consigne); return { resultat: { resultats: [{ n: 1, cible, langue }] } }; } return { resultat: a.schema.properties.etapes ? etapes : classement }; } }; };
  await mettreEnFile([gagnant({ cible: "incertaine" })], { ...o, lire: reponse(VTT) });
  const oui = appelTri("lecteurs", "en");
  const r = await ecrireFichesEnAttente({ ...base, appel: oui.appel });
  const f = lireFiche(readFileSync(r.ecrites[0], "utf8"));
  assert.deepEqual([f.donnees.cible, f.donnees.langue, r.resolus.length, oui.vus.length], ["lecteurs", "en", 1, 1]);
  assert.match(oui.vus[0], /à la fin/); // la parole entière, pas seulement l'accroche
  for (const [i, [cible, langue]] of [["aucune", "fr"], ["incertaine", "fr"], ["langues", "autre"]].entries()) {
    const id = `5${i}`;
    await mettreEnFile([gagnant({ id, cible: "incertaine", contenu: contenu({ id }) })], { ...o, lire: reponse(VTT) });
    const x = await ecrireFichesEnAttente({ ...base, appel: appelTri(cible, langue).appel });
    assert.deepEqual([x.ecrites.length, x.ecartes.length, Object.keys(lireFile(o.fichier)).length], [0, 1, 0]);
  }
});
