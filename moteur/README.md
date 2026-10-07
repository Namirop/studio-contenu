# kairn-veille

Outil de veille concurrentielle en ligne de commande. Il collecte les contenus d'acteurs proches
et garde ceux qui réussissent. Deux sources sont branchées :
- les publicités de la bibliothèque publicitaire de Meta, jugées sur leur durée de diffusion ;
- les vidéos et carrousels TikTok organiques français, jugés sur leur surperformance face aux
  habitudes de leur créateur. Il
en extrait ensuite le hook, l'angle, la promesse, la cible et le CTA, et pour les vidéos le
découpage des premières secondes, la structure et le rythme.

Les hypothèses :
- une pub qui tourne depuis 60 jours ou plus, ou depuis 30 jours avec plusieurs variantes, a été
  validée par l'argent investi ;
- une vidéo organique qui fait 5 fois la médiane des vues de son créateur a trouvé quelque chose.

L'outil trouve, classe et décompose ces angles ; il n'écrit aucun contenu. Les deux sources
partagent le tri, la liste fermée d'angles et le rapport, pour être comparées.

## Pipeline

```
collecte ──► tri ──────────► regroupement ──► sélection ──► analyse ──────► rapport
par source   pertinence et    même texte,      durée,        vidéo + Claude   Markdown + CSV
et pays,     langue (Haiku),  puis même        variantes,    (Sonnet),        coûts, angles,
en cache     tous les         création         classement    15 max par       mes tests,
3 jours      messages                                        exécution        mots-clés
```

1. **Collecte**, par pays et par source. La seule source branchée est `meta_ads`
   (`lib/sources/meta-ads.mjs`). Pour chaque pays, elle cherche :
   - les **annonceurs suivis**, par identifiant de page. Aux États-Unis
     (`collecte.pageIdObligatoire`), un annonceur sans `pageId` n'est pas cherché : la recherche
     par nom y ramène surtout des homonymes ;
   - les **mots-clés actifs**, et ceux **en sonde** (voir « Exploration des mots-clés »).

   Deux actors Apify rendent la même donnée Meta :
   - `economique` (principal) : `igolaizola/facebook-ad-library-scraper`, 0,00075 $ par pub plus
     0,0075 $ par recherche ;
   - `officiel` : `apify/facebook-ads-scraper`, 0,0058 $ par pub. Il sert de secours automatique
     et c'est le seul à retrouver une pub par son identifiant.

   Une recherche passe sur l'officiel si l'économique échoue, dépasse son délai (8 min), ou
   revient vide alors qu'elle avait déjà donné des pubs (`donnees/recherches-fructueuses.json`).
   Chaque relance est notée dans le rapport. `scripts/comparer-actors.mjs` mesure le recouvrement
   des deux actors : au 24/09/2026, 94,2 % des pubs et 96,3 % des gagnants, sans écart de champ.

   Chaque recherche est mise en cache 3 jours (`donnees/recherches/`), après quoi les URL vidéo
   signées expirent. Il n'y a pas de collecte incrémentale : le filtre de dates des actors porte
   sur la période de diffusion, pas sur la date de début. Les pubs lancées depuis moins de
   `ancienneteMinJours` sont exclues dès la requête.

   L'API officielle Meta (`lib/meta.mjs`, `ad_active_status=ALL`) est prête pour la collecte UE
   gratuite, mais pas branchée : `sourceUE: "auto"` ne s'en sert que si `META_ACCESS_TOKEN` est
   défini.
2. **Tri** de tous les messages (Haiku, texte seul, lots de 50). Un seul appel rend deux
   informations :
   - la **pertinence** : la personne visée apprend ou veut retenir des connaissances (lecture,
     études, examens, langues). Sont exclus :
     - les enfants et leurs parents, et le B2B (entreprises, enseignants dans leur métier) ;
     - les savoir-faire (instrument, cuisine, formation manuelle) ;
     - la vente de livres ;
     - l'orientation professionnelle et les webinaires carrière ;
     - les produits sans rapport.

     Le critère est versionné (`CRITERE_VERSION` dans `lib/pertinence.mjs`) : le réviser fait
     retrier tous les messages à l'exécution suivante ;
   - la **langue** : seules les pubs dans la langue du pays sont gardées (`langues`).

   Le verdict est mémorisé : un message n'est trié qu'une fois.
