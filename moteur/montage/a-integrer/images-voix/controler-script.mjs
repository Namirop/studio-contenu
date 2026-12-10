// Contrôle d'un script.md selon la spécification du hook v2 (lib/hook.mjs), sans rien générer ni dépenser.
//   node controler-script.mjs --video <dossier> [--script <fichier>]
// Erreurs (code de sortie 1) : titre_ecran absent / > 8 mots / avec un chiffre, scène 1 en [FOND UNI].
// Avertissements : 1re phrase de la voix > 12 mots (cible 7 à 10), chiffre écrit dans une scène d'accroche.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lireScript } from "./lib/calage.mjs";
import { controlerHook, premierePhrase } from "./lib/hook.mjs";
import { lireScenes } from "./lib/scenes.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : undefined);
const video = arg("video");
if (!video) throw new Error("Usage : node controler-script.mjs --video <dossier> [--script <fichier>]");
const md = readFileSync(join(ICI, video, arg("script") ?? "script.md"), "utf8");
const { texte } = lireScript(md);
const r = controlerHook({ md, texte, scenes: lireScenes(md) });
console.log(`1re phrase : « ${premierePhrase(texte)} »`);
for (const a of r.avertissements) console.log(`AVERTISSEMENT ${a}`);
for (const e of r.erreurs) console.log(`ERREUR ${e}`);
if (!r.erreurs.length && !r.avertissements.length) console.log("OK : hook v2 conforme.");
process.exitCode = r.erreurs.length ? 1 : 0;
