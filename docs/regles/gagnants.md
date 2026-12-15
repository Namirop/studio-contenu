---
role: Ce qui fait un contenu « gagnant » dans la veille (critères v3), où vivent les seuils, et la portée des niveaux de patterns.
---

# Gagnants

Les seuils sont des données de compte : section `gagnants` de `comptes/kairn/veille.yaml`. Le code qui les
applique est `moteur/sources/gagnants.mjs` (fonctions pures, `lireCriteres` pour la lecture). Une section absente
ou une clé mal orthographiée fait échouer la lecture : il n'y a pas de seuil par défaut dans le code.

Appelants : le rejeu (`moteur/outils/rejouer-criteres.mjs`) et la collecte des bases de témoins
(`moteur/outils/collecter-bases.mjs`). La veille hebdomadaire `moteur/veille.mjs` garde sa propre règle,
décrite dans le `README.md` (§ Veille) ; elle n'appelle pas encore ces fonctions.

## Contenu organique

Chaque contenu se juge contre la **base de son créateur** : la médiane des vues de ses 30 contenus les plus
proches dans le temps, hors le contenu lui-même, hors épinglés, hors contenus de moins de 7 jours. Sous 12
voisins, la base est faible : le contenu n'est ni gagnant ni flop. Le ratio vaut vues ÷ base.

| Statut | Règle (valeurs de Kairn) |
|---|---|
| gagnant de portée | âge ≥ 7 jours, ratio ≥ 5, vues ≥ plancher |
| en train de percer | âge < 7 jours, ratio ≥ 3, vues ≥ la moitié du plancher ; confirmé ou déclassé par les re-relevés à J+2 et J+7 |
| gagnant d'utilité | âge ≥ 7 jours, ratio ≥ 1, vues ≥ la moitié du plancher, et enregistrements ÷ vues ≥ max(3,5 %, 1,5 × la médiane du créateur) ou partages ÷ vues ≥ max(1,0 %, 1,5 × la médiane du créateur) |
| flop | âge ≥ 7 jours, ratio ≤ 0,5 |
| neutre | âge ≥ 7 jours, aucun des cas précédents |
| plancher | 10 000 vues en français, 25 000 en anglais |

Le gagnant d'utilité passe donc sous ×5 et sous le plancher : en français, ×1 et 5 000 vues suffisent si les
enregistrements ou les partages sont hauts. Les comptes suivis et la découverte se jugent avec les mêmes fonctions.

Un contenu qui coche la portée et l'utilité reste « gagnant de portée », avec le drapeau `aussiUtilite`. Les
médianes d'enregistrements et de partages du créateur se lisent sur les mêmes voisins que la base.

Conséquence pour la collecte : la première collecte d'un créateur relève au moins 30 contenus, sinon sa base
reste faible.

## Pubs Meta

| Statut | Règle |
|---|---|
| gagnante active | encore diffusée, et ≥ 60 jours, ou ≥ 30 jours avec ≥ 3 variantes actives |
| gagnante passée | arrêtée après ≥ 60 jours de diffusion ; gardée, classée après les actives |
| signal faible | drapeau à côté du statut : plus de 365 jours, moins de 3 variantes, portée sous 100 000 |

## Niveaux de patterns

Le niveau d'une catégorie (réplique, tendance, signature, non concluant, **sous la moyenne du créateur**) se
calcule sur le lift v3 : vues ÷ base du créateur, contenus évaluables seulement (`replication` dans
`moteur/lib/calcul.mjs`). Les catégories sont les familles de `savoir/domaines/apprentissage/grille.yaml`.

- « Sous la moyenne du créateur » veut dire : chez la majorité des créateurs mesurés, la famille fait moins bien
  que leurs autres familles. Ce n'est pas un jugement absolu.
- **Portée** : ces niveaux viennent de vidéos françaises (grosse passe, 582 contenus dont 11 carrousels). Ils ne
  s'appliquent pas tels quels aux carrousels, qui ont leur propre grille, construite sur la source « carrousels ».
- **Aucun créateur seul ne décide** : un niveau ne tient que s'il survit au retrait de chaque créateur, un par un
  (`replicationSansUn`, clé `sans_un_createur` de `grille.yaml`). Sinon il redescend : une réplique à tendance,
  le reste à non concluant. Chaque créateur a déjà une seule voix, quel que soit son nombre de vidéos.
- Les créateurs de `tiktok.createurs_exclus` (`comptes/<compte>/veille.yaml`) n'entrent pas dans le calcul. Après un
  changement, `npm run savoir:niveaux` remet les fiches à jour.
- Une famille ne reçoit un niveau que si elle passe la règle de tenue de `grille.yaml` ; sinon elle est affichée
  « non mesurable ».

## Pérennité des patterns

`savoir/domaines/<domaine>/perennite.md` dit depuis quand une famille ou une recette gagne, et chez combien de créateurs
(`moteur/savoir/perennite.mjs`, seuils dans `grille.yaml`, clé `perennite`). Elle se régénère avec les index.

- Sous le minimum de créateurs, ou quand l'étiquette tombe au retrait d'un seul, rien n'est tranché.
- La première vue est la plus ancienne que nous ayons, pas la naissance du pattern : nos collectes prennent surtout les
  derniers contenus de chaque créateur.
- `node moteur/savoir/perennite.mjs` affiche ce que donneraient d'autres seuils.

## Rejouer

`node outils/rejouer-criteres.mjs` (dans `moteur/`) rejoue les critères sur les données collectées, sans appel
payant, et régénère l'annexe du rapport `comptes/kairn/banc/rapports/rejeu-criteres-annexe.md`. Le tableur se
refait avec `python outils/tableur-bascules.py <json> <xlsx>`.
