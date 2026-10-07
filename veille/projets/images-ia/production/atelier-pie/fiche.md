# Atelier pie — définir la pie une fois pour toutes, puis calibrer prompts et vérif

À placer dans `projets/images-ia/production/atelier-pie/fiche.md`. On utilise les images gratuites (4.5 surtout, un peu de 4.0) et quelques images Flash payantes (moins de 0,50 $) pour vérifier que tout se transpose au modèle payant.

## 0. Le diagnostic

Le problème de fond vient de la définition du personnage. La pie actuelle a **des bras avec des gants ET des ailes**, ce qui fait quatre membres. Le modèle ne sait pas où placer les ailes, alors il les fait sortir des épaules, des côtés ou des bras. Les taches blanches sur les épaules posent le même problème : un trench ne laisse pas voir des épaules de pie, donc le modèle les colle au hasard.

On ne règle pas ça en durcissant la vérif. Il faut un design sans ambiguïté :

> **Ses ailes SONT ses bras.** Elles sont entièrement dans les manches du trench, avec seulement une frange de plumes bleu canard qui dépasse aux poignets, au-dessus des gants. Aucune autre aile nulle part. On la reconnaît comme une pie au plastron blanc dans l'ouverture du col, à la tête noire au bec gris foncé et à la longue queue noire et blanche.

## 1. Étape 1 : choisir le design (9 images, seedream-4.5)

On teste 3 variantes, chacune dans 3 poses (de face, de trois-quarts en marchant, de profil en pointant du doigt), en plan large, en pied, sur un fond uni bleu nuit. Références : les refs actuelles, pour le style et la tête.

- **V1 (recommandée)** : la bible ci-dessous telle quelle (plastron blanc, frange de plumes aux poignets).
- **V2** : comme V1, mais sans plumes aux poignets (des gants seulement).
- **V3** : comme V1, plus deux taches blanches sur les épaules du trench. C'est la variante la plus proche des vidéos 1 à 4.

Planche « choix du design » : 3 lignes × 3 poses. **STOP : Romain choisit.**

## 2. Étape 2 : nouvelles références (seedream-4.5)

À partir de la variante choisie, on génère **3 références**, une seule pose par image, sans planche de personnage :
- `ref-face.png` : en pied, de face, mains le long du corps, fond uni ;
- `ref-34.png` : en pied, de trois-quarts, une main qui tient la loupe ;
- `ref-profil.png` : en pied, de profil, qui pointe du doigt.

Jusqu'à 3 essais par référence. **STOP : Romain valide les 3.** Elles remplacent `pie-ref-face`, `pie-ref-livret` et `pie-ref-loupe` dans le générateur. Les anciennes vont dans `refs/archive/`.

## 3. Étape 3 : bible et blocs de prompt (mis à jour pour toutes les vidéos)

### Bloc personnage (V1, à adapter selon la variante choisie)

```
Character (keep exactly identical to the reference images): a magpie detective, cartoon bird head on a slim upright cartoon body.
- Head: glossy black head, strong dark grey beak (never yellow), yellow eyes with black pupils, sharp knowing look.
- Hat: black fedora with a beige band and one small grey feather tucked in the band.
- Coat: beige double-breasted trench coat, knee length, collar up, belt tied at the waist. A white chest is visible in the V of the collar.
- Arms: her wings ARE her arms. They are fully inside the coat sleeves; only a small fringe of teal-blue feathers shows at each cuff, above teal-blue gloves. She has exactly two arms and two gloved hands.
- NO other wings: nothing sticks out of her back, sides or shoulders. No feathers on the shoulders.
- Tail: long black-and-white tail feathers coming out under the back of the coat.
- Legs: thin dark grey bird legs with three-toed feet.
2D cartoon, clean thick black outlines, flat colors with simple shading, no texture, no glossy or rainbow effects.
```

### Ligne de pose

```
Use a NEW pose that fits the scene; do not copy the reference pose. Both gloved hands are always doing something visible (holding, pointing, gesturing). Never a hand on the hip. Exactly two hands.
```

### Cadrage (remplace l'ancienne ligne)

```
Framing: wide shot. Characters are seen in full, from head to feet, and are small in the frame: each character takes at most half of the image height. Lots of breathing room around them, especially above the heads and in the middle of the image. Nothing important is cut by the edges.
```

Seule exception : **waist-up** pour la dernière image (la question) et pour les gros plans demandés explicitement. Au maximum 2 par vidéo.

### Fond : deux modes, indiqués dans chaque scène

- **[DÉCOR]** (par défaut quand la scène se passe quelque part) :
  ```
  The scene takes place in a real, simple environment (as described) that fills the whole background: floor, walls, furniture at a consistent scale. Night-time mood with a night-blue and warm gold color palette. No floating objects, no picture inside the picture, no empty starry space.
  ```
