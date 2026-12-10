import assert from "node:assert/strict";
import { test } from "node:test";
import { contientChiffre, controlerHook, decouperTitre, finPremierePhrase, hookV2Actif, lireTitreEcran, numeroVideo, premierePhrase } from "./hook.mjs";

const md = (entete) => `# Vidéo 6\n\n${entete}\n\n## Script\n\nTexte.\n\n| # | Type | Phrase | Scène |\n|---|---|---|---|\n| 01 | P | Ton avion a eu du retard ? | [DÉCOR] An airport. |\n`;
const scenes = (s1) => [{ numero: 1, type: "P", phrase: "x", scene: s1 }];

test("lireTitreEcran : sous « ## En-tête » en liste à puces", () => {
  const m = ["# Vidéo 6", "", "## En-tête", "- angle : révélation", "- titre_ecran : TON PROPRIO GARDE TA CAUTION ?", "- durée : 62 s", "", "## Script", "", "Texte."].join("\n");
  assert.equal(lireTitreEcran(m), "TON PROPRIO GARDE TA CAUTION ?");
});

test("lireTitreEcran : champ d'en-tête, gras et guillemets tolérés, absent → null", () => {
  assert.equal(lireTitreEcran(md("titre_ecran : TON VOL A EU DU RETARD ?")), "TON VOL A EU DU RETARD ?");
  assert.equal(lireTitreEcran(md("- **titre_ecran** : « Ton vol a eu du retard ? »")), "Ton vol a eu du retard ?");
  assert.equal(lireTitreEcran(md("Angle : révélation")), null);
});

test("decouperTitre : majuscules, deux lignes équilibrées, la question ne finit pas la ligne 1", () => {
  assert.deepEqual(decouperTitre("Ton vol a eu du retard ?").lignes, ["TON VOL A EU", "DU RETARD ?"]);
  assert.deepEqual(decouperTitre("Prime ?").lignes, ["PRIME ?"]);
});

test("premierePhrase et finPremierePhrase", () => {
  assert.equal(premierePhrase("Ton avion a eu du retard ? La compagnie te doit."), "Ton avion a eu du retard ?");
  const al = { characters: [..."Ton avion ? Oui."], character_end_times_seconds: [...Array(15)].map((_, i) => i * 0.1) };
  assert.equal(finPremierePhrase(al), 1);
  assert.equal(finPremierePhrase({ characters: [..."Sans point"], character_end_times_seconds: [] }), null);
});

test("contientChiffre : chiffres, devises, nombres en lettres ; articles « un/une » exclus", () => {
  assert.equal(contientChiffre("TON VOL A EU 3 H DE RETARD"), true);
  assert.equal(contientChiffre("250 € ?"), true);
  assert.equal(contientChiffre("trois astuces"), true);
  assert.equal(contientChiffre("UN DROIT OUBLIÉ ?"), false);
});

test("controlerHook : titre conforme, phrase de 7 à 10 mots, scène en situation → rien à signaler", () => {
  const r = controlerHook({ md: md("titre_ecran : TON VOL A EU DU RETARD ?"), texte: "Ton avion a eu du retard ? La compagnie te doit de l'argent.", scenes: scenes("[DÉCOR] A hall.") });
  assert.deepEqual(r.erreurs, []);
  assert.equal(r.avertissements.length, 0); // 1re phrase de 6 mots : sous la cible (7 à 10), aucun avertissement
  const bon = controlerHook({ md: md("titre_ecran : TON VOL A EU DU RETARD ?"), texte: "Ton avion a eu du retard hier soir à Paris ? Voilà.", scenes: scenes("[DÉCOR] A hall.") });
  assert.deepEqual(bon, { erreurs: [], avertissements: [] });
});

test("controlerHook : scène 1 en [FOND UNI], titre à chiffre, titre trop long, titre absent → erreurs ; phrase > 12 mots → avertissement", () => {
  const r = controlerHook({ md: md("titre_ecran : 3 HEURES DE RETARD ?"), texte: "Si ton avion a eu du retard à l'aéroport hier soir, la compagnie te doit peut-être de l'argent.", scenes: scenes("[FOND UNI] The magpie.") });
  assert.ok(r.erreurs.some((e) => /chiffre/.test(e)));
  assert.ok(r.erreurs.some((e) => /FOND UNI/.test(e)));
  assert.ok(r.avertissements.some((e) => /> 12/.test(e)));
  const long = controlerHook({ md: md("titre_ecran : un deux mots trop longs pour un titre de neuf mots ici"), texte: "Court ?", scenes: scenes("[DÉCOR] x") });
  assert.ok(long.erreurs.some((e) => /mots \(> 8\)/.test(e)));
  assert.ok(controlerHook({ md: md("Angle"), texte: "Court ?", scenes: scenes("[DÉCOR] x") }).erreurs.some((e) => /titre_ecran absent/.test(e)));
});

test("controlerHook : chiffre écrit dans une scène d'accroche → avertissement ; « no numbers » toléré", () => {
  const ok = controlerHook({ md: md("titre_ecran : TEST ?"), texte: "Ton avion a eu du retard hier soir à Paris ? Voilà.", scenes: scenes("[DÉCOR] A hall. No text, no numbers.") });
  assert.deepEqual(ok.avertissements, []);
  const ko = controlerHook({ md: md("titre_ecran : TEST ?"), texte: "Ton avion a eu du retard hier soir à Paris ? Voilà.", scenes: scenes("[DÉCOR] A hall with a sign reading 250 euros.") });
  assert.ok(ko.avertissements.some((a) => /chiffre/.test(a)));
});

test("hookV2Actif : vidéos 1 à 5 gardent l'ancien comportement ; --hook force", () => {
  const cfg = { hook_v2: true };
  assert.equal(hookV2Actif({ cfg, dossier: "video-05-retard-avion", md: md("Angle") }), false);
  assert.equal(hookV2Actif({ cfg, dossier: "video-06-x", md: md("Angle") }), true);
  assert.equal(hookV2Actif({ cfg, dossier: "video-05-x", md: md("titre_ecran : TEST ?") }), true);
  assert.equal(hookV2Actif({ cfg: { hook_v2: false }, dossier: "video-06-x", md: md("titre_ecran : TEST ?") }), false);
  assert.equal(hookV2Actif({ cfg: { hook_v2: false }, dossier: "video-05-x", md: md("Angle"), force: "v2" }), true);
  assert.equal(numeroVideo("video-12-abc"), 12);
});
