# Direction artistique des carrousels Kairn

Ce document décrit ; le code applique. Si les deux divergent, le code fait foi et ce fichier se corrige.

Deux DA coexistent pour le type science. Celle d'un carrousel se lit dans son `slides.json` : `da: "b"` (avec
`couverture: "titre" | "affiche"`) ou `da` absent / `"2026-10"` pour les anciens carrousels
(`moteur/carrousels/gabarit.mjs`, aiguillage dans `moteur/carrousels/rendu.mjs`). Le gabarit memo garde sa DA
photo plein cadre (dernière section).

## DA b (type science, carrousels à partir du 17/12/2026 au soir)

Noir et blanc, serif. Code qui fait foi : `moteur/carrousels/rendu-science-b.mjs`,
`moteur/carrousels/construites.mjs` ; valeurs dans `comptes/kairn/da/jetons.json`, section `b`. Cette section est
hors de la table `source` : `moteur/carrousels/scripts/aligner-jetons.mjs` ne la réaligne jamais sur l'app.

| Rôle | Valeur |
|---|---|
| Papier | `#f4f2ee` (gris très clair) |
| Encre | `#141414` (noir) |
| Gris (mentions, légendes des captures) | `#4d4d4d` |
| Accent | `#ff4a1c` (orange), seulement le mot mis en couleur d'une couverture « affiche » |

- **Polices** : Sitka (serif, titres et texte), Barlow Condensed gras (couverture « affiche »), Satoshi (texte des
  images construites). Sitka et Barlow Condensed sont lues dans les polices installées de Windows ; le rendu
  s'arrête si l'une manque.
- **Images** : toutes en noir et blanc (niveaux de gris, contraste relevé). Une planche ancienne (Wellcome,
  Commons) est fondue dans le papier.
- **Ce qu'on ne met pas** : pas de pastille « 01 », pas d'étiquette en petites capitales mono, pas de souligné
  (les marques `*…*` restent tolérées dans le JSON mais ne s'affichent plus), pas de flèche, pas de fond bleuté,
  pas de faux bouton, pas de téléphone, pas de slide sombre.

### Couvertures

Deux variantes, testées l'une contre l'autre. La variante vient du calendrier (`couverture` du post), « titre »
sans calendrier.

- **« titre »** : le titre en serif, centré, puis l'image, puis la mention (« (études à l'appui) ») en italique.
- **« affiche »** : l'image au-dessus, puis un très gros titre en capitales condensées (Barlow Condensed). Le mot
  donné par `accent` dans la couverture passe en orange.
- L'image montre ce que nomme le titre (un livre, l'anglais en voyage, un écran plein de vidéos enregistrées, une
  conversation avec une IA). Le registre cerveau et corps (planche anatomique, IRM, œil, main) est réservé à un
  titre qui ne nomme aucun objet concret.

### Mécanismes et slide produit

- **Mécanisme** : le numéro en italique (« 1. ») devant le titre, le corps, puis l'image en encart, alternée à
  droite et à gauche. Pas de source sur la slide : les références restent dans `slides.json` et la légende.
- **Produit** (4e position) : la même mise en page, comme un point de la liste. Le titre, le corps, puis deux
  captures de l'app côte à côte : l'écran où l'on colle et la liste de ce que Kairn en a tiré, chacune recadrée
  (`produit.cadrages` de la section `b`) et légendée en italique. Les captures sont lues dans
  `donnees/assets/kairn/` (`<cible>-<langue>-depot-mobile.png`, `-concepts-mobile.png`, sinon celles de
  `lecteurs`). « lien en bio » est écrit en texte, en italique et en minuscules.
- **Fin** : une phrase centrée en grand, puis « lien en bio ». Pas de photo.

### Images construites

Quand aucune photo ne montre bien un sujet numérique (une conversation avec une IA, des vidéos enregistrées, des
onglets ouverts), le moment est dessiné en HTML dans la DA (`image.construite` dans `slides.json` : types
`conversation`, `liste`, `onglets`). Écran générique, sans logo ni interface de marque recopiée. Ce n'est pas une
image générée.

## DA d'octobre, type science (carrousels d'avant le 17/12/2026 au soir)