3. **Regroupement** en deux temps. D'abord les pubs d'une même page au texte normalisé
   identique. Ensuite les messages qui partagent une création : même vidéo (identifiant d'asset
   Meta) ou même image. Après l'analyse vidéo, un regroupement de secours rapproche deux
   gagnants de même durée et de même première image.
   **Variantes** : toutes les pubs du message, ou le nombre que Meta regroupe sous la création
   s'il est plus grand, campagnes terminées comprises.
4. **Sélection** :
   - un message est gagnant s'il dure ≥ 60 jours, ou ≥ 30 jours avec ≥ 3 variantes ;
   - les campagnes terminées comptent, jugées sur leur durée totale ;
   - au-delà de 365 jours, sans variantes ni portée ≥ 100 000 personnes, il est marqué
     « permanente, signal faible » et classé après les autres.
5. **Analyse** des 15 premiers gagnants pas encore analysés (`donnees/historique.json`) ; le reste
   passe à l'exécution suivante.
   - Pour une vidéo, `video/analyser_video.py` produit, sans LLM :
     - les N premières secondes à 2 images/s en 1024 px ;
     - la vidéo entière par changement de plan, en 512 px ;
     - la durée, le nombre de plans et les coupes par seconde ;
     - la transcription Groq `whisper-large-v3` ;
     - la présence de musique : « inconnu » quand la voix est continue ;
     - l'empreinte de la première image.

     Les fichiers sont supprimés après l'analyse.
   - Sonnet remplit ensuite un schéma imposé : hook, angle (liste fermée), promesse, cible, CTA
     et, pour une vidéo, les hooks visuel, parlé et écrit, le format, la structure horodatée et
     l'apparition du produit.
6. **Rapport** `rapports/AAAA-MM-JJ.md` :
   - coûts de l'exécution et cumul du mois (`donnees/couts.json`), collecte et relances ;
   - gagnants, 3 lignes au plus par annonceur, avec leur statut (active / terminée), puis la
     légende des angles et le détail des vidéos ;
   - récapitulatif par angle, avec le nombre d'annonceurs distincts ; un angle repris par au
     moins 3 d'entre eux est « validé par plusieurs acteurs » et passe en tête ;
   - nouveautés depuis le rapport précédent ;
   - mes tests ;
   - exploration des mots-clés ;
   - annexes : autres gagnants, gagnants non analysés, créations regroupées, messages écartés.

   `rapports/AAAA-MM-JJ.csv` (séparateur `;`, UTF-8 avec BOM) donne tout en brut.

## Fréquence par source

`sources.<id>.frequenceJours` règle le rythme de chaque source : TikTok chaque semaine, Meta
toutes les deux semaines. La tâche planifiée passe chaque semaine. Une source dont la dernière
collecte est trop récente est sautée, avec un jour de tolérance, et le rapport reprend ses
derniers gagnants (`donnees/gagnants/<source>.json`).

`--sources meta_ads,tiktok_organique` force des sources précises ; `--forcer` les force toutes.

## Source TikTok organique

`lib/sources/tiktok.mjs`, pays et langue `tiktok.pays` (FR), sans compte ni cookie.

- **Découverte** avec `clockworks/tiktok-scraper`, à 0,0037 $ par vidéo et 0,001 $ par run.
  Chaque recherche est un run :
  - les **hashtags** d'abord (`tiktok.hashtags`, 20 vidéos chacun) ;
  - les **comptes** suivis (`tiktok.comptes`, 10 vidéos récentes chacun) ;
  - les **mots-clés**, toujours sondés à 10 résultats d'abord. La recherche par mot-clé de TikTok
    est mondiale et bruitée ; l'exploration (voir plus bas) décide s'ils méritent de rester.
    Un mot-clé actif est collecté à 20 résultats, ou au volume fixé dans
    `tiktok.videosParMotCleSpecifique`.

  Seules les vidéos et carrousels organiques publiés dans les `fenetreJours` derniers jours sont
  gardés, puis le tri commun ne garde que le français.
