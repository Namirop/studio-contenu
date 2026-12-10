# Carrousels TikTok : ce qui marche, ce qui fait commenter, ce qu'on en tire pour Kairn

Analyse du 12/10/2026. Planches de chaque post gagnant ou pertinent : [`index.html`](index.html).
Données brutes : `donnees/brut/carrousels/2026-10/` (hors git) ; scripts : `moteur/sources/carrousels/ancien/`.

## En bref

1. **Le peu de commentaires est la norme du genre, pas un défaut de Kairn.** Sur les 322 posts de huit
   comptes qui marchent, la médiane est de 0,019 % de commentaires par vue (environ 1 commentaire pour
   5 000 vues). Les 11 posts de l'échantillon entre 150 et 250 likes ont une médiane de 0 commentaire
   (7 sur 11 à zéro, 3 au maximum). Ce qui manque à Kairn, ce sont d'abord des vues et des likes : les
   posts de l'échantillon entre 1 000 et 10 000 vues font une médiane de 8,8 % de likes par vue, contre
   4 % pour le post de Kairn à 5 000 vues et 200 likes.
2. **Ce qui fait commenter, c'est un classement contestable ou un mini-exercice, pas une question en
   légende.** Tier lists « prove me wrong » avec une case vide pour le lecteur, notes de difficulté,
   classements : les commentaires sont des désaccords (19 % des 1 271 lus) et des témoignages (18 %).
   Chez @uselockedinapp, les 11 légendes qui posent une question (« Which one are you learning first? »)
   ne font pas mieux que les 11 autres (0,008 % contre 0,010 %). En revanche « Try 43 times 11 » en
   dernière slide a fait répondre en série.
3. **La slide 4 « app » est la règle chez les comptes d'apps, et elle ne bloque pas les gros succès.**
   @slowinternetclub (Memo), @amayareading (ReadUp), @dorian.frog (Wondering), @uselockedinapp
   (LockedIn), @polytay (Mochivia) glissent leur app en slide 3 à 5, écrite comme un conseil de la
   liste, souvent à la première personne. Les posts à 1,2 M, 958 k et 884 k vues la contiennent.
