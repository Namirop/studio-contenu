# Phase 3 — Synthèse : la bibliothèque de patterns

À placer dans `docs/phase-3-synthese.md`. Prérequis : la correction de la règle de réplication (niveaux réplique / tendance / signature) est commitée.

## 1. But

Transformer les résultats de la grosse passe en une **bibliothèque de patterns** directement utilisable par le futur générateur de scripts (phase 4). Brief §9.1 et §9.2.

Aucune nouvelle collecte et aucune nouvelle analyse vidéo : on travaille uniquement sur ce qui est déjà en cache (métadonnées, niveau 1, décompositions niveau 3, transcriptions, classement passe 2, commentaires classés, lifts).

## 2. Ce qui sort

| Fichier | Rôle |
|---|---|
| `projets/kairn/donnees/bibliotheque/patterns.json` | Source de vérité, lue par le générateur. Une entrée par pattern. |
| `projets/kairn/donnees/bibliotheque/gabarits.json` | Structures réutilisables seconde par seconde. |
| `projets/kairn/rapports/bibliotheque-patterns.md` | Version lisible pour Romain, générée **depuis le JSON** (jamais écrite à la main). |

## 3. Deux parties strictement séparées

### 3.1 Partie calcul (code, gratuit, déterministe)

Tous les chiffres viennent du code. Le modèle n'écrit **aucun** chiffre.

Pour chaque catégorie de chaque axe (hook, sujet, structure, format) et pour chaque trait (`chiffre_hook`, `adresse_tu`, `mot_transgressif`, `promesse`, `ouverture`, `public`) :

- `niveau` : `replique` | `tendance` | `signature` | `non_concluant` | `a_eviter`
  - `replique`, `tendance` et `signature` : règles de la correction précédente ;
  - `a_eviter` : ≥ 4 créateurs et ≥ 60 % d'entre eux ↓ (ex. affirmation choc, explication vulgarisée d'un fait 0↑ 3↓) ;
- `lift_median`, `dispersion` (écart interquartile des lifts par créateur), `n_contenus`, `n_createurs`, `haut_bas` (↑/↓ total et par moitié) ;
- `fraicheur` (étiquette + lifts 0–30 / 30–90 / 90–365) ;
- `qualite` : enregistrements/vues, partages/vues, part de commentaires de niche ;
- `sous_niches` : répartition des contenus et lift par sous-niche (n ≥ 5, sinon « trop peu ») ;
- `formats` où il marche (lift par format, n ≥ 5) ;
- `declinabilite` : nombre de sujets distincts sur lesquels il a réussi (lift > 1), avec la liste ;
- `comptes` : créateurs où il a été vu, avec leur sous-niche principale et leur lift ;
- `exemples_reussis` : jusqu'à 5 contenus **dans la niche**, les meilleurs lifts, **au plus 2 par créateur** (sinon un compte monopolise) : id, URL TikTok, créateur, sous-niche, lift, hook verbatim (transcription 0-3 s + texte à l'écran) ;
- `exemples_rates` : jusqu'à 3 contenus du même pattern parmi les flops du créateur, mêmes champs ;
- `pertinence_kairn` : voir §5.

Les lifts plafonnés (×0,1 à ×10) sont ceux utilisés partout.

### 3.2 Partie rédaction (Sonnet 5.5)

**Seulement** pour les patterns `replique`, `tendance` et `signature`, plus les hooks dont la part de commentaires de niche est ≥ 50 % quel que soit leur niveau. Les autres gardent uniquement leur ligne chiffrée.

Entrée par pattern : la fiche chiffrée (pour contexte, pas à recopier), puis les décompositions niveau 3, les transcriptions et les textes à l'écran des `exemples_reussis` et des `exemples_rates`.

Sortie demandée (JSON strict) :