- **[FOND UNI]** (pour un objet seul, un concept, une pose de la pie sans lieu) :
  ```
  Plain deep night-blue background with a few subtle gold sparkles, a soft floor shadow under the subject.
  ```

### Suffixe commun

```
Simple composition, few objects, realistic proportions between characters and objects. Vertical 9:16. No text, no letters, no numbers, no symbols of any alphabet anywhere: documents, screens, signs, calendars and cards are blank or show plain shapes and wavy lines only. No border, no frame, no vignette.
```

## 4. Règles d'écriture des scènes (pour Claude.ai et pour CC quand il réécrit en escalade)

1. **Les écrans** : jamais un écran vu de face s'il est tenu ou utilisé par un personnage qui nous fait face. On montre l'écran de dos, de côté, ou on le voit par-dessus l'épaule. Le contenu d'un écran se limite à une lueur ou à une forme simple. On ne met plus de « boutons » sur les écrans.
2. **L'échelle** : pas d'objet « géant » ou « énorme » sauf si c'est voulu et dit explicitement. Les objets gardent une taille réaliste.
3. **Deux personnages** : on précise qui est à gauche, qui est à droite, à quelle distance, et qu'ils sont sur le même sol. Pas de personnage caché derrière la tête de l'autre.
4. **Les images concept** (objet seul, symbole) : au maximum une sur quatre. On préfère un personnage qui agit dans un lieu. Chaque image doit pouvoir se comprendre seule, de façon approximative.
5. **Les éléments récurrents** (calendrier, écran, enveloppe, sablier) : on réutilise toujours la même description d'une vidéo à l'autre, pour qu'ils deviennent des objets de l'univers.
6. Chaque scène porte son mode de fond [DÉCOR] ou [FOND UNI] et, si besoin, son cadrage d'exception.
7. **Pas de façade** de magasin ou de bâtiment vue de l'extérieur : elle génère des enseignes. On montre les lieux de l'intérieur. (Ajout du 06/10, vidéo 4 image 22.)
8. **Pas de gestes fins** : ni ciseaux, ni nœud, ni clavier en gros plan, ni petits objets manipulés. On préfère tenir, montrer, pointer, ouvrir. (Retour de l'arrêt 3.)
9. **Aéroports** (et gares, halls) : ni écran d'affichage, ni panneau, ni banderole, ni logo. Chaque scène de ce type le dit, avions compris (« plain fuselage with no logo and no lettering »). (Ajout du 07/10, vidéo 5.)

## 5. Étape 4 : test de cohérence sur 8 scènes types × 3 modèles

On génère les mêmes 8 scènes, qui couvrent les cas où la pie se dégradait :

| # | Cas | Scène |
|---|---|---|
| T1 | En pied, pointe | [DÉCOR] in a small shop, the magpie points at a shelf. |
| T2 | Tient un objet | [FOND UNI] the magpie holds a blank envelope in both hands. |
| T3 | Assise | [DÉCOR] the magpie sits on a chair at a desk, writing in a notebook (seen from the side). |
| T4 | Écran | [DÉCOR] the magpie seen from behind her shoulder, looking at a laptop on a desk; the screen only glows. |
| T5 | Deux personnages | [DÉCOR] on a sidewalk, the magpie on the left talks to a young man with short brown hair, a mustard-yellow hoodie and jeans on the right, same ground, two steps apart. |
| T6 | Marche | [DÉCOR] the magpie walks down a dim street at night, three-quarter view. |
| T7 | Plan taille | waist-up, the magpie lifts the brim of her fedora with one hand and holds her lapel with the other. |
| T8 | Action vive | [DÉCOR] the magpie cuts a red ribbon with golden scissors held in both hands. |

Modèles : **seedream-4.5** (8), **seedream-4.0** (8), **seedream-5.0-flash** via OpenRouter (8, environ 0,15 $). La vérif durcie (§6) note chaque image. Planche : 8 lignes × 3 colonnes, avec les verdicts. **STOP : Romain juge.** L'objectif est au moins 7 sur 8 par modèle. Un modèle en dessous est écarté.

## 6. Vérification durcie (grille v2)

Scènes avec la pie, **refus si** :
- une aile ou des plumes sont visibles ailleurs qu'en frange aux poignets (dos, côtés, épaules, bras) ;
- il n'y a pas exactement deux bras et deux mains, ou une main est sur la hanche ;
- le bec est jaune ou clair, le chapeau, la bande, la plume, le trench ou le plastron sont différents de la référence, ou la queue est absente ;
- l'anatomie est incohérente (bras tordu, membre qui traverse un objet, pattes devant un meuble alors que le corps est derrière) ;
- la pie occupe plus de la moitié de la hauteur de l'image hors exception de cadrage, ou elle est coupée par un bord.

Toutes les scènes, **refus si** :
- il y a du texte, une lettre, un chiffre ou un idéogramme, même minuscule (enseignes, calendriers, écrans) ;
- il y a un cadre, une bordure ou une vignette, ou une image dans l'image ;
- en mode [DÉCOR], des objets flottent dans le vide ou le lieu ne remplit pas le fond ;
- les proportions sont incohérentes (objet géant non demandé) ;
- un écran utilisé par un personnage qui nous fait face est montré de face ;
- deux personnages se chevauchent mal (l'un caché derrière la tête de l'autre, sols différents) ;
- l'action de la phrase n'est pas visible.

En plus, un **signal non bloquant** : « compréhensible seule ? oui / moyen / non », affiché sur la planche.

Dans `validation.json`, les anciens refus de Romain sur les ailes pendantes deviennent des refus. La vérif avait raison, c'est le standard qui était trop souple. On recalibre sur les vidéos 2, 3 et 4 avec la grille v2.

## 7. Étape 5 : vidéo 4 refaite avec la nouvelle pie

Toutes les scènes avec la pie de la vidéo 4 sont régénérées (sinon on mélangerait deux designs dans la vidéo), ainsi que les scènes sans la pie qui ont un défaut. Scènes réécrites :

- **01** [DÉCOR] In a dim hallway, the magpie inspects a door locked with chains and several padlocks through her magnifying glass, holding one padlock with her other hand.
- **02** [FOND UNI] The magpie holds a wooden judge's gavel and taps it into her open gloved palm, knowing smile.
- **03** [DÉCOR] Side view: a young man with short brown hair, a mustard-yellow hoodie and jeans sits on a sofa in his living room with a laptop on his knees, confused, scratching his head; we see the back of the laptop, its screen faces him.
- **06** [FOND UNI] The magpie cuts a single long red ribbon in two with golden scissors held in both hands, determined look.
- **07** [DÉCOR] At a desk, the magpie seen from behind her shoulder looks at a normal-size laptop; the screen shows only a soft glow.
- **08** [DÉCOR] At the same desk, the magpie presses a key on the laptop with one gloved finger, the other hand on the desk, satisfied; we see the laptop from the side.
- **10** [DÉCOR] The magpie stands at the desk, holding a smartphone in one hand and pointing at the laptop with the other; both screens face her, we only see their backs.
- **11** [FOND UNI] The magpie throws a blank paper airplane into the night with one hand, the other hand holding her fedora.
- **13** [FOND UNI] A wall calendar grid of blank squares with no header row, one square circled in gold.
- **14** [DÉCOR] In a dark office, the magpie stands under a single gold lamp, pulling the brim of her fedora down with one hand, the other hand holding her lapel.
- **18** [FOND UNI] The magpie holds an open book with blank pages in one hand and raises one finger of the other hand, confident look.
- **19** [DÉCOR] Inside a small gym at night: a few exercise machines on a rubber floor, a reception desk on the right, large windows; the room fills the whole image. No sign, no lettering.
- **20** [DÉCOR] On a quiet street at night, the magpie slides a blank envelope into a mailbox on a post, holding the mailbox flap with her other hand.
- **21** [DÉCOR] Same street, the magpie peers into the empty open mailbox through her magnifying glass, frowning.
- **22** [DÉCOR] At the glass entrance door of a gym at night, seen from the sidewalk: the magpie on the right holds the door open with one hand and gestures toward the street with the other; the young man in a mustard-yellow hoodie on the left walks out happily. Same ground, full bodies visible.
- **23** [FOND UNI] The magpie winks at the viewer, holding up a smartphone (we see its back) as if taking a screenshot, the other hand giving a thumbs up.
- **25** [DÉCOR] In a call center: on the left, a call center agent with a headset and a grey cardigan sits at her desk, surprised; on the right, the magpie stands in front of the desk showing her phone like a police badge (we see the back of the phone). Same floor, full bodies visible, one step apart.
- **26** waist-up [FOND UNI] The magpie faces the viewer, one gloved hand holding a magnifying glass near her eye, the other hand on her coat lapel, one eyebrow raised, waiting for an answer.

Les scènes 04, 05, 09, 12, 15, 16, 17 et 24 sont gardées. La 09 reste comme image concept (on en a 4 sur 26, c'est dans la limite).

## 8. Arrêts

1. Après l'étape 1 (choix du design).
2. Après l'étape 2 (validation des 3 références).
3. Après l'étape 4 (test des 8 scènes × 3 modèles + recalibration de la vérif).
4. Après l'étape 5 (planche de la vidéo 4 refaite).

Retour à chaque arrêt : le chemin de la planche, les quotas restants, et 5 lignes au maximum.
