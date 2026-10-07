# Phase 4 — Générateur de scripts par lots de 5

À placer dans `docs/phase-4-generateur.md`. Prérequis : la correction des niveaux (règle de réplication et traits binaires) est commitée et la bibliothèque régénérée.

## 1. But

Produire, à la demande et pour quelques centimes, des lots de 5 scripts que Romain lit face caméra. Chaque script est étiqueté et traçable, pour que la boucle (phase 5) puisse relier une performance à des patterns. Brief §9.3 et §10.

Entrées : `bibliotheque/patterns.json`, `bibliotheque/gabarits.json`, et un fichier `projets/kairn/kairn.json` (voir §4). Aucun appel à Apify ni aux modèles d'analyse.

## 2. Commande

```
node veille.mjs scripts [--sous-niche revision|langues|memoire] [--pattern <id>] [--dry-run]
node veille.mjs scripts --regenerer <id-script>      # remplace un seul script du lot
```

## 3. Composition d'un lot (code, avant tout appel au modèle)

- Chaque script repose sur **une combinaison** : 1 hook ou 1 structure tiré de la bibliothèque, plus les ingrédients `replique` ou `tendance` compatibles (chiffre dans le hook, promesse de facilité, éviter une erreur, ouverture par une question…).
- Répartition par défaut :
  - 3 scripts bâtis sur des combinaisons `replique` ou `tendance` ;
  - 1 script `signature` (un pattern fort chez un seul créateur, pour le tester) ;
  - 1 script libre parmi les deux premières catégories.
- Sous-niches par défaut : 2 révision, 2 langues, 1 mémoire. Jamais de culture G, sauf avec `--sous-niche`.
- Format : face caméra uniquement (`tournable: oui`).
- Exclusions :
  - patterns `a_eviter`, et `declinant` ou `saturé` sauf en `signature` ;
  - deux scripts d'un même lot ne partagent pas la même formule de hook ;
  - pas de sujet déjà traité dans un script du registre (§6), lot 1 compris (`docs/scripts-lot-1.md`, à importer dans le registre).
- Pour la boucle : chaque script n'ajoute qu'**un seul pattern nouveau** par rapport aux scripts déjà tournés. La combinaison est consignée dans le registre.

## 4. Rédaction (Sonnet 5.5, un appel par script)

Le modèle reçoit : les fiches des patterns choisis (description, formule, gabarit, réussi vs raté, déclinaisons), 3 hooks verbatim d'exemples, la sous-niche, et `projets/kairn/kairn.json`.

`projets/kairn/kairn.json` contient, issus de PRODUCT.md :

- **ce que fait Kairn**, seules affirmations autorisées : « tu colles un texte, un cours ou une capture d'écran ; kairn en tire les concepts, te pose des questions dessus, et te les repose au bon moment (répétition espacée) ; quelques minutes par jour » ;
- **mentions d'accès** (`acces`) : « essai sans compte sur kairn.me » dans **un script sur deux** (numéros impairs du lot), « lien dans la bio » dans les autres ;
- **ce que Kairn n'est pas**, à ne jamais dire : une app où l'on crée ses cartes, un outil de notes, un chatbot. Pas d'app native, pas de version anglaise, aucun chiffre d'utilisateurs, aucun témoignage ;
- **voix** : tutoiement, phrases simples, pas d'emoji, pas de point d'exclamation dans le texte à l'écran.

Sortie (JSON strict) par script :

- `hook` : la phrase dite de 0 à 3 s ;
- `texte_ecran` : le titre affiché au début ;
- `script` : le texte complet à lire tel quel, paragraphes courts ;
- `fin` : la dernière phrase, séparée ;
- `indication_tournage` : une seule ligne, facultative.

Règles d'écriture, issues de la partie « réussi vs raté » de la bibliothèque :

- la valeur arrive avant 10 s : pas de préambule sur la douleur de l'étudiant ;
- les éléments annoncés sont tous donnés, chacun avec un exemple concret ;
- **kairn apparaît comme l'outil de la méthode, brièvement, dans le corps ou juste avant la fin, jamais comme une vente** ;
- la phrase sur kairn décrit exactement le mécanisme, mais **formulée autrement d'un script à l'autre** : le modèle reçoit les phrases kairn des autres scripts du lot ;
- la fin est une action liée au contenu (question à laquelle répondre en commentaire, mini quiz, « enregistre et reviens-y dans 3 jours »), pas « abonne-toi » ni un entonnoir.

