import assert from "node:assert/strict";
import { test } from "node:test";
import { calerImages, ecrans, lireScript, minuterEcrans, motsDepuis, reperer } from "./calage.mjs";

// Alignement factice : 0,05 s par caractère
const aligner = (texte) => {
  const characters = [...texte];
  return {
    characters,
    character_start_times_seconds: characters.map((_, i) => i * 0.05),
    character_end_times_seconds: characters.map((_, i) => (i + 1) * 0.05),
  };
};

const MD = `# Vidéo

## Script

> Il y a de l'argent qui dort. Personne ne viendra.
>
> Mais voilà le piège : il part.

**Légende** : x

## Les prompts

### 1. Il y a de l'argent
### 2. qui dort
### 3. (suite)
### 4. Mais voilà le piège
`;

test("lireScript : texte des citations, prompts et suites", () => {
  const { texte, prompts } = lireScript(MD);
  assert.equal(texte, "Il y a de l'argent qui dort. Personne ne viendra.\n\nMais voilà le piège : il part.");
  assert.deepEqual(prompts.map((p) => p.suite), [false, false, true, false]);
});

test("reperer : insensible aux accents, à la casse et à la ponctuation, dans l'ordre", () => {
  const al = aligner("Mais voilà le piège : là-bas, l'argent.");
  const [a, b] = reperer(al, ["mais voila le piege", "la-bas l'argent"]);
  assert.equal(al.characters[a.debut], "M");
  assert.equal(al.characters.slice(b.debut, b.fin + 1).join(""), "là-bas, l'argent");
  assert.throws(() => reperer(al, ["absent"]));
});

test("calerImages : suites à parts égales, couverture continue, fin tenue, alertes", () => {
  const { texte, prompts } = lireScript(MD);
  const al = aligner(texte);
  const finVoix = texte.length * 0.05;
  const r = calerImages({ al, prompts, finVoix, fps: 30, finTenue: 2.5, dureeMin: 0.8, dureeMax: 3.5 });
  assert.equal(r.images.length, 4);
  assert.equal(r.images[0].debut, 0);
  r.images.forEach((im, i) => r.images[i + 1] && assert.equal(im.debut + im.frames, r.images[i + 1].debut));
  assert.equal(r.images.at(-1).debut + r.images.at(-1).frames, r.totalFrames);
  assert.equal(r.totalFrames, Math.round((finVoix + 2.5) * 30));
  assert.ok(Math.abs(r.images[1].frames - r.images[2].frames) <= 1); // « qui dort » + sa suite
  assert.ok(r.alertes.some((a) => a.includes("Personne ne viendra")));
});

test("motsDepuis : ponctuation isolée rattachée au mot précédent", () => {
  const mots = motsDepuis(aligner("le piège : là-bas"));
  assert.deepEqual(mots.map((m) => m.texte), ["le", "piège:", "là-bas"]);
});

test("ecrans : 1 à 3 mots, coupure aux ponctuations, pas de mot faible en fin d'écran", () => {
  const mots = motsDepuis(aligner("Il y a peut-être de l'argent à ton nom qui dort quelque part. Et personne."));
  const g = ecrans(mots, { motsMax: 3, caracteresMax: 14 });
  for (const e of g) {
    assert.ok(e.length >= 1 && e.length <= 3);
    if (e.length > 1) assert.ok(!["de", "à", "ton", "et", "qui"].includes(e.at(-1).texte.toLowerCase()));
  }
  assert.ok(g.some((e) => e.at(-1).texte === "part."));
  const t = minuterEcrans(g, { tenue: 0.5, finVideo: 99 });
  t.forEach((e, i) => t[i + 1] && assert.ok(e.fin <= t[i + 1].debut));
  assert.equal(t.at(-1).fin, 99);
});

test("calerImages : durée minimale — suites écartées d'abord, puis phrase trop courte couverte par sa voisine", () => {
  const md = `## Script

> Un long début de phrase qui dure. Court. Encore une phrase assez longue pour finir.

### 1. Un long début de phrase qui dure
### 2. (suite)
### 3. (suite)
### 4. Court
### 5. Encore une phrase assez longue pour finir
`;
  const { texte, prompts } = lireScript(md);
  const al = aligner(texte);
  const r = calerImages({ al, prompts, finVoix: texte.length * 0.05, fps: 30, finTenue: 2.5, dureeMin: 1.5, dureeMax: 3.5, avanceMax: 0.2 });
  for (const im of r.images) assert.ok(im.frames >= 45, `image ${im.numero} : ${im.frames} frames`);
  assert.deepEqual(r.ecartees.map((e) => [e.numero, e.raison]), [[2, "suite"], [3, "suite"], [4, "phrase trop courte"]]);
  r.images.forEach((im, i) => r.images[i + 1] && assert.equal(im.debut + im.frames, r.images[i + 1].debut));
  assert.equal(r.images.at(-1).debut + r.images.at(-1).frames, r.totalFrames);
});

test("calerImages : tenirJusqua (hook v2) — 1re image tenue, suites écartées, la suivante commence après", () => {
  const { texte, prompts } = lireScript(MD);
  const al = aligner(texte);
  const finVoix = texte.length * 0.05;
  const tenir = 1.4; // la 1re image doit tenir 1,4 s au moins, au-delà du début de « qui dort » (0,9 s)
  const r = calerImages({ al, prompts, finVoix, fps: 30, finTenue: 2.5, dureeMin: 0.8, dureeMax: 3.5, tenirJusqua: tenir });
  assert.equal(r.images[0].debut, 0);
  assert.ok(r.images[0].frames >= Math.round(tenir * 30));
  assert.ok(r.images[1].debut >= Math.round(tenir * 30));
  r.images.forEach((im, i) => r.images[i + 1] && assert.equal(im.debut + im.frames, r.images[i + 1].debut));
  assert.equal(r.images.at(-1).debut + r.images.at(-1).frames, r.totalFrames);
  // sans tenirJusqua : comportement inchangé
  const avant = calerImages({ al, prompts, finVoix, fps: 30, finTenue: 2.5, dureeMin: 0.8, dureeMax: 3.5 });
  assert.ok(avant.images[0].frames < Math.round(tenir * 30));
});
