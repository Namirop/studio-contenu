---
role: Rapport du rejeu des critères gagnant v3 (lot 2, tâches 2.1, 2.2 et 2.12) — seuils recommandés et décisions à prendre par Romain.
---

# Rejeu des critères « gagnant » v3

Rejeu sans aucun appel payant, sur les données de septembre : **jeu A**, les 582 contenus classés de la grosse
passe (14 créateurs) ; **jeu B**, les 6 369 contenus de 132 comptes candidats. Chiffres complets dans
`rejeu-criteres-annexe.md`, exemples à juger dans `rejeu-bascules.xlsx`. Rien n'est écrit dans `veille.yaml` ni
dans `docs/regles/gagnants.md`.

## Décisions de Romain

Seuils validés : ×5, plancher 10 000 / 25 000, base de 30 voisins, minimum 12. Utilité **élargie** (3,5 % / 1,0 %
et 1,5 × la médiane du créateur). Niveaux calculés sur le lift v3. Fusion `hors-camera` validée. Le niveau « à
éviter » devient « sous la moyenne du créateur ». Les seuils sont dans `comptes/kairn/veille.yaml`, la règle
dans `docs/regles/gagnants.md`. Aux seuils validés : 124 gagnants dans A, 979 dans B ; 13 familles sur 14 tiennent
(annexe régénérée). Les bases des 5 témoins ont été collectées (0,755 $ réels) : voir § Témoins.
La suite du rapport garde l'état soumis à la décision.

## Seuils recommandés

| Critère | Recommandé | Pourquoi |
|---|---|---|
| Portée, confirmé | âge ≥ 7 j, ratio **≥ 5**, vues ≥ plancher | Avec ×5, 16 % des classés (93) et 12 % des candidats (759) sont gagnants. ×3 en ajoute un tiers, ×8 en retire un quart. |
| Plancher | **10 000** en français, **25 000** en anglais | Il pèse peu sur des créateurs installés (B : 788 gagnants à 5 000, 759 à 10 000). Son rôle est d'écarter les petits comptes de la découverte. Le plancher anglais n'a pas pu être testé : il n'existe aucun corpus anglais. |
| Base du créateur | **30** voisins, minimum **12** | La taille change peu les comptes (A : 92, 94 et 93 gagnants pour une base de 10, 20 et 30). Mais une base de 30 résiste mieux aux séries virales : chez sekoum33, une série virale porte la médiane de 10 voisins à 160 000, contre 14 400 sur 30 voisins, et deux vidéos à 100 000 vues ne sortent gagnantes qu'avec 30. |
| Utilité | proposé : 4,5 % d'enregistrements ou 1,4 % de partages, et 2 × la médiane du créateur | Seulement 10 gagnants d'utilité en propre dans A (118 dans B), plus 11 gagnants de portée qui cochent aussi l'utilité. Pour en avoir 30, il faut descendre à 3,5 % / 1,0 % et 1,5 × le créateur. |
| Flop | ratio ≤ 0,5 | 143 classés |
| Pubs Meta | règle du §6.2 | Sur 112 groupes de pubs (24/09), 59 étaient gagnantes à l'ancienne règle. En v3 : 12 actives, 42 passées (gardées, classées après), 5 sorties (campagnes arrêtées entre 30 et 59 jours, malgré 3 variantes ou plus). |

## Ce que tu dois trancher

1. **Les seuils ci-dessus** : ×5, plancher 10 000 / 25 000, base de 30 avec un minimum de 12.
2. **Le critère d'utilité** : strict comme proposé (10 en propre), ou élargi (3,5 % / 1,0 % et 1,5 ×, soit 31) ?
   Regarde les 10 exemples « reussite → gagnant_utilite » de la feuille *Exemples A*.
3. **Les témoins de Romain** : aucun des 3 ne peut sortir gagnant, faute de base. Pour deux gagnantes de la veille,
   la base est trop courte. Deux options : collecter 30 contenus de ces 5 comptes, soit environ 150 vidéos à
   0,0037 $, environ 0,55 $ (coût payant, non engagé) ; ou retirer ces témoins.
4. **La mesure des niveaux de patterns** : lift sur base v3 (recommandé) ou taux de gagnants v3 (voir plus bas).
5. **Le regroupement en familles** : 12 familles sur 15 passent la règle de tenue. Je recommande de fusionner
   `ecran` et `voix-sur-images` en `hors-camera` : on obtient alors 13 familles sur 14, et seul `carrousel` reste non
   mesurable.

## Statuts et bascules

| Statut v3 | A (classés) | B (candidats) |
|---|--:|--:|
| gagnant de portée | 93 | 759 |
| gagnant d'utilité | 10 | 118 |
| en train de percer | 9 | 110 |
| flop | 143 | 1 101 |
| neutre | 277 | 3 297 |
| moins de 7 jours | 50 | 734 |
| base faible | 0 | 250 |

**Contre le statut du banc**, « réussite » voulait dire « au-dessus de la médiane de 10 voisins », soit 292
réussites (50 %). Parmi elles, 91 deviennent gagnantes de portée, 10 gagnantes d'utilité, 162 neutres et
4 flops. Sur 256 flops, 139 restent des flops et 115 deviennent neutres.

**Contre l'ancienne veille** (×5 sur 10 voisins, sans plancher ni âge), dans A : 80 gagnants restent gagnants,
20 sortent et 23 entrent. Motifs :