Longueur : `motsCible` = durée visée × `pilote.generateur.motsParSeconde` (constante, 2,6 par défaut), arrondi au mot. Durée visée : médiane des exemples réussis, bornée à 30-60 s. La longueur demandée au modèle vaut `motsCible × facteurMotsPrompt` (1 par défaut) ; le garde-fou reste sur `motsCible`. Le texte compté est le texte lu : `script`, plus le hook et la fin seulement s'ils n'y figurent pas déjà.

## 5. Garde-fous (code, après la réponse)

- **Pas de plagiat** : rejet si le script partage une suite de 8 mots ou plus avec la transcription d'un contenu de la veille.
- **Pas de chiffre inventé** : seuls sont permis le nombre d'éléments annoncés et les intervalles de révision (« demain », « dans 3 jours », « une semaine »). Toute statistique (« 80 % des gens oublient… ») fait rejeter le script.
- **Pas de promesse produit hors liste** : rejet si le script attribue à kairn autre chose que ce que dit `projets/kairn/kairn.json` (vérification par liste de mots interdits plus un contrôle par Luna, oui ou non). Les mots interdits ne sont cherchés **que dans la phrase kairn** (du premier énoncé qui nomme kairn à la fin de son paragraphe) : un script langues peut dire « comment on dit ça en anglais ».
- **Hook conforme à la base** (contrôle Luna, même appel) : le hook rédigé relève-t-il de la catégorie de hook de la base (ou le script suit-il sa structure) ?
- **Mention d'accès** : « kairn.me » présent si le script porte l'essai ; sinon « bio » présent et ni « kairn.me » ni « sans compte ».
- **Phrase kairn variée** : rejet si elle partage une suite de 10 mots avec la phrase kairn d'un autre script du lot, mentions d'accès retirées (seuil calibré sur les reformulations du lot 2).
- **Longueur dans ±15 %** de la cible.
- En cas de rejet : une relance, puis le script est marqué `a_verifier` (jamais livré en silence).

## 6. Sorties et registre

- `contenu/scripts/lot-AAAA-MM-JJ.md` : le lot lisible. Pour chaque script, d'abord le texte à lire, puis un bloc **Traçabilité** en petit : patterns utilisés avec niveau, lift, ↑/↓ et fraîcheur, comptes où ils ont été vus (avec leur sous-niche) et 2 liens d'exemples. Les chiffres sont injectés par le code.
- `projets/kairn/donnees/scripts/registre.json`, un enregistrement par script :
  - `id` (`S-AAAAMMJJ-n`), lot, patterns et ingrédients, sous-niche, durée visée ;
  - statut : `a_tourner` → `tourne` → `poste` ;
  - date de publication et lien du post ;
  - champs vides pour J+2 et J+7 (vues, enregistrements, partages, commentaires, visites de profil, temps de visionnage moyen).
  C'est la base de la phase 5.
- Commande `node veille.mjs scripts --marquer <id> poste <url>` pour mettre à jour le statut sans éditer le JSON à la main.

## 7. Coût

Environ 5 appels Sonnet par lot (plus les relances et le contrôle Luna) : de l'ordre de 0,10 à 0,20 $. **Plafond dur : 0,50 $ par lot.** Dry-run d'abord.

## 8. Tests

- composition : répartition par niveau et par sous-niche, exclusions respectées, pas deux formules de hook identiques ;
- garde-fous : plagiat (8 mots), statistique inventée, promesse hors liste, longueur ;
- registre : import du lot 1, pas de sujet en double, `--marquer` ;
- `--regenerer` ne remplace qu'un script et garde les autres.

## 9. Arrêt

Générer **le lot 2** (5 scripts, composition par défaut). Commit. STOP.

Retour à Romain : le fichier du lot, le coût réel, et les scripts `a_verifier` s'il y en a. Je relis le lot avant qu'il tourne.
