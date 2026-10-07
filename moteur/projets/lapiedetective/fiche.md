# Projet « lapiedetective » — analyse du format « images IA + voix off »

À placer dans `projets/lapiedetective/fiche.md`. Tout se passe dans `projets/lapiedetective/` avec `--projet lapiedetective`. Ne rien modifier dans `projets/kairn/`.

## 1. But

Analyser 12 comptes TikTok qui publient le même format : des images générées par IA qui se succèdent (environ une par seconde), une voix off qui raconte une histoire ou explique un fait, et des sous-titres au centre, 1 ou 2 mots à la fois. Souvent avec un personnage récurrent (hibou en costume, robot, bonhomme bâton…).

Romain veut en tirer trois choses :

1. **Les sujets et les hooks qui marchent** dans ce format (le cœur de l'analyse, avec la méthode habituelle) ;
2. **Une fiche d'identité par compte** : ce qui rend chaque univers reconnaissable. C'est descriptif : on ne cherche pas quelle DA marche le mieux ;
3. **La recette technique du format**, pour l'automatiser : rythme des images, durée, débit de voix, sous-titres, musique, structure.

Pas de scripts en sortie. Ensuite, Romain créera sa propre DA à partir de ce rapport.

## 2. Comptes

```
loeil.du.hibou4, storydkr, cacestle, lefutetfute, monsieur_pourquoi, poorclean,
tincelle.mentale, lesbonstuyaux3, user857623571, 1min2droit, docccash, zentech2d
```

Langue : français. Pas de filtre de niche : le format définit le périmètre.

## 3. Collecte

- **Par compte, les 30 contenus les plus récents** (épinglés exclus), métadonnées complètes.
- **Si le compte a 40 contenus ou moins au total : on les prend tous.** Le compte est marqué `historique_complet` et sert à l'analyse de trajectoire (§7.4).
- Si l'acteur le permet pour un coût négligeable : les **métadonnées seules** (pas de téléchargement) des 10 premières vidéos des comptes qui ont un historique plus long, pour voir comment ils ont démarré.
- Téléchargement des vidéos : même chaîne que Kairn. Les vidéos sont supprimées après analyse.
- Seuils d'âge identiques à Kairn : 7 jours minimum pour être un flop et pour entrer dans la médiane ; pas d'âge minimum pour une réussite.

## 4. Conformité au format (remplace le filtre de niche)

Pour chaque vidéo, au niveau 1 ou 2 (le moins cher qui suffit, à partir de quelques images, de la transcription et de la légende) :

- `format` : `conforme` (images fixes successives + voix off), `variante` (même logique, avec un écart léger : pas de personnage principal, montage plus dynamique, quelques plans animés…) ou `hors_format` (face caméra, vraie vidéo, montage sans voix…) ;
- `personnage` : description courte du personnage principal s'il y en a un, sinon `aucun` ;
- `style` : une étiquette courte du style d'image (« cartoon trait propre, fond uni », « néon sur fond noir »…).

Règles par compte :

- les vidéos `hors_format` restent dans la médiane du créateur, mais ne sont pas analysées aux niveaux 3 et 4 ;
- **changement de format** : si, chronologiquement, un bloc de vidéos passe de `hors_format` à `conforme` (ou l'inverse), on ne garde que la période conforme. Si moins de 15 vidéos conformes restent, le compte est marqué `trop_peu` et passe au rapport sans calcul de lift ;
- **changement de DA dans le même format** (le personnage ou le style changent nettement) : chaque vidéo reçoit un `version_da` (v1, v2…). On ne coupe pas, mais on compare la performance avant et après le changement. C'est une expérience naturelle, utile pour savoir si le changement a payé ;
- les `variante` sont gardées, avec leur étiquette, et comparées aux `conforme` du même compte quand il y en a au moins 5 de chaque.

## 5. Grille (nouvelle, propre à ce format)

Passe 1 (Sonnet 5.5) sur environ 80 contenus, répartis entre les comptes, réussites et flops mélangés. Elle produit une liste fermée de catégories, avec définitions et exemples :

- **sujet** : familles de sujets (ex. prix caché ou arnaque du quotidien, « pourquoi » sur un phénomène banal, scénario psychologique, histoire vraie, droit du quotidien, astuce argent…) ;
- **angle** : révélation, mise en garde, explication, récit, classement… ;
- **hook verbal** : la première phrase de la voix ;
- **hook visuel** : ce que montre la première image (personnage seul, objet du quotidien, scène choc, texte…) ;
- **structure narrative** : problème → révélation → astuce, question → explication, récit chronologique… ;
- **fin** : chute, conseil, question au spectateur, appel à suivre…

Traits (oui/non) :
- question dans le hook ;
- chiffre ou prix dans le hook ;
- adresse en « tu » ;
- objet du quotidien nommé dans les 3 premières secondes ;
- argent en jeu ;
- personnage présent dès la première image.

Passe 2 : classement de tous les contenus conformes et variantes (même modèle que Kairn).

**ARRÊT 1** après la passe 1. Rapport court : la grille, le nombre de contenus par compte, les comptes marqués `trop_peu` ou en changement de format, et le coût à ce stade. On attend la validation avant la passe 2.

## 6. Mesures techniques (code, gratuites)

Par vidéo conforme :

- **changements d'image par seconde** (ffmpeg, détection de scènes), et intervalle médian entre deux images ;
- **durée**, **débit de la voix** (mots/s, depuis la transcription) et **nombre de mots** ;
- **son** : original ou son tendance (métadonnées) ;
- **sous-titres** : déduits de 3 images par le niveau 2 (mots par écran, position, couleur du mot mis en avant, police grasse ou non).

## 7. Analyses

### 7.1 Performance

Même méthode que Kairn : lift par rapport à la médiane glissante du créateur, réplication en deux moitiés de 6 comptes, niveaux réplique / tendance / signature / à éviter, fraîcheur, enregistrements/vues, **partages/vues** (important ici : la curiosité se partage, l'astuce s'enregistre).

Contrastés : **20 %** du haut et 20 % du bas par créateur (au lieu de 15 %, puisqu'il n'y a que 30 contenus), qui passent au niveau 3 et aux commentaires.

### 7.2 Niveau 3 adapté

La décomposition seconde par seconde est orientée image :

- ce que montre chaque image ;
- son lien avec la phrase dite à ce moment (illustration littérale, métaphore ou décalage comique) ;
- la présence du personnage et son expression ;
- les relances (nouvelle question, retournement) ;
- la voix (synthétique ou humaine, ton, rythme) ;
- la musique.

### 7.3 Commentaires (contrastés seulement)

En plus du classement habituel, extraire les **sujets demandés** par les spectateurs (« fais une vidéo sur… », « et pour les… ? »). Liste dédoublonnée, avec le nombre de demandes et le compte d'origine.

### 7.4 Trajectoires (comptes `historique_complet`, et premières vidéos quand elles ont été collectées)

Pour chaque compte :
- la courbe des vues dans l'ordre de publication ;
- la date et le rang de la première vidéo qui a décollé (lift ≥ ×3 sur ses voisines) ;
- les étiquettes de cette vidéo (sujet, hook, structure) ;
- ce qui a changé ensuite (fréquence, sujets, DA).

Un compte qui a explosé dès ses premières vidéos est signalé explicitement.

### 7.5 Fiches d'identité (une par compte)

Sonnet 5.5, à partir de 6 images tirées de 4 vidéos (2 réussites, 2 flops), de l'avatar, de la bio et de la transcription d'une vidéo. Champs :

- personnage (qui, trait de caractère, tenue, éléments fixes) ;
- style d'image et palette ;
- décors ;
- voix et ton ;
- style des sous-titres et musique ;
- **ce qui le rend reconnaissable en une seconde** ;
- **comment la cohérence du personnage est tenue d'une image à l'autre** (pose répétée, tenue identique, accessoires fixes, cadrage).

C'est une description, pas un prompt pour copier un compte.

### 7.6 Monétisation : sponsors, affiliation, produits

Objectif : savoir, à la fin, combien de ces comptes gagnent de l'argent avec des marques, et comment.

**Par vidéo** (sur **toutes** les vidéos collectées, pas seulement les contrastés ; sources quasi gratuites d'abord) :

- métadonnées : le label de contenu commercial ou de partenariat payant de TikTok, s'il apparaît dans les champs de la collecte, et le lien produit ou boutique éventuel ;
- légende : `#sponso`, `#partenariat`, `#ad`, `#collab`, code promo, pourcentage de réduction, « lien en bio », marque mentionnée ;
- transcription : marque citée, code promo, « grâce à », « en partenariat avec », appel à télécharger une app ou à s'inscrire ;
- images (niveau 2, déjà analysées) : logo, app ou produit de marque visible.

Champ `monetisation` :
- type : `aucune` | `partenariat_declare` | `partenariat_probable` | `affiliation_code_promo` | `auto_promo` (produit, formation ou autre compte du créateur) ;
- marque ;
- secteur (banque, assurance, comparateur, app, formation…) ;
- indice qui a servi à classer (à citer).

**Par compte** :
- bio : lien externe (Linktree, boutique, affiliation), e-mail « pro » ou « collab », mention « partenariats » ;
- part des vidéos sponsorisées ;
- marques et secteurs ;
- **lift médian des vidéos sponsorisées par rapport aux autres** : est-ce qu'un sponsor fait perdre des vues ?
- signes d'un réseau de comptes : même marque, même modèle visuel ou mêmes liens chez plusieurs comptes (cas du Hibou et du Robot).

### 7.7 Compléments (métadonnées et données déjà là, sans coût supplémentaire)

- **Cadence** : nombre de publications par semaine, régularité, jours et heures de publication. Mettre la cadence en regard de la croissance du compte (abonnés, vues médianes). C'est ce qui dira combien de vidéos par semaine l'automatisation doit produire.
- **Durée et seuil d'une minute** : part des vidéos de plus de 60 s, et leur lift par rapport aux plus courtes chez le même créateur. Le seuil compte pour la rémunération TikTok.
- **Label IA** : si les métadonnées indiquent le label « contenu généré par IA » (AIGC), noter quels comptes l'utilisent, et le lift des vidéos labellisées par rapport aux autres chez un même compte.
- **Séries** : vidéos en plusieurs parties (« partie 2 », « suite », épisodes) ; lift de la partie 1 par rapport aux suivantes, et effet sur les abonnés si on peut le mesurer.
- **Sujets communs à plusieurs comptes** : un même sujet (ex. la réparation d'écran, la photo de classe) traité par 2 comptes ou plus. Pour chaque cas, liste des vidéos avec leurs lifts. Ce sont des sujets déjà éprouvés, et la comparaison montre ce qui a fait la différence.
- **Hashtags et légende** : nombre de hashtags, hashtags récurrents, longueur de la légende, mots-clés « cherchables » (formulés comme une recherche). Simple description, sans calcul de lift.

## 8. Rapport final

`projets/lapiedetective/rapports/rapport.md`, dans cet ordre :

1. Résumé en 10 lignes ;
2. **Sujets** : familles par niveau, avec lift, ↑/↓, enregistrements et partages, et 3 exemples liés par famille ;
3. **Hooks** (verbaux et visuels) et traits, même présentation ;
4. **Structures et fins** ;
5. **Sujets demandés en commentaires** ;
6. **Recette technique** : médiane et fourchette par mesure du §6, globale et pour les vidéos réussies ;
7. **Trajectoires** et comptes qui ont démarré vite ;
8. **Fiches d'identité** des 12 comptes ;
9. **Monétisation** :
   - nombre de comptes avec des sponsors, de l'affiliation ou de l'auto-promo ;
   - marques et secteurs ;
   - fréquence ;
   - effet sur les vues ;
   - comptes qui semblent appartenir au même réseau ;
10. **Compléments** (§7.7) :
    - cadence et croissance ;
    - durée et seuil d'une minute ;
    - label IA ;
    - séries ;
    - sujets communs à plusieurs comptes ;
    - hashtags ;
11. Comptes écartés ou partiels, et pourquoi ;
12. Coût réel.

Une synthèse en bibliothèque (comme la phase 3 de Kairn) pourra suivre, mais pas dans cette passe.

## 9. Budget

Le budget de Romain : une clé Apify avec 10 $, et 12 $ sur OpenRouter.

- **Plafonds durs : Apify 8 $, OpenRouter 9 $.**
- Dry-run d'abord, avec l'estimation par poste.
- Disjoncteur, compteur et cache habituels. Estimation attendue : 10 à 13 $ au total pour environ 300 à 360 contenus.

## 10. Tests

Unitaires :
- règle des 40 contenus et `historique_complet` ;
- découpage en période sur un changement de format ;
- `version_da` ;
- contrastés à 20 % ;
- détection de la première vidéo qui décolle ;
- dédoublonnage des sujets demandés ;
- détection de la monétisation sur des légendes et transcriptions construites (code promo, `#sponso`, marque seule sans indice → `aucune`).

Tout le reste réutilise le code de Kairn existant.

## 11. Arrêts

- **Arrêt 1** après la passe 1 de la grille (§5).
- **Arrêt 2** au rapport final.
- À chaque arrêt, un retour de 10 lignes maximum et le coût cumulé.
