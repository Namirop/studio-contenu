import assert from "node:assert/strict";
import { test } from "node:test";

import { apparitions, comparerSeuils, etiqueter, perennite, rendrePerennite } from "./perennite.mjs";

const S = { createurs_min: 3, duree_tendance_mois: 3, duree_durable_mois: 9 };
const app = (createur, publie_le) => ({ createur, publie_le });
let n = 0;
const fiche = (createur, publie_le, champs = {}) => ({
  type: "contenu", id: `tiktok-${++n}`, plateforme: "tiktok", format: "video", createur, langue: "fr", cible: "langues", publie_le,
  patterns: { hook: "promesse", structure: "liste", format: "face-camera" }, etiquettes: { hook: "Secret", structure: "Liste" }, ...champs,
});

test("sous le minimum de créateurs : non tranché, n sur N, même avec beaucoup de gagnants", () => {
  assert.deepEqual(etiqueter([app("a", "2025-01-01"), app("a", "2026-06-01"), app("b", "2026-06-01")], S), { etiquette: null, raison: "2 sur 3 créateurs" });
});

test("durable et tendance selon la durée, rien entre les deux", () => {
  assert.equal(etiqueter([app("a", "2025-01-01"), app("b", "2025-01-10"), app("c", "2026-01-01"), app("d", "2026-01-05")], S).etiquette, "durable");
  assert.equal(etiqueter([app("a", "2026-05-01"), app("b", "2026-05-20"), app("c", "2026-06-10")], S).etiquette, "tendance");
  assert.match(etiqueter([app("a", "2026-01-01"), app("b", "2026-01-02"), app("c", "2026-06-10")], S).raison, /mois, entre les deux seuils/);
});

test("une étiquette qui ne tient qu'à un créateur n'est pas donnée, et il est nommé", () => {
  const r = etiqueter([app("ancien", "2024-05-01"), app("b", "2026-05-20"), app("c", "2026-06-10")], S);
  assert.deepEqual(r, { etiquette: null, raison: "durable seulement avec ancien" });
});

test("les lignes d'une série et d'une recette comptent à leur date ; la matière douteuse jamais ; pas de double", () => {
  const ligne = (id, publie_le, x = {}) => ({ id, publie_le, format: "video", ...x });
  const a = apparitions([
    fiche("a", "2026-01-01", { id: "tiktok-900" }), fiche("b", "2026-01-02", { matiere_douteuse: "inventée" }),
    fiche("c", "2026-03-01", { type: "serie", contenus: [ligne("tiktok-901", "2026-02-01"), ligne("tiktok-900", "2026-01-01")] }),
    { ...fiche(undefined, "2026-04-01", { type: "recette", contenus: [ligne("tiktok-902", "2026-04-01", { createur: "d" })] }) },
  ]);
  assert.deepEqual(a.map((x) => [x.id, x.createur, x.publie_le]), [["tiktok-900", "a", "2026-01-01"], ["tiktok-901", "c", "2026-02-01"], ["tiktok-902", "d", "2026-04-01"]]);
});

test("la page dit sa limite et compte à part les recettes d'un seul créateur", () => {
  const donnees = [fiche("a", "2025-01-01"), fiche("b", "2025-01-10"), fiche("c", "2026-01-01"), fiche("d", "2026-01-05"), fiche("a", "2026-02-01", { etiquettes: { hook: "Quiz", structure: "Jeu" } })];
  const p = perennite(donnees, S);
  assert.equal(p.recettes[0].etiquette, "durable");
  const page = rendrePerennite("essai", p, S);
  assert.match(page, /pas la naissance du pattern/);
  assert.match(page, /\| promesse \| 5 \| 4 \| tiktok \| 2025-01-01 \| 2026-02-01 \| \*\*durable\*\* \|/);
  assert.match(page, /1 autres? recettes? n'ont? qu'un créateur/);
  assert.deepEqual(comparerSeuils(donnees, [S])[0].recettes, [1, 0, 1]);
});
