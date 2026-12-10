# Montage automatique — vidéos de la pie (vidéo 1 : Ciclade)

À placer dans `lapiedetective/fiche-montage.md`. Le but est un pipeline réutilisable pour chaque vidéo : script + images → voix → vidéo TikTok prête à poster.

**Avant de coder** : si du code de montage existe déjà (premier épisode VoixOffBD monté avec Claude Code : ffmpeg, voix ElevenLabs, sous-titres), le retrouver et le réutiliser plutôt que tout réécrire. Dire ce qui a été repris.

## 0. Entrées

`lapiedetective/video-01-ciclade/` :
- `script.md` : le fichier `video-1-pie-ciclade.md` (script + les 42 prompts, numérotés, chacun avec la phrase qu'il illustre) ;
- `images/01.png` … `images/42.png` : les images dans l'ordre des prompts (2K, 9:16) ;
- `musique/` : une ou plusieurs pistes d'ambiance libres de droits, fournies par Romain (facultatif, voir §4).

Clé `ELEVENLABS_API_KEY` dans `../commun/.env`.

## 1. Étape A : casting de voix (page d'écoute)

Objectif : Romain écoute et choisit **la voix de la pie**. Pas une voix de narrateur neutre : un personnage. Une détective maline, sûre d'elle, un peu complice, avec une touche de film noir, mais claire et dynamique pour TikTok (environ 3,5 mots/s).

1. Lister les voix disponibles via l'API ElevenLabs (voix du compte et bibliothèque partagée), filtrées sur le **français** natif ou sur un rendu français crédible en multilingue.
2. Sélectionner **10 à 12 voix** variées : environ 6 voix féminines (la pie est « elle » dans les prompts) et 4 à 6 masculines ou neutres pour comparer. Mélanger des registres : grave et feutrée, vive et espiègle, posée et mystérieuse, plus jeune et énergique.
3. Pour chacune, générer **le même extrait** (environ 15 s, avec le meilleur modèle multilingue disponible) :
   > Il y a peut-être de l'argent à ton nom qui dort quelque part. Et personne ne viendra te prévenir. Mais voilà le piège : là-bas, l'argent attend que quelqu'un le réclame.
4. Produire `casting/voix.html` : une page locale avec, par voix, le nom, l'accent ou la langue, une description courte, un lecteur audio, l'ID de la voix et un bouton qui copie l'ID.
5. Indiquer le coût en caractères et ce qu'il reste sur le quota du plan.

**STOP après la page de casting.** Romain choisit une voix (et éventuellement des réglages : stabilité, style, vitesse). Le montage commence ensuite.

## 2. Étape B : voix complète

- Générer la voix du script complet avec la voix choisie, **avec horodatage** (endpoint « with timestamps », alignement par caractère ou par mot).
- Vitesse visée : environ 3,5 mots/s, soit environ 64 s pour ce script. Si la voix est trop lente ou trop rapide, ajuster le paramètre de vitesse plutôt que d'accélérer l'audio après coup.
- Sauver `voix.mp3` et `alignement.json`. Mettre en cache : ne jamais régénérer si le texte et la voix n'ont pas changé.

## 3. Étape C : calage des images

- Chaque prompt du `script.md` est rattaché à une phrase ou à un bout de phrase du script (le titre de chaque prompt). Les prompts marqués « (suite) » partagent la durée de la phrase qui les précède.
- Avec l'alignement, calculer le début et la fin de chaque image : elle apparaît quand sa phrase commence, et sa durée est celle de la phrase, partagée à parts égales avec ses « (suite) ».
- Garde-fous : une image dure **au minimum 1,5 s** et au maximum 3,5 s (au-delà de 3,5 s, le dire dans le rapport, sans recadrage forcé).
- **Images trop courtes : en écarter** plutôt que d'enchaîner 2 ou 3 images en 1 s. On traite la plus courte d'abord :
  1. les « (suite) » de sa phrase partent en premier (la dernière d'abord), les images restantes de la phrase se partagent sa durée ;
  2. si l'image seule de sa phrase reste trop courte, elle peut apparaître jusqu'à 0,5 s plus tôt quand l'image d'avant peut céder ce temps sans passer sous 1,5 s (on garde l'image la plus parlante pour la phrase) ;
  3. sinon elle est écartée et sa voisine la couvre (celle d'avant, ou celle d'après si celle d'avant dépasserait 3,5 s).
- Le rapport liste les **images écartées** (numéro + phrase).
- **La dernière image** (la pie qui attend la réponse) reste **2,5 s de plus** après la fin de la voix, pour laisser le temps de lire la question et de commenter.

## 4. Étape D : montage (ffmpeg)

Format : **1080×1920, 30 i/s, H.264, AAC**, le tout prêt à poster sur TikTok.

- **Mouvements variés** sur chaque image, repris du montage VoixOffBD : zoom avant et zoom arrière (100 % ↔ 108 %), panoramiques gauche→droite, droite→gauche, haut→bas et bas→haut (zoom fixe 106 %, glissé dans la marge), zoom avec glissé en diagonale.
  - Jamais deux fois le même mouvement d'affilée ; amplitude douce ; courbe sinus d'entrée et de sortie ; toujours fluide (image sur-échantillonnée ×3 avant le mouvement, pas d'à-coups).
  - Le sens suit l'image quand c'est possible : un point d'intérêt est estimé à partir des contours de l'image ; s'il est décentré, le panoramique va vers lui et le zoom se fait sur lui ; sinon, alternance des sens.
- **Transitions** : **coupes franches** (`coupe.mp4`), choix de Romain après la vidéo 1. Le fondu enchaîné de 0,2 s reste disponible (`--transition fondu`).
- **Sous-titres** incrustés, calés sur l'alignement :
  - 1 à 3 mots par écran, en majuscules, police très grasse (type Montserrat ExtraBold ou équivalent libre), blanc avec contour noir épais ;
  - **mot clé en or** (#E8B84A ou proche) : les noms et les mots forts (argent, piège, gratuit, Ciclade, arnaque…), au plus un par écran ;
  - centrés, légèrement sous le milieu de l'écran, hors des zones de l'interface TikTok (bas et côté droit) ;
  - apparition légèrement « pop » si c'est simple à faire, sinon apparition nette.
- **Musique d'ambiance** :
  - ton enquête ou film noir discret, sous la voix (environ −20 dB) ;
  - baisse automatique quand la voix parle (sidechain), fondu d'entrée et de sortie ;
  - si `musique/` est vide, produire la vidéo sans musique et le signaler. Romain pourra ajouter un son directement dans TikTok.
- **Petit son de déclic** sur « Mais voilà le piège » et « Un dernier conseil » : **en option**, dans une version à part seulement (`coupe-sfx.mp4`, option `--sfx`), pour tester.
- Quand il y a une musique, exporter aussi une **version sans musique** (`sans-musique.mp4`).

## 5. Contrôles

- La durée de la vidéo égale la durée de la voix + 2,5 s.
- Aucun sous-titre hors cadre, aucun sous-titre qui chevauche le suivant.
- Toutes les images sont soit utilisées dans l'ordre, soit listées comme écartées dans le rapport ; jamais deux fois le même mouvement d'affilée.
- Une **planche de contrôle** `controle.jpg` : une image extraite toutes les 2 s, avec le temps, pour vérifier le calage d'un coup d'œil.

## 6. Réutilisation

Tout est paramétré par dossier vidéo, pour que la vidéo suivante se fasse avec la même commande :

```
node monter.mjs --video video-02-xxx --voix <id> [--transition fondu|coupe] [--sfx]
```

Les réglages par défaut (voix, zoom, sous-titres, volume de la musique) sont dans `config-pie.json`.

## 7. Arrêts

1. **STOP après le casting** (§1) : page `voix.html`.
2. Après le choix de la voix : étapes B à D, puis **STOP** avec les 3 ou 4 vidéos produites, la planche de contrôle et le coût ElevenLabs. Retour en 10 lignes maximum.


## 7. Hook v2 (vidéo 6 et suivantes, 08/10/2026)

Amendement à §4 pour les vidéos qui portent un `titre_ecran` (ou, avec `hook_v2: true`, numérotées 6 et plus) ; les vidéos 1 à 5 gardent le montage ci-dessus.

- **Sous-titres** : un mot à la fois (au lieu de 1 à 3), majuscules, ~5 % de la hauteur de l'image, mot clé en or conservé, centrés dans le tiers inférieur (75 % de la hauteur), sans chevaucher le titre.
- **Titre fixe** : `titre_ecran` de l'en-tête du script, en haut dès 0:00 jusqu'à la fin, 2 lignes au plus, aucun chiffre écrit. Dessiné en image (`lib/titre.py`, Python + Pillow) puis superposé : police display condensée grasse (Anton, Bebas Neue, Barlow Condensed ExtraBold ou Montserrat, au choix dans `config-pie.json`), interligne resserré, texte blanc sur bandeau sombre semi-transparent à coins arrondis, ou texte or #E8B84A à contour sans bandeau (comparaison du 08/10, choix de Romain en attente).
- **1re image** tenue sans coupe jusqu'à la fin de la 1re phrase de la voix ; un zoom lent reste permis.
- Réglages : `config-pie.json` (`hook_v2`, `hookV2`). Détail et contrôles : `CLAUDE.md`, `lib/hook.mjs`.