- **Gagnantes**, en trois temps (`tiktok.surperformance`) :
  1. sur toutes les vidéos utiles, les likes de la vidéo rapportés à la moyenne de likes du
     créateur (total de ses likes / nombre de vidéos, rendus gratuitement par clockworks). À ≥ 10
     fois, la vidéo est gagnante ; sous 3 fois, elle est écartée, sauf si elle a au moins autant
     de vues que le créateur a d'abonnés : elle est alors « repêchée » vers la médiane ;
  2. entre les deux seulement, un filtre grossier et gratuit : vues ≥ 1 fois les abonnés, ou
     ≥ 50 000 vues pour un compte sous 5 000 abonnés ;
  3. pour celles qui le passent et les repêchées, la médiane des vues des 10 dernières vidéos
     du créateur (mise en cache 30 jours, `donnees/medianes-tiktok.json`, 25 au plus par
     exécution) : la vidéo gagne à 5 fois cette médiane.

  Le filtre grossier ne passe pas en premier : les vues d'un compte moyen ou gros restent
  normalement sous ses abonnés, et il écartait leurs surperformances avant tout calcul. Le
  repêchage vient de la moyenne de likes, calculée sur toute la carrière du créateur : un
  ancien succès la gonfle et ferait écarter une vraie surperformance récente.

  Le rapport écrit toujours la base : « ×12 likes » ou « ×7 vues ». Les deux ne se comparent
  pas : les gagnantes sont classées, et les 8 analysées choisies, sur la marge au-dessus du seuil
  de leur base (×20 likes pour un seuil de 10 vaut ×10 vues pour un seuil de 5).
  Enregistrements / vues et partages / vues sont affichés, sans servir de critère.
- **Analyse** des 8 meilleures gagnantes par exécution (`gagnantesMax`) :
  - vidéo : le fichier vient de `apidojo/tiktok-scraper` (0,0003 $), avec le téléchargement de
    clockworks en secours. La mesure ajoute une passe à une image par seconde (au plus 60) ;
  - carrousel : toutes les images.

  Le schéma d'analyse ajoute le format, le texte de chaque image, le produit et l'appel à
  l'action, la chronologie avec le rôle de chaque moment, la mécanique de rétention et le
  gabarit (la structure sans le sujet).
- **Commentaires** : les 30 plus likés (`scrapeforge/tiktok-comments-extractor`, 0,0005 $ l'un,
  avec `clockworks/tiktok-comments-scraper` — 0,00125 $ — en secours automatique), passés à Haiku
  en un appel par vidéo. Il en sort des citations exactes de douleur, de solutions abandonnées et
  de questions ; toute citation introuvable mot pour mot est rejetée.
- **Archives et fiches** : les fichiers des gagnantes sont conservés dans
  `archives/tiktok/AAAA-MM-JJ/`, pour une référence personnelle uniquement ; rien d'autre n'est
  gardé. Chaque gagnante a sa fiche `fiches/tiktok/<id>.md`, avec :
  - la planche contact (`video/planche.py`) ;
  - la chronologie et la mécanique de rétention ;
  - le gabarit, les chiffres et les citations.

  Les deux dossiers sont exclus du dépôt.

La comparaison des actors du 24/09/2026 (3 hashtags, `apidojo/tiktok-scraper` contre
clockworks) n'a trouvé que 4 % de vidéos en commun, et apidojo ne rend aucune stat de créateur.
Il sert donc seulement à récupérer le fichier vidéo.

## Exploration des mots-clés

`motsCles.<PAYS>` (Meta) et `tiktok.motsCles` listent des candidats ; leur sort est tenu dans
`donnees/mots-cles.json`, séparément par source et par pays. Les sondes TikTok sont à
`tiktok.sondeVideos` résultats, dans le plafond `tiktok.budgetSondeUsd`.

1. Un candidat jamais essayé est sondé, avec `exploration.sondePubs` pubs au plus, par vagues de
   `vagueTaille`.
2. Après le tri, on calcule son taux de pubs utiles (pertinentes et dans la langue du pays), et
   combien de ces pubs utiles n'avaient jamais été vues.
3. Au-dessus de `seuilPromotion` (30 %), il passe en collecte normale. Sous `seuilRetrait`
   (10 %), il est retiré et n'est jamais retesté ; son taux reste noté. Entre les deux, il est
   resondé à l'exécution suivante.
4. Quand une vague rapporte moins de `seuilSaturation` (10 %) de pubs utiles jamais vues, le
   balayage du pays est saturé : plus aucune sonde.

La sonde a son propre plafond, commun à tous les pays (`budgetSondeUsd`). Les candidats qui ne
tiennent pas dedans sont reportés et signalés.

## Mes tests

`tests.csv` (séparateur `;`) se remplit à la main :

```
date;angle_teste;id_pub_source;lien_post;vues;enregistrements;visites_profil;commentaires
```