4. **Les sauvegardes viennent des listes « à garder pour plus tard »** : savoir-faire avec le temps
   qu'il faut pour les apprendre (jusqu'à 11,3 % de sauvegardes par vue), ressources « basically a free
   university » (jusqu'à 13,6 % et 2 % de partages), listes « neuroscience backed » pour l'examen
   (7 à 9 %).
5. **Les commentaires les plus likés de l'échantillon décrivent exactement le problème que Kairn
   règle** : sous le carrousel à 1,9 M de vues, le premier commentaire (18 538 likes) dit qu'il aura
   tout oublié le lendemain ; d'autres sauvegardent « en sachant très bien » qu'ils ne regarderont
   jamais. Le genre le plus prometteur pour Kairn : une liste utile à garder, et en slide 4 la réponse
   à « tu vas l'oublier ».

## 1. Méthode

**Comptes** (handles vérifiés) : @slowinternetclub, @amayareading, @mentalapp, @bdnf.milly,
@dorian.frog, @veydra.cs, @uselockedinapp, @polytay.

- @acealevellaw est écarté, comme demandé.
- **« polytray » n'est pas le bon compte** : c'est une entreprise de rénovation de plans de travail
  (9 vidéos, 121 abonnés). Une recherche de profils a donné **@polytay** (« learn everything love life »,
  5 518 abonnés, 50 carrousels sur l'apprentissage) : c'est très probablement le compte voulu, et il est
  analysé à sa place. À confirmer par Romain.
- @amayareading n'a que 22 posts en tout : 21 sont dans l'échantillon.
- @mentalapp est limité à ses 50 derniers posts.

**Volumes** : 322 posts (316 carrousels, 6 vidéos), du 05/07/2026 (début de la période de @veydra.cs,
qui publie moins) au 12/10/2026 ; 2 014 images téléchargées ; 316 carrousels lus par vision ;
1 271 commentaires collectés sur 78 posts (75 en ont rendu au moins un).

**Collecte** : `clockworks/tiktok-scraper` (posts, stats, liens des slides), avec un filtre de date
pour ne payer que les posts manquants de @slowinternetclub et @mentalapp ; `apidojo/tiktok-scraper` sur
5 posts de @veydra.cs ; `scrapeforge/tiktok-comments-extractor` (30 commentaires les plus likés par
post, 2 réponses par commentaire).

**Lecture des slides** : `qwen/qwen3-vl-235b-a22b-instruct` via OpenRouter (le `qwen3-vl-32b` du
benchmark n'est plus listé), images réduites à 720 px de large : texte de chaque slide, rôle, visuel,
format, CTA final, app mise en avant. Les 316 carrousels ont été lus, pas un échantillon.

**Classement des commentaires** : `google/gemini-3.7-flash` (le choix T4 du benchmark), 14 catégories,
avec le texte des slides et la légende en contexte. Les pseudos sont retirés partout.

**Définitions**
- Médiane de vues du compte calculée sur les posts de plus de 48 h (les plus récents n'ont pas fini de
  monter). Les taux par tranche excluent aussi ces posts.
- **Gagnant** : vues ≥ 3 fois la médiane du compte, ou top 15 % du compte en commentaires/vue ou en
  sauvegardes/vue (posts de plus de 48 h et d'au moins 500 vues). Résultat : 137 gagnants.
- **Pertinent pour Kairn** : 8 posts ajoutés hors critère (sujet mémoire/études ou format
  réutilisable), signalés comme tels sur leur planche.

**Coût réel**

| Poste | Détail | Coût |
|---|---|---:|
| Apify | posts (5 nouveaux comptes + polytay + compléments slowinternetclub et mentalapp), 1 recherche de profil | 1,088 $ |
| Apify | 1 271 commentaires (6 runs) | 0,636 $ |
| Apify | apidojo, 5 posts de veydra.cs | 0,002 $ |
| **Apify total** | coût facturé relu sur chaque run | **1,73 $** (plafond 2,5 $) |
| OpenRouter | vision, 316 carrousels | 0,69 $ |
| OpenRouter | classement des commentaires, 75 posts | 0,42 $ |
| **OpenRouter total** | confirmé par l'usage du jour de la clé (1,10 $) | **1,10 $** (plafond 2 $) |

Le compteur `donnees/brut/carrousels/2026-10/commentaires-amont/couts.json` est à jour (runs marqués
`phase: analyse-complete`). Crédit Apify restant sur le cycle : 1,72 $.

## 2. Engagement par compte et par tranche de vues

| Compte | Abonnés | Posts (carrousels) | Période | Médiane vues | Max vues | Gagnants |
|---|---:|---:|---|---:|---:|---:|
| @mentalapp | 4 839 | 50 (50) | 31/08 → 11/10 | 33 000 | 965 300 | 24 |
| @slowinternetclub | 4 917 | 50 (49) | 26/09 → 12/10 | 8 087 | 1 200 000 | 19 |
| @amayareading | 8 541 | 21 (21) | 02/09 → 11/10 | 55 750 | 958 100 | 10 |
| @dorian.frog | 4 282 | 29 (26) | 16/09 → 11/10 | 1 412 | 883 600 | 13 |
| @uselockedinapp | 18 800 | 25 (23) | 21/09 → 11/10 | 18 900 | 1 900 000 | 12 |
| @veydra.cs | 10 600 | 47 (47) | 05/07 → 12/10 | 2 414 | 610 400 | 23 |
| @bdnf.milly | 23 700 | 50 (50) | 13/08 → 12/10 | 23 450 | 689 300 | 19 |
| @polytay | 5 518 | 50 (50) | 10/09 → 04/10 | 6 707 | 279 000 | 17 |

Médianes par tranche (posts de plus de 48 h ; « 0 comm. » = part des posts sans aucun commentaire) :

| Compte | Tranche | Posts | Comm./vue | Comm./like | Sauv./vue | Partages/vue | 0 comm. |
|---|---|---:|---:|---:|---:|---:|---:|
| @mentalapp | 1 000–10 000 | 11 | 0,011 % | 0,12 % | 2,54 % | 0,27 % | 36 % |
| @mentalapp | > 10 000 | 38 | 0,025 % | 0,30 % | 2,57 % | 0,36 % | 3 % |
| @slowinternetclub | 1 000–10 000 | 25 | 0,020 % | 0,21 % | 3,71 % | 0,41 % | 44 % |
| @slowinternetclub | > 10 000 | 20 | 0,011 % | 0,09 % | 4,96 % | 0,53 % | 25 % |
| @amayareading | 1 000–10 000 | 3 | 0,031 % | 0,26 % | 4,29 % | 0,49 % | 0 % |
| @amayareading | > 10 000 | 17 | 0,026 % | 0,20 % | 6,08 % | 0,78 % | 0 % |
| @dorian.frog | < 1 000 | 13 | 0,000 % | 0,00 % | 0,49 % | 0,00 % | 92 % |
| @dorian.frog | 1 000–10 000 | 7 | 0,011 % | 0,12 % | 4,38 % | 0,37 % | 43 % |
| @dorian.frog | > 10 000 | 7 | 0,055 % | 0,51 % | 3,96 % | 0,37 % | 0 % |
| @uselockedinapp | 1 000–10 000 | 4 | 0,012 % | 0,18 % | 3,30 % | 0,38 % | 25 % |
| @uselockedinapp | > 10 000 | 20 | 0,009 % | 0,09 % | 6,35 % | 0,60 % | 15 % |
| @veydra.cs | < 1 000 | 12 | 0,000 % | 0,00 % | 1,35 % | 0,13 % | 100 % |
| @veydra.cs | 1 000–10 000 | 14 | 0,000 % | 0,00 % | 1,28 % | 0,18 % | 64 % |
| @veydra.cs | > 10 000 | 20 | 0,026 % | 0,25 % | 5,35 % | 0,45 % | 0 % |
| @bdnf.milly | 1 000–10 000 | 12 | 0,082 % | 0,75 % | 4,44 % | 0,51 % | 0 % |
| @bdnf.milly | > 10 000 | 36 | 0,042 % | 0,40 % | 5,40 % | 0,58 % | 0 % |
| @polytay | 1 000–10 000 | 34 | 0,005 % | 0,04 % | 3,26 % | 0,29 % | 50 % |
| @polytay | > 10 000 | 16 | 0,016 % | 0,09 % | 7,87 % | 0,78 % | 6 % |
| **Tous** | < 1 000 | 25 | 0,000 % | 0,00 % | 1,03 % | 0,00 % | 96 % |
| **Tous** | 1 000–10 000 | 110 | 0,013 % | 0,15 % | 3,20 % | 0,34 % | 41 % |
| **Tous** | > 10 000 | 174 | 0,022 % | 0,22 % | 5,00 % | 0,52 % | 6 % |

Ce qu'on lit :

- **Sous 10 000 vues, 4 posts sur 10 n'ont aucun commentaire**, même chez ces comptes. Les 20 posts
  entre 4 000 et 6 000 vues ont une médiane de 1 commentaire (9 sur 20 à zéro) pour 461 likes.
- **Les sauvegardes montent avec les vues** (1 % sous 1 000, 3,2 % entre 1 000 et 10 000, 5 % au-delà) :
  le carrousel qui part est celui qu'on garde. La sauvegarde est le signal à soigner en premier.
- **Les succès sont rares et irréguliers** : @slowinternetclub publie 3 à 4 carrousels par jour, la
  plupart entre 2 000 et 20 000 vues ; 7 sur 50 dépassent 150 000. @dorian.frog restait sous 1 000
  vues jusqu'à fin septembre et à quelques milliers début octobre, puis 156 k et 239 k le 05/10 et
  884 k le 07/10, après un changement de format (mascotte, note de difficulté par item). @veydra.cs est passé d'environ 1 000 vues en juillet
  (posts sombres et courts) à des dizaines de milliers à partir de fin août (page blanche éditoriale).
  **Un changement de format produit des sauts ; un même sujet peut faire 0,6× ou 30× la médiane.**

## 3. Ce qui fait commenter

Composition des 1 271 commentaires lus (les plus likés de 75 posts) : désaccord 19 %, témoignage
perso 18 %, compliment 14 %, blague 13 %, autre (emoji, sans contenu) 12 %, question sur le contenu
10 %, ajout d'un conseil ou d'une ressource 8 %, tag d'ami 2 %, réponse à une question posée 1 %,
demande de suite 1 %, « quelle app ? » 1 %, demande de source 1 %, spam 0,4 %.

### Observé dans les données

- **Un classement qu'on peut contester.** Les tier lists de @mentalapp (13 posts) ont une médiane de
  0,037 % de commentaires par vue, contre 0,021 % pour ses listes ; sur la tier list des sources de
  dopamine (965 k vues, 492 commentaires), la majorité des commentaires lus déplacent un item (« Sleep
  is S++ », « good music higher »). Chez @bdnf.milly (posts d'au moins 20 000 vues), les deux plus hauts taux viennent d'un
  classement des types de personnalité par QI (0,21 %) et d'un iceberg de nootropiques (0,21 %). Chez
  @dorian.frog, la note « difficulty: 27/50 » fait débattre (« créer une puce est physiquement
  impossible »).
- **Une case laissée au lecteur.** « your option (comment) » en bas de tier list, et « prove me wrong »
  en tête : des réponses arrivent dans la case (« hiking for 6 hours without saying anything »).
- **Un mini-exercice à faire de tête.** La dernière slide « Try 43 times 11 » de @uselockedinapp a
  produit des réponses chiffrées (« 43×11=473 », 139 likes ; d'autres font leur propre calcul).
- **Une question concrète et personnelle**, pas générique : « When's your next exam? » chez
  @slowinternetclub reçoit des réponses datées (« today i will do Exam at evening »). À l'inverse, la
  question « Which one are you learning first? » en légende ne change rien chez @uselockedinapp
  (11 légendes avec question : 0,008 % ; 11 sans : 0,010 %).
- **L'inversion ou la « harsh truth ».** « top 5 ways to ruin your 20s » (@amayareading, 488 k vues,
  0,052 % de commentaires/vue, top du compte) : désaccords (« Never travel, dude i'm poor ») et
  témoignages (« 5/5 am I cooked? »).
- **Le constat qui fait se reconnaître.** « 10/10 things destroying your attention span » (507 k vues,
  341 commentaires) : les commentaires sont surtout « je me reconnais » ; le plus liké (7 727) dit
  sentir sa capacité à retenir l'information baisser.
- **Les tics de langage agacent et ça se voit.** Le commentaire le plus liké d'un post de
  @slowinternetclub (529 likes) se plaint du mot « niche » ; un autre (97) de « disgustingly ».
- **Les créateurs répondent souvent, sans qu'on puisse dire si ça joue.** Sur 51 des 75 posts, le
  créateur répond à au moins un des commentaires lus (dans les 2 premières réponses collectées). Ceux
  qui répondent le plus : @veydra.cs (38 commentaires sur 121) et @dorian.frog (30 sur 137), en général
  par une phrase courte ou une précision (« oof. meant 19 »).
- **« Quelle app ? » reste rare (1 %)**, même quand l'app est dans le carrousel : demandes de version
  Android, du nom ou du prix (« is memo free? », « App name? »).

### Supposé, non vérifié ici

- Demander un mot-clé en commentaire contre une ressource (« commente GUIDE ») : aucun des huit comptes
  ne le fait, on ne peut rien en dire.
- Répondre vite aux premiers commentaires pour relancer : les données ne disent pas quand le créateur
  répond.
- La dernière slide avec CTA : les écarts entre posts avec et sans CTA changent de sens d'un compte à
  l'autre, l'effet n'est pas mesurable ici.

## 4. Ce qui fait sauvegarder et partager

Posts d'au moins 20 000 vues les plus sauvegardés :

| Sauv./vue | Partages/vue | Compte | Couverture |
|---:|---:|---|---|
| 13,6 % | 1,9 % | @polytay | youtube channels that are basically free university |
| 13,1 % | 0,6 % | @polytay | podcasts that are basically a free education |
| 11,3 % | 1,6 % | @uselockedinapp | 10/10 social skills you can learn |
| 11,2 % | 1,4 % | @polytay | youtube channels that are basically free classes |
| 10,2 % | 2,0 % | @polytay | youtube channels that are better than your lectures |
| 10,2 % | 1,2 % | @uselockedinapp | 10/10 skills you can learn in one day (1,9 M vues) |
| 9,4 % | 0,6 % | @dorian.frog | 5 niche projects that will make you disgustingly good at coding |
| 9,1 % | 1,0 % | @uselockedinapp | 10/10 skills nobody teaches |
| 9,0 % | 1,0 % | @slowinternetclub | 10/10 brain skills you can learn in a day |

- **La promesse « à faire plus tard »** : chaque slide donne une chose à apprendre, la ressource
  gratuite pour le faire et le temps nécessaire (« 5 minutes. Starts with ×11. »). Le lecteur sauvegarde
  pour y revenir, et le dit en commentaire (« i'm gonna learn all of these brb »).
- **« Basically a free university »** : les listes de ressources gratuites sont les plus sauvegardées
  et les plus partagées (on les envoie à un ami étudiant).
- **Les listes « neuroscience backed » liées à l'examen** de @slowinternetclub : 7 à 8 % de sauvegardes
  (« save this for the night before your next exam » en légende).
- **Les tier lists et les grilles d'icônes se sauvegardent peu** (@mentalapp : 1,8 % en médiane pour
  les tier lists) : elles se commentent plus qu'elles ne se gardent.
- **Partage** : les seuls appels explicites (« send this to someone who hasn't finished a book this
  year », @slowinternetclub) sont sur des posts à peu de vues ; pas de conclusion possible.

## 5. Formats repérés, par compte

| Compte | Format dominant | Ce qui le distingue | Perf. (médiane du format) |
|---|---|---|---|
| @slowinternetclub | « 5 niche ways to … (neuroscience backed) » | page blanche, titre minuscule, 2 phrases + une étude citée par slide, photo ; app Memo en slide 4 dans 17 posts | 42 listes : 1,1× la médiane, 4,7 % sauv. ; 4 posts entre 28× et 35× |
| @slowinternetclub | « 10/10 skills you can learn in a day » (repris de @uselockedinapp) | titre XXL, capture de la vidéo YouTube, temps d'apprentissage | 9 posts : 2,2×, dont le 1,2 M |
| @slowinternetclub | Personnage (« HOW RORY GILMORE ACTUALLY … ») | 3 conseils sourcés + « send this to someone » | 6 posts : 0,6× (le moins bon du compte) |
| @amayareading | « 10/10 habits/hobbies to become smart again (neuroscience approved) » | page blanche, mots soulignés, photo ; ReadUp en slide 4 ou 5 à la première personne | 19 listes : 1,2×, 5,3 % sauv., 0,74 % partages |
| @amayareading | Inversion (« top 5 ways to ruin your 20s », « things destroying your attention span ») | ton ironique ou alarmant | 488 k et 507 k vues, top du compte en commentaires |
| @uselockedinapp | « 10/10 skills you can learn in one day » | « 10/10 » dont le « 1 » est un bloc tiré par un personnage, une capture YouTube et un temps par slide | 1,9 M et 1,5 M ; 6,3 % sauv. en médiane au-dessus de 10 000 vues |
| @mentalapp | Tier list / iceberg / grille d'icônes « mentalmaxxing » | 1 ou 2 images denses, « prove me wrong », app en case de la liste | tier lists : 3,2×, 0,037 % comm./vue |
| @mentalapp | Problème / solution, « brainwashed vs actually » | deux images opposées | 4 posts : 3,1× |
| @dorian.frog | « N niche … » + note de difficulté + mascotte | « difficulty: 27/50 », Wondering en dernière slide (« difficulty downloading: 0/20 ») | depuis le 05/10 : 156 k → 884 k |
| @veydra.cs | Guide éditorial « How to … » | page blanche, serif, mots en rouge, gravure noir et blanc ; avertissement, mécanisme, défense, « module en bio » | guides : 37×, 5,5 % sauv. |
| @bdnf.milly | 4 slides « explication scientifique » | fond uni, titre serif, image scientifique en encart, paragraphe dense | 33 posts : 0,6×, mais 0,048 % comm./vue |
| @bdnf.milly | Classement de personnes / iceberg | estimations non sourcées | jusqu'à 0,21 % comm./vue |
| @polytay | « resources that are basically a free university » | une ressource par slide, photos douces, « save & follow » en fin | jusqu'à 13,6 % sauv. |

**Placement de l'app** (texte des slides) :

| Compte | Posts avec l'app | Position | Médiane avec / sans l'app |
|---|---:|---|---|
| @slowinternetclub | 21 sur 44 | slide 4 dans 17 cas | 1,13× / 1,00× ; le 1,2 M l'a en slide 4 |
| @amayareading | 18 sur 20 | slide 4 (10), slide 5 (7) | 0,60× / 6,44× (2 posts seulement sans) ; le 958 k l'a en slide 4 |
| @uselockedinapp | 14 sur 22 | dernière (6), slide 4 (5), slide 3 (3) | 1,00× / 5,71× ; les deux posts à plus d'un million n'ont pas l'app |
| @dorian.frog | 21 sur 24 | dernière (13), slide 4 (4) | 1,12× / 11,9× (3 posts sans) ; le 884 k l'a en dernière slide |
| @polytay | 8 sur 50 | slide 4 (5), slide 3 (3) | 0,53× / 1,08× |

Lecture : l'app dans le carrousel **n'empêche pas** un succès (trois posts à plus de 850 k vues la
contiennent), mais chez @uselockedinapp et @polytay les posts sans app font mieux en médiane. Les
échantillons sans app sont petits ; aucune conclusion causale. Ce qui est constant : **l'app n'est
jamais présentée comme une pub au milieu**, elle prend la forme du reste de la liste (« unrot your
brain », « HOW TO ACTUALLY LEARN THEM », « i used to be the same until i found… »). La version la plus
publicitaire (« LOCKEDIN IS ALMOST HERE, JOIN THE WAITLIST ») est en dernière slide.

## 6. Les couvertures « animées » de @veydra.cs

**Résultat : non déterminé. Rien dans les données publiques ne montre une animation.**

Vérifié sur les 4 derniers posts (12/10, 08/10, 06/10, 03/10) et sur les 47 posts du compte :

- Ce sont tous des **posts photo** (`isSlideshow: true`, aucune durée vidéo) ; les 4 derniers ont 9 ou
  10 slides.
- Chaque slide est un **JPEG fixe de 1124 × 2000 px** (parfois 1126) (format 9:16, plus haut que le 1080 × 1440 de
  Kairn). La couverture renvoyée par TikTok (`imagePost.cover`) est **la même image que la slide 1**.
- `apidojo` ne renvoie pas de fichier vidéo : son champ `video.url` pointe vers la musique du post
  (« the night we met - Slowed » sur deux des quatre).
- La page d'intégration publique de TikTok expose `imagePostInfo.displayImages` (images fixes) et un
  champ `coversDynamic` **vide** ; aucun champ « live photo » ou « motion ».
- Dans le lecteur web de TikTok (ouvert sans compte), la publication est un diaporama d'images fixes
  qui avance tout seul en musique, comme tous les posts photo.

Hypothèses compatibles avec ce constat :

1. **L'avancée automatique des posts photo dans l'app** : dans le fil, TikTok fait défiler les slides
   en musique. Si la couverture et la slide 2 partagent la même mise en page (page blanche, texte en
   haut, illustration en bas), le passage de l'une à l'autre ressemble à « l'image qui change ». C'est
   le cas sur ces posts : même fond, même typographie, illustration centrée à chaque slide.
2. **Une fonction de l'app mobile non exposée par le web ni par les scrapers** (photo animée de type
   Live Photo sur iOS, aperçu animé dans la grille du profil). Rien ne permet de la confirmer.

Pour trancher : sur le téléphone, filmer l'écran sur le profil @veydra.cs et sur un de ces posts dans
le fil, puis regarder si l'animation est un enchaînement de slides (hypothèse 1) ou un mouvement dans
une seule image (hypothèse 2). Si c'est l'hypothèse 1, rien à générer de spécial : il suffit que la
slide 2 garde la mise en page de la couverture (même fond, même titre en haut, seule l'illustration
change), ce que le générateur HTML → PNG fait déjà.

## 7. Conclusion : les genres de carrousels pour Kairn

Classés du plus prometteur au moins prometteur, au vu des données. Dans tous, Kairn arrive en
**slide 4** avec « lien en bio ». État des règles au 12/10 : le gabarit science a déjà sa slide
`kairn` en 4e position (captures de l'appli) et « lien en bio » est autorisé ; le gabarit memo garde
Kairn en dernière slide seulement. Ce que montrent les comptes étudiés : la slide app marche quand elle
**prend la forme des autres slides** (même titre, même gabarit, écrite comme un conseil de la liste),
pas quand elle ressemble à une annonce. La slide `kairn` gagnerait à reprendre le titre et la mise en
page d'un mécanisme, les captures venant en illustration.

Règles communes tirées de l'analyse : une liste utile seule (déjà la règle Kairn) ; le titre de la
slide 4 prend la même forme que les autres slides ; pas de tic de langage répété (« niche »,
« disgustingly » agacent en commentaire) ; une dernière slide qui fait **faire** quelque chose en
commentaire plutôt qu'une question générique.

### 1. La liste « science » courte autour d'un moment d'études (modèle @slowinternetclub)

- **Pourquoi** : 4 posts entre 28× et 35× la médiane du compte (228 k à 285 k vues), 7 à 8 % de
  sauvegardes sur ceux qui parlent d'examen, d'étudier moins ou d'apprendre plus vite. C'est déjà le type « science » de
  Kairn, en plus court.
- **Adapter** : couverture « 5 choses à faire la veille d'un examen » plutôt qu'un sujet abstrait ;
  une technique par slide, deux phrases, la référence affichée (là où eux écrivent « in one study ») ;
  DA science Kairn (papier, encre, lime, gravure). Éviter « niche » à chaque titre.
- **Slide 4 Kairn** : écrite comme une technique de la liste, avec le même gabarit. « Fais-toi
  reposer la question dans trois jours » + « Moi je colle mes notes dans Kairn, il me les redemande au
  bon moment. Lien en bio. »
- **Exemple FR** : « 5 choses à faire la semaine avant un partiel (études à l'appui) ».
- **Exemple EN** : « 5 things to do the week before finals (backed by research) ».
- **CTA** : une question concrète et personnelle, comme « When's your next exam? » qui a fait répondre :
  « C'est quand, ton prochain partiel ? » / « When's your next final? ».

### 2. « 10 choses que tu peux apprendre ce week-end », avec la ressource et le temps (modèle @uselockedinapp)

- **Pourquoi** : 1,9 M et 1,5 M de vues, 10 % et 9 % de sauvegardes. Le commentaire le plus liké
  (18 538) dit qu'il aura tout oublié le lendemain : la slide 4 Kairn est déjà écrite par le public.
  @slowinternetclub l'a copié et a fait son 1,2 M avec.
- **Adapter** : sujets « mémoire » (retenir un nombre, une liste de noms, le Morse, un discours, les
  capitales), une slide chacun, la ressource gratuite et le temps (« 10 minutes »). Ne pas coller de
  captures de vidéos YouTube de tiers telles quelles : décrire la ressource, ou montrer la technique
  elle-même. Garder le ton Kairn : pas de « 10/10 », pas de majuscules criardes.
- **Slide 4 Kairn** : « Le problème : demain, tu en auras oublié la moitié. » puis le mécanisme Kairn
  en une phrase, lien en bio. C'est aussi le meilleur pont observé chez @uselockedinapp : « SAVED IT?
  YOU WON'T WATCH IT. »
- **Exemple FR** : « 7 choses que ton cerveau peut apprendre en un week-end ».
- **Exemple EN** : « 7 memory skills you can learn this weekend ».
- **CTA** : un mini-exercice comme « Try 43 times 11 » : « Retiens ces 10 chiffres, ferme l'app,
  écris-les en commentaire demain. » / « Memorize this number. Come back tomorrow and type it from
  memory. »

### 3. La tier list des méthodes de révision, « prouve-moi que j'ai tort » (modèle @mentalapp)

- **Pourquoi** : le format qui fait commenter en volume (965 k vues, 492 commentaires ; tier lists
  à 0,037 % de commentaires/vue chez @mentalapp contre 0,021 % pour ses listes). @slowinternetclub
  vient de le tester sur les méthodes d'étude : 17 commentaires en moins de 48 h, plus de 10 fois son
  taux habituel, et les gens défendent leur méthode (« summarising is good », « Pomodoro is the
  basics »).
- **Adapter** : une seule image, rangs nommés sobrement (« marche », « aide un peu », « donne
  l'impression de marcher ») ; relire et surligner en bas, rappel actif et espacement en haut ; les
  sources dans la légende ou sur une slide 2 qui justifie le haut du classement (variante « with
  explaining » de @mentalapp). Pas d'emoji ni de « S+++ ».
- **Slide 4 Kairn** : la tier list tient sur 1 ou 2 images ; Kairn en case du classement (comme
  @mentalapp avec « (check bio) ») ou en slide 3-4 si une slide d'explication suit : « Ce qui est en
  haut, Kairn le fait pour toi : tu colles tes notes, il te les redemande. Lien en bio. »
- **Exemple FR** : « Les méthodes de révision, classées (prouve-moi que j'ai tort) ».
- **Exemple EN** : « Study methods, ranked. Prove me wrong. »
- **CTA** : une case vide « ta méthode ? » et « Où tu la classes ? » / « Where would you put yours? ».

### 4. La liste d'habitudes avec l'app à la première personne (modèle @amayareading)

- **Pourquoi** : 958 k vues avec ReadUp en slide 4 (« i used to be the same until i found readup… »),
  5,3 % de sauvegardes et 0,74 % de partages en médiane sur 19 listes. Sujets attention, lecture,
  « become smart again » : la peur de perdre ses capacités, que les commentaires confirment.
- **Adapter** : « habitudes pour retenir ce que tu lis / ce que tu apprends » ; Kairn en « je », dans
  une habitude (la règle actuelle de Kairn interdit les témoignages inventés : écrire au nom de Romain
  ce qu'il fait vraiment, ou rester à la deuxième personne).
- **Slide 4 Kairn** : « Je colle ce que j'ai appris dans la journée. Kairn me le redemande au bon
  moment. Lien en bio. »
- **Exemple FR** : « 6 habitudes pour retenir ce que tu lis (vraiment) ».
- **Exemple EN** : « 6 habits to actually remember what you read ».
- **CTA** : « Le dernier livre dont tu te souviens vraiment ? » / « What's the last book you actually
  remember? » (question finale de @slowinternetclub sur ce sujet).

### 5. L'inversion : « 5 façons sûres de tout oublier » (modèle @amayareading « ways to ruin your 20s »)

- **Pourquoi** : 488 k et 507 k vues, parmi les meilleurs taux de commentaires de @amayareading
  (0,052 % et 0,067 %), désaccords et « je me reconnais ».
- **Adapter** : ton calme, ironie légère (« Relis tes fiches cinq fois. Ça donne l'impression de
  savoir. »), chaque slide se retourne en conseil utile à la fin de la slide.
- **Slide 4 Kairn** : « Ou laisse quelqu'un te reposer la question au bon moment : c'est ce que fait
  Kairn. Lien en bio. »
- **Exemple FR** : « 5 façons sûres d'avoir tout oublié le jour de l'examen ».
- **Exemple EN** : « 5 ways to make sure you forget everything by exam day ».
- **CTA** : « Combien tu en fais ? » / « How many of these do you do? » (« 5/5 am I cooked? » a été
  écrit spontanément).

### 6. Les techniques classées par difficulté (modèle @dorian.frog)

- **Pourquoi** : la note par item (« difficulty: 27/50 ») a accompagné le passage de moins de 1 000
  vues à 884 k ; 0,088 % de commentaires/vue sur ce post, des désaccords sur les notes.
- **Adapter** : « 6 techniques de mémorisation, de la plus facile à la plus dure », note sur 10 en
  lime, ce qu'on y gagne en une ligne.
- **Slide 4 Kairn** : « Difficulté : 1/10. Tu colles, Kairn te redemande. » (le clin d'œil de
  @dorian.frog, « difficulty downloading: 0/20 », dans le ton Kairn).
- **Exemple FR** : « 6 techniques pour retenir, classées de la plus facile à la plus dure ».
- **Exemple EN** : « 6 memory techniques, ranked from easiest to hardest ».
- **CTA** : « Laquelle tu noterais autrement ? » / « Which one did I rate wrong? ».

### 7. Les ressources gratuites « mieux qu'un cours » (modèle @polytay)

- **Pourquoi** : les plus forts taux de sauvegarde (jusqu'à 13,6 %) et de partage (jusqu'à 2 %).
- **Adapter** : chaînes, podcasts, cours gratuits pour réviser une matière ; ton calme, pas de « <3 ».
  Moins proche du produit, mais très partageable entre étudiants.
- **Slide 4 Kairn** : « Le piège : tout regarder et ne rien retenir. Colle ce que tu as appris dans
  Kairn, il te le redemande. Lien en bio. »
- **Exemple FR** : « 5 chaînes YouTube qui expliquent mieux que ton prof de maths ».
- **Exemple EN** : « 5 free channels that teach better than your lectures ».
- **CTA** : « Celle qu'il manque ? » / « Which one did I miss? » (les ajouts de ressources font 8 %
  des commentaires lus).

### 8. Le guide éditorial « comment ça marche, étape par étape » (modèle @veydra.cs)

- **Pourquoi** : la page blanche éditoriale de @veydra.cs tient 5,5 % de sauvegardes sur ses guides ;
  sa structure (erreur courante → vrai mécanisme → comment faire → ce que tu vas remarquer) colle à
  l'explication d'un mécanisme de mémoire. Sujet du compte hors Kairn, d'où ce rang.
- **Adapter** : un seul mécanisme sur 6 à 8 slides (l'effet de test, la courbe de l'oubli), texte à la
  deuxième personne, références affichées.
- **Slide 4 Kairn** : dans « comment faire », « la version sans effort : Kairn ».
- **Exemple FR** : « Pourquoi tu oublies ce que tu as compris (et comment l'éviter) ».
- **Exemple EN** : « Why you forget what you understood, and how to stop it ».
- **CTA** : « Tu l'avais déjà remarqué ? » / « Ever noticed this? ».

À éviter : le format « personnage » (« HOW HERMIONE ACTUALLY… ») sous la médiane chez
@slowinternetclub (6 posts, 0,6×) ; les nootropiques, le QI, les classements de personnes non sourcés
(ils font commenter, mais vont contre la ligne Kairn).

## 8. Vingt idées de sujets

| # | FR | EN | Genre | D'où vient l'idée |
|---|---|---|---|---|
| 1 | 5 choses à faire la veille d'un partiel | 5 things to do the night before a final | 1 | 262 k chez @slowinternetclub |
| 2 | 5 façons de réviser moins et retenir plus | 5 ways to study less and remember more | 1 | 255 k |
| 3 | Le matin de l'examen : 5 gestes | 5 things to do the morning of an exam | 1 | 153 k |
| 4 | Plus intelligent sans réviser plus : 5 gestes | 5 ways to get smarter without studying more | 1 | 285 k |
| 5 | 7 choses que ton cerveau peut apprendre en un week-end | 7 memory skills you can learn this weekend | 2 | 1,9 M chez @uselockedinapp |
| 6 | Ce que l'école ne t'apprend pas sur la façon d'apprendre | What school never taught you about learning | 2 | « skills school never taught you » chez trois comptes |
| 7 | Retenir un prénom 3 secondes après l'avoir entendu | How to remember a name you just heard | 2 | « remember names » dans le 161 k (11,3 % sauv.) |
| 8 | Les méthodes de révision, classées | Study methods, ranked. Prove me wrong. | 3 | 17 commentaires en moins de 48 h chez @slowinternetclub |
| 9 | Surligner, relire, fiches, se tester : la tier list | Highlighting vs flashcards vs testing yourself: tier list | 3 | tier lists @mentalapp |
| 10 | Ce qui donne l'impression de réviser vs ce qui marche | Studying that feels productive vs studying that works | 3 | « brainwashed vs actually healthy » |
| 11 | 6 habitudes pour retenir ce que tu lis | 6 habits to actually remember what you read | 4 | @amayareading, @slowinternetclub |
| 12 | Tu as sauvegardé ce carrousel. Dans 3 jours, tu l'auras oublié. | You saved this. You'll forget it in three days. | 4 | commentaires « saving this knowing damn well… » |
| 13 | 5 façons sûres d'avoir tout oublié le jour J | 5 ways to make sure you forget everything by exam day | 5 | « ways to ruin your 20s » (488 k) |
| 14 | 5 choses qui t'empêchent de retenir ce que tu révises | 5 things quietly wrecking your memory | 5 | « things destroying your attention span » (507 k) |
| 15 | 5 signes que tu révises pour rien | 5 signs your studying isn't sticking | 5 | « 5 signs you've harmed your brain » (124 k) |
| 16 | 6 techniques de mémorisation, de la plus facile à la plus dure | 6 memory techniques, from easiest to hardest | 6 | @dorian.frog (884 k) |
| 17 | 5 chaînes qui expliquent mieux que ton prof de maths | 5 free channels that teach better than your lectures | 7 | @polytay (13,6 % sauv.) |
| 18 | 4 podcasts pour réviser en marchant | 4 podcasts that count as studying | 7 | @polytay (263 k) |
| 19 | Pourquoi tu oublies ce que tu as compris | Why you forget what you understood | 8 | structure des guides @veydra.cs |
| 20 | Savoir comment réviser et ne pas le faire : pourquoi | You know how to study. You're not doing it. | 8 | « You know what you should be doing » (393 k, 8 % sauv.) |

## 9. Limites

- **Échantillon** : 8 comptes, 21 à 50 posts chacun, sur des périodes de 2 semaines à 3 mois ;
  presque tous en anglais et visant un public jeune. Aucun compte français : les conclusions valent
  d'abord pour le compte EN de Kairn.
- **Corrélations, pas des causes** : un même format fait 0,6× ou 30× la médiane selon les jours. Les
  écarts entre formats reposent parfois sur peu de posts (5 posts sans app chez @amayareading et
  @dorian.frog réunis, 2 chez @amayareading seul).
- **Posts de moins de 48 h** : comptés dans les stats brutes mais exclus des médianes et des taux ; la
  tier list des méthodes d'étude de @slowinternetclub et le post à 507 k de @amayareading sont dans ce
  cas.
- **Commentaires** : 30 au plus par post, les plus likés ; ce n'est pas un échantillon aléatoire. La
  détection des réponses du créateur ne voit que les 2 premières réponses de chaque commentaire. Le
  classement est fait par un modèle (environ 93 % d'exactitude mesuré au benchmark) ; 12 % des
  commentaires sont des emoji ou des messages sans contenu classés « autre ».
- **Lecture des slides** : texte extrait par un modèle de vision ; quelques erreurs de lecture (le
  « 10/10 » de @uselockedinapp lu « 0/10 », des items du milieu étiquetés « conclusion »). Les
  planches montrent toujours les images d'origine.
- **@polytay** remplace « polytray » par déduction (orthographe proche, sujet apprentissage) : à
  confirmer.
- **Couvertures animées de @veydra.cs** : non déterminées (voir section 6).
- Les vues de TikTok sont arrondies au-delà de 10 000 (ex. « 1 200 000 »), ce qui arrondit aussi les
  taux de ces posts.
