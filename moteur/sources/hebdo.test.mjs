import assert from "node:assert/strict";
import { test } from "node:test";

import { ajouterPropositions, bilanMarkdown, bilanSecondAvis, casesOuvertes, filtrerPropositions, hebdoDu, matiereParCible, motsSansGagnant, phraseBesoin, semaineIso } from "./hebdo.mjs";

const maintenant = Date.parse("2026-12-28T07:00:00Z");
const il = (j) => new Date(maintenant - j * 86_400_000).toISOString();
const mot = (o) => ({ langue: "fr", cible: "langues", type: "motcle", statut: "actif", sondes: [{ le: il(17) }], ...o });

test("semaine ISO et passage hebdomadaire dû une fois par semaine", () => {
  assert.equal(semaineIso(new Date("2026-12-14T08:00:00")), "2026-S51");
  assert.equal(semaineIso(new Date("2027-01-01T08:00:00")), "2026-S53");
  const lundi = new Date("2026-12-14T08:00:00");
  assert.equal(hebdoDu(lundi, []), true);
  assert.equal(hebdoDu(new Date("2026-12-16T08:00:00"), [{ poste: "hebdo", le: lundi.toISOString() }]), false);
  assert.equal(hebdoDu(new Date("2026-12-16T08:00:00"), [{ poste: "hebdo", le: lundi.toISOString(), erreur: "x" }]), true);
  assert.equal(hebdoDu(new Date("2026-12-21T08:00:00"), [{ poste: "hebdo", le: lundi.toISOString() }]), true);
});

test("mots-clés sans gagnant depuis 14 jours : assez anciens, non retirés, dernier gagnant trop vieux", () => {
  const etat = { mots: {
    a: mot({ requete: "jamais" }), b: mot({ requete: "vieux", dernier_gagnant: il(15) }), c: mot({ requete: "recent", dernier_gagnant: il(3) }),
    d: mot({ requete: "jeune", sondes: [{ le: il(5) }] }), e: mot({ requete: "retire", statut: "retire" }), f: mot({ requete: "candidat", sondes: [] }),
  } };
  assert.deepEqual(motsSansGagnant(etat, maintenant, 14).map((m) => m.requete), ["jamais", "vieux"]);
});

test("propositions : case ouverte, requête nouvelle, mots présents dans la matière, plafond par case", () => {
  const etat = { mots: { a: mot({ requete: "vocabulaire anglais" }), b: mot({ requete: "x", cible: "enregistreurs" }), c: mot({ requete: "y", cible: "lecteurs" }) } };
  const gagnants = [{ langue: "fr", cible: "langues", texte: "Les faux-amis en anglais, phrases utiles", hashtags: ["fauxamis"], commentaires: ["mes élèves adorent"] }, { langue: "fr", cible: "enregistreurs", texte: "vidéos sauvegardées" }];
  const cases = casesOuvertes(etat, { enregistreurs: { max: 3 } });
  assert.deepEqual([...cases], ["fr|langues", "fr|lecteurs"]);
  // Une cible prioritaire neuve s'ouvre sans mot-clé ; la surveillance seule reste fermée.
  assert.deepEqual([...casesOuvertes(etat, { enregistreurs: { max: 3 } }, { prioritaires: ["memoire", "enregistreurs"], langues: ["fr", "en"] })], ["fr|langues", "fr|lecteurs", "fr|memoire", "en|memoire"]);
  const p = (requete, o = {}) => ({ langue: "fr", cible: "langues", requete, type: "motcle", raison: "r", ...o });
  const r = filtrerPropositions([
    p("faux amis anglais"), p("#fauxamis", { type: "hashtag" }), p("Vocabulaire Anglais"), p("grammaire allemande"), p("exclu anglais"),
    p("vidéos sauvegardées", { cible: "enregistreurs" }), p("phrases utiles", { cible: "lecteurs" }), p("phrases utiles"), p("phrases en anglais"),
  ], { gagnants, etat, exclus: [{ langue: "fr", requete: "exclu anglais" }], cases, max: 3 });
  assert.deepEqual(r.retenues.map((x) => x.requete), ["faux amis anglais", "fauxamis", "phrases utiles"]);
  assert.deepEqual(r.refusees.map((x) => x.refus), ["déjà connue ou exclue", "mot absent de la matière", "déjà connue ou exclue", "case fermée", "aucun gagnant dans la case", "plafond de la case"]);
  assert.deepEqual(ajouterPropositions({}, r.retenues.slice(1, 2), il(0)), { fr: { langues: [{ requete: "fauxamis", type: "hashtag", raison: "r", propose_le: "2026-12-28" }] } });
});

