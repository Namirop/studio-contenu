---
role: Chiffres bruts du rejeu des critères gagnant v3 (régénérés par moteur/outils/rejouer-criteres.mjs) ; le rapport rédigé est rejeu-criteres.md.
---

# Rejeu des critères v3 — annexe chiffrée

Régénérée par `node outils/rejouer-criteres.mjs` (graine 2026). Aucun appel payant. Jeu A : 582 contenus classés, 14 créateurs, 679 contenus pour les bases. Jeu B : 6369 contenus, 132 comptes candidats. Plancher français partout (les deux jeux sont français).

## Statuts v3 aux seuils proposés

| Statut | Jeu A (classés) | Jeu B (candidats) |
|---|--:|--:|
| gagnant_portee | 93 | 759 |
| en_train_de_percer | 9 | 110 |
| gagnant_utilite | 10 | 118 |
| flop | 143 | 1101 |
| neutre | 277 | 3297 |
| jeune | 50 | 734 |
| base_faible | 0 | 250 |

## Grille de sensibilité — jeu A (classés)

Gagnants de portée confirmés · part des deux créateurs les plus représentés · créateurs sans gagnant.

Base de 10 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 128 · 23 % · 0/14 | 121 · 25 % · 0/14 | 110 · 25 % · 0/14 |
| ×5 | 96 · 26 % · 0/14 | 92 · 27 % · 0/14 | 84 · 30 % · 0/14 |
| ×8 | 68 · 29 % · 0/14 | 68 · 29 % · 0/14 | 60 · 32 % · 0/14 |

Base de 20 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 133 · 24 % · 0/14 | 126 · 25 % · 0/14 | 115 · 25 % · 0/14 |
| ×5 | 99 · 25 % · 0/14 | 94 · 27 % · 0/14 | 86 · 29 % · 0/14 |
| ×8 | 76 · 28 % · 0/14 | 75 · 28 % · 0/14 | 67 · 31 % · 0/14 |

Base de 30 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 128 · 24 % · 0/14 | 121 · 26 % · 0/14 | 110 · 25 % · 0/14 |
| ×5 | 97 · 26 % · 0/14 | 93 · 27 % · 0/14 | 85 · 29 % · 0/14 |
| ×8 | 73 · 29 % · 0/14 | 72 · 28 % · 0/14 | 64 · 31 % · 0/14 |

## Grille de sensibilité — jeu B (candidats)

Gagnants de portée confirmés · part des deux créateurs les plus représentés · créateurs sans gagnant.

Base de 10 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 1068 · 3 % · 13/132 | 995 · 4 % · 17/132 | 861 · 4 % · 20/132 |
| ×5 | 779 · 4 % · 13/132 | 752 · 4 % · 17/132 | 676 · 4 % · 20/132 |
| ×8 | 538 · 5 % · 16/132 | 527 · 5 % · 19/132 | 493 · 5 % · 22/132 |

Base de 20 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 1088 · 3 % · 13/132 | 1023 · 3 % · 17/132 | 883 · 4 % · 20/132 |
| ×5 | 792 · 4 % · 13/132 | 762 · 4 % · 17/132 | 683 · 4 % · 20/132 |
| ×8 | 560 · 4 % · 15/132 | 550 · 5 % · 18/132 | 520 · 5 % · 21/132 |

Base de 30 voisins :

| ratio \ plancher | 5 000 | 10 000 | 25 000 |
|---|---|---|---|
| ×3 | 1073 · 3 % · 13/132 | 1010 · 3 % · 17/132 | 874 · 4 % · 20/132 |
| ×5 | 788 · 4 % · 13/132 | 759 · 4 % · 17/132 | 681 · 4 % · 20/132 |
| ×8 | 563 · 5 % · 15/132 | 549 · 5 % · 18/132 | 516 · 5 % · 21/132 |

## Bascules — jeu A

Statut du banc (réussite = au-dessus de la médiane des 10 voisins) × statut v3 :

| ancien \ v3 | en_train_de_percer | flop | gagnant_portee | gagnant_utilite | jeune | neutre | total |
|---|--:|--:|--:|--:|--:|--:|--:|
| en_attente | 0 | 0 | 0 | 0 | 34 | 0 | 34 |
| flop | 0 | 139 | 2 | 0 | 0 | 115 | 256 |
| reussite | 9 | 4 | 91 | 10 | 16 | 162 | 292 |

Ancien gagnant de la veille (×5 sur 10 voisins, sans plancher) × gagnant v3 (portée ou utilité) :

| ancien \ v3 | gagnant | non gagnant | total |
|---|--:|--:|--:|
| gagnant | 80 | 20 | 100 |
| non gagnant | 23 | 459 | 482 |

