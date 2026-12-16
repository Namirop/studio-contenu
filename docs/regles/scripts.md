---
role: Comment s'écrit un script face caméra : d'où vient sa matière, ses garde-fous, et les comptes suivis qui ne servent jamais.
---

# Scripts face caméra

Réglages : `comptes/<compte>/compte.yaml`, section `scripts` (répartition par cible, durée, débit, emprunts). Code :
`moteur/lib/generateur.mjs` et les `moteur/lib/scripts-*.mjs`. Tout passe par `claude -p`, 0 $ ; une tâche repassée sur
un canal payant dans `moteur/modeles.json` arrête la commande.

## Un lot

Un fichier YAML de `comptes/<compte>/plans/` : par vidéo, un numéro (celui de `kairn/videos/<n>/`), un sujet validé, un
ou deux de ses points, l'idée et ce qu'on raconte. Une vidéo porte une idée, pas les quatre points du carrousel. Au besoin : `accroches_gardees`, `exemple_impose`, et
`a_l_ecran` pour une consigne de montage. Un lot
qui ne suit pas la répartition du compte est refusé.

Dans `moteur/` :

```bash
node veille.mjs scripts sujets                                   # sujets validés, et points déjà pris
node veille.mjs scripts --lot <lot>.yaml --dry-run               # fiches à regarder, aucun appel
node veille.mjs scripts --lot <lot>.yaml                         # écrit, et reprend là où il s'est arrêté
node veille.mjs scripts --lot <lot>.yaml --numeros 2 --refaire corps   # ou accroches, ou matiere
node veille.mjs scripts retenir 2 --accroche b --version A       # script final, au format du montage
node veille.mjs scripts marquer 2 publie <url>
```

## Trois étapes

| Étape | Ce qu'elle fait |
|---|---|
| matière | chaque fiche utilisable de `savoir/` est lue : qu'est-ce qu'on peut en reprendre pour ce sujet ? Une phrase, ou rien |
| accroches | plusieurs ouvertures de familles différentes, et l'exemple : la phrase collée dans l'app, montrée toute la vidéo |
| corps | la suite, écrite par deux modèles ; elle marche après chaque accroche |

- Une fiche hors sujet ou à la matière douteuse n'est jamais lue. Les idées de `relecture/a-reprendre.jsonl` sont
  données avec leur fiche.
- « Rien » est une réponse normale. Au plus `fiches_max` fiches vont à l'écriture, deux par créateur.
- L'étape matière lit aussi « Ce que les gens relèvent » (`savoir/README.md`) : le moment qui a fait réagir, s'il se
  reprend, et ce que les spectateurs de la cible disent de leurs difficultés.
- Une cible de `emprunteuses` lit aussi les autres cibles. Elle leur prend une accroche, une structure ou ce qui a fait
  réagir, jamais un sujet, ni les mots et les besoins de leurs spectateurs.
- On reprend une mécanique, jamais un texte. Le gabarit d'une fiche anglaise n'est pas transmis : il serait traduit.
- Le document à lire ne dit pas quel modèle a écrit quelle version ; `plans/scripts-cle.json` le garde.

## Garde-fous

En code, `moteur/lib/scripts-garde-fous.mjs` :

- jamais 8 mots de suite d'un créateur de la veille, ni d'un de nos anciens scripts ;
- aucun chiffre hors du champ `chiffres` des références du sujet, en chiffres ou en lettres ;
- l'app dans une seule phrase, sans mot interdit de `produit.yaml`, et dite autrement d'un script à l'autre ;
- une mention d'accès seulement si `mentions_acces` en demande une ;
- la voix nomme l'exemple montré à l'écran, au plus tard dans la phrase sur l'app ; ce qu'elle dit de coller est
  exactement ce qu'on voit ;
- une longueur en fourchette, accroche comprise, quelle que soit l'accroche choisie.

Un modèle relit ensuite le fond : étude dépassée, promesse de trop, phrase qu'on ne dirait pas. Un refus renvoie le texte
à l'écriture, quatre essais au plus ; après quoi il est marqué « à vérifier ».

## Comptes suivis à sortir

`plans/scripts.jsonl` garde, par script, les fiches utilisées, les autres fiches utiles et celles sans intérêt. Un compte
suivi est proposé à la sortie dans le bilan hebdomadaire, avec la raison (`moteur/savoir/sorties-comptes.mjs`), quand
aucune de ses fiches n'a jamais servi et qu'on en a regardé assez : `sortie_fiches_min` fiches, pour `sortie_scripts_min`
scripts de sa propre cible (`veille.yaml`, `quotidien.hebdo`).

```bash
npm run veille:sortir                      # les comptes proposés
npm run veille:sortir -- <compte> oui      # ou non
```

Rien ne sort sans réponse. Un « oui » retire le compte des suivis et des propositions, sans toucher à `veille.yaml`. Un
« non » ne revient qu'après autant de fiches de plus. Les réponses restent dans `relecture/sorties-comptes.jsonl`.
