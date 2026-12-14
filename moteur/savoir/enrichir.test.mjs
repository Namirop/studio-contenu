import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { derouleMarkdown, ecartsDeroule, enrichirDeroule, sources } from "./enrichir.mjs";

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
