import assert from "node:assert/strict";
import { test } from "node:test";
import { alignerJetons, lirePolicesApp, lireVariablesCss } from "./jetons-app.mjs";

const CSS = ":root {\n  --surface-papier: #EEF5F7;\n  --stone-900: #0d2236;\n  --jeton: color-mix(in oklab, var(--stone-900) 7%, transparent);\n}";
const POLICES = `export const policeDisplay = Bricolage_Grotesque({ subsets: ["latin"] });
export const policeTexte = localFont({ src: [{ path: "./fonts/Satoshi-400.woff2", weight: "400" }] });`;
const jetons = () => ({
  source: {
    couleurs: { "science.papier": "--surface-papier", "science.filet": { jeton: "--stone-900", alpha: 0.14 }, "memo.noir": { jeton: "--stone-900", format: "rgb" } },
    polices: { roles: { titre: "display", corps: "texte" }, familles: { Bricolage_Grotesque: "Bricolage", Satoshi: "Satoshi" } },
  },
  polices: { titre: "Bricolage", corps: "Inter" },
  memo: { couleurs: { noir: "0, 0, 0" } },
  science: { couleurs: { papier: "#eef5f7" } },
});

test("variables CSS hexadécimales seulement, en minuscules", () => {
  assert.deepEqual(lireVariablesCss(CSS), { "--surface-papier": "#eef5f7", "--stone-900": "#0d2236" });
});

test("polices de l'app par rôle, Google et locale", () => {
  assert.deepEqual(lirePolicesApp(POLICES), { display: "Bricolage_Grotesque", texte: "Satoshi" });
});

test("aligne couleurs (hex, rgba, rgb) et polices, et liste les écarts", () => {
  const { jetons: j, ecarts } = alignerJetons(jetons(), CSS, POLICES);
  assert.equal(j.science.couleurs.papier, "#eef5f7");
  assert.equal(j.science.couleurs.filet, "rgba(13, 34, 54, 0.14)");
  assert.equal(j.memo.couleurs.noir, "13, 34, 54");
  assert.equal(j.polices.corps, "Satoshi");
  assert.equal(ecarts.length, 3);
});

test("refuse un jeton absent ou une police que le studio n'a pas", () => {
  const j = jetons();
  j.source.couleurs["science.papier"] = "--inconnu";
  assert.throws(() => alignerJetons(j, CSS, POLICES), /--inconnu/);
  assert.throws(() => alignerJetons(jetons(), CSS, POLICES.replace("Bricolage_Grotesque", "Inter")), /Inter/);
});