Motifs des bascules de gagnant, jeu A : gain : utilité 10 · gain : ratio ≥ seuil sur la base v3 13 · perte : moins de 7 jours 4 · perte : sous le plancher 4 · perte : ratio sous le seuil sur la base v3 12.

## Bascules — jeu B

| ancien \ v3 | base_faible | en_train_de_percer | flop | gagnant_portee | gagnant_utilite | jeune | neutre | total |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| en_attente | 202 | 1 | 0 | 0 | 0 | 478 | 0 | 681 |
| flop | 3 | 0 | 1079 | 4 | 13 | 0 | 1514 | 2613 |
| reussite | 45 | 109 | 22 | 755 | 105 | 256 | 1783 | 3075 |

| ancien gagnant \ v3 | gagnant | non gagnant | total |
|---|--:|--:|--:|
| gagnant | 670 | 226 | 896 |
| non gagnant | 207 | 5266 | 5473 |

Motifs, jeu B : gain : utilité 111 · perte : sous le plancher 43 · gain : ratio ≥ seuil sur la base v3 96 · perte : ratio sous le seuil sur la base v3 84 · perte : moins de 7 jours 87 · perte : base faible 12.

## Pubs Meta — collecte-2026-09-24-FR.json

112 groupes (même page, même texte). Ancienne règle de la veille × statut v3 :

| ancienne \ v3 | gagnante_active | gagnante_active (signal faible) | gagnante_passee | gagnante_passee (signal faible) | non_gagnante | total |
|---|--:|--:|--:|--:|--:|--:|
| gagnante | 9 | 3 | 38 | 4 | 5 | 59 |
| non gagnante | 0 | 0 | 0 | 0 | 53 | 53 |

## Témoins

