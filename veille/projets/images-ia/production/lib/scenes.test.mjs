import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserScene, lireBlocs, lireScenes, lireTexteVoix, prompt } from "./scenes.mjs";

const MD = `# Vidéo

Angle : test.

## Script (texte de la voix)

Première phrase. Deuxième.
Troisième ligne ?

## Publication

- Titre : x

## Blocs communs

**P = scène avec la pie.** Références : a.

\`\`\`
Pie block.

Scene: {SCENE}
\`\`\`

**N = scène sans la pie.**

\`\`\`
No pie.

Scene: {SCENE}
\`\`\`

**Suffixe pour toutes les scènes**

\`\`\`
Common suffix.
\`\`\`

## Les images

| # | Type | Phrase | Scène |
|---|---|---|---|
| 01 | P | Première phrase. | A magpie. |
| 02 | N | Deuxième. | A door, "blank" sign. |
`;

test("lireBlocs / lireScenes / prompt : blocs P, N, suffixe et tableau", () => {
  const b = lireBlocs(MD);
  const s = lireScenes(MD);
  assert.deepEqual(s.map((x) => [x.numero, x.type]), [[1, "P"], [2, "N"]]);
  assert.equal(prompt(s[0], b), "Pie block.\n\nScene: A magpie.\n\nCommon suffix.");
  assert.equal(prompt(s[1], b), 'No pie.\n\nScene: A door, "blank" sign.\n\nCommon suffix.');
});

test("lireTexteVoix : une ligne par paragraphe, s'arrête à la section suivante", () => {
  assert.equal(lireTexteVoix(MD), "Première phrase. Deuxième.\n\nTroisième ligne ?");
});

test("lireScenes : numéros non contigus refusés", () => {
  assert.throws(() => lireScenes("| 01 | P | a | b |\n| 03 | N | c | d |"));
});

test("cadrage particulier : remplace la seule phrase Framing du suffixe", () => {
  const f = "```";
  const md = [
    "## Blocs communs", "", "**P = a**", "", f, "P {SCENE}", f, "", "**N = b**", "", f, "N {SCENE}", f, "",
    "**Suffixe**", "", f, "Framing: medium-wide shot, lots of space. Nothing cut. No text.", f, "",
    "| 01 | P | a | Scene one. |", "| 02 | N | b | Scene two. |", "",
    "## Cadrages particuliers", "", "| # | Cadrage |", "|---|---|", "| 02 | Framing: waist-up shot. |", "",
  ].join("\n");
  const b = lireBlocs(md);
  const s = lireScenes(md);
  assert.equal(prompt(s[0], b), "P Scene one.\n\nFraming: medium-wide shot, lots of space. Nothing cut. No text.");
  assert.equal(prompt(s[1], b), "N Scene two.\n\nFraming: waist-up shot. Nothing cut. No text.");
});

test("blocs v2 : fond [DÉCOR] / [FOND UNI], cadrage par défaut ou serré (waist-up), suffixe", () => {
  const f = "```";
  const md = [
    "## Blocs communs", "", "**P = a**", "", f, "P Scene: {SCENE}", f, "", "**N = b**", "", f, "N Scene: {SCENE}", f, "",
    "**Décor** : x", "", f, "DECOR.", f, "", "**Fond uni** : y", "", f, "UNI.", f, "",
    "**Cadrage** par défaut", "", f, "Framing: wide.", f, "", "**Cadrage serré** (z)", "", f, "Framing: waist-up.", f, "",
    "**Suffixe**", "", f, "SUFFIX.", f, "",
    "| 01 | P | a | [DÉCOR] in a shop, the magpie points. |", "| 02 | P | b | waist-up [FOND UNI] the magpie winks. |", "| 03 | N | c | A plain door. |", "",
  ].join("\n");
  const b = lireBlocs(md);
  const s = lireScenes(md);
  assert.equal(prompt(s[0], b), "P Scene: In a shop, the magpie points.\n\nDECOR.\n\nFraming: wide.\n\nSUFFIX.");
  assert.equal(prompt(s[1], b), "P Scene: The magpie winks.\n\nUNI.\n\nFraming: waist-up.\n\nSUFFIX.");
  assert.equal(prompt(s[2], b), "N Scene: A plain door.\n\nFraming: wide.\n\nSUFFIX.");
  assert.deepEqual(analyserScene("[FOND UNI] waist-up, the magpie"), { fond: "fond-uni", serre: true, texte: "The magpie" });
});
