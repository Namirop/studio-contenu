import assert from "node:assert/strict";
import { test } from "node:test";
import { aUnRole, cheminsCites, docsARelire, ecartsDeTenue, estCouvert, scriptsCites } from "./docs.mjs";

test("docs : motifs de la carte (fichier, dossier, segment)", () => {
  assert.ok(estCouvert("moteur/lib/chemins.mjs", "moteur/lib/chemins.mjs"));
  assert.ok(estCouvert("moteur/lib/sources/tiktok.mjs", "moteur/lib/"));
  assert.ok(estCouvert("moteur/projets/kairn/config.json", "moteur/projets/*/config.json"));
  assert.ok(!estCouvert("moteur/lib/chemins.mjs.bak", "moteur/lib/chemins.mjs"));
});

test("docs : un doc à relire si un chemin couvert change sans lui", () => {
  const carte = { "README.md": ["moteur/veille.mjs"], "docs/regles/couts.md": ["kairn/config.json"] };
  assert.deepEqual(docsARelire(["moteur/veille.mjs"], carte), [{ doc: "README.md", aCauseDe: ["moteur/veille.mjs"] }]);
  assert.deepEqual(docsARelire(["moteur/veille.mjs", "README.md"], carte), []);
});

test("docs : chemins cités, gabarits et chemins relatifs ignorés", () => {
  const t = "Voir `moteur/lib/chemins.mjs`, `kairn/sorties/<langue>/` et `lib/sources/tiktok.mjs`, puis `README.md`.";
  assert.deepEqual(cheminsCites(t).sort(), ["README.md", "moteur/lib/chemins.mjs"]);
});

test("docs : scripts npm cités", () => {
  assert.deepEqual(scriptsCites("lancer `npm run docs:check` puis npm test et npm run sauvegarde").sort(), ["docs:check", "sauvegarde"]);
});

test("docs : tenue (lignes, caractères hors tableaux, histoire)", () => {
  const texte = "---\nrole: x\n---\n# T\n" + "a".repeat(130) + "\n| " + "b".repeat(200) + " |\nDésormais on fait ça.\n";
  const e = ecartsDeTenue(texte, { maxLignes: 3, maxCaracteres: 120, auPresent: true });
  assert.ok(e.some((x) => x.includes("lignes (max 3)")));
  assert.ok(e.some((x) => x.startsWith("ligne 2 : 130")));
  assert.ok(!e.some((x) => x.startsWith("ligne 3 :")));
  assert.ok(e.some((x) => x.includes("désormais")));
});

test("docs : en-tête role:", () => {
  assert.ok(aUnRole("---\nrole: aiguillage\n---\n# x"));
  assert.ok(!aUnRole("# x\nrole: pas dans un frontmatter"));
});
