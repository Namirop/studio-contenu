# Direction artistique — carrousels Kairn

> **Couleurs mises à jour le 12/10/2026** : les carrousels suivent la palette « lavis » de l'app
> (`Desktop/kairn/app/globals.css`). Memo : accent `#86b7f0` (accent clair), blanc `#eef5f7`,
> gris `#8fb2c4`, dégradé vers `#0b1c2c`. Science : papier `#eef5f7`, encre `#0d2236`, gris
> `#345770`, soulignés et pastilles `#86b7f0`, « Lien en bio » sur l'accent `#1b4fc4`, lichen
> `#9fc22e` réservé à « tu as juste ». Les valeurs ci-dessous (lime, noir chaud) sont celles
> mesurées sur les carrousels d'origine ; `lib/da.mjs` et `lib/da-science.mjs` font foi.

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
- Largeur max du corps et des paragraphes : 610 px (le titre, lui, prend toute la largeur utile).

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

Tailles (px à 1080 de large), graisses (poids) et interlignages. Les tailles ont été **remontées
d'environ +9-10 % le 30/09** (demande de Romain, lisibilité) par rapport aux valeurs mesurées sur
les originaux (colonne « orig. »). Le bloc étant ancré en bas, il grandit vers le haut : les zones
UI (1/6 bas TikTok, boutons latéraux) restent libres.

| Élément | Taille | orig. | Graisse | Interligne |
|---|---|---|---|---|
| Couverture — titre | 74 | 68 | 800 | 1.04 |
| Couverture — sous-titre | 34 | 31 | 700 | 1.28 |
| Technique — « #N » | 90 | 82 | 800 | 1.0 |
| Technique — instruction | 58 | 53 | 700 | 1.12 |
| Technique — réflexe | 56 | 51 | 700 | 1.14 |
| Corps | 32 | 29 | 400 | 1.45 |
| Fin — titre | 72 | 66 | 800 | 1.1 |
| Fin — ligne | 35 | 32 | 700 | 1.3 |
| Fin — paragraphe | 31 | 28 | 400 | 1.45 |
| Fin — lien | 48 | 44 | 800 | 1.0 |
| Étiquettes (mono) | 22 | 20 | 500 | — |

- Étiquettes : capitales, interlettrage 0.2 em (« LA TECHNIQUE » en gris, « LE RÉFLEXE » en accent).
- Titres : interlettrage légèrement resserré (-0.011 em).

## Espacement des blocs (slide technique)

De haut en bas : « #N » → (22 px) → étiquette grise → (12 px) → instruction → (24 px) → étiquette
accent → (12 px) → réflexe → (22 px) → corps. Sur la couverture, 18 px entre titre et sous-titre.

## Méthode de calage

Le carrousel « séries » a été **refait à partir de son JSON** et comparé slide à slide aux PNG
d'origine (planches côte à côte, `scripts/calibrer-series.mjs`). Les positions, couleurs et coupes
de lignes ci-dessus sont le résultat de ce calage (rendu quasi identique aux originaux). **Seules
les tailles de texte ont été volontairement remontées de ~9-10 % le 30/09** (lisibilité) : c'est le
seul écart assumé avec les originaux mesurés. Les originaux portant déjà photo + traitement + texte, le
calage se fait sur fond plat (texte seul) pour comparer proprement la typographie ; le traitement
photo (voile + dégradé) est, lui, calé sur les couleurs mesurées et vérifié sur photos neuves.

## Type « science » (`lib/da-science.mjs`)

Gabarit à part, tiré de la famille « science-editorial » des inspirations
(`inspirations/carrousels/README.md`) et ramené à la charte Kairn. Mêmes canevas (1080 × 1440 et
1080 × 1350), mêmes polices ; le gabarit memo n'est pas touché.

| Rôle | Valeur |
|---|---|
| Papier | `#f2f2ef` (le blanc Kairn) |
| Encre | `rgb(23, 18, 12)` (noir chaud) |
| Gris (étiquettes, sources, mention) | `#77726a` |
| Accent | `#c6de85` : soulignement des mots-clés, pastille du numéro, bandeau du lien |

- **Marges** : 88 px sur les côtés ; haut 150 px / bas 250 px sur TikTok (onglets en haut, légende
  et boutons en bas), 100 / 100 px sur Instagram.
- **Couverture** : titre Bricolage 92 px / 600, puis l'illustration du cerveau en `multiply`
  (avec un léger éclaircissement) pour que le papier des planches anciennes se fonde dans la page,
  puis la mention de la langue (« (études à l'appui) ») en Satoshi 30 px gris.
- **Mécanisme** : pastille « 01 » + nom du mécanisme en Geist Mono 23 px capitales → titre
  Bricolage 66 px / 600 → corps Satoshi 36 px, mots `*soulignés*` d'un trait lime de 0.22 em →
  photo en encart de 700 px de large (alternée droite / gauche, hauteur 300 à 700 px). Pas de
  source sur la slide : les références restent dans `slides.json` et dans la légende du post.
- **Fin** : titre 66 px, phrase Kairn 36 px, lien en Bricolage 54 px / 800 sur un bandeau lime,
  photo en encart.
- Titres : les lignes du JSON sont jointes et la coupe est équilibrée par le navigateur
  (`text-wrap: balance`). Apostrophe courbe ; en français, espace insécable avant `: ; ? ! »`.
