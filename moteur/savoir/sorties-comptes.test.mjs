import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { comptesSortis, lireSorties, sansSortis } from "../lib/sorties.mjs";
import { rendreSorties, repondre, sortiesProposees, usageDesFiches } from "./sorties-comptes.mjs";

const fiche = (id, createur) => ({ id, createur, cible: "langues", etiquettes: { structure: "Paires de vocabulaire" } });
const choisie = (id) => ({ id, phrase: "p" });
const script = (numero, { choisies = [], autres = [], rien = [] }) => ({ numero, matiere: { choisies: choisies.map(choisie), autres_utiles: autres, sans_interet: rien }, accroches: [], versions: {} });
const ids = (c, n) => Array.from({ length: n }, (_, i) => `${c}-${i}`);
const fiches = [...ids("muet", 6), ...ids("petit", 4), ...ids("utile", 8)].map((id) => fiche(id, id.split("-")[0]));
const scripts = [script(2, { rien: fiches.map((f) => f.id) }), script(3, { autres: ["utile-3"], rien: ["muet-0"] }), { id: "L1-S1", texte: "ancien" }];
const suivis = ["muet", "petit", "utile", "jamais-vu"];

test("usage : une fiche jugée utile une seule fois a servi", () => {
  const u = usageDesFiches(scripts);
  assert.deepEqual([u.get("utile-3"), u.get("utile-1"), u.get("muet-0")], ["servie", "rien", "rien"]);
});

test("sortie proposée : 5 fiches regardées au moins, aucune n'a jamais servi, compte suivi seulement", () => {
  const p = sortiesProposees({ scripts, fiches, suivis, min: 5 });
  assert.deepEqual(p.map((x) => [x.compte, x.regardees, x.scripts]), [["muet", 6, 2]]);
  assert.match(p[0].raison, /6 fiches regardées pour 2 scripts, aucune n'a servi\. Surtout « Paires de vocabulaire », pour la cible langues/);
  assert.deepEqual(sortiesProposees({ scripts, fiches, suivis: ["petit"], min: 5 }), []);
  assert.match(rendreSorties(p).join("\n"), /@muet : 6 fiches[\s\S]*npm run veille:sortir -- muet oui/);
  assert.deepEqual(rendreSorties([]), []);
});

test("réponse de Romain : gardée avec sa raison ; un non attend 5 fiches de plus, un oui retire le compte", () => {
  const fichier = join(mkdtempSync(join(tmpdir(), "sorties-")), "relecture", "sorties-comptes.jsonl");
  const proposees = sortiesProposees({ scripts, fiches, suivis, min: 5 });
  assert.throws(() => repondre("utile", "oui", { proposees, fichier }), /n'est pas proposé/);
  assert.throws(() => repondre("muet", "peut-être", { proposees, fichier }), /oui ou non/);
  repondre("@muet", "non", { proposees, fichier, maintenant: new Date("2026-12-21T09:00:00Z") });
  const reponses = lireSorties("kairn", fichier);
  assert.deepEqual([reponses[0].le, reponses[0].reponse, reponses[0].regardees], ["2026-12-21", "non", 6]);
  assert.deepEqual(sortiesProposees({ scripts, fiches, suivis, reponses, min: 5 }), []);
  const onze = [...fiches, ...ids("muet", 11).slice(6).map((id) => fiche(id, "muet"))];
  assert.equal(sortiesProposees({ scripts: [script(2, { rien: onze.map((f) => f.id) })], fiches: onze, suivis: ["muet"], reponses, min: 5 }).length, 1);
  repondre("muet", "oui", { proposees, fichier });
  const sortis = comptesSortis(lireSorties("kairn", fichier));
  assert.deepEqual([...sortis], ["muet"]);
  assert.deepEqual(sansSortis({ comptes: suivis, comptes_refuses: ["x"] }, sortis), { comptes: ["petit", "utile", "jamais-vu"], comptes_refuses: ["x", "muet"] });
});
