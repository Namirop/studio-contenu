import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { creerCache } from "../lib/cache.mjs";
import { candidates, blocFiche, lireBase } from "../lib/scripts-matiere.mjs";
import { analyser, blocVideo, commentairesDe, etatDesFiches, lireReleve, refus, releverCommentaires, rendreReleve, sansPseudo } from "./commentaires.mjs";
import { ecrireContenu } from "./ecrire.mjs";
import { SECTION_RELEVE, lireFiche, rendreCorps } from "./fiche.mjs";
import { listerFiches } from "./index.mjs";
import { contenuDeFiche } from "./matiere.mjs";

const donnees = (id, o = {}) => ({
  type: "contenu", id: `tiktok-${id}`, plateforme: "tiktok", format: "video", url: `https://www.tiktok.com/@x/video/${id}`, createur: "x", langue: "fr", domaine: "apprentissage", cible: "enregistreurs",
  publie_le: "2026-10-01", vu_le: "2026-12-01", gagnant: { type: "portee", statut: "confirme", ratio: 8, base: 30, critere: 3 }, releves: [{ le: "2026-12-01", vues: 1, likes: 1, partages: 1, enregistrements: 1, abonnes: null }],
  patterns: { hook: null, structure: null, format: null, traits: [], public: null, promesse: null, ouverture: null }, etiquettes: { hook: "q", structure: "l", format: "f" }, hook: "accroche", texte_ecran: null, decouvert_par: "mot-cle", ...o,
});
const corps = rendreCorps({ "Pourquoi il gagne": "x", "Déroulé": "- 0 s : défi", "Ce qu'on en tire": "x", "Paroles de spectateurs": "- « bien »" });
const analyse = (o = {}) => ({ indice: "net", reaction: "Le défi du début.", commentaires: [2, 1], se_reprend: true, raison: null, precision: "Lancer le même défi.", niche: [{ type: "difficulte", phrase: "Il ne rouvre rien.", commentaires: [1] }], ...o });
const RIEN = { indice: "rien", reaction: null, commentaires: [], se_reprend: null, raison: null, precision: null, niche: [] };
const coms = [{ texte: "je rouvre jamais rien @lea.b", likes: 9 }, { texte: "défi relevé", likes: 3 }];

test("section : commentaires mot pour mot, sans pseudo, et relue à l'identique", () => {
  const t = rendreReleve(analyse(), coms);
  assert.match(t, /^- Ce qui a fait réagir : Le défi du début\.\n  - « défi relevé »\n  - « je rouvre jamais rien @… »\n- Ça se reprend : oui, lancer le même défi\.\n- Notre niche le dit, difficulté : Il ne rouvre rien\./);
  assert.deepEqual(lireReleve(t), { reaction: "Le défi du début.", sur: true, seReprend: true, aRefaire: "lancer le même défi", niche: [{ phrase: "difficulté : Il ne rouvre rien.", paroles: ["« je rouvre jamais rien @… »"] }] });
  const non = rendreReleve(analyse({ indice: "faible", se_reprend: false, raison: "blague", precision: "jeu de mots", niche: [] }), coms);
  assert.match(non, /Ce qui a peut-être fait réagir[\s\S]*Ça se reprend : non, blague \(jeu de mots\)\./);
  assert.deepEqual([lireReleve(non).seReprend, lireReleve(non).sur], [false, false]);
  assert.equal(rendreReleve(RIEN, coms), "- Rien de net.");
  assert.deepEqual([lireReleve("- Rien de net.").reaction, lireReleve(undefined)], [null, null]);
  assert.equal(sansPseudo("merci @Lea_b, top"), "merci @…, top");
});

