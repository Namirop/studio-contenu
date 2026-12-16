---
role: Comment une fiche reçoit sa cible, qui peut la changer, et comment la veille apprend de ses erreurs de classement.
---

# Cible et relecture des fiches

Réglages : `comptes/<compte>/veille.yaml`, section `quotidien.relecture`. Tout passe par `claude -p`, à 0 $. Code :
`moteur/savoir/`. Le second tri tourne toujours ; le reste a trois interrupteurs indépendants :

| Interrupteur | Ce qu'il met en service | Kairn |
|---|---|---|
| `controle.actif` | chaque semaine, les fiches que Romain vérifie et le taux de fiches bien rangées | oui |
| `actif` | la relecture quotidienne par un autre modèle, et ses avis sur les comptes proposés | non |
| `regles.actif` | les règles apprises des erreurs, et l'étape d'autonomie | non |

## Qui donne la cible

| Étape | Ce qu'elle lit | Ce qu'elle peut faire |
|---|---|---|
| premier tri | légende, sous-titres gratuits, par lots de 10 | faire entrer une vidéo dans l'entonnoir, ou l'écarter |
| second tri | le contenu entier de chaque gagnant, seul | fixer la cible de la fiche ; pas de fiche si « aucune » est confirmée |
| relecteur, s'il est actif | le même contenu et les définitions, jamais la cible ni sa raison | corriger un cas sûr, sinon demander à Romain |
| Romain | ce qu'il veut | tout ; aucun modèle ne change ensuite sa décision |

Les définitions des cibles sont dans `comptes/<compte>/consignes-tri.yaml`, les mêmes pour tous les modèles. La raison
de la cible reste dans la fiche (`raison_cible`, `cible_par`).

Règles de fond de la consigne :

- une vidéo se range selon son public et son sujet, jamais selon son intérêt ;
- garder une vidéo en trop est moins grave qu'en perdre une bonne : dans le doute, le tri garde ;
- un appel à l'action (« enregistre », « abonne-toi ») n'est jamais le sujet ;
- une consigne ne cite ni un créateur, ni une vidéo. Chaque définition tient sous `longueur_max` : corriger ou retirer
  une phrase passe avant en ajouter une.

## Relecture quotidienne

D'accord avec la fiche, le relecteur ne change rien. Sinon il relit : si ses deux lectures concordent et sont sûres,
sa cible l'emporte ; dans tous les autres cas la fiche garde sa cible, marquée `a_verifier`. Les lignes de série et de
recette ne sont pas relues : ce ne sont pas des fiches.

Dans la même lecture, il dit ce qu'on peut reprendre : accroche, structure, sujet ou rien, en une phrase. C'est propre
au compte, rangé dans `comptes/<compte>/relecture/a-reprendre.jsonl`, jamais dans `savoir/`, et le tri ne le voit pas.

## Hors sujet

Une fiche que deux tris, deux lectures sûres ou Romain disent « aucune » reçoit `hors_sujet`. Elle reste sur le
disque, mais sort des index, des comptes par cible, des séries, de la pérennité et du générateur. La page
`hors-sujet.md` du domaine les liste.

## Commandes de Romain

```bash
npm run savoir:juger -- ok 2=culture-g 5=aucune?     # réponse au contrôle de la semaine ; ? : cas limite
npm run savoir:juger -- <id>=memoire                 # n'importe quelle fiche, ou un cas déjà jugé sans fiche
npm run savoir:annuler -- <id>                       # défait le dernier changement de cible
npm run savoir:regle -- <règle> oui                  # ou non ; sans argument, liste les règles
npm run savoir:etape -- 2                            # ou 1 ; sans argument, dit où on en est
```

## Chaque semaine, dans le bilan

- **Contrôle** : 10 fiches que Romain n'a jamais jugées. D'abord les « à vérifier », puis celles des cibles rares du
  compte (`controle.cibles_rares`), une par cible à tour de rôle ; et toujours 5 au moins tirées au hasard dans toute la
  base. Sans ce tirage, les erreurs qu'aucun modèle ne voit resteraient invisibles.
- **Taux de fiches bien rangées** : réponses de Romain seulement, et seulement au tirage au hasard (les autres fiches
  sont choisies). Sous 20 cas, « pas assez de cas ». Il décrit les fiches pas encore vues, pas la base entière.
- **Règles** : les erreurs corrigées sont regroupées par cause. Une cause vue 3 fois peut donner une règle, 2 par
  semaine au plus. Chacune est éprouvée sur tout le registre des cas jugés, deux tris avant et deux après. Elle est
  rejetée si elle casse un cas jugé par Romain, ou si elle n'en répare pas plus qu'elle n'en casse.
- **Comptes proposés** : avis du relecteur, oui ou non, comparé aux réponses de Romain. Rien n'est ajouté tout seul.
- **Comptes suivis à sortir** : ceux dont aucune fiche ne sert jamais à nos scripts (`docs/regles/scripts.md`).

## Étapes d'autonomie

1. Le relecteur corrige les cas sûrs, Romain valide chaque règle.
2. Les règles qui passent leur test s'appliquent seules, une par semaine, et le bilan le dit.

L'étape 2 est proposée après 4 contrôles répondus, si Romain a accepté toutes les règles (une au moins) et si les
erreurs nettes restent sous 5 % sur 20 réponses ou plus. Une erreur nette : une fiche tirée au hasard, rangée ailleurs
par Romain sans être dite cas limite. Romain décide. Le retour à l'étape 1 est automatique si le taux remonte.

## Où c'est rangé

| Fichier | Contenu | Git |
|---|---|---|
| `comptes/<compte>/relecture/relectures.jsonl` | chaque lecture et chaque décision, avant et après ; jamais réécrit | suivi |
| `comptes/<compte>/relecture/` | idées à reprendre, contrôles, règles, avis sur les comptes, étape | suivi |
| `donnees/relecture/<compte>/cas-juges.jsonl` | registre des cas jugés, avec le contenu des vidéos | hors git |

Le registre porte les paroles de vidéos d'autrui : il ne va pas dans un dépôt public. Il se refait depuis le journal
et les avis du banc : `node moteur/savoir/cas-juges.mjs reconstruire`.

## Essayer avant de changer

`node moteur/outils/essai-relecteur.mjs lire` fait lire toute la base et tous les cas jugés, deux fois par lecteur,
sans rien changer ; `bilan` donne la stabilité et l'accord avec Romain, `decisions` la liste des changements, que `npm
run savoir:relire -- --appliquer <fichier> --ecrire` applique telle quelle, sans rappeler le modèle.