- `description` : ce qu'est le pattern, en une ou deux phrases simples ;
- `mecanisme` : pourquoi il semble marcher, appuyé sur ce qu'on voit dans les exemples ; **chaque affirmation cite au moins un id de contenu** ;
- `formule_hook` : la forme abstraite (ex. « N [techniques interdites] pour [résultat] sans [effort] ») et 3 à 5 hooks verbatim tirés des exemples ;
- `ce_qui_separe_reussi_rate` : la différence observable entre les réussites et les ratés **du même pattern** (rythme, preuve, longueur, chute…), avec ids. C'est la partie la plus utile : elle dit comment bien exécuter le pattern, pas seulement lequel choisir ;
- `gabarit` : déroulé seconde par seconde (0-3 s, 3-10 s, corps, fin), déduit des décompositions des réussites ;
- `declinaisons_kairn` : 3 sujets possibles pour Kairn, pris dans les sous-niches révision, langues et mémoire, sans écrire le script.

Garde-fous :

- vérification en code après la réponse : chaque id cité existe et fait bien partie des exemples fournis, sinon la fiche est rejetée et relancée une fois, puis marquée `a_verifier` ;
- tout chiffre présent dans le texte rédigé fait rejeter la fiche (les chiffres sont injectés par le code au rendu) ;
- un appel par pattern, consignes et grille mises en cache du prompt ; passer par le traitement en lot si le fournisseur le propose ;
- cache par empreinte des entrées : relancer la synthèse sans changement de données ne coûte rien.

## 4. Carrousels

Trop peu de carrousels classés pour conclure (11). Une section « Carrousels : données insuffisantes » qui liste ce qu'on a, **sans pattern ni rédaction**. Une passe dédiée viendra plus tard.

## 5. Pertinence pour Kairn et « par où commencer »

`pertinence_kairn` est un champ calculé, transparent, pas un jugement du modèle :

- `public` : `cible` si ≥ 50 % des contenus du pattern sont en révision, langues ou mémoire et que la part de commentaires de niche est ≥ 35 % ; `divertissement` si la part de commentaires de niche est < 15 % (cas de la culture G) ; sinon `mixte` ;
- `tournable` : `oui` si le pattern marche en face caméra ou s'il ne dépend pas du format, `non` s'il exige un format que Romain ne fait pas (sketch, split-screen…).

En tête de `projets/kairn/rapports/bibliotheque-patterns.md`, une section **« Par où commencer »** : les 6 à 8 patterns classés dans cet ordre :

1. niveau (`replique` > `tendance` > `signature`) ;
2. puis `public` (`cible` > `mixte` > `divertissement`) ;
3. puis part de commentaires de niche ;
4. puis enregistrements/vues.

Les patterns `déclinant` ou `saturé` descendent d'un rang de niveau. Pour chacun, une ligne : niveau, lift, ↑/↓, fraîcheur, commentaires de niche, enregistrements, et un lien vers sa fiche.

En fin de document : la liste `a_eviter`, une ligne par pattern, et le comparatif des sous-niches repris du rapport.

## 6. Coût

Estimation à mesurer avec un dry-run d'abord : environ 20 à 30 patterns rédigés, ~3 $. **Plafond dur : 6 $.** Disjoncteur et compteur habituels.

## 7. Tests

- calcul du niveau sur des cas construits (dont 1↑ 1↓ par moitié → pas `replique`) ;
- exemples : jamais plus de 2 par créateur, toujours dans la niche ;
- rejet d'une fiche qui cite un id absent ou contient un chiffre ;
- le markdown est régénéré depuis le JSON, et ses chiffres sont identiques à ceux du JSON ;
- une deuxième exécution sans changement ne fait aucun appel au modèle.

## 8. Arrêt

STOP après la génération. Commit. Retour à Romain en **10 lignes maximum** :

- le nombre de patterns par niveau ;
- les 6 à 8 de « Par où commencer » ;
- le coût réel ;
- les fiches `a_verifier`, s'il y en a.

Joindre les deux fichiers de la bibliothèque. La relecture se fait de mon côté : aucune vérification manuelle n'est demandée à Romain.

Ensuite : phase 4, le générateur de scripts par lots de 5. Après la recollecte J+7 du 06/10, la bibliothèque sera recalculée (gratuit pour la partie calcul, rédaction relancée seulement pour les patterns dont les entrées ont changé).