`angle_teste` accepte la clé (`preuve_chiffree`) ou le libellé (`Preuve chiffrée`). Le rapport
affiche les tests tels quels, puis les angles du rapport pas encore testés. Aucune analyse
automatique.

## Ajouter une source

Une source est un module au contrat de `lib/sources/meta-ads.mjs`, que `lib/sources/tiktok.mjs`
suit aussi :

| Élément | Rôle |
|---|---|
| `id`, `libelle`, `critere` | Identifiant stocké dans chaque contenu, nom lisible, règle « gagnant » |
| `planifier` | Recherches de l'exécution, par pays, sondes de mots-clés comprises |
| `cleRecherche`, `coutMax` | Clé de cache d'une recherche, coût maximal pour le dry-run |
| `chercher` | Lance des recherches et rend des contenus au format commun (`lib/pubs.mjs`) |
| `selectionner` | Gagnants parmi les messages utiles (pertinents, dans la bonne langue) |
| `completer` | Facultatif : récupère les médias des seuls gagnants à analyser |

Elle s'ajoute à `SOURCES` dans `veille.mjs` et à `sources` dans la config, avec sa fréquence. Le
tri, l'analyse et le récapitulatif des angles ne lisent que le format commun et son champ
`source`. Le rapport donne à chaque source une section avec ses colonnes propres.

## Prérequis

- Node.js 22 ou plus
- Python 3.10 ou plus (bibliothèque standard seulement)
- `ffmpeg` et `ffprobe` dans le `PATH`

## Installation

```bash
npm install
cp ../commun/.env.example ../commun/.env   # puis renseigner les clés
```

Les clés sont **partagées** dans `../commun/.env` (avec le studio). Un `.env` local à la veille
peut les surcharger, et une variable d'environnement déjà posée (tâche planifiée) prime sur les
deux ; ordre géré par `lib/config.mjs` (`chargerEnv`).

| Variable | Rôle | Obligatoire |
|---|---|---|
| `ANTHROPIC_API_KEY` | Tri (Haiku) et analyse (Sonnet) | oui, sauf `--dry-run` et `--sans-analyse` |
| `APIFY_TOKEN` | Collecte | oui |
| `GROQ_API_KEY` | Transcription Whisper | non : sans elle, pas de hook parlé |
| `META_ACCESS_TOKEN` | Collecte UE gratuite via l'API officielle | non (pas branchée) |

## Utilisation

```bash
node veille.mjs --dry-run         # aucun appel payant : volumes et coûts estimés
node veille.mjs --collecte-seule  # collecte (payante), sélection, estimation, arrêt
node veille.mjs                   # collecte, tri, analyse, rapport
node veille.mjs --sans-analyse    # rapport sur la collecte, sans appel à Claude
```

Options :
- `--pays FR,US` remplace `pays` de la config ;
- `--recollecter` ignore le cache ;
- `--sans-video` analyse les vidéos sur leur seule image d'aperçu.

### Exécution planifiée (Windows)

`scripts/installer-tache.ps1`, lancé dans un PowerShell administrateur, crée la tâche
planifiée `kairn-veille` :
- elle tourne tous les `-Jours` jours (7 par défaut) à 9 h, à partir du `-Premiere` donné ; chaque
  source garde sa propre fréquence ;
- elle tourne sans session ouverte (connexion S4U, aucun mot de passe stocké) ;
- une exécution manquée parce que la machine était éteinte est rattrapée au démarrage suivant.

Le script vérifie ensuite la chaîne dans les mêmes conditions, par un `--dry-run`.
`scripts/planifie.cmd` fixe le `PATH` et écrit le journal de chaque exécution dans
`donnees/journaux/`.

Le plafond `couts.plafondUsdParExecution` couvre Apify, Claude et Groq. Avant chaque analyse, le
coût estimé (`couts.estimationsUsd`, moyennes mesurées) est comparé à ce qui reste. Une fois le
plafond atteint, l'exécution s'arrête proprement : le rapport est écrit et les gagnants restants
passeront à la prochaine exécution.

## Moteur de hooks (multi-projets)

