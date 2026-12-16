Base de savoir partagée entre comptes : fiches de contenus gagnants et leurs index, écrites par `moteur/savoir/`,
jamais à la main. Contrôle : `npm run savoir:check` à la racine du studio.

## Déroulé et mécanique

La section « Déroulé » d'une fiche liste les étapes du contenu (à leur seconde, ou par slide), chacune précédée de son
rôle, puis une sous-section « Mécanique » : le gabarit du hook avec ses parties variables entre crochets, la relance et
la bascule d'une vidéo citées depuis la transcription, l'appel à l'action et son type, le placement de produit s'il y en
a un. Un placement est noté « concurrent » de la marque quand le produit relève du sujet de sa niche
(`comptes/<compte>/veille.yaml`, `niche.sujet_commentaires`). Un nom douteux dans une transcription est écrit entre
crochets avec un point d'interrogation, jamais corrigé. Consignes : `moteur/savoir/enrichir.mjs` (vidéo) et
`moteur/savoir/depuis-veille.mjs` (carrousel, vidéo lue par ses plans). Une fiche écrite avant cette consigne n'a pas de
mécanique tant qu'elle n'est pas réécrite.

## Ce que les gens relèvent

Section facultative, en fin de fiche, quand la matière a des commentaires. Elle les lit tous, pas seulement les trois que
la fiche cite, et dit : le moment de la vidéo auquel ils répondent, avec ceux qui le montrent, mot pour mot et sans
pseudo ; si on peut le reprendre, et quoi refaire, ou pourquoi non ; ce que notre niche dit de ses difficultés, de ses
questions ou de ses besoins, seulement quand c'est écrit. « Rien de net » est une réponse normale.

C'est un indice, pas une preuve : une phrase qui explique le succès de la vidéo est refusée. Le tri et la relecture ne
voient pas cette section. Les scripts la lisent (`docs/regles/scripts.md`). Une nouvelle fiche la reçoit dans le passage
qui l'écrit, et une fiche oubliée au passage suivant. Code : `moteur/savoir/commentaires.mjs`.

```bash
npm run savoir:commentaires -- --dry-run     # fiches à compléter, fiches sans commentaire et coût pour les relever
npm run savoir:commentaires                  # ajoute la section où elle manque, sans toucher au reste
```

## Fiches série

Une recette = même créateur, même cible, même étiquette de hook et même étiquette de structure (étiquettes fines de la
grille, pas leurs familles ; « autre » n'est pas une recette). Ses deux premiers gagnants ont chacun leur fiche. À partir
du suivant, le gagnant ajoute un relevé (chiffres, accroche, lien) à `serie-<créateur>-….md`, sans déroulé. Une fiche
déjà écrite n'y est fondue que par `npm run savoir:regrouper`, qui garde les deux meilleurs ratios de chaque recette et
liste ce qu'il ferait tant qu'on n'ajoute pas `-- --ecrire`. Code : `moteur/savoir/serie.mjs`, `moteur/savoir/regrouper.mjs`.

## Fiches recette

Même idée, tous créateurs confondus : quand huit fiches complètes décrivent la même recette (langue, cible, étiquettes
fines de hook et de structure), le gagnant suivant ajoute une ligne à `recette-<langue>-….md` (chiffres, accroche, lien,
créateur), sans déroulé. Une autre recette garde sa fiche complète, même dans une cible abondante. Un gagnant dont le
créateur a déjà une série y va. Les fiches déjà écrites ne bougent pas. `node moteur/savoir/recette.mjs [--max N]` liste
les recettes de la base et ce qu'un plafond changerait, sans rien écrire. Code : `moteur/savoir/recette.mjs`.

Un post d'un de nos comptes n'entre jamais ici : la veille l'écarte, et `npm run savoir:check` le refuse.

## Matière douteuse

Une transcription peut être inventée par Whisper ou illisible. La fiche porte alors `matiere_douteuse` (le motif) dans
son frontmatter. Ses chiffres sont justes, pas son texte : l'index la met à part, les séries l'ignorent, la réécriture la
saute et le générateur de scripts ne prend pas ce contenu en exemple. Elle n'est pas supprimée. Les nouvelles fiches sont
contrôlées à l'écriture ; `npm run savoir:marquer` contrôle la base existante. Code : `moteur/lib/matiere-douteuse.mjs`.

La langue que Whisper entend est gardée (`langue_parlee`). Si ce n'est pas une langue du compte, et que la cible n'enseigne
pas une langue (`parole.cibles_autre_langue` de `veille.yaml`), la matière est douteuse et le créateur est proposé à
l'exclusion dans le bilan hebdomadaire. Pour l'exclure : `tiktok.createurs_exclus`. Code : `moteur/lib/langue-parlee.mjs`.

## Hors sujet

Une fiche qui ne sert aucune cible porte `hors_sujet` (la raison). Elle garde son dossier, mais aucun index, aucun compte et
aucun générateur ne la prend ; la page `hors-sujet.md` du domaine la liste. Qui peut l'y mettre, comment on l'en sort :
`docs/regles/relecture.md`.

## Niveaux des familles

La section « Ce qu'on en tire » dépend de toute la base, pas de la fiche. Après un changement de grille, de règle ou
d'exclusion, `npm run savoir:niveaux` la remet à jour partout, sans modèle.

## Réécrire une fiche

La matière de chaque fiche de la veille (transcription, commentaires, jugement) est gardée dans
`donnees/brut/tiktok/matieres/`, ses images dans `donnees/brut/tiktok/fiches-images/` ; celle de la grosse passe est dans
`donnees/banc/`. Quand une consigne ou un modèle change, les fiches se réécrivent sans rien repayer :

```bash
npm run savoir:refaire -- --ids <id,id>          # ces fiches
npm run savoir:refaire -- --depuis 2026-12-13    # les fiches vues ce jour-là ou après
npm run savoir:refaire -- --tout --dry-run       # liste sans rien écrire
```

Les relevés et le jugement ne bougent pas. Une fiche sans matière est laissée telle quelle et signalée.

La cible est refaite : chaque contenu repasse par le tri des cibles (`moteur/lib/tri-cibles.mjs`) en lecture complète,
avec la consigne du moment et le second avis. Elle ne change que si deux tris de suite rendent la même nouvelle cible ;
la fiche est alors déplacée dans le dossier de sa nouvelle cible, avec ses relevés, et l'ancien fichier est supprimé. Si
les deux rendent « aucune », elle est marquée hors sujet. Si les deux tris ne s'accordent pas, ou s'ils rendent
« incertaine » ou une autre langue, la fiche garde sa cible et la commande le signale. Une cible donnée par Romain ou par le
relecteur n'est pas refaite. Une série suit ses fiches détaillées quand elles ont toutes changé de cible. `--dry-run` fait le tri et liste les changements de cible sans rien écrire. Un nouvel import de la
grosse passe (`moteur/savoir/importer.mjs`) laisse une fiche déjà écrite sous sa cible.
