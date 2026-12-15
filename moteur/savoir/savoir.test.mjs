import assert from "node:assert/strict";
import { nosComptes } from "../lib/compte.mjs";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { RACINE_STUDIO } from "../lib/chemins.mjs";
import { champsInterdits, verifier } from "./check.mjs";
import { cheminContenu, ecrireContenu } from "./ecrire.mjs";
import { EN_TETE, empreinte, fusionner, lireFiche, rendreCorps, rendreFiche } from "./fiche.mjs";
import { construireIndex, ecrireIndex, listerFiches, MAX_LIGNES } from "./index.mjs";
import { parolesACiter } from "./importer.mjs";

const corps = rendreCorps({ "Pourquoi il gagne": "×8", "Déroulé": "- 0 s : accroche", "Ce qu'on en tire": "- hook", "Paroles de spectateurs": "- « bien »" });
const donnees = (id = "tiktok-1", extra = {}) => ({
  type: "contenu", id, plateforme: "tiktok", format: "video", url: `https://www.tiktok.com/@a/video/${id.split("-")[1]}`,
  createur: "a", langue: "fr", domaine: "apprentissage", cible: "langues", publie_le: "2026-09-01", vu_le: "2026-09-30",
  gagnant: { type: "portee", statut: "confirme", ratio: 8, base: 30, critere: 3 },
  releves: [{ le: "2026-09-30", vues: 100, likes: 1, partages: 1, enregistrements: 1, abonnes: 10 }],
  patterns: { hook: "question", structure: "liste", format: "face-camera", traits: [], public: "large", promesse: null, ouverture: null },
  etiquettes: { hook: "Q", structure: "L", format: "F" }, hook: "Une question ?", texte_ecran: null, duree_s: 30, decouvert_par: "grosse-passe",
  ...extra,
});

/** Base de savoir temporaire avec la vraie grille du domaine. */
function racineTemp() {
  const r = mkdtempSync(join(tmpdir(), "savoir-"));
  mkdirSync(join(r, "domaines", "apprentissage"), { recursive: true });
  cpSync(join(RACINE_STUDIO, "savoir", "domaines", "apprentissage", "grille.yaml"), join(r, "domaines", "apprentissage", "grille.yaml"));
  return r;
}

test("fiche : rendue puis relue à l'identique, en-tête et empreinte du corps", () => {
  const texte = rendreFiche(donnees(), corps);
  const f = lireFiche(texte);
  assert.equal(f.enTete, true);
  assert.equal(f.donnees.id, "tiktok-1");
  assert.equal(f.donnees.empreinte, empreinte(f.corps));
  assert.equal(f.sections["Déroulé"], "- 0 s : accroche");
  assert.ok(texte.startsWith(`---\n${EN_TETE}\n`));
});

test("fusion : un relevé ajouté ne réécrit pas le reste, un même jour est remplacé", () => {
  const a = { donnees: donnees(), corps };
  const b = { donnees: { ...donnees(), releves: [{ le: "2026-10-02", vues: 300, likes: 2, partages: 2, enregistrements: 2, abonnes: 10 }] } };
  const f = fusionner(a, b);
  assert.deepEqual(f.donnees.releves.map((r) => r.le), ["2026-09-30", "2026-10-02"]);
  assert.equal(f.corps, corps);
});

test("écriture : refuse une fiche invalide avant d'écrire, fusionne une fiche existante", () => {
  const r = racineTemp();
  assert.throws(() => ecrireContenu({ donnees: donnees("tiktok-2", { gagnant: { type: "viral" } }), corps }, r), /invalide/);
  ecrireContenu({ donnees: donnees(), corps }, r);
  ecrireContenu({ donnees: { ...donnees(), releves: [{ le: "2026-10-09", vues: 900, likes: 9, partages: 9, enregistrements: 9, abonnes: 12 }] }, corps }, r);
  const f = lireFiche(readFileSync(cheminContenu(donnees(), r), "utf8"));
  assert.equal(f.donnees.releves.length, 2);
});