| Origine | Compte | Âge (j) | Vues | Vues ÷ abonnés | Base v3 (n) | Ratio v3 | Statut v3 | Base de la veille | Lien |
|---|---|--:|--:|--:|--:|--:|---|---|---|
| veille du 2026-09-25 | robin.stud | 86 | 315 800 | 7,8 | 36 000 (30) | 8,8 | gagnant_portee | 1 177 sur 10 vidéos | [voir](https://www.tiktok.com/@robin.stud/video/7657530666363440416) |
| veille du 2026-09-25 | farida_autrice | 24 | 32 000 | 24,2 | 1 084 (30) | 29,5 | gagnant_portee | 1 059 sur 9 vidéos | [voir](https://www.tiktok.com/@farida_autrice/video/7680554040870194464) |
| veille du 2026-09-25 | appinglish | 72 | 345 100 | 10,8 | 11 600 (9) | 29,8 | base_faible | 11 500 sur 9 vidéos | [voir](https://www.tiktok.com/@appinglish/video/7662648355633384737) |
| veille du 2026-09-25 | hola_en_francais | 23 | 2 000 000 | 7,4 | 249 300 (11) | 8,0 | base_faible | 233 900 sur 10 vidéos | [voir](https://www.tiktok.com/@hola_en_francais/video/7680971161173347617) |
| enregistrée par Romain | laurevread_ | 23 | 169 500 | 555,7 | — (0) | — | base_faible | — | [voir](https://www.tiktok.com/@laurevread_/video/7682107678453157153) |
| enregistrée par Romain | slowinternetclub | 1 | 66 200 | 102,2 | — (0) | — | base_faible | — | [voir](https://www.tiktok.com/@slowinternetclub/video/7690060477006679326) |
| enregistrée par Romain | studyw.tok | 20 | 244 900 | 0,2 | — (0) | — | base_faible | — | [voir](https://www.tiktok.com/@studyw.tok/video/7683183272003669281) |

## Effet sur les patterns (étiquettes fines)

63 patterns. Niveau changé sous le lift v3 : 12 ; sous les statuts v3 : 21. La bibliothèque actuelle est reproduite à l'identique par la mesure « avant » : oui, 60 patterns sur 60.

| Champ | Valeur | Avant | Lift v3 | Statuts v3 |
|---|---|---|---|---|
| hook | Expression répétée puis question de sens | signature | signature | non concluant |
| hook | Techniques illégales | signature | non concluant | non concluant |
| hook | Titre ou fiche pédagogique | a_eviter | a_eviter | non concluant |
| sujet | Organisation, motivation et vie étudiante | tendance | non concluant | non concluant |
| sujet | Animaux et nature | non concluant | signature | non concluant |
| sujet | Anglais : expressions et phrases utiles | non concluant | tendance | a_eviter |
| sujet | Méthodes pour apprendre une langue et oser la parler | non concluant | a_eviter | tendance |
| structure | Paires de vocabulaire rapides | tendance | tendance | non concluant |
| structure | Récit personnel | signature | signature | non concluant |
| format | Face caméra gros plan | réplique | réplique | a_eviter |
| format | Texte à l'écran avec voix off | non concluant | signature | signature |
| format | Screen-recording | non concluant | non concluant | signature |
| public | large | tendance | tendance | non concluant |
| public | cible | non concluant | a_eviter | non concluant |
| promesse | facilite | réplique | tendance | réplique |
| promesse | eviter_erreur | tendance | non concluant | non concluant |
| ouverture | question | tendance | réplique | non concluant |
| ouverture | affirmation | non concluant | non concluant | a_eviter |
| ouverture | injonction | non concluant | non concluant | réplique |
| chiffre_hook | true | tendance | réplique | non concluant |
| chiffre_hook | false | a_eviter | a_eviter | non concluant |
| mot_transgressif | true | signature | non concluant | non concluant |
| adresse_tu | false | réplique | réplique | a_eviter |
| adresse_tu | true | a_eviter | a_eviter | réplique |

## Familles (§6.4) sur les statuts du rejeu

Règle de tenue : ≥ 40 contenus évaluables, ≥ 6 créateurs, dont ≥ 4 avec 5 contenus de chaque côté. **12 familles sur 15 passent.**

| Axe | Famille | Classés | Évaluables v3 | Créateurs | Mesurables | Tient | Gagnants v3 | Niveau avant (lift 10) | Niveau lift v3 | Niveau statuts v3 |
|---|---|--:|--:|--:|--:|---|--:|---|---|---|
| hook | question | 122 | 106 | 14 | 8 | oui | 22 | tendance | tendance | réplique |
| hook | promesse | 120 | 113 | 13 | 8 | oui | 24 | tendance | tendance | tendance |
| hook | contradiction | 118 | 107 | 14 | 8 | oui | 17 | a_eviter | a_eviter | a_eviter |
| hook | defi | 81 | 75 | 12 | 6 | oui | 20 | a_eviter | a_eviter | non concluant |
| hook | etiquette | 74 | 65 | 12 | 6 | oui | 11 | a_eviter | a_eviter | non concluant |
| hook | recit | 60 | 51 | 9 | 5 | oui | 9 | a_eviter | a_eviter | a_eviter |
| structure | liste | 166 | 151 | 11 | 9 | oui | 31 | réplique | non concluant | non concluant |
| structure | explication | 154 | 133 | 12 | 5 | oui | 24 | a_eviter | a_eviter | a_eviter |
| structure | fiche | 72 | 67 | 7 | 5 | oui | 8 | a_eviter | a_eviter | a_eviter |
| structure | probleme-solution | 98 | 86 | 11 | 5 | oui | 22 | a_eviter | a_eviter | non concluant |
| structure | recit-jeu | 70 | 67 | 12 | 4 | oui | 15 | tendance | tendance | non concluant |
| format | face-camera | 403 | 375 | 12 | 5 | oui | 70 | réplique | réplique | a_eviter |
| format | ecran | 94 | 83 | 8 | 2 | non | 24 | non concluant | non mesurable | non mesurable |
| format | voix-sur-images | 69 | 51 | 9 | 3 | non | 9 | non concluant | non mesurable | non mesurable |
| format | carrousel | 11 | 9 | 2 | 1 | non | 0 | non concluant | non mesurable | non mesurable |

Variante : `ecran` et `voix-sur-images` fusionnés en `hors-camera` (axe format seulement) :

| Axe | Famille | Classés | Évaluables v3 | Créateurs | Mesurables | Tient | Gagnants v3 | Niveau avant (lift 10) | Niveau lift v3 | Niveau statuts v3 |
|---|---|--:|--:|--:|--:|---|--:|---|---|---|
| format | face-camera | 403 | 375 | 12 | 5 | oui | 70 | réplique | réplique | a_eviter |
| format | carrousel | 11 | 9 | 2 | 1 | non | 0 | non concluant | non mesurable | non mesurable |
| format | hors-camera | 163 | 134 | 12 | 6 | oui | 33 | a_eviter | a_eviter | tendance |

## Sensibilité du critère d'utilité

| Enreg. min | Partages min | × médiane créateur | Utilité A | Portée aussi utile A | Utilité B | Portée aussi utile B |
|--:|--:|--:|--:|--:|--:|--:|
| 4,5 % | 1,4 % | 2,0 | 10 | 11 | 118 | 121 |
| 4,5 % | 1,4 % | 1,5 | 14 | 20 | 134 | 133 |
| 3,5 % | 1,0 % | 2,0 | 16 | 15 | 189 | 197 |
| 3,5 % | 1,0 % | 1,5 | 31 | 27 | 220 | 214 |

## Minimum de voisins de la base — jeu B

| Minimum | Base faible | Gagnants de portée |
|--:|--:|--:|
| 6 | 250 | 759 |
| 9 | 250 | 759 |
| 12 | 250 | 759 |
| 15 | 365 | 750 |
