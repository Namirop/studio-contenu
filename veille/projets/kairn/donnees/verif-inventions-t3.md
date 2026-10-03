# Vérification des inventions — T3 (jugement aveuglé)

Faite sans ouvrir `correspondance.json`. Les lettres A–E sont celles de `jugement-t3.md`, qui changent d'un contenu à l'autre.

**Sources de vérification** : transcription Groq (`analyse/<id>.json`), images de la vidéo complète à 1 image/s (ré-extraites avec ffmpeg depuis `videos/<id>.mp4`), images des carrousels, grille or.

**Couverture** : tout ce qui se vérifie a été vérifié sur les 10 contenus, c'est-à-dire les timecodes par rapport à la durée réelle, les textes à l'écran, les noms (apps, marques) et l'apparition des incrustations. Les descriptions de gestes et d'expressions n'ont été vérifiées que par sondage, et jamais comptées comme inventions sauf contradiction nette avec l'image.

---

## 1. Invention majeure et systématique : des timecodes au-delà de la fin de la vidéo

Dans ces colonnes, la chronologie dépasse la durée réelle d'un facteur ×1,37 à ×1,57, régulier. Tout le minutage est donc faux, pas seulement la fin.

| Contenu | Durée réelle | Colonne(s) | Fin annoncée |
|---|---|---|---|
| 7642009435614842145 | 98,5 s | C | 138 s |
| 7645186818308115745 | 139 s | D | 218 s |
| 7653062748493925665 | 139,9 s | B | 220 s |
| 7657530666363440416 | 144,5 s | B | 224 s |
| 7679085942291877153 | 92,6 s | A, E | 133 s, 132 s |
| 7680961170139827489 | 107,3 s | B | 147 s |
| 7681344742050860320 | 103,6 s | D | 144 s |
| 7683858420713262368 | 93 s | B, D | 132 s, 133 s |

Ce motif se détecte en code (fin annoncée > durée + 2 s) et doit être compté comme un **échec de format**. Le facteur étant constant, il s'agit probablement d'un ou deux modèles précis : à identifier à l'ouverture de la correspondance.

## 2. Autres inventions (ponctuelles)

| Contenu | Col. | Ce qui est affirmé | Réalité |
|---|---|---|---|
| 7642009435614842145 | B | « il prend/montre une feuille et un stylo », « il lève un stylo » | aucun stylo visible sur 45–80 s |
| 7653062748493925665 | E | « aucun écran d'application visible » | bannière Diane AI visible à 105 s (≈ 1 s, entre deux images prélevées) |
| 7683858420713262368 | C | capture de l'app « toujours visible » sur 73–80 s | bannière visible de 70 à 72 s seulement |
| 7661921760635407649 (carrousel) | B | « Musique de fond » sur chaque slide | le modèle n'a reçu que des images : affirmation invérifiable |

## 3. Erreurs héritées de la transcription (pas des inventions)

Groq a mal transcrit le nom de l'app : « Jan.ai », « Djanai », « Jania » au lieu de **Diane AI**. Il a aussi écrit « très skillégal », « amphibondé », « feuille de nom », « à bonnes temps ». Les colonnes qui recopient ces erreurs ne sont pas pénalisées pour invention. En revanche, celles qui écrivent « Diane AI » l'ont corrigé en lisant l'écran, et c'est une vraie qualité.

**Conséquence pour la mesure « fidélité verbatim »** : si la référence est la transcription Groq, elle récompense le fait de recopier les erreurs de Groq et pénalise les corrections. Il faut soit ignorer les mots où la sortie corrige Groq, soit considérer la mesure comme approximative.

## 4. Bug du banc : les images s'arrêtent à 120 s

`framesT3` appelle ffmpeg avec `fps=0.5` et `-frames:v 60`. ffmpeg s'arrête donc à la 60ᵉ image, soit **120 s**, au lieu de répartir 60 images sur toute la vidéo. Sur 3 vidéos de T3 (7645186818308115745, 7653062748493925665, 7657530666363440416, qui durent 139 à 144 s), les colonnes « images » (Sonnet, Luna) **n'ont pas vu les 20 à 25 dernières secondes**. Elles avaient la transcription, mais pas l'image. C'est un désavantage pour elles dans la comparaison.

Correctif : `fps = min(0.5, 60 / durée)`. À appliquer avant le pilote.

Les courtes incrustations (bannière Diane AI d'environ 1 s) tombent souvent entre deux images à 1 image/2 s. C'est une limite structurelle du mode « images », à connaître.

## 5. Bilan par contenu (inventions uniquement)

| Contenu | A | B | C | D | E |
|---|---|---|---|---|---|
| 7642009435614842145 | non | oui (stylo) | **oui (timecodes)** | non | non |
| 7645186818308115745 | non | non | non | **oui (timecodes)** | non |
| 7653062748493925665 | non | **oui (timecodes)** | non | non | oui (« aucun écran ») |
| 7657530666363440416 | non | **oui (timecodes)** | non | non | non |
| 7661813193253063968 (carr.) | non | non | non | non | non |
| 7661921760635407649 (carr.) | non | oui (musique) | non | non | non* |
| 7679085942291877153 | **oui (timecodes)** | non | non | non | **oui (timecodes)** |
| 7680961170139827489 | non | **oui (timecodes)** | non | non | non |
| 7681344742050860320 | non | non | non | **oui (timecodes)** | non |
| 7683858420713262368 | non | **oui (timecodes)** | oui (durée bannière) | **oui (timecodes)** | non |

\* Colonne E du carrousel 7661921760635407649 : tous les timecodes sont à « [0-0s] ». Ce n'est pas une invention mais une chronologie inutilisable, à compter en échec de format.

## 6. Contrôle humain (Romain)

- **T1, contenu 7642009435614842145** : A > B = C. Tout est exact, sans invention.
- **T3** : 3 contenus à classer, pour vérifier que le classement automatique concorde.
