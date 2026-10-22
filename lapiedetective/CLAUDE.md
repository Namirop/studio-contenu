# lapiedetective — production de la chaîne La Pie Détective

Chaîne TikTok « images IA + voix off » : script → images (Seedream) → vérification → voix (ElevenLabs) →
montage. Ce fichier suffit à reprendre la production sans l'historique des conversations.

> Emplacement : `studio-contenu/lapiedetective` (ex `kairn/contenu/veille/projets/images-ia/production`,
> rangé le 07/10/2026). Dépôt git unique à la racine `studio-contenu`. L'**analyse** des 12 comptes du
> format (fiche, grille, rapport) vit dans le moteur : `../moteur/projets/lapiedetective/`.
> Toutes les commandes se lancent **depuis ce dossier**. Clés dans `../commun/.env` (un `.env` local prime).

## Contenu

- `video-NN-<sujet>/` : une vidéo = `script.md` (scènes + prompts), `images/`, `generation.json` (essais,
  vérifs), `validation.json` (verdicts de Romain), `planche.html`, `voix.mp3`, `sortie/coupe.mp4`.
  Médias ignorés par git (gardés sur le disque).
- `generer-images.mjs`, `verifier-images.mjs`, `retenir-essai.mjs`, `monter.mjs`, `casting.mjs` : les étapes.
- `lib/` : génération, vérification (`verification.mjs`, grille v2), scènes, OCR, ElevenLabs, montage.
- `blocs-communs.md` : blocs de prompt par défaut et leçons de validation. `fiche-montage.md` : la spec du montage.
- `config-pie.json` : voix, vidéo, sous-titres, musique par défaut.
- `atelier-pie/` : redéfinition du design de la pie (V2) ; `tests-modeles/` : comparatif des modèles,
  **références de la pie** (`tests-modeles/refs/ref-34`, `ref-34-gauche`, `ref-profil`) et données OCR.
- `calibration/` : rapports d'accord vérif / Romain et attendus de non-régression.

## Règles

- **Un seul modèle d'image par vidéo**, jamais de mélange (4.5, 4.0 ou Flash). Si le quota d'un modèle ne
  suffit pas pour toutes les images d'une vidéo, basculer toute la vidéo sur l'autre modèle (pas de complément).
- Design **V2** : bras dans les manches, gants seuls, aucune aile, trench fermé, plastron blanc dans le V du col.
  Ailes pendantes = refus. Pas de gestes fins. Cadrage large.
- Vérif à deux niveaux : bloquant = escalade (`--refaire`, marches 1-5) ; mineur = noté. **Test des 1,5 s** : un
  défaut qu'on ne remarque pas en 1,5 s est mineur, y compris sur les images strictes (1-3 et dernière).
- Vérif = Claude headless (`claude -p`, abonnement : `ANTHROPIC_API_KEY` retirée de l'env de l'enfant).

## État (07/10/2026)

- Vidéos 1 à 5 montées ; **4 et 5 validées par Romain** (musique ajoutée par lui dans TikTok à la publication).
- Vidéo 5 (seedream-4.0) : premier passage en `--verif auto` (20/25 OK du premier coup). Vérif recalibrée le
  07/10 : rejeu **34/34** d'accord avec Romain (`calibration/attendus-video-05-retard-avion.json`).
- Quotas gratuits (décompte local) : 4.0 → 124/200 restants (07/10) ; 4.5 → « 87/200 » relevé au 06/10.
- Montage : les clips (`.cache/clips/`) et `sortie/coupe.mp4` sont écrits via un `*.part.mp4` renommé en fin de
  rendu (`ecrireAtomique`, `lib/montage.mjs`), depuis qu'un plantage ffmpeg (manque de RAM, 07/10) avait laissé
  des clips tronqués repris par le cache. Un `*.part.mp4` restant après un arrêt brutal est sans effet, supprimable.

## Hook v2 (à partir de la vidéo 6, spec du 08/10/2026)

Test en bloc, pas une règle démontrée (étude : `../moteur/docs/rapport-hooks-images-ia.md`). `config-pie.json` : `hook_v2: true` (réglages dans `hookV2`) ; `false` revient à l'ancien montage ; les vidéos 1 à 5 (sans `titre_ecran`) gardent l'ancien comportement ; `--hook v1|v2` force. `lib/hook.mjs` :