test("bilan : dépenses par poste, ligne des mots-clés sans gagnant, ou pas encore mesurable", () => {
  const base = { compte: "kairn", maintenant: new Date(maintenant), passages: [{ poste: "decouverte", cout: 0.2 }, { poste: "decouverte", cout: 0.3, erreur: "x" }], gagnants: [], sansGagnantJours: 14, proposes: [], enFile: 0, comptes: { comptes: {} }, credit: 12.5, cibles: ["langues"] };
  const etat = { mots: { a: mot({ requete: "jamais" }) } };
  const md = bilanMarkdown({ ...base, etat, sansGagnant: motsSansGagnant(etat, maintenant, 14) });
  assert.match(md, /\| decouverte \| 2 \| 0,50 \$ \| 1 \|/);
  assert.match(md, /Mots-clés sans gagnant depuis 14 jours : 1\. fr \/ langues : jamais\./);
  const m = { tache: "tri", canal: "claude-cli", modele: "claude-haiku-4-5", appels: 70, echecs: 1, duree_s: 3000, paye: 0, catalogue: 2.1, projection: 9 };
  const avec = bilanMarkdown({ ...base, etat, sansGagnant: [], modeles: [m], aRevoir: [{ createur: "x", lien: "https://t/1", cible: "incertaine" }] });
  assert.match(avec, /\| tri \| claude-cli \| claude-haiku-4-5 \| 70 \| 1 \| 50 min \| 2,10 \$ \| 9,00 \$ \| 0,00 \$ \|/);
  assert.match(avec, /Sans cible après lecture complète, donc sans fiche : \[@x\]/);
  assert.match(avec, /Second avis sur « aucune » : aucune vidéo relue/);
  const tris = [{ id: "1", relu: true, cible: "aucune" }, { id: "2", relu: true, cible: "memoire", createur: "@y", lien: "l2" }, { id: "2", relu: true, cible: "memoire", createur: "@y", lien: "l2" }, { id: "3", cible: "langues" }];
  const secondAvis = bilanSecondAvis(tris, [{ id: "2" }]);
  assert.deepEqual([secondAvis.relus, secondAvis.repeches.length, secondAvis.gagnants], [2, 1, 1]);
  assert.match(bilanMarkdown({ ...base, etat, sansGagnant: [], secondAvis }), /2 vidéos au-dessus du plancher relues, 1 repêchées \(memoire 1\), dont 1 devenues gagnantes\.\n\n- memoire : \[@y\]\(l2\)/);
  const jeune = { mots: { a: mot({ requete: "jeune", sondes: [{ le: il(3) }] }) } };
  assert.match(bilanMarkdown({ ...base, etat: jeune, sansGagnant: [] }), /pas encore mesurable/);
});

test("bilan : créateurs proposés à l'exclusion, avec la façon de répondre ; rien à dire sinon", () => {
  const base = { compte: "kairn", maintenant: new Date(maintenant), passages: [], gagnants: [], sansGagnant: [], sansGagnantJours: 14, proposes: [], enFile: 0, comptes: { comptes: {} }, credit: 1, cibles: [], etat: { mots: {} } };
  const md = bilanMarkdown({ ...base, aExclure: [{ createur: "x", raison: "parle swahili d'après Whisper", fiches: ["tiktok-1"] }] });
  assert.match(md, /## Créateurs à exclure \?[^]*`tiktok\.createurs_exclus`[^]*Sans réponse, rien n'est exclu\.[^]*- @x : parle swahili d'après Whisper \(1 fiche : tiktok-1\)/);
  assert.doesNotMatch(bilanMarkdown(base), /exclure/);
});

test("bilan : une ligne par cible, clés qu'il faudrait, apparitions de nos posts", () => {
  const f = (type, vu_le, o = {}) => ({ type, cible: "langues", vu_le, ...o });
  const donnees = [f("contenu", "2026-12-27"), f("contenu", "2026-11-01"), f("recette", "2026-12-27", { contenus: [{ vu_le: "2026-12-27" }, { vu_le: "2026-12-01" }] }), f("serie", "2026-12-01", { contenus: [{ vu_le: "2026-12-01" }] }), f("contenu", "2026-12-27", { cible: "memoire" })];
  const m = matiereParCible(donnees, "langues", "2026-12-21");
  assert.deepEqual(m, { fiches: { semaine: 1, total: 2 }, recettes: { semaine: 1, total: 2 }, series: { semaine: 0, total: 1 } });
  const base = { compte: "kairn", maintenant: new Date(maintenant), passages: [], gagnants: [], sansGagnant: [], sansGagnantJours: 14, proposes: [], enFile: 0, comptes: { comptes: {} }, credit: 1, cibles: [], etat: { mots: {} } };
  const a = { le: il(1), canal: "tiktok-fr", url: "https://t/1", langue: "fr", motcle: "retenir", recherche: "photo", position: 4, resultats: 10, vues: 653 };
  const md = bilanMarkdown({ ...base, parCible: [{ cible: "langues", arrives: 9, juges: 5, payes: 4, attente: 3, expires: 1, ...m }], besoin: { parJour: 2.1, cles: 4, sousMargeLe: "2027-01-08", clesRegime: 5 }, apparitions: [a] });
  assert.match(md, /\| langues \| 9 \| 5 \| 4 \| 3 \| 1 \| 1 \/ 2 \| 1 \/ 2 \| 0 \/ 1 \|/);
  assert.match(md, /2,10 \$ par jour, soit 4 clés à 5 \$ de plus \(sans elles, crédit sous la marge le 2027-01-08\)\. Ensuite, sans crédit bonus : 5 clés de plus en tout\./);
  assert.match(md, /\| 2026-12-27 \| \[tiktok-fr\]\(https:\/\/t\/1\) \| fr « retenir » \(photos\) \| 4 sur 10 \| 653 \|/);
  assert.match(bilanMarkdown(base), /Aucun de nos posts n'est sorti/);
  assert.match(phraseBesoin(null), /pas encore mesurable/);
  assert.match(phraseBesoin({ parJour: 1, cles: 0, sousMargeLe: null, clesRegime: 0 }), /aucune clé de plus\. Ensuite, sans crédit bonus : aucune\.$/);
});
