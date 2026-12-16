---
role: Du rush à la vidéo montée en une commande ; corriger plan.json, changer de DA, ce que la commande garantit.
---

# Monter une vidéo face caméra

## La commande

```bash
npm run monter -- 2                     # tout, du rush à la vidéo
npm run monter -- 2 --plan              # s'arrête au plan, avant le rendu
npm run monter -- 2 --forcer 6:2        # garde la prise 2 de la ligne 6
npm run monter -- 2 --replan            # repropose un plan ; l'ancien est gardé à côté
npm run monter -- 2 --nettoyer          # supprime travail/, qui se refait
```

Le premier appel crée `kairn/videos/<n>/` avec un `script.md` à remplir. Le rush va dans `rush/` ; plusieurs fichiers
sont mis bout à bout dans l'ordre de leurs noms. `--rush <fichier>` lit un rush rangé ailleurs.

À installer une fois : `npm ci --prefix kairn/montage/remotion`, `pip install numpy pillow onnxruntime`, et dans
`kairn/montage/modeles/` (hors git) les modèles `rvm_resnet50_fp32.onnx` et `rvm_mobilenetv3_fp32.onnx` du dépôt
PeterL1n/RobustVideoMatting.

La vidéo sort dans `sortie/video2-v1.mp4`, puis `-v2` : un rendu n'en écrase jamais un autre. À côté, une planche
montre chaque ligne sous l'interface de YouTube, TikTok et Instagram ; aucun texte ne doit toucher le rouge.

En cas d'échec, relancer la même commande : elle reprend à l'étape, et pour le rendu à la ligne, où elle s'est arrêtée.
Après une correction de `plan.json`, seules les lignes touchées sont refaites. Coût : 0 $, la transcription passe par le
quota gratuit de Groq.

## Corriger plan.json

La commande propose le plan une fois et ne réécrit ensuite que les textes jamais retouchés, quand la prise change.

| Champ d'une ligne | Ce qu'on y met |
|---|---|
| `texte` | les sous-titres ; corriger un mot, sans en ajouter ni en enlever |
| `motCle` | le mot surligné, ou `null` |
| `cadrage` | `normal`, `serre`, ou un nombre comme `1.2` |
| `visuel` | un des quatre types ci-dessous, ou `null` |

```json
{ "type": "titre", "mots": [{ "texte": "Stop", "sur": "stop" }, { "texte": "tout", "sur": "tout", "accent": true }] }
{ "type": "capture", "captures": [{ "ecran": "depot", "sur": "colles" }] }
{ "type": "ecran-coupe", "etapes": [{ "texte": "Tu vois l'info", "sur": "ce" }] }
{ "type": "derriere-tete", "texte": "kairn.me", "sur": "mais" }
```

- `sur` est le mot de la ligne où l'élément apparaît ; un début de mot suffit. `"tu#2"` vise le deuxième « tu ».
- `ecran-coupe` prend des `etapes` (trois au plus) ou des `captures`.
- Une capture est un `ecran` nommé dans `comptes/kairn/montage.yaml`, ou un `fichier` (image ou vidéo) rangé dans le
  dossier de la vidéo, avec `haut` et `bas` pour la bande à garder, et `de` pour la seconde de départ d'une vidéo.
- `cible`, en tête du plan, choisit la série de captures.

Dans `script.md`, un mot **en gras** devient le mot-clé de sa ligne.

## Règles du plan proposé

- Titre sur l'accroche, dernière ligne en bleu. Trop longue, elle s'arrête à sa première phrase.
- Phrase qui nomme Kairn : capture, par-dessus le plan la première fois, en écran coupé ensuite.
- Énumération de trois éléments courts : trois étapes en écran coupé.
- « kairn.me » derrière la tête quand l'adresse est dite, sinon sur la dernière ligne.
- Deux écrans coupés et un texte derrière la tête au plus. Cadrage normal et serré en alternance.
- Voix brute à −14 LUFS, effets sonores sur le titre et les transitions, pas de musique.

## Changer de DA

Une DA est un fichier de `comptes/kairn/da/montage/` : couleurs, polices, emplacements, longueur des sous-titres. Pour
en essayer une, copier `bleu-nuit.json` sous un autre nom et mettre ce nom dans `da`, en tête de `plan.json`. Le script,
la prise et le reste du plan ne bougent pas. Un test refuse une DA dont les textes sortent de la zone libre commune aux
trois plateformes (`kairn/montage/plateformes.json`). Une police nouvelle se charge aussi dans
`kairn/montage/remotion/src/polices.ts`, et une animation nouvelle demande un composant dans
`kairn/montage/remotion/src/composants/`.

## Où la règle est portée

- `kairn/montage/monter.mjs` : étapes et reprise. `kairn/montage/lib/plan.mjs` : proposition et contrôle du plan.
- `kairn/montage/remotion/src/Video.tsx` : composition générique, sans rien de propre à une vidéo.
- Rendu : Remotion sort des images, ligne par ligne, et le `ffmpeg` du système assemble, car celui de Remotion
  plante. Sa mémoire est bornée, et une ligne en échec est recommencée deux fois.
