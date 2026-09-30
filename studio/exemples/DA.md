# Direction artistique — carrousels Kairn

Mesurée sur les PNG d'origine (`séries`, `lecture`, `vocabulaire anglais`) et encodée dans
`lib/da.mjs` (source unique de vérité du rendu). Ce document décrit ; le code applique. Si les
deux divergent un jour, `lib/da.mjs` fait foi — corriger ce fichier.

## Formats

| Format | Dimensions | Bas du bloc de texte |
|---|---|---|
| TikTok | 1080 × 1440 | 210 px du bord bas |
| Instagram | 1080 × 1350 | 132 px du bord bas |

Même largeur (1080) pour les deux : **les tailles de texte ne changent pas d'un format à l'autre**,
seuls la hauteur du canevas et l'ancrage bas du bloc bougent. Sur TikTok, le sixième inférieur
(~240 px) est laissé libre pour l'interface ; d'où un bas plus haut qu'en Instagram.

## Structure d'un slide

`photo` (plein cadre, `object-fit: cover`) → `voile` (assombrissement global) → `dégradé` (bas) →
`bloc de texte`.

- **Marge** gauche/droite du bloc : 94 px.
- Le bloc est **ancré en bas** et grandit vers le haut (le bas reste fixe, quel que soit le nombre
  de lignes). Aucun texte tout en haut de l'image.
- Largeur max du corps et des paragraphes : 560 px (le titre, lui, prend toute la largeur utile).

## Couleurs

| Rôle | Valeur | Usage |
|---|---|---|
| Accent | `#c6de85` (vert lime doux) | chiffre de couverture, « #N », réflexe, étiquette « LE RÉFLEXE », titre + lien de fin |
| Blanc | `#f2f2ef` (blanc cassé chaud) | titres blancs, instructions, corps |
| Gris | `#b1aca2` (gris chaud clair) | étiquette « LA TECHNIQUE » |
| Noir du dégradé | `rgb(12, 9, 6)` (noir chaud) | bas du dégradé |

Mesures relevées sur les six slides : accent ≈ 198,222,133 ; blanc ≈ 242,242,239 ; bas du cadre
≈ 25,17,9 (noir légèrement chaud, jamais un noir pur).

## Traitement de la photo

- **Voile global** : noir à 14 % d'opacité sur toute la photo (contraste du texte, ambiance).
- **Dégradé du bas** vers le noir chaud `rgb(12,9,6)` :
  - TikTok : transparent jusqu'à 40 %, ~50 % d'opacité à 68 %, 94 % en bas.
  - Instagram : transparent jusqu'à 38 %, ~50 % à 66 %, 94 % en bas.
- La photo est choisie moody, lumière chaude de soirée — le traitement ne fait que renforcer.

## Typographie

- **Titres** : Bricolage Grotesque (chiffres, « #N », instructions, réflexes, titres, « kairn.me »).
- **Corps** : Satoshi (corps, sous-titres, ligne de fin).
- **Étiquettes** : Geist Mono, petites capitales espacées.

Toutes les polices sont chargées **en local** depuis `polices/` (voir `scripts/telecharger-polices.mjs`).

Tailles (px à 1080 de large), graisses (poids) et interlignages :

| Élément | Taille | Graisse | Interligne |
|---|---|---|---|
| Couverture — titre | 68 | 800 | 1.04 |
| Couverture — sous-titre | 31 | 700 | 1.28 |
| Technique — « #N » | 82 | 800 | 1.0 |
| Technique — instruction | 53 | 700 | 1.12 |
| Technique — réflexe | 51 | 700 | 1.14 |
| Corps | 29 | 400 | 1.45 |
| Fin — titre | 66 | 800 | 1.1 |
| Fin — ligne | 32 | 700 | 1.3 |
| Fin — paragraphe | 28 | 400 | 1.45 |
| Fin — lien | 44 | 800 | 1.0 |
| Étiquettes (mono) | 20 | 500 | — |

- Étiquettes : capitales, interlettrage 0.2 em (« LA TECHNIQUE » en gris, « LE RÉFLEXE » en accent).
- Titres : interlettrage légèrement resserré (-0.011 em).

## Espacement des blocs (slide technique)

De haut en bas : « #N » → (22 px) → étiquette grise → (12 px) → instruction → (24 px) → étiquette
accent → (12 px) → réflexe → (22 px) → corps. Sur la couverture, 18 px entre titre et sous-titre.

## Méthode de calage

Le carrousel « séries » a été **refait à partir de son JSON** et comparé slide à slide aux PNG
d'origine (planches côte à côte, `scripts/calibrer-series.mjs`). Les tailles et positions ci-dessus
sont le résultat de ce calage : le rendu et l'original sont quasi identiques (typographie, couleurs,
coupes de lignes, position du bloc). Les originaux portant déjà photo + traitement + texte, le
calage se fait sur fond plat (texte seul) pour comparer proprement la typographie ; le traitement
photo (voile + dégradé) est, lui, calé sur les couleurs mesurées et vérifié sur photos neuves.