Elle ne vaut plus que pour rendre à nouveau un carrousel ancien (`da` absent ou `"2026-10"`). Code :
`moteur/carrousels/rendu-science.mjs`, `moteur/carrousels/da-science.mjs`, couleurs alignées sur l'app par
`aligner-jetons.mjs` d'après la table `source` de `jetons.json`.

- Page claire bleutée (`--surface-papier`), encre `--stone-900`, pastille du numéro et soulignés des mots-clés
  `--accent-clair`, « Lien en bio » sur `--accent` (section `science` de `jetons.json`).
- Mécanisme : pastille « 01 » et nom du mécanisme en Geist Mono capitales, titre Bricolage, corps Satoshi avec
  mots `*soulignés*`, photo en encart alternée.
- Slide Kairn sombre, matière « roche » de l'app : un grand téléphone (`moteur/carrousels/telephone.mjs`) cadré
  sur une question et ses deux réponses, posé sur un socle qui porte la règle en deux temps (champs `rate` et
  `reussi`) ; « Lien en bio » en pilule. Symbole de l'app : `comptes/kairn/da/symbole-clair.svg`.
- Fin : une phrase de conclusion en grand, la pilule et l'adresse. Pas de photo.

## Gabarit memo (photo plein cadre)

Code : `moteur/carrousels/rendu.mjs`, `moteur/carrousels/da.mjs`. Mesuré sur les carrousels d'origine (`séries`,
`lecture`, `vocabulaire anglais`) et recalé slide à slide (`moteur/carrousels/scripts/calibrer-series.mjs`).

### Formats (communs aux deux types)

| Format | Dimensions | Bas du bloc de texte (memo) |
|---|---|---|
| TikTok | 1080 × 1440 | 210 px du bord bas |
| Instagram | 1080 × 1350 | 132 px du bord bas |

Même largeur pour les deux : les tailles de texte ne changent pas d'un format à l'autre, seuls la hauteur et
l'ancrage bas bougent. Sur TikTok, le sixième inférieur reste libre pour l'interface.

### Structure et couleurs

`photo` (plein cadre) → `voile` (noir à 14 %) → `dégradé` du bas vers le noir → `bloc de texte`, ancré en bas,
marge latérale 94 px, corps de 610 px de large au plus. La photo est choisie sombre, lumière chaude de soirée.

Couleurs alignées sur l'app par `aligner-jetons.mjs` (table `source` de `jetons.json`, section `memo`, qui fait
foi) :

| Rôle | Jeton de l'app | Usage |
|---|---|---|
| Accent | `--accent-clair` | chiffre de couverture, « #N », réflexe, étiquette « LE RÉFLEXE », titre et lien de fin |
| Blanc | `--surface-papier` | titres, instructions, corps |
| Gris | `--stone-400` | étiquette « LA TECHNIQUE » |
| Noir | `--stone-900` | bas du dégradé |

### Typographie

Bricolage Grotesque (titres, chiffres, « #N », instructions, réflexes, « kairn.me »), Satoshi (corps,
sous-titres, ligne de fin), Geist Mono (étiquettes, capitales espacées de 0.2 em). Polices chargées en local
(`moteur/carrousels/scripts/telecharger-polices.mjs`).

| Élément | Taille (px) | Graisse | Interligne |
|---|---|---|---|
| Couverture, titre | 74 | 800 | 1.04 |
| Couverture, sous-titre | 34 | 700 | 1.28 |
| Technique, « #N » | 90 | 800 | 1.0 |
| Technique, instruction | 58 | 700 | 1.12 |
| Technique, réflexe | 56 | 700 | 1.14 |
| Corps | 32 | 400 | 1.45 |
| Fin, titre | 72 | 800 | 1.1 |
| Fin, ligne | 35 | 700 | 1.3 |
| Fin, paragraphe | 31 | 400 | 1.45 |
| Fin, lien | 48 | 800 | 1.0 |
| Étiquettes (mono) | 22 | 500 | |

Slide technique, de haut en bas : « #N » → (22 px) → étiquette grise → (12 px) → instruction → (24 px) →
étiquette accent → (12 px) → réflexe → (22 px) → corps. Couverture : 18 px entre titre et sous-titre.
