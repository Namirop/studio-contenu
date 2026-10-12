# Blocs communs par défaut des vidéos de la pie

Utilisés par `generer-images.mjs` quand le `script.md` d'une vidéo n'a pas sa propre section de blocs communs.
Mettre ici toute correction du personnage ou du style qui doit valoir pour les vidéos suivantes.
Dernière mise à jour : 06/10/2026 (**blocs v2, atelier pie** : la pie redéfinie, design V2 — ses bras dans les manches,
gants seuls, aucune aile visible, plastron blanc dans le V du col ; cadrage large ; fonds [DÉCOR] / [FOND UNI]).
Détail et tests : `atelier-pie/fiche.md`.

Assemblage d'un prompt (`lib/scenes.mjs`, `prompt`) : bloc P ou N (scène à la place de `{SCENE}`), puis le bloc de fond
indiqué par la scène, puis le cadrage, puis le suffixe.

## Blocs communs

**P = scène avec la pie.** Références : `ref-34`, `ref-34-gauche`, `ref-profil` (`tests-modeles/refs/`).

```
Create ONE single illustration: one magpie, one scene, full frame. The reference images are only for the character's appearance. Do NOT make a character sheet: no multiple poses, no expression panels, no turnaround, no grid.

Character (keep exactly identical to the reference images): a magpie detective, cartoon bird head on a slim upright cartoon body.
- Head: glossy black head, strong dark grey beak (never yellow), yellow eyes with black pupils, sharp knowing look.
- Hat: black fedora with a beige band and one small grey feather tucked in the band.
- Coat: beige double-breasted trench coat, knee length, CLOSED and buttoned, belt tied at the waist. The white chest shows only in the V between the lapels, above the belt; below the belt the coat is closed and covers the body. Slim silhouette.
- Arms: two arms fully inside the coat sleeves, ending in teal-blue gloves. Exactly two arms and two gloved hands. No feathers at the cuffs. NO wings anywhere: nothing sticks out of her back, sides or shoulders.
- Tail: long black-and-white tail feathers coming out under the back of the coat.
- Legs: thin dark grey bird legs with three-toed feet.
2D cartoon, clean thick black outlines, flat colors with simple shading, no texture, no glossy or rainbow effects.

Use a NEW pose that fits the scene; do not copy the reference pose. Both gloved hands are always doing something visible (holding, pointing, gesturing). Never a hand on the hip. Exactly two hands.

Scene: {SCENE}
```

**N = scène sans la pie.** Référence : `style-ref-porte` seulement.

```
Create ONE single illustration, full frame. No magpie in this image: do NOT draw the magpie or any animal mascot. Same art style as the reference: 2D cartoon, clean thick black outlines, flat colors with simple shading, no texture, no glossy or rainbow effects.

Scene: {SCENE}
```

**Décor** : fond des scènes marquées `[DÉCOR]` (la scène se passe quelque part).

```
The scene takes place in a real, simple environment (as described) that fills the whole background: floor, walls, furniture at a consistent scale. Night-time mood with a night-blue and warm gold color palette. No floating objects, no picture inside the picture, no empty starry space.
```

**Décor jour** : fond des scènes marquées `[DÉCOR JOUR]` (intérieur vide ou clair où le bloc Décor, nocturne, fait
apparaître un ciel ou un plafond bleu nuit au-dessus des murs : vidéo 6, 08/10/2026). Les scènes `[DÉCOR]` ne changent pas.

```
The scene takes place in a real, simple interior that fills the whole background: floor, walls and furniture at a consistent scale. Bright daytime mood with soft warm daylight, white or light walls. The walls reach the top edge of the image: no night sky, no stars, no window onto the night, no dark blue area anywhere. No floating objects, no picture inside the picture.
```

**Fond uni** : fond des scènes marquées `[FOND UNI]` (objet seul, concept, pose de la pie sans lieu).

```
Plain deep night-blue background with a few subtle gold sparkles, a soft floor shadow under the subject.
```

**Cadrage** de toutes les scènes (plus d'exception waist-up depuis l'arrêt 3 de l'atelier : aucun modèle ne la
respectait ; la règle « au plus la moitié de la hauteur » est supprimée aussi). Pour la dernière image d'une vidéo, le
montage fait un zoom lent vers le visage (`monter.mjs`, ~100 → 130 %).

```
Framing: wide shot, the characters are seen in full from head to feet with clear space above the hat; nothing important cut by the edges.
```

*Consigne « place libre en haut » : testée puis retirée (vidéo 6, 08/10/2026).* Demander un quart supérieur vide n'était
respectée que par 9 images sur 29 et produisait des bandes bleu marine unies et du fond étoilé au-dessus des murs
(images 1, 2, 27, 29 refusées). Le titre fixe ne couvre plus que les 3 premières images : on ne contraint plus le prompt.

**Suffixe pour toutes les scènes**

```
Simple composition, few objects, realistic proportions between characters and objects. Vertical 9:16. No text, no letters, no numbers, no symbols of any alphabet anywhere: documents, screens, signs, calendars and cards are blank or show plain shapes and wavy lines only. No border, no frame, no vignette.
```

## Règles d'écriture des scènes (fiche atelier §4 ; aussi pour les réécritures de l'échelle d'escalade)