test("check : une base propre passe ; chaque règle attrape son écart", () => {
  const r = racineTemp();
  ecrireContenu({ donnees: donnees(), corps }, r);
  const avant = verifier(r);
  assert.equal(avant.length, 4);
  assert.ok(avant.every((e) => /index absent/.test(e.ecart)));
  ecrireIndex(r);
  assert.deepEqual(verifier(r), []);

  const chemin = cheminContenu(donnees(), r);
  const texte = readFileSync(chemin, "utf8");
  writeFileSync(chemin, texte.replace("- « bien »", "- « retouché à la main »"));
  assert.ok(verifier(r).some((e) => /empreinte différente \(8\)/.test(e.ecart)));
  writeFileSync(chemin, texte.replace(`${EN_TETE}\n`, ""));
  assert.ok(verifier(r).some((e) => /en-tête/.test(e.ecart)));
  writeFileSync(chemin, rendreFiche(donnees("tiktok-1", { cible: "inconnue", patterns: { ...donnees().patterns, hook: "fantome" } }), corps.replace("- « bien »", "voir [x](absente.md)")));
  const ecarts = verifier(r).map((e) => e.ecart).join("\n");
  assert.match(ecarts, /cible « inconnue »/);
  assert.match(ecarts, /famille de hook « fantome »/);
  assert.match(ecarts, /lien mort : absente.md/);
  // Les stats de nos comptes n'entrent jamais dans la base partagée.
  const [nous] = nosComptes().keys();
  writeFileSync(chemin, rendreFiche(donnees("tiktok-1", { createur: `@${nous.toUpperCase()}` }), corps));
  assert.ok(verifier(r).some((e) => /notre compte/.test(e.ecart)));
});

test("check : section vide, nom de fichier et champ interdit", () => {
  const r = racineTemp();
  const vide = rendreCorps({ "Pourquoi il gagne": "×8", "Déroulé": "", "Ce qu'on en tire": "x", "Paroles de spectateurs": "y" });
  const chemin = join(r, "domaines", "apprentissage", "langues", "autre-nom.md");
  mkdirSync(join(r, "domaines", "apprentissage", "langues"), { recursive: true });
  writeFileSync(chemin, rendreFiche(donnees(), vide));
  ecrireIndex(r);
  const ecarts = verifier(r).map((e) => e.ecart).join("\n");
  assert.match(ecarts, /section « Déroulé » manquante ou vide/);
  assert.match(ecarts, /nom de fichier différent/);
  assert.deepEqual(champsInterdits({ a: { cout: 1 }, vues_nous: 2 }), ["a.cout", "vues_nous"]);
});

test("index : une ligne par fiche, la plus récente en tête ; découpe par trimestre au-delà du maximum", () => {
  const fiches = [donnees("tiktok-1", { publie_le: "2026-07-01" }), donnees("tiktok-2", { publie_le: "2026-09-01" })].map((d) => ({ donnees: d }));
  const idx = construireIndex(fiches, "/s");
  const cible = idx.get(join("/s", "domaines", "apprentissage", "langues", "index.md"));
  assert.ok(cible.indexOf("tiktok-2") < cible.indexOf("tiktok-1"));
  const beaucoup = Array.from({ length: MAX_LIGNES }, (_, i) => ({ donnees: donnees(`tiktok-${i + 10}`, { publie_le: i % 2 ? "2026-02-01" : "2026-08-01" }) }));
  const decoupe = construireIndex(beaucoup, "/s");
  assert.ok(decoupe.has(join("/s", "domaines", "apprentissage", "langues", "index-2026-T1.md")));
  assert.ok(decoupe.has(join("/s", "domaines", "apprentissage", "langues", "index-2026-T3.md")));
  assert.ok([...decoupe.values()].every((t) => t.split("\n").length <= MAX_LIGNES + 1));
});

test("paroles : les plus aimées, ni trop courtes, ni sans lettres", () => {
  const p = parolesACiter([{ texte: "😳😳😳😳😳😳😳😳😳😳😳😳😳😳😳😳", likes: 99 }, { texte: "memoire", likes: 50 }, { texte: "je vais essayer ce soir, merci", likes: 2 }, { texte: "trop bien expliqué vraiment", likes: 7 }]);
  assert.deepEqual(p.map((x) => x.likes), [7, 2]);
  assert.equal(listerFiches(join(tmpdir(), "absent-savoir")).length, 0);
});