- sorties : 12 n'atteignent plus ×5 sur la base de 30, 4 ont moins de 7 jours, 4 sont sous le plancher ;
- entrées : 13 atteignent ×5 sur la base de 30, 10 sont des gagnants d'utilité.

Dans B : 670 restent, 226 sortent et 207 entrent.

Le tableur donne 20 contenus tirés au hasard (graine 2026) pour chaque sens de bascule, avec leur lien, et une colonne « Avis »
à remplir. **Grille de sensibilité** (27 cases, deux jeux) : à ×5 et 10 000 vues, les deux créateurs les plus
représentés portent 27 % des gagnants de A et 4 % de ceux de B. Aucun des 14 créateurs de A n'est sans gagnant ;
dans B, 17 comptes sur 132 n'en ont aucun.

## Témoins

Rejoués après la collecte des bases manquantes (35 contenus par compte, publiés au plus 30 jours après le témoin ;
0,755 $ réels, sous le plafond de 0,80 $). Critères validés.

| Témoin | Base v3 (voisins) | Ratio v3 | Statut v3 |
|---|--:|--:|---|
| robin.stud, veille 25/09 | 36 000 (30) | ×8,8 | gagnant de portée |
| farida_autrice, veille 25/09 | 1 084 (30) | ×29,5 | gagnant de portée |
| hola_en_francais, veille 25/09 | 140 400 (30) | ×14,2 | gagnant de portée |
| appinglish, veille 25/09 | 12 500 (9) | ×27,6 | base faible |
| laurevread_, Romain | 1 392 (30) | ×121,8 | gagnant de portée |
| studyw.tok, Romain | 34 100 (30) | ×7,2 | gagnant de portée |
| slowinternetclub, Romain | 14 850 (30) | ×4,5 | en train de percer |

**5 témoins sur 7 sortent gagnants.** Les deux autres ne contredisent pas les critères :

- appinglish n'avait que 9 vidéos en tout au relevé (le profil en annonçait 9) : aucune collecte ne lui donnera
  12 voisins. Avec ×27,6, il sera gagnant dès que le compte aura publié assez.
- slowinternetclub avait 1 jour au relevé : à ×4,5, la règle dit « en train de percer », et seul un re-relevé peut
  confirmer.

**Conséquence pour 2.4** : la première collecte d'un compte doit relever au moins 30 contenus, et les relevés
suivants pourront se limiter aux 10 derniers. Le prix réel de clockworks est de 0,005 $ par contenu, contre 0,0037 $
dans `moteur/config.json` : les estimations des dry-runs sont trop basses d'environ un tiers.

## Effet sur les patterns

La mesure « avant » (lift sur 10 voisins) reproduit à l'identique les 60 niveaux de la bibliothèque actuelle :
le rejeu part donc du bon point. Sur les 63 catégories :

- **avec le lift sur base v3**, 12 changent de niveau (19 %). « Techniques illégales » et `mot_transgressif`
  perdent leur signature ; le sujet « Organisation, motivation » et la promesse « éviter une erreur » perdent leur
  tendance ; `facilite` passe de réplique à tendance. À l'inverse, l'ouverture `question` et `chiffre_hook`
  passent de tendance à réplique, et le public `cible` passe à « sous la moyenne du créateur » ;
- **avec le taux de gagnants v3**, 21 changent de niveau (33 %), et des résultats se retournent : face caméra
  passe de réplique à « sous la moyenne du créateur », `adresse_tu` s'inverse. Un taux calculé sur 5 à 15 contenus par côté, avec
  15 % de gagnants, est trop bruité pour fixer un niveau.

La bibliothèque ne bascule pas à moitié : elle tient. Je recommande de calculer les niveaux sur le **lift v3**, et
de réserver les statuts au choix des contenus qui entrent dans la base de savoir.

## Familles (§6.4), sur les statuts du rejeu

Règle de tenue : au moins 40 contenus évaluables, chez 6 créateurs, dont 4 avec 5 contenus de chaque côté.

| Axe | Passent | Ne passent pas | Niveaux (lift v3) |
|---|---|---|---|
| hook (6) | les 6 | — | tendance : `question`, `promesse` · sous la moyenne du créateur : `contradiction`, `defi`, `etiquette`, `recit` |
| structure (5) | les 5 | — | tendance : `recit-jeu` · non concluant : `liste` · sous la moyenne du créateur : `explication`, `fiche`, `probleme-solution` |
| format (4) | `face-camera` | `ecran` (2 créateurs mesurables), `voix-sur-images` (3), `carrousel` (1) | réplique : `face-camera` |

**12 familles sur 15 passent.** Avec la fusion `hors-camera` (163 contenus, 6 créateurs mesurables), on passe à 13
sur 14. Lecture : avec 5 ou 6 familles par axe, chaque famille se compare au reste de la production du même créateur.
« Sous la moyenne du créateur » veut donc dire « moins bien que ses autres familles », pas « mauvais ». Ce motif existe déjà avec
l'ancien lift : il vient du regroupement, pas des critères v3.

## Limites

- **Un seul relevé par contenu.** Le statut « en train de percer » (9 dans A, 110 dans B) ne peut pas être validé
  ici. Il le sera après deux semaines de relevés à J+2 et J+7 (tâche 2.3).
- Les métriques des témoins datent du 25/09, leurs bases du 28 au 30/09 : l'écart est faible, mais réel.
- Le plancher anglais (25 000) n'a pas été testé : les deux jeux sont français.
- Les bases mélangent vidéos et carrousels d'un même créateur, comme le fait le code actuel.
