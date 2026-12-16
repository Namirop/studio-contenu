import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { rendreFiche } from "../savoir/fiche.mjs";
import { ecartRepartition, ecrireLot, jusquAuPropre, lireLot, refaireDepuis, refuserPayant, sujetsLibres } from "./generateur.mjs";
import { lireTable } from "./modeles.mjs";
import { consigneAccroches, consigneCorps } from "./scripts-consignes.mjs";
import { compterMots, construireIndexPlagiat, exempleDit, motsDuCorps, nombresHorsReferences, verifierAccroches, verifierCorps } from "./scripts-garde-fous.mjs";
import { blocFiche, candidates, choisirFiches, lireVerdicts, matiereDuScript } from "./scripts-matiere.mjs";
import { fichesUtilisees, lireScripts, poserScript } from "./scripts-registre.mjs";
import { estAnnote, rendreLecture, rendreScript } from "./scripts-commande.mjs";
import { cheminsCompte } from "./chemins.mjs";

// --- Garde-fous -----------------------------------------------------------------------------------

const produit = { mots_interdits: ["chatbot", "prise de notes"], acces: { essai: "essai sans compte sur kairn.me", bio: "lien dans la bio" }, domaine: "kairn.me", nest_pas: ["un chatbot"], interdits: ["aucun prix"], fait: "tu colles un texte ; kairn te pose des questions", depots: { lecteurs: "un passage de livre" } };
const reglages = { duree_s: [10, 20], mots_par_seconde: 2, emprunteuses: ["lecteurs"], fiches_max: 3, langue: "fr", accroches: 2, formules: ["au bon moment"] };
const commun = { index: new Map(), chiffres: [], marque: "Kairn" };
const corps = ["Ferme ton livre et raconte le chapitre à voix haute.", "Tu vas bloquer assez vite.", "C'est là que tu vois ce qui manque.", "Tu colles ce passage dans Kairn, il en fait des questions et te les repose.", "Essaie avec ta lecture de ce soir."];
const ctx = (o = {}) => ({ ...commun, produit, reglages: { ...reglages, duree_s: [15, 30] }, accroches: [{ texte: "T'as fini ton livre ?" }], acces: null, phrasesAvant: [], ...o });

test("chiffres : seuls ceux des références passent, en chiffres ou en lettres", () => {
  assert.deepEqual(nombresHorsReferences("cinquante ans après, les deux groupes savaient encore", ["50 ans"]), []);
  assert.deepEqual(nombresHorsReferences("en x2 tu comprends presque autant", ["x2"]), []);
  assert.deepEqual(nombresHorsReferences("revois-le dans trois jours", ["2 jours"]), ["3 jours"]);
  assert.deepEqual(nombresHorsReferences("80 % des gens oublient", []), ["80 pourcent"]);
  assert.deepEqual(nombresHorsReferences("deux jours plus tard, puis deux fois par semaine", ["deux jours"]), ["2 fois"]);
});

test("plagiat : 8 mots de suite d'un créateur ou d'un de nos scripts, jamais 7", () => {
  const d = mkdtempSync(join(tmpdir(), "plagiat-"));
  mkdirSync(join(d, "analyse")); mkdirSync(join(d, "matieres"));
  writeFileSync(join(d, "analyse", "1.json"), JSON.stringify({ texte_complet: "on ferme le livre et on écrit tout de mémoire" }));
  writeFileSync(join(d, "matieres", "2.json"), JSON.stringify({ transcription: [{ text: "la mémoire est un chemin" }, { text: "en forêt que personne ne prend" }] }));
  const index = construireIndexPlagiat({ dataDir: d, dossierMatieres: join(d, "matieres"), nosTextes: ["enregistrer ce n'est pas apprendre c'est juste reporter"] });
  const refus = (l) => verifierCorps([l], ctx({ index }))[0];
  assert.match(refus("Ce soir on ferme le livre et on écrit tout de suite"), /recopie un créateur/);
  assert.match(refus("la mémoire est un chemin en forêt que tu oublies"), /recopie un créateur/); // à cheval sur deux segments
  assert.match(refus("ce n'est pas apprendre c'est reporter"), /lignes|Kairn/); // 7 mots communs seulement
  assert.match(refus("bref, enregistrer ce n'est pas apprendre c'est juste reporter"), /déjà dit dans un de nos scripts/);
});