`moteur/banc.mjs` (collecte, niveaux d'analyse, grille, classement, synthèse) travaille sur un
**projet** : un dossier `projets/<nom>/` qui porte tout ce qui est propre à une niche.

```
projets/<nom>/config.json   niche (nom, langue, pays, catégories), comptes suivis, pilote, plafonds
projets/<nom>/donnees/      grille validée, roster, cache, collecte, analyses, bibliothèque, couts.json
projets/<nom>/rapports/     rapports écrits par le code (grille-vN.md, arret-a-pilote.md, …)
```

```bash
node moteur/banc.mjs etat                       # projet « kairn » par défaut
node moteur/banc.mjs grille --projet <nom>      # dry-run ; --emettre pour dépenser
node veille.mjs scripts --dry-run               # générateur de scripts (projet kairn uniquement)
node moteur/banc.mjs format --projet <nom>      # projet de type « format » : dry-run, estimation par poste
node moteur/banc.mjs format --projet <nom> --emettre [--jusqua <étape>]
```

Un projet de type « format » (`"type": "format"` dans sa config, ex. `projets/lapiedetective/`) étudie un
format plutôt qu'une niche : pipeline `moteur/lib/format.mjs` (sonde, collecte, premières vidéos, niveau 1
de conformité, règles par compte, grille), règles pures `moteur/lib/format-regles.mjs`, plafonds par
famille (Apify / OpenRouter) dans `moteur/lib/budget-postes.mjs`, et ses propres clés Apify (sans repli
sur `APIFY_TOKEN`). Une fois la grille validée (`donnees/grille-validee.json`), la même commande va
jusqu'au rapport final : `moteur/lib/format-suite.mjs` (niveau 2 sous-titres/logos, passe 2, niveau 3
des contrastés, commentaires et sujets demandés, fiches d'identité, monétisation, sujets communs,
rythme), `moteur/lib/rythme.mjs` (changements d'image : hash perceptuel, ou planches numérotées jugées
par un modèle vision) et `moteur/lib/format-rapport.mjs` (rapport `rapports/rapport.md`, sans appel
payant). Étapes de `--jusqua` : `niveau2`, `passe2`, `niveau3`, `commentaires`, `fiches`,
`monetisation`, `communs`, `decollage`, `rythme`, `rapport`.

Les clés API restent partagées (`../commun/.env`). Le générateur de scripts
(`moteur/lib/generateur.mjs`, voix dans `projets/kairn/kairn.json`) est propre au projet kairn.
La veille concurrentielle (`node veille.mjs`, `config.json` et `donnees/` à la racine) n'existe
que pour kairn : `--projet` y est accepté mais seul `kairn` est valide.

## Structure

```
veille.mjs                   point d'entrée CLI
lib/sources/meta-ads.mjs     source « meta_ads » (seul module qui connaît Meta), contrat des sources
lib/sources/tiktok.mjs       source « tiktok_organique » : découverte, surperformance, médias, commentaires
lib/paroles.mjs              citations des commentaires, vérifiées mot pour mot
lib/fiche.mjs                fiches de décomposition et planches contact
lib/apify.mjs                deux actors Apify, secours de l'économique vers l'officiel
lib/meta.mjs                 API ads_archive (pagination, limites de débit, reprise)
lib/collecte.mjs             cache par recherche, journal des recherches fructueuses
lib/pubs.mjs                 format commun, regroupements, sélection, classement
lib/pertinence.mjs           tri pertinence et langue
lib/analyse.mjs              analyse d'un gagnant, schéma imposé, angles
lib/motscles.mjs             exploration des mots-clés
lib/mestests.mjs             lecture de tests.csv
lib/budget.mjs               plafond, estimation, journal des coûts
lib/historique.mjs           mémoire entre exécutions
lib/rapport.mjs              Markdown et CSV
lib/config.mjs               validation (Zod) de config.json, lecture du .env
moteur/banc.mjs              moteur de hooks, par projet (projets/<nom>/)
moteur/lib/projet.mjs        résolution de --projet (config, données, rapports)
video/analyser_video.py      mesures vidéo sans LLM
video/planche.py             planche contact d'une vidéo ou d'un carrousel
video/vendor/claude-video/   frames.py, whisper.py, transcribe.py
scripts/comparer-actors.mjs  recouvrement des deux actors Apify
```

`npm test` lance les tests unitaires.

### Code tiers

`video/vendor/claude-video/` reprend sans modification `frames.py`, `whisper.py` et
`transcribe.py` de [bradautomates/claude-video](https://github.com/bradautomates/claude-video)
(commit `83da59f`), sous licence MIT. Le fichier `LICENSE` d'origine est conservé à côté.

## Licence

Code propriétaire. Toute réutilisation est soumise à autorisation préalable de l'auteur. Le code
tiers ci-dessus garde sa propre licence.