test("refus : succès expliqué, commentaire inventé, oui sans dire quoi refaire ; « rien » passe", () => {
  assert.equal(refus(analyse(), 2), null);
  assert.equal(refus(RIEN, 2), null);
  assert.match(refus(analyse({ reaction: "La vidéo a marché parce que le défi est drôle." }), 2), /explique le succès/);
  assert.match(refus(analyse({ reaction: "Ce défi explique le succès." }), 2), /explique le succès/);
  assert.equal(refus(analyse({ reaction: "La méthode a marché pour eux, disent-ils." }), 2), null); // la méthode, pas la vidéo
  assert.match(refus(analyse({ commentaires: [3] }), 2), /n'existe pas/);
  assert.match(refus(analyse({ precision: null }), 2), /ce qu'on referait/);
  assert.match(refus(analyse({ se_reprend: false }), 2), /raison manquante/);
});

test("matière : tous les commentaires gardés, de la veille ou de la grosse passe, du plus aimé au moins aimé", () => {
  const d = mkdtempSync(join(tmpdir(), "coms-"));
  mkdirSync(join(d, "commentaires")); mkdirSync(join(d, "matieres"));
  writeFileSync(join(d, "commentaires", "1.json"), JSON.stringify({ commentaires: [{ texte: "a", likes: 1 }, { texte: " ", likes: 4 }, { texte: "b\nc", likes: 5 }] }));
  writeFileSync(join(d, "matieres", "2.json"), JSON.stringify({ commentaires: [] }));
  const dossiers = { dossierMatieres: join(d, "matieres"), dataDir: d };
  assert.deepEqual(commentairesDe(donnees("1"), dossiers).map((c) => c.texte), ["b c", "a"]);
  assert.deepEqual([commentairesDe(donnees("2"), dossiers), commentairesDe(donnees("3"), dossiers)], [[], []]);
  assert.match(blocVideo({ legende: "", deroule: "d", paroles: "", commentaires: coms }), /1\. je rouvre jamais rien[\s\S]*2\. défi relevé \(3 j'aime\)/);
});

test("analyse : un refus est renvoyé au modèle ; le cache évite un second appel", async () => {
  const vus = [];
  const appel = async ({ consigne, modele }) => { vus.push([consigne, modele]); return { resultat: vus.length === 1 ? analyse({ commentaires: [9] }) : analyse() }; };
  const cache = creerCache(mkdtempSync(join(tmpdir(), "cache-")));
  const o = { contexte: { niche: "n", publics: "p" }, cache, appel };
  const video = { legende: "", deroule: "d", paroles: "p", commentaires: coms };
  assert.deepEqual(await analyser(video, o), analyse());
  assert.match(vus[1][0], /Ta réponse précédente est refusée : un numéro/);
  await analyser(video, o);
  assert.deepEqual([vus.length, vus[0][1]], [2, "claude-opus-5-5"]);
});

test("base : section ajoutée seule, fiches oubliées rattrapées, gardée quand la fiche est réécrite, jamais vue par le tri", async () => {
  const d = mkdtempSync(join(tmpdir(), "base-"));
  const racine = join(d, "savoir");
  const dossiers = { dossierMatieres: join(d, "matieres"), dataDir: d };
  mkdirSync(dossiers.dossierMatieres);
  for (const id of ["1", "2", "3"]) writeFileSync(join(dossiers.dossierMatieres, `${id}.json`), JSON.stringify({ createur: "x", contenu: { texte: "légende" }, commentaires: id === "2" ? [] : [{ texte: "je rouvre jamais rien", likes: 9 }, { texte: "défi relevé", likes: 3 }] }));
  ecrireContenu({ donnees: donnees("1"), corps }, racine);
  ecrireContenu({ donnees: donnees("2"), corps }, racine);
  ecrireContenu({ donnees: donnees("3", { hors_sujet: "x" }), corps }, racine);
  let appels = 0;
  const o = { racine, dossiers, cache: null, contexte: { niche: "n", publics: "p" }, log: () => {}, appel: async () => { appels += 1; return { resultat: analyse() }; } };
  const r = await releverCommentaires(o);
  assert.deepEqual([r.ecrites, r.sans, r.echecs, appels], [["tiktok-1"], ["tiktok-2"], [], 1]);
  const lue = () => { const { chemin } = listerFiches(racine).find((f) => f.donnees.id === "tiktok-1"); return lireFiche(readFileSync(chemin, "utf8")); };
  assert.equal(lue().sections["Déroulé"], "- 0 s : défi");
  assert.match(lue().sections[SECTION_RELEVE], /défi relevé/);
  await releverCommentaires(o);
  assert.equal(appels, 1);
  ecrireContenu({ donnees: donnees("1"), corps: corps.replace("- 0 s : défi", "- 0 s : question") }, racine);
  assert.deepEqual([lue().sections["Déroulé"], Boolean(lue().sections[SECTION_RELEVE])], ["- 0 s : question", true]);
  assert.doesNotMatch(JSON.stringify(contenuDeFiche(lue().donnees, dossiers)), /Le défi du début/);
  assert.equal(etatDesFiches({ racine, dossiers }).ecartees.length, 1);
  // Un échec laisse la fiche telle quelle et n'arrête rien.
  const e = await releverCommentaires({ ...o, refaire: true, appel: async () => ({ resultat: analyse({ commentaires: [9] }) }) });
  assert.deepEqual([e.ecrites, e.echecs.length], [[], 1]);

  // Les scripts : une autre cible prête ce qui a fait réagir, jamais les besoins de ses spectateurs.
  const fiches = lireBase(racine);
  const propre = candidates({ fiches, cible: "enregistreurs" }).find((c) => c.id === "tiktok-1");
  const pretee = candidates({ fiches, cible: "lecteurs", emprunteuses: ["lecteurs"] }).find((c) => c.id === "tiktok-1");
  assert.deepEqual([propre.niche.length, pretee.niche.length, pretee.reaction.refaire], [1, 0, "lancer le même défi"]);
  assert.match(blocFiche(propre, 1), /les gens ont relevé : Le défi du début\. À refaire : lancer le même défi\.\nun spectateur le dit, difficulté/);
});