test("corps : app dans une seule phrase, sans mention d'accès ni mot interdit, longueur en fourchette", () => {
  assert.deepEqual(verifierCorps(corps, ctx()), []);
  const avec = (i, l) => corps.map((x, k) => (k === i ? l : x));
  assert.match(verifierCorps(avec(0, "Kairn t'aide à raconter le chapitre à voix haute."), ctx()).join(), /une ligne et une seule \(2\)/);
  assert.match(verifierCorps(avec(3, "Tu colles ce passage dans Kairn. Il en fait des questions et te les repose."), ctx()).join(), /tenir en une phrase/);
  assert.match(verifierCorps(avec(3, "Tu colles ce passage dans Kairn, ton chatbot qui te repose les questions."), ctx()).join(), /chatbot/);
  assert.match(verifierCorps(avec(4, "Essaie ce soir, lien dans la bio."), ctx()).join(), /aucune n'est prévue/);
  assert.match(verifierCorps(corps, ctx({ acces: "lien dans la bio" })).join(), /mention « lien dans la bio » attendue/);
  assert.match(verifierCorps(corps, ctx({ phrasesAvant: ["Colle ce passage dans Kairn, il en fait des questions et te les repose demain."] })).join(), /reprise d'un autre script/);
  assert.deepEqual(verifierCorps(avec(3, "Colle ça dans Kairn : ça devient des questions qui reviennent au bon moment pour toi."), ctx({ phrasesAvant: ["Ton texte, dans Kairn, devient des questions qui reviennent au bon moment pour toi."] })), []);
  assert.match(verifierCorps(corps, ctx({ reglages: { ...reglages, duree_s: [60, 90] } })).join(), /mots, entre/);
});

test("exemple : la voix le nomme avec ses mots, au plus tard dans la ligne sur l'app", () => {
  const exemple = "Les koalas ont des empreintes digitales presque identiques aux nôtres.";
  const avant = ["Mettons, les koalas ont des empreintes digitales presque identiques aux nôtres.", "Cette phrase, colle-la dans Kairn."];
  assert.equal(exempleDit(avant, exemple, "Kairn"), 1);
  assert.ok(exempleDit(["Colle tes notes dans Kairn.", ...avant.slice(0, 1)], exemple, "Kairn") === 0); // dit trop tard
  assert.ok(exempleDit(["Abre la ventana. Ouvre la fenêtre."], "« Abre la ventana » veut dire « ouvre la fenêtre ».", "Kairn") === 1);
  assert.match(verifierCorps(corps, ctx({ exemple })).join(), /la voix ne nomme pas l'exemple/);
});

test("longueur : le corps laisse la place de la plus courte et de la plus longue accroche", () => {
  assert.deepEqual(motsDuCorps([{ texte: "un deux trois" }, { texte: "un deux trois quatre cinq" }], { duree_s: [30, 45], mots_par_seconde: 3.6 }), [105, 157]);
  assert.equal(compterMots("T'as lu ça ?"), 4);
});

test("accroches : familles différentes, textes différents, exemple court et sans chiffre", () => {
  const c = { ...commun, familles: ["question", "defi", "recit"], nombre: 2 };
  const a = (texte, famille) => ({ texte, famille, fiche: null, comment: null });
  const bonnes = [a("Comment marche ta chasse d'eau ?", "question"), a("Explique-moi ton dernier livre, là, tout de suite.", "defi")];
  assert.deepEqual(verifierAccroches({ accroches: bonnes, exemple: "Le siphon garde de l'eau pour bloquer les odeurs." }, c), []);
  assert.match(verifierAccroches({ accroches: [bonnes[0], a("Alors, comment marche ta chasse d'eau ?", "question")], exemple: "x" }, c).join(), /même famille.*ressemble à une autre/);
  assert.match(verifierAccroches({ accroches: bonnes, exemple: "Il y a 206 os dans le corps." }, c).join(), /exemple : chiffre absent/);
});

// --- Matière --------------------------------------------------------------------------------------

const fiche = (id, cible, o = {}) => ({ donnees: { type: "contenu", id, cible, createur: o.createur ?? `c-${id}`, langue: o.langue ?? "fr", hook: `hook ${id}`, gagnant: { ratio: o.ratio ?? 5 }, ...o.donnees }, sections: { "Déroulé": "- 0 s : Accroche : question\n\n### Mécanique\n\n- gabarit du hook : [sujet] est une arnaque\n- placement de produit, 3 s : club", "Paroles de spectateurs": "- « moi pareil » (3 j'aime)" } });

test("candidates : ni hors sujet ni matière douteuse ; une cible pauvre emprunte, sans les paroles", () => {
  const fiches = [fiche("tiktok-1", "lecteurs"), fiche("tiktok-2", "langues"), fiche("tiktok-3", "lecteurs", { donnees: { hors_sujet: "x" } }), fiche("tiktok-4", "lecteurs", { donnees: { matiere_douteuse: "x" } })];
  const reprises = new Map([["2", { quoi: "accroche", phrase: "Ouvrir sur une arnaque." }]]);
  const c = candidates({ fiches, cible: "lecteurs", emprunteuses: ["lecteurs"], reprises });
  assert.deepEqual(c.map((x) => [x.id, x.propre, x.paroles.length, x.gabarit]), [["tiktok-1", true, 1, "[sujet] est une arnaque"], ["tiktok-2", false, 0, "[sujet] est une arnaque"]]);
  assert.match(blocFiche(c[1], 2), /autre cible \(langues\) : accroche ou structure seulement[\s\S]*déjà noté \(accroche\) : Ouvrir sur une arnaque\./);
  assert.doesNotMatch(blocFiche(c[1], 2), /club/);
  assert.deepEqual(candidates({ fiches, cible: "langues", emprunteuses: ["lecteurs"] }).map((x) => x.id), ["tiktok-2"]);
});

test("verdicts : une autre cible ne prête jamais son sujet ; au plus deux fiches par créateur", () => {
  const cands = [{ id: "a", propre: true }, { id: "b", propre: false }, { id: "c", propre: false }];
  const v = lireVerdicts({ fiches: [{ n: 1, quoi: "sujet", phrase: "p", force: 2 }, { n: 2, quoi: "sujet", phrase: "p", force: 3 }, { n: 3, quoi: "structure", phrase: "p", force: 1 }, { n: 9, quoi: "rien", phrase: null, force: 0 }] }, cands);
  assert.deepEqual([...v].map(([n, x]) => [n, x.quoi]), [[1, "sujet"], [2, "rien"], [3, "structure"]]);
  const juge = (id, createur, quoi, force) => ({ id, createur, propre: false, ratio: 1, verdict: { quoi, phrase: "p", force } });
  const choix = choisirFiches([juge("1", "x", "accroche", 3), juge("2", "x", "accroche", 3), juge("3", "x", "accroche", 3), juge("4", "y", "structure", 1), juge("5", "z", "rien", 0)], 3);
  assert.deepEqual(choix.map((c) => c.id), ["1", "2", "4"]);
});

test("matière : gabarit étranger retenu, fiches sans intérêt gardées", async () => {
  const fiches = [fiche("tiktok-1", "lecteurs", { langue: "en" }), fiche("tiktok-2", "langues")];
  const contexte = { marque: "Kairn", produit: "p", cible: "c", sujet: { idee: "i", raconter: "r" }, reglages };
  const appel = async () => ({ resultat: { fiches: [{ n: 1, quoi: "accroche", phrase: "Une idée.", force: 2 }, { n: 2, quoi: "rien", phrase: null, force: 0 }] } });
  const m = await matiereDuScript({ sujet: { cible: "lecteurs" }, contexte, reglages, fiches, reprises: new Map(), appel });
  assert.deepEqual([m.choisies.map((f) => [f.id, f.gabarit]), m.sans_interet, m.sans_reponse], [[["tiktok-1", null]], ["tiktok-2"], 0]);
});

// --- Lot ------------------------------------------------------------------------------------------

test("lot de décembre : répartition de compte.yaml, références des seuls points choisis", () => {
  const lot = lireLot(join(cheminsCompte().plans, "scripts-2026-12-21.yaml"));
  assert.equal(lot.length, 5);
  assert.deepEqual(lot.find((s) => s.sujet === "R6").refs, ["rozenblit-keil-2002"]);
  assert.equal(ecartRepartition([{ cible: "langues" }], { langues: 1, lecteurs: 2 }), "lecteurs 0 au lieu de 2");
  assert.ok(sujetsLibres({ scripts: [{ numero: 2, sujet: "R6", points: [3] }] }).find((s) => s.id === "R6").points.some((p) => p.numero === 3 && p.script === 2));
});

test("aucune tâche payante : une table repassée sur OpenRouter arrête le lot", () => {
  assert.doesNotThrow(() => refuserPayant());
  const table = structuredClone(lireTable());
  table.taches["scripts-controle"] = { canal: "openrouter", modele: "openai/x" };
  assert.throws(() => refuserPayant(table), /scripts-controle \(openrouter\)/);
});

test("réécriture : le refus est renvoyé au modèle ; après le dernier essai, à vérifier", async () => {
  const rappels = [];
  const relire = async () => ({ problemes: [{ type: "pas-parle", ou: "2", detail: "lourd", grave: false }] });
  const r = await jusquAuPropre({ ecrire: async (x) => { rappels.push(x); return rappels.length; }, refuser: (v) => (v === 1 ? ["trop long"] : []), relire });
  assert.deepEqual([r.valeur, r.statut, r.essais, r.alertes], [2, "ok", 3, ["pas-parle, 2 : lourd"]]);
  assert.match(rappels[1], /REFUSÉE[\s\S]*trop long/);
  assert.match(rappels[2], /EST BONNE, À CES DÉFAUTS PRÈS[\s\S]*lourd/); // une reprise, gardée seulement si elle est moins critiquée
  const jamais = await jusquAuPropre({ ecrire: async () => 1, refuser: () => ["non"], relire });
  assert.deepEqual([jamais.statut, jamais.essais], ["a_verifier", 4]);
});

const ecrit = {
  numero: 2, lot: "l", cree_le: "2026-12-16", langue: "fr", cible: "lecteurs", sujet: "R6", points: [3], idee: "Une idée.", raconter: "r", refs: ["x"], statut: "a_choisir", exemple: "Le siphon bloque les odeurs.",
  matiere: { choisies: [{ id: "tiktok-1", createur: "x", cible: "langues", langue: "fr", quoi: "accroche", phrase: "Ouvrir sur un défi.", force: 2, gabarit: null }], autres_utiles: [], sans_interet: ["tiktok-9"], sans_reponse: 0 },
  accroches: [{ cle: "a", texte: "Explique ta chasse d'eau.", famille: "defi", fiche: "tiktok-1", comment: "le défi" }, { cle: "b", texte: "T'as compris ?", famille: "question", fiche: null, comment: null }],
  versions: { A: { lignes: ["Un.", "Deux."], mots: 2, duree_s: [30, 32], fiches: [{ id: "tiktok-1", pour: "le défi" }], statut: "ok", alertes: [], essais: 1 } },
};

test("script retenu : format du montage ; document à lire sans nom de modèle", () => {
  const md = rendreScript(ecrit, { accroche: "b", version: "A" });
  assert.match(md, /## Exemple\n\nLe siphon bloque les odeurs\.\n\n## Script final \(une ligne = un plan\)\n\n1\. T'as compris \?\n2\. Un\.\n3\. Deux\./);
  assert.throws(() => rendreScript(ecrit, { accroche: "z", version: "A" }), /accroche a, b/);
  const doc = rendreLecture([ecrit], { titres: new Map([["R6", "titre"]]), createurs: new Map([["tiktok-1", { createur: "x", url: "https://t/1" }]]), marque: "Kairn" });
  assert.match(doc, /\*\*Ce qui vient de la veille\*\* : le défi \(\[@x\]\(https:\/\/t\/1\)\)\./);
  assert.deepEqual([estAnnote(doc), estAnnote(doc.replace("(a, b) : ______", "(a, b) : b"))], [false, true]);
  assert.doesNotMatch(doc, /opus|sonnet/i);
  assert.deepEqual(fichesUtilisees(ecrit), [{ id: "tiktok-1", ou: ["accroche a", "version A"], pour: "le défi" }]);
});

test("refaire : une étape efface la suite, garde ce qui précède", () => {
  assert.deepEqual(Object.keys(refaireDepuis(ecrit, "corps")).filter((k) => ["matiere", "accroches", "exemple", "versions"].includes(k)), ["matiere", "accroches", "exemple"]);
  assert.equal(refaireDepuis(ecrit, "matiere").matiere, undefined);
  assert.throws(() => refaireDepuis(ecrit, "x"), /étape inconnue/);
});

test("registre : les dix scripts d'octobre y sont, et un script remplace celui de même numéro", () => {
  const scripts = lireScripts();
  assert.equal(scripts.filter((s) => s.numero === undefined).length, 10);
  assert.equal(poserScript([ecrit], { ...ecrit, idee: "autre" }).length, 1);
});

test("lot complet, sans modèle : deux versions, clé à part, registre rempli étape par étape", async () => {
  const d = mkdtempSync(join(tmpdir(), "lot-"));
  mkdirSync(join(d, "analyse")); writeFileSync(join(d, "analyse", "1.json"), JSON.stringify({ texte_complet: "un texte de créateur assez long pour former une suite de mots" }));
  const racine = join(d, "savoir");
  const dossier = join(racine, "domaines", "apprentissage", "langues"); mkdirSync(dossier, { recursive: true });
  const f = fiche("tiktok-1", "langues");
  writeFileSync(join(dossier, "tiktok-1.md"), rendreFiche(f.donnees, `## Déroulé\n\n${f.sections["Déroulé"]}\n`));
  let memoire = [];
  let cle = {};
  const registre = { lire: () => memoire, ecrire: (s) => { memoire = s; }, lireCle: () => cle, ecrireCle: (c) => { cle = c; } };
  const mots = (n) => Array.from({ length: n }, (_, i) => `mot${"abcdefghij"[i % 10]}${"klmnopqrst"[Math.floor(i / 10)]}`).join(" ");
  const modeles = [];
  const appel = async ({ consigne, modele }) => {
    if (/^\[1\]/.test(consigne)) return { resultat: { fiches: [{ n: 1, quoi: "structure", phrase: "Une idée.", force: 3 }] } };
    if (/^Tu relis/.test(consigne)) return { resultat: { problemes: [] } };
    if (/Écris 3 accroches/.test(consigne)) return { resultat: { accroches: ["question", "defi", "recit"].map((famille, i) => ({ texte: ["Où est passé ton espagnol ?", "Traduis ce mot sans tricher.", "Hier un serveur m'a parlé."][i], famille, fiche: i ? null : 1, comment: "x" })), suite: "s", exemple: "« mañana » veut dire « demain »." } };
    modeles.push(modele);
    return { resultat: { lignes: [mots(30), mots(30), mots(30), "Mañana, demain : tu colles ça dans Kairn, il te pose des questions et les repose.", "Essaie ce soir."], fiches: [{ n: 1, pour: "le fil" }] } };
  };
  const lot = [{ numero: 6, sujet: "L3", points: [2], idee: "i", raconter: "r", cible: "langues", refs: ["bahrick-1984"] }];
  const [s] = await ecrireLot({ lot, nomLot: "essai", dataDir: d, dossierMatieres: join(d, "rien"), racineSavoir: racine, appel, log: () => {}, registre });
  assert.equal(s.statut, "a_choisir");
  assert.deepEqual([Object.keys(s.versions), s.versions.A.statut, s.accroches[0].fiche], [["A", "B"], "ok", "tiktok-1"]);
  assert.deepEqual(Object.values(cle["6"]).sort(), [...modeles].sort());
  assert.equal(new Set(modeles).size, 2);
  assert.doesNotMatch(JSON.stringify(memoire), /claude-/);
  // Accroche et exemple déjà choisis : ils passent tels quels, l'accroche en premier.
  const gardee = { texte: "Ton espagnol du lycée, sors-en un mot.", famille: "etiquette" };
  const [impose] = await ecrireLot({ lot: [{ ...lot[0], numero: 7, exemple_impose: "Mañana : demain.", accroches_gardees: [gardee] }], nomLot: "essai", dataDir: d, dossierMatieres: join(d, "rien"), racineSavoir: racine, log: () => {}, registre, appel: async (o) => { const r = await appel({ ...o, consigne: o.consigne.replace("Écris 2 accroches", "Écris 3 accroches") }); return r.resultat.accroches ? { resultat: { ...r.resultat, accroches: r.resultat.accroches.slice(0, 2) } } : r; } });
  assert.deepEqual([impose.accroches[0].texte, impose.accroches[0].gardee, impose.accroches.length, impose.exemple], [gardee.texte, true, 3, "Mañana : demain."]);
  await assert.rejects(ecrireLot({ lot, nomLot: "essai", dataDir: join(d, "vide"), dossierMatieres: join(d, "rien"), racineSavoir: racine, appel, log: () => {}, registre }), /rien n'empêche de recopier/);
});

test("consignes : public et mots de compte.yaml, chiffres des références, mention d'accès seulement si demandée", () => {
  const cible = { voix: { fr: { lecteur: "lecteur d'essais", scenes: [], mots: ["chapitre"], eviter: ["prise de notes"] } } };
  const o = { script: ecrit, cible, cibleId: "lecteurs", refs: [{ mecanisme: "m", etabli: "e", limites: "l", chiffres: ["50 ans"] }], oral: "prise", langue: "fr", produit, marque: "Kairn", reglages, familles: ["question"], nombre: 2, dejaDites: ["déjà"], rang: 0, acces: null, phrasesAvant: [] };
  assert.match(consigneAccroches(o), /lecteur d'essais[\s\S]*Ses mots : chapitre[\s\S]*CHIFFRES AUTORISÉS : 50 ans[\s\S]*« déjà »/);
  assert.match(consigneCorps(o), /pas de lien, pas d'adresse/);
  assert.match(consigneCorps({ ...o, acces: "lien dans la bio" }), /se termine par « lien dans la bio »/);
});
