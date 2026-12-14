import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { aRetranscrire, chiffrer, remplacer } from "./retranscrire.mjs";

const bloc = [{ start: 0, end: 29, text: "Une phrase. Puis une autre phrase." }];
const fins = [{ start: 0, end: 4, text: "Une phrase." }, { start: 4, end: 29, text: "x" }].map((s, i) => (i ? { start: 4, end: 9, text: "Puis une autre phrase." } : s));

test("à refaire : fiches vidéo détaillées, saines, dont la transcription est en blocs", () => {
  const d = mkdtempSync(join(tmpdir(), "retranscrire-"));
  const fiche = (id, o = {}, transcription = bloc) => { writeFileSync(join(d, `${id}.json`), JSON.stringify({ transcription })); return { donnees: { type: "contenu", format: "video", id: `tiktok-${id}`, duree_s: 40, ...o } }; };
  const fiches = [fiche("1"), fiche("2", {}, fins), fiche("3", { matiere_douteuse: "inventée" }), fiche("4", { format: "carrousel" }), fiche("5", { type: "serie" }), fiche("6", { duree_s: null })];
  const de = (id) => join(d, `${id}.json`);
  assert.deepEqual(aRetranscrire(fiches, de).map((x) => [x.id, x.duree]), [["1", 40], ["6", 60]]);
  assert.deepEqual(aRetranscrire(fiches, de, ["6"]).map((x) => x.id), ["6"]);
  assert.deepEqual(aRetranscrire(fiches, () => null), []);
});

test("coût : au mieux apidojo et OpenRouter, au pire le secours pour tout, un run par dix vidéos", () => {
  const couts = { openrouterSttUsdParHeure: 0.1, groqUsdParHeure: 0.2, apifyTiktok: { apidojo: { parVideo: 0.001 }, clockworks: { parVideo: 0.01, parRun: 0.5 }, telechargement: 0.002 } };
  const c = chiffrer(11, 3600, couts);
  assert.ok(Math.abs(c.mini - 0.111) < 1e-9 && Math.abs(c.maxi - (11 * 0.013 + 1 + 0.2)) < 1e-9, JSON.stringify(c));
});

test("remplacement : l'ancienne transcription est gardée ; vide, grossière ou trouée, la nouvelle est refusée", () => {
  const m = { transcription: bloc, texte_complet: "ancien", duree_s: 29 };
  assert.deepEqual(remplacer(m, fins).matiere, { transcription: fins, transcription_avant: bloc, texte_complet: "Une phrase. Puis une autre phrase.", duree_s: 29 });
  assert.ok(!("texte_complet" in remplacer({ transcription: bloc }, fins).matiere));
  for (const [t, motif] of [[null, /pas de transcription/], [bloc, /toujours en blocs/], [fins.slice(0, 1), /plus courte/]]) assert.match(remplacer(m, t).refus, motif);
});
