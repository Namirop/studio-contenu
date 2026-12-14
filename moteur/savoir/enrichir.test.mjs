import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { SCHEMA_DEROULE, derouleMarkdown, ecartsDeroule, enrichirDeroule, mecaniqueMarkdown, schemaMecanique, sources, systemeDeroule } from "./enrichir.mjs";

const analyse = { duree_s: 40, transcription: [{ start: 0, end: 4, text: "Voici 3 astuces pour retenir." }, { start: 4, end: 30, text: "La première, relis à J+1." }] };
const etiquettes = { hook: "Liste", structure: "Liste numérotée" };

test("écarts : chiffre absent des sources, étape après la fin, ordre", () => {
  const src = sources({ analyse });
  assert.deepEqual(ecartsDeroule({ etapes: [{ debut_s: 0, description: "Annonce de 3 astuces." }, { debut_s: 4, description: "Relire à J+1." }] }, src), []);
  const e = ecartsDeroule({ etapes: [{ debut_s: 10, description: "Promet 95 % de réussite." }, { debut_s: 5, description: "x" }, { debut_s: 99, description: "fin" }] }, src);
  assert.equal(e.length, 3);
  assert.match(e.join(" "), /« 95 » absent/);
});

test("écarts : un nombre que la source écrit en lettres vaut ses chiffres", () => {
  const src = sources({ analyse: { duree_s: 90, transcription: [{ start: 54, end: 60, text: "Technique trois, la règle du quatre-vingt-vingt, sur vingt pour cent du cours." }] } });
  assert.deepEqual(ecartsDeroule({ etapes: [{ debut_s: 54, description: "Technique 3 : la règle du 80-20, sur 20 % du cours." }] }, src), []);
  assert.equal(ecartsDeroule({ etapes: [{ debut_s: 54, description: "Gagne 30 % de temps." }] }, src).length, 1);
});

test("enrichir : relance une fois sur un écart, met en cache, ne rappelle pas", async () => {
  const dossierCache = mkdtempSync(join(tmpdir(), "deroule-"));
  const reponses = [
    { etapes: [{ debut_s: 0, description: "Promet 7 astuces inventées." }, { debut_s: 4, description: "Suite de la liste." }] },
    { etapes: [{ debut_s: 0, description: "Annonce 3 astuces pour retenir." }, { debut_s: 4, description: "Première astuce : relire à J+1." }] },
  ];
  let appels = 0;
  const appeler = async ({ consigne }) => { appels++; if (appels === 2) assert.match(consigne, /refusée/); return { resultat: reponses[appels - 1] }; };
  const md = await enrichirDeroule({ id: "1", etiquettes, analyse, dossierCache, appeler });
  assert.equal(md, derouleMarkdown(reponses[1].etapes));
  assert.equal(appels, 2);
  await enrichirDeroule({ id: "1", etiquettes, analyse, dossierCache, appeler });
  assert.equal(appels, 2);
  await assert.rejects(enrichirDeroule({ id: "2", etiquettes, analyse, dossierCache, appeler: async () => ({ resultat: reponses[0] }) }), /refusé deux fois/);
  assert.equal(await enrichirDeroule({ id: "3", etiquettes, analyse: null, dossierCache, appeler }), null);
});

const marque = { nom: "kairn", sujet: "l'apprentissage ou les révisions" };
const source = { duree_s: 60, transcription: [
  { start: 0, end: 4, text: "je vais te donner 4 techniques pour hacker ta mémoire" },
  { start: 5, end: 7, text: "parce qu'il y a 1 vérité que même ton chien ne te dit pas" },
  { start: 24, end: 26, text: "mais en réalité c'est pas ton cerveau le problème c'est ta méthode" },
  { start: 40, end: 44, text: "tu peux utiliser l'application John et I" },
  { start: 55, end: 59, text: "dis-moi en commentaire laquelle tu vas tester" },
] };
const mecanique = {
  gabarit_hook: "Je vais te donner [N] techniques pour [résultat]",
  relance: { debut_s: 5, citation: "Parce qu'il y a une vérité que même ton chien ne te dit pas." },
  bascule: { debut_s: 24, citation: "« C'est pas ton cerveau le problème, c'est ta méthode. »" },
  appel_action: { debut_s: 55, type: "commentaire_question", citation: "Dis-moi en commentaire laquelle tu vas tester." },
  placement: { debut_s: 40, produit: "[« John et I » ?]", role: "appli qui génère des fiches.", amene_par: "la flemme de trier ses notes", concurrent: true },
};
const sortie = (m) => ({ etapes: [{ debut_s: 0, description: "Accroche : promet 4 techniques." }, { debut_s: 24, description: "Bascule vers la méthode." }], mecanique: m });

test("consigne du déroulé : ni genre, ni nom douteux pris pour un fait, placement signalé comme concurrent de la marque", () => {
  const s = systemeDeroule(marque);
  assert.match(s, /ne déduis ni le genre/);
  assert.match(s, /entre crochets avec un point d'interrogation/);
  assert.match(s, /placement : tout produit, appli ou service recommandé/);
  assert.match(s, /pour l'apprentissage ou les révisions .*concurrent de kairn/);
  assert.deepEqual(SCHEMA_DEROULE.required, ["etapes", "mecanique"]);
  assert.deepEqual(Object.keys(schemaMecanique({ video: false }).properties), ["gabarit_hook", "appel_action", "placement"]);
});

test("mécanique : citations retrouvées dans la transcription, rendue sous le déroulé", () => {
  const src = sources({ analyse: source });
  assert.deepEqual(ecartsDeroule(sortie(mecanique), src), []);
  const inventee = { ...mecanique, bascule: { debut_s: 24, citation: "Le vrai secret, personne ne veut le révéler aux étudiants." } };
  assert.match(ecartsDeroule(sortie(inventee), src).join(" "), /bascule : citation absente de la transcription/);
  const tardive = { ...mecanique, relance: null, appel_action: { ...mecanique.appel_action, debut_s: 90 }, placement: { ...mecanique.placement, role: "appli à 12 euros" } };
  assert.match(ecartsDeroule(sortie(tardive), src).join(" "), /appel_action à 90 s après la fin.*« 12 » absent/);

  const md = derouleMarkdown(sortie(mecanique).etapes, mecanique, marque);
  assert.match(md, /^- 0 s : Accroche[^]*\n\n### Mécanique\n\n- gabarit du hook : Je vais te donner \[N\]/);
  assert.match(md, /- bascule, 24 s : « C'est pas ton cerveau le problème, c'est ta méthode\. »\n/);
  assert.match(md, /- appel à l'action, 55 s \(question en commentaire\) : « Dis-moi/);
  assert.match(md, /- placement de produit, 40 s : \[« John et I » \?\], appli qui génère des fiches ; amené par : la flemme de trier ses notes ; concurrent de kairn\.$/);
  assert.equal(mecaniqueMarkdown(null), "");
  assert.doesNotMatch(mecaniqueMarkdown({ ...mecanique, relance: null, placement: null }), /relance|placement/);
});