1. **Écrans** : jamais un écran vu de face s'il est tenu ou utilisé par un personnage qui nous fait face ; on le montre
   de dos, de côté ou par-dessus l'épaule. Son contenu se limite à une lueur ou une forme simple, sans « bouton ».
2. **Échelle** : pas d'objet « géant » ou « énorme » sauf si c'est voulu et dit ; tailles réalistes.
3. **Deux personnages** : qui est à gauche, qui est à droite, à quelle distance, sur le même sol ; personne caché
   derrière la tête de l'autre.
4. **Images concept** (objet seul, symbole) : au plus une sur quatre ; on préfère un personnage qui agit dans un lieu.
   Chaque image doit se comprendre seule, au moins à peu près.
5. **Éléments récurrents** (calendrier, écran, enveloppe, sablier) : toujours la même description d'une vidéo à l'autre.
6. Chaque scène commence par son mode de fond `[DÉCOR]` ou `[FOND UNI]` (ex. `[FOND UNI] The magpie…`).
7. **Gestes des mains** : éviter les gestes fins (couper avec des ciseaux, nouer, taper au clavier en gros plan,
   manipuler de petits objets) ; préférer des gestes simples (tenir, montrer, pointer, ouvrir).
8. **Pas de façade** de magasin ou de bâtiment vue de l'extérieur (elle génère des enseignes, vidéo 4 : « GYTEMS »,
   « SYMENS ») : montrer les lieux de l'intérieur.
9. **Aéroports** (et gares, halls) : ni écran d'affichage, ni panneau, ni banderole, ni logo ; chaque scène de ce type
   le dit (« No display screens, no signs, no logos »), avions compris (« plain fuselage with no logo and no lettering »).

## Personnages et objets récurrents (descriptions de référence)

Référence écrite (non lue par le code) : à reprendre mot pour mot dans les scènes pour garder le même rendu d'une vidéo à l'autre.
Rassemblée le 08/10/2026 à partir des `script.md` des vidéos 2 à 6 ; chaque script peut la rappeler dans sa section
« Personnages récurrents ».

- le client (Lucas, dans la vidéo 6) : *a young man with short brown hair, a mustard-yellow hoodie and jeans*
- le vendeur : *a salesman in a blue suit* ; le commerçant : *a shopkeeper with a grey apron*
- l'agente : *an airline desk agent in a plain navy uniform with a light blue scarf* ; le personnel de la compagnie : *airline staff in plain navy uniforms*
- **le propriétaire (ajouté le 08/10/2026, vidéo 6)** : *a middle-aged landlord with a grey moustache, round glasses, a beige cardigan over a white shirt and brown trousers*
- calendrier : *a wall calendar grid of blank squares with no header row* (+ « no numbers » ; plusieurs : *blank wall calendars*)
- sac d'argent : *a plain brown cloth money bag tied with string* (+ « No symbols on the bag »)
- marteau de juge : *a wooden judge's gavel*
- loupe : *a magnifying glass*
- enveloppe : *a plain white envelope* (+ « Envelope blank »)

## Leçons de validation

- Atelier pie (06/10) : la pie avait des bras gantés ET des ailes, soit quatre membres ; le modèle sortait les ailes par
  les épaules, les côtés ou les bras. Le design V2 met les ailes dans les manches (gants seuls). « Coat open at the
  collar » ouvrait tout le manteau (ventre et jambes visibles) : la ligne Coat précise « CLOSED and buttoned ».
- Objets « vierges » (dominos, cartes, calendriers) : préciser « completely blank, no dots / no symbols » ; un calendrier
  sans rangée d'en-tête (le modèle y écrit des chiffres ou des idéogrammes).
- Le modèle peut ajouter un fin cadre ou une vignette malgré la consigne : à vérifier sur la planche.
- Seedream 4.0 ajoute du grain, des dégradés et des lettres sur les enseignes : préciser « no sign and no lettering »
  dans les scènes de magasin.
- Chaque image est vérifiée par Claude (headless, abonnement) : `verifier-images.mjs`, grille v2 dans
  `lib/verification.mjs`, mode « ombre » par défaut. Une image refusée se refait avec `--refaire` (échelle d'escalade :
  relance, cadrage resserré, nouvelle idée, version simple, repli sur une image validée).
- Les verdicts de chaque vidéo sont dans `<vidéo>/validation.json` (historique des versions, essais de l'escalade).
- Avant l'atelier (vidéos 1 à 4, ancienne pie) : cadrage « medium-wide », lignes « matte teal-blue wings », « wings stay
  completely folded » ; ces blocs restent dans les `script.md` des vidéos 2 et 3.

## Leçons de la vidéo 10 (12/10/2026)
- **Billets** : jamais « green banknote » (le modèle dessine des dollars). Écrire : *a pale grey-blue euro-style banknote, pastel colours, no portrait, no numbers*.
- **Boulangerie et petits commerces** : trois personnages dans un lieu clos = pie trop petite et objets incohérents. Deux personnages au plus, pie au premier plan (tête à hauteur de l'épaule de l'humain), comptoir vide (pas d'objet posé qui finit par flotter).
- **Yeux de la pie** : des yeux jaunes vides, sans pupille, apparaissaient sans être relevés. Code de vérif `yeux` ajouté (bloquant, défaut de design) ; la consigne d'une scène où la pie lève les yeux peut préciser *yellow eyes with clearly visible round black pupils*.
