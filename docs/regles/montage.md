---
role: Du rush à la vidéo montée en une commande ; l'exemple, corriger plan.json, changer de DA, ce qui est garanti.
---

# Monter une vidéo face caméra

## Les commandes

```bash
npm run monter -- 2 --avant-tournage    # sans rush : l'exemple et le plan prévus depuis le script
npm run exemple -- 2                    # l'exemple dans l'app : ce qui manque et son coût, sans dépenser
npm run exemple -- 2 --lancer           # l'enregistre pour de vrai, environ 0,08 $, une fois par phrase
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
Après une correction de `plan.json`, seules les lignes touchées sont refaites.

## La règle des images

Une image montre exactement ce que dit la voix, au moment où elle le dit. Sinon, pas d'image : le visage suffit. Un
visuel par ligne au plus, et un tiers des lignes sans rien.

## L'exemple

Une vidéo suit une seule phrase, du dépôt au retour. Elle s'écrit sous `## Exemple` dans `script.md`, 90 caractères au
plus, liée au sujet : « I'm rooting for you » veut dire « je te soutiens ». Sans elle, la commande en propose une
(abonnement Claude, 0 $), à relire avant de payer l'enregistrement.

`npm run exemple` lance l'app en local, sur sa base de développement et son compte de démonstration, y dépose la phrase
et relit ce que l'app en a tiré : le concept, les questions, une question posée puis répondue, et les délais de retour
que donne son ordonnanceur. Rien n'est écrit à la main. Tout est gardé dans `donnees/exemples/`, par phrase : refaire un
rendu ne coûte rien, et `--filmer` refait les images gratuitement. Le port 3000 doit être libre.

## Corriger plan.json

La commande propose le plan une fois et ne réécrit ensuite que les textes jamais retouchés, quand la prise change.

| Champ d'une ligne | Ce qu'on y met |
|---|---|
| `texte` | les sous-titres ; corriger un mot, sans en ajouter ni en enlever |
| `motCle` | le mot surligné, ou `null` |
| `cadrage` | `normal`, `serre`, ou un nombre comme `1.2` |
| `visuel` | un des types ci-dessous, ou `null` |

Chaque instant est un mot de la ligne ; un début de mot suffit, et `"tu#2"` vise le deuxième « tu ».

| Type de visuel | Ce qu'on voit | Mots à donner |
|---|---|---|
| `titre` | l'accroche, mot par mot | `mots` : `texte`, `sur`, `accent` ; en option `icone` : `sur` |
| `icone-enregistrer` | l'icône de TikTok, qui devient jaune | `sur` |
| `depot` | la phrase collée, le bouton, ce que l'app en tire | `sur` ; en option `depose`, `resultat`, `bulle` |
| `questions` | la phrase, ses questions, l'une d'elles posée puis répondue | `sur`, `transforme` ; `repose`, `reponse` |
| `ligne-du-temps` | la question part au loin, puis revient demain | `sur` (bonne réponse) ; en option `pres` (erreur) |
| `chronometre` | un cadran derrière la tête | `sur`, `minutes` ; en option `jusque` |
| `bulle` | une idée sort de derrière la tête | `sur`, `titre` ; en option `sous` |
| `ecran-coupe` | trois `etapes` au plus (`texte`, `sur`) | |
| `derriere-tete` | un `texte` en très grand | `sur` |
| `capture` | une image ou une vidéo posée à la main | `captures` : `fichier` ou `ecran`, `sur`, `haut`, `bas`, `de` |

`ecran` nomme une capture de la banque des carrousels (`comptes/kairn/montage.yaml`). Elle montre un autre exemple que
celui de la vidéo : elle n'est jamais proposée. Dans `script.md`, un mot **en gras** devient le mot-clé de sa ligne.

## Règles du plan proposé

- Titre sur l'accroche, dernière ligne en bleu. Trop longue, elle s'arrête à sa première phrase ou virgule.
- Dépôt, questions, ligne du temps : quand la ligne les dit et que l'app a été nommée. Tout dans une phrase, comme « tu
  colles ton cours, il te pose des questions » : le visuel `questions` montre les trois temps.
- Icône : la première fois qu'on parle d'enregistrer. Chronomètre : si des minutes ou des secondes sont dites.
- Énumération de trois éléments courts : trois étapes. Adresse du site derrière la tête, seulement si elle est dite.
- Trop d'images : l'icône cède la première, puis les étapes, puis le chronomètre. L'explication du produit reste.
- Voix brute à −14 LUFS, effets sonores sur le titre et les transitions, pas de musique.

Les mots qui appellent chaque image sont dans `comptes/kairn/montage.yaml`, `mots_visuels`.

La ligne du temps montre 7 jours pour une bonne réponse et demain pour une erreur : ce sont les délais de l'app à la
deuxième bonne réponse. La première renvoie à demain, la troisième à un mois, et l'app les décale un peu au hasard.

## Changer de DA

Une DA est un fichier de `comptes/kairn/da/montage/` : couleurs, polices, emplacements, longueur des sous-titres. Pour
en essayer une, copier `bleu-nuit.json` sous un autre nom et mettre ce nom dans `da`, en tête de `plan.json`. Le script,
la prise et le reste du plan ne bougent pas. Un test refuse une DA dont les textes sortent de la zone libre commune aux
trois plateformes (`kairn/montage/plateformes.json`) ou se touchent. Une police nouvelle se charge aussi dans
`kairn/montage/remotion/src/polices.ts`, et une animation nouvelle demande un composant dans
`kairn/montage/remotion/src/composants/`.

## Où la règle est portée

- `kairn/montage/monter.mjs` : étapes et reprise. `kairn/montage/lib/plan.mjs` : proposition et contrôle du plan.
- `kairn/montage/exemple.mjs` et `kairn/montage/depot/exemple.ts` : l'exemple, sans modifier le dépôt de l'app.
- `kairn/montage/remotion/src/Video.tsx` : composition générique, sans rien de propre à une vidéo.
- Rendu : Remotion sort des images, ligne par ligne, et le `ffmpeg` du système assemble, car celui de Remotion
  plante. Sa mémoire est bornée, et une ligne en échec est recommencée deux fois.