- **script.md** : champ `titre_ecran : …` dans l'en-tête (8 mots au plus, question ou promesse, **sans chiffre**) ; 1re phrase de la voix ≤ 12 mots (cible 7 à 10, rien si plus courte) ; **scène 1 : la pie en situation, jamais [FOND UNI]**. Contrôle : `node controler-script.mjs --video <dossier>` (aussi lancé par `generer-images.mjs` et `monter.mjs` avant toute dépense) — erreurs : titre absent / trop long / chiffre, scène 1 en [FOND UNI] ; avertissements : 1re phrase > 12 mots, chiffre écrit dans une scène d'accroche.
- **Règles** : retirée : « pas d'objet du quotidien nommé dans les 3 premières secondes » ; modifiée : un chiffre peut être **dit** dans le hook, jamais **écrit** à l'écran dans les 3 premières secondes (titre ni image).
- **Montage** : titre fixe en haut de 0:00 à la fin, **dessiné en image** (`lib/titre.py`, Pillow, superposé par ffmpeg) : police display condensée (`titreEcran.police` : anton, bebas, barlow, montserrat), interligne resserré, capitales de 46 px, texte or #E8B84A à contour noir sans bandeau (`style: or`, retenu) ou blanc sur bandeau sombre semi-transparent à coins arrondis (`style: bandeau`) ; surcharge `--titre-police` / `--titre-style` ; sous-titres d'**un mot** (172 px sous libass = capitales 76 px + contour 2 × 10 = 96 px, 5 % de la hauteur, mesuré au pixel ; mots trop larges réduits ; à 75 % de la hauteur) ; 1re image tenue sans coupe jusqu'à la fin de la 1re phrase de la voix (horodatage ElevenLabs).
- **Titre fixe sur les 3 premières images seulement** (`NB_IMAGES_TITRE`, 08/10) : style retenu = Anton or #E8B84A à contour noir, sans bandeau, sur **une ligne** si elle tient dans 960 px, sinon deux lignes centrées l'une sur l'autre. La consigne « place libre en haut » dans les prompts a été **testée puis retirée** (vidéo 6 : respectée par 9 images sur 29, et source de bandes bleu marine ; voir `blocs-communs.md`). Le défaut de vérif `haut_occupe` (visage ou objet principal dans la bande du titre, 8 à 20 % de la hauteur) ne s'applique plus qu'aux images 1 à 3 : mineur, bloquant seulement pour l'image 1.
- **[DÉCOR JOUR]** (08/10, vidéo 6) : le bloc Décor est nocturne et fait apparaître un ciel ou un plafond bleu nuit au-dessus des murs des intérieurs vides (images 1, 2, 27, 29 refusées, malgré les consignes de plafond ou de mur plein cadre). Mode de fond `[DÉCOR JOUR]` (bloc « Décor jour » de `blocs-communs.md`, repli sur Décor s'il manque) : lumière du jour, murs jusqu'au bord haut, pas de ciel. Les scènes `[DÉCOR]` ne changent pas.
- **Quota de voix** : `monter.mjs` refuse de générer si le quota ElevenLabs restant est inférieur à la longueur du script en caractères (message avec le reste et la date de remise à zéro) ; en pratique une vidéo décompte ~70 unités du compteur pour ~1 150 caractères de texte (mesuré sur les vidéos 1 à 5), donc la règle est très prudente.
- **Variante sans toucher à une vidéo publiée** : `node monter.mjs --video <dossier> --variante hook-v2 --hook v2 [--yes]` monte `script-hook-v2.md` dans `sortie-hook-v2/` (voix et alignement à part) et copie `final-hook-v2.mp4`. Test fait sur la vidéo 5 (aucune image régénérée).
- **Suivi** : `mes-posts.json` (moteur) porte `version_hook` (v1 : vidéos 1 à 5 ; v2 ensuite) et `restant_1s/2s/3s` ; `node suivi-hook.mjs` sort le tableau v1 / v2 (médianes des vues, des % restants à 1/2/3 s, du % regardé en moyenne) — à lancer après ~10 vidéos v2.

## Commandes

```bash
npm test                                                     # tests unitaires
node generer-images.mjs --video <dossier> [--modele seedream-4.5|seedream-4.0|seedream-flash] [--verif ombre|auto|non] [--dry-run]
node verifier-images.mjs --video <dossier>                   # vérif des images courantes, planche reconstruite
node verifier-images.mjs --rejouer <dossier>                 # non-régression de la vérif (rien d'écrit)
node retenir-essai.mjs --video <dossier> --essais 03:2,17:1  # choix de Romain sur la planche
node monter.mjs --video <dossier> [--voix <id>] [--transition fondu|coupe] [--sfx] [--hook v1|v2] [--variante <nom>] [--yes]   # --yes = payant (voix)
node controler-script.mjs --video <dossier> [--script <fichier>]   # contrôles du hook v2 (gratuit)
node suivi-hook.mjs                                          # tableau v1 / v2 du suivi des vidéos publiées
node casting.mjs [--yes]                                     # casting de la voix
```
