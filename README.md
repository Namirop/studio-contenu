---
role: Démarrage, disposition du dépôt, commandes du moteur et des carrousels, index des docs.
---

# studio-contenu

Outils locaux de production de contenu : veille sur les contenus qui marchent, analyse par projet,
générateur de scripts, générateur de carrousels TikTok et Instagram, montage. Le système est pensé
multi-comptes ; le seul compte en production aujourd'hui est Kairn.

## Démarrage

Prérequis : Node 22 ou plus, Python 3.10 ou plus (bibliothèque standard), `ffmpeg` et `ffprobe`
dans le `PATH`.

```bash
cp .env.example .env                     # puis renseigner les clés (noms et rôles dans le fichier)
npm install --prefix moteur
(cd moteur && npx playwright install chromium)
node moteur/carrousels/scripts/telecharger-polices.mjs   # polices locales du rendu, une fois
npm test                                                 # tests du moteur et des carrousels
```

## Disposition

| Dossier | Contenu | Git |
|---|---|---|
| `moteur/` | veille, analyse par projet, générateur de scripts, carrousels, outils | suivi |
| `kairn/` | montage, inspirations de carrousels, polices | suivi, polices et médias hors git |
| `comptes/` | données de compte : langues, voix, règles, DA, plans, historique, banc | suivi, photos perso hors git |
| `savoir/` | base de savoir partagée, écrite par script (lot 2) | suivi |
| `donnees/` | données lourdes classées : sorties, médias, banque d'assets, banc, collectes | hors git |
| `docs/` | règles, journal des décisions, reste à faire | suivi |
| `archive/` | docs de chantier clos et code retiré, par mois | suivi |

Les scripts résolvent leurs chemins depuis leur propre emplacement. Un chemin qui traverse les
dossiers de premier niveau passe par `moteur/lib/chemins.mjs`, seul module qui connaît cette
disposition.

## Clés

Toutes dans le `.env` de la racine (hors git), documentées par nom, rôle et caractère obligatoire
dans `.env.example`. Ordre de chargement : variable d'environnement déjà posée, puis `.env` local du
dossier lancé, puis le `.env` de la racine. L'app Kairn garde son propre `.env`.

## Moteur

Toutes les commandes se lancent depuis `moteur/`.

### Veille

Collecte les contenus d'acteurs proches et garde ceux qui réussissent ; n'écrit aucun contenu.

- **Publicités Meta** (`lib/sources/meta-ads.mjs`) : gagnante si diffusée 60 jours ou plus, ou 30 jours
  avec 3 variantes ou plus. Deux actors Apify, l'économique en principal, l'officiel en secours.
- **TikTok organique** (`lib/sources/tiktok.mjs`) : gagnante si ses likes font 10 fois la moyenne du
  créateur, ou ses vues 5 fois la médiane de ses 10 dernières vidéos.

Chaîne : collecte (cache 3 jours) → tri pertinence et langue (Haiku) → regroupement par création →
sélection → analyse des gagnants (Sonnet, vidéo mesurée par `video/analyser_video.py`) → pour les pubs, langue parlée
au spectateur (`lib/langue-adressee.mjs`), second tri sur le contenu, marques réunies (`lib/marques.mjs`) → `rapports/`.
Niche, pertinence, angles, mots-clés et comptes suivis : `comptes/<compte>/veille.yaml` ; volumes, prix et
fenêtres : `config.json`. `--compte <nom>` lance la veille d'un autre compte, sous `donnees/veille/<compte>/`.

```bash
node veille.mjs --dry-run          # aucun appel payant : volumes et coûts estimés
node veille.mjs --collecte-seule   # collecte (payante), sélection, estimation, arrêt
node veille.mjs                    # collecte, tri, analyse, rapport
node veille.mjs --sans-analyse     # rapport sur la collecte, sans appel à Claude
```

Chaque collecte TikTok ajoute un relevé par contenu (`releves.jsonl`, `lib/releves-contenus.mjs`) et tient le registre
des vus (`vus.json`, `lib/vus.mjs`) sous `donnees/brut/tiktok/`.

Options : `--pays FR,US`, `--sources meta_ads,tiktok_organique`, `--forcer`, `--recollecter`, `--sans-video`,
`--plafond <usd>` (abaisse le plafond). Une source s'ajoute par un module au contrat de `lib/sources/meta-ads.mjs`,
déclaré dans `SOURCES` de `veille.mjs`.

### Commande quotidienne

`node veille.mjs quotidien [--dry-run]` lance ce qui est dû, sous un plafond par poste (`veille.yaml`, `quotidien`) :

- découverte (`sources/decouverte.mjs`) : sondes de mots-clés et de posts photo, tri par cible relu sur « aucune »
  (`lib/tri-cibles.mjs`), base des créateurs (cibles à tour de rôle), re-relevés ; budget `docs/regles/couts.md` ;
- comptes suivis à leurs jours, puis promotion (`sources/comptes-suivis.mjs`) : proposés dans
  `banc/rapports/comptes-proposes.md` du compte, réponse dans `veille.yaml` (`comptes` ou `comptes_refuses`) ;
- fiches (`moteur/savoir/depuis-veille.mjs`), commitées, poussées, relues si activé (`docs/regles/relecture.md`) ;
- pubs Meta un lundi sur deux, nos posts chaque jour, bilan et mots-clés candidats chaque semaine (`hebdo.mjs`).

`--dry-run` chiffre le plan (`--date` pour un autre jour), `--reduit` fait un passage surveillé. Journaux dans
`donnees/journaux/` ; en cas de problème, `ALERTE studio-quotidien.txt` est posé sur le Bureau.

### Modèles

`moteur/modeles.json` donne le canal (`claude-cli`, `api-anthropic`, `openrouter`) et le modèle de chaque tâche. Tout
appel passe par `appelerTache` (`lib/modeles.mjs`) ; un canal en échec n'est jamais remplacé par un autre.

### Banc d'essai des mots-clés

`outils/banc-motscles.mjs` met à l'épreuve les mots-clés de `comptes/<compte>/mots-cles.yaml` : `extraire`, `liste`,
`sonder` (dry-run ; `--lancer` dépense), `trier` (`lib/tri-cibles.mjs`), `echantillon` et `outils/tableur-banc.py`
(tableau à remplir), `comparer`, puis `rapport`, qui écrit le statut de chaque mot-clé dans
`banc/mots-cles-valides.yaml`, point de départ de la découverte. Seuils : `veille.yaml`, `decouverte` ; consignes :
`consignes-tri.yaml`.

### Source « carrousels »

`sources/carrousels.mjs` suit les comptes de carrousels de `veille.yaml` : collecte, lecture des slides, commentaires.

```bash
node sources/carrousels.mjs rejeu --dry-run   # coût par poste et crédit des clés, aucun appel payant
```

### Analyse par projet

`banc.mjs` travaille sur le banc d'un compte : `comptes/<nom>/banc/` porte `config.json` (niche,
comptes suivis, plafonds), `rapports/` et `livrables/` (jeu figé, grille or, commentaires du jeu) ;
le reste (collecte, analyses, cache, coûts) vit hors git dans `donnees/banc/<nom>/`. Le projet par
défaut est `kairn`.

```bash
node banc.mjs etat                      # état et budget du projet, sans appel
node banc.mjs grille --projet <nom>     # dry-run ; --emettre pour dépenser
```

Un projet de type « format » (`"type": "format"`) passe par `node banc.mjs format --projet <nom>`
(`lib/format.mjs`, `lib/format-suite.mjs`, `lib/format-rapport.mjs`).

### Scripts face caméra

```bash
node veille.mjs scripts --lot scripts-2026-12-21.yaml --dry-run   # fiches à regarder, aucun appel
node veille.mjs scripts --lot scripts-2026-12-21.yaml             # écrit le lot et le document à lire
```

Écrit depuis la base de savoir par `claude -p`, 0 $. Étapes, garde-fous, autres commandes : `docs/regles/scripts.md`.

### Tâche planifiée

`scripts/installer-tache.ps1`, lancé du dossier principal en PowerShell administrateur, installe `studio-quotidien`
(8 h, sans session ouverte) après un essai. `scripts/planifie.cmd` journalise et rend le code de retour.

## Carrousels

Toutes les commandes se lancent depuis `moteur/` ; le code est dans `moteur/carrousels/`, sa config (modèles, images,
coûts) dans `moteur/carrousels/config.json`. Rédaction par Claude Sonnet ; images Unsplash, Pexels, Pixabay, Flickr
(sans ND ni SA), Openverse (CC0) ou Commons, sans IA, triées par Haiku puis choisies par Opus pour les slides 1 et 2,
avec note minimale et « à revoir » refusé par `livrer` (`carrousels/selection.mjs`) ; rendu PNG par Playwright.

- `--lang fr|en` (défaut `fr`) : voix commune, lien, historique et dossier de sortie par langue ; le texte s'écrit dans
  la langue, jamais traduit ;
- `--type memo|science` (défaut `memo`) : `memo` = photo plein cadre ; `science` = page claire, un mécanisme de la
  mémoire par slide, chaque affirmation adossée à une bibliographie fermée.

```bash
node carrousel.mjs rediger --sujet "..." --cible langues [--nb 4] [--lang en] [--type science] [--produit 3]
node carrousel.mjs rediger --plan L1 [--lang en] [--date 2026-12-14 --canal tiktok-fr]   # sujet validé du plan
node carrousel.mjs images <dossier de sortie>                   # images + rendu du texte validé
node carrousel.mjs generer mon-texte.json                       # texte fourni → images si besoin + rendu
node carrousel.mjs remplacer <dossier de sortie> --slide 3 --candidate 2
node carrousel.mjs animer <dossier de sortie> --irm             # couverture animée TikTok
```

Rédaction et classement passent par `claude -p` sur l'abonnement (0 $), sans secours par l'API : canal et modèle de
chaque tâche sont dans `moteur/modeles.json`. `rediger` s'arrête après le
texte pour validation ; `--continuer` enchaîne. `--plan <id>` part d'un sujet validé : le calendrier
`comptes/kairn/plans/cycle-01.yaml` (`--cycle`, 1 par défaut) cite le fichier de sujets, d'où viennent la couverture,
recopiée mot pour mot, et les 4 points avec leurs références, dans l'ordre (type science imposé). Le modèle développe
chaque point et écrit la slide produit et la légende. Après la rédaction, un contrôle en code compare la couverture au
plan (seuls les retours à la ligne sont libres) et les références de chaque mécanisme à celles de son point : un écart
qui reste après la relance fait échouer `rediger`, sans rien écrire. Avec `--date` et `--canal`, langue, cible, type de
couverture et position produit viennent du calendrier ; sinon `--lang`, `--produit` et la cible du sujet. Une option
qui les contredit est refusée. Si chaque slide a déjà une image locale, `generer` rend sans appel payant. Une slide
dont `image.choisie` désigne déjà une de ses `candidates` garde ce choix : `images` la télécharge sans rien chercher.
`image.cadrage` (« 50% 10% ») choisit la partie gardée d'une photo en encart. Unsplash (démo, 50 requêtes par heure) :
les téléchargements à déclarer passent par une file, vidée par `node carrousel.mjs declarer`. Options communes :
`--formats tiktok,instagram`, `--dry-run`, `--forcer` (passe outre le contrôle de rigueur, à éviter).

### Sortie

`donnees/sorties/kairn/<langue>/AAAA-MM-JJ-<sujet>/` (hors git) : `tiktok/` et `instagram/` (les PNG), `slides.json`
(état complet, chemins absolus des fonds), `description.txt` (légende), `sources.md` (type science), `credits.txt`,
`planche.html` (slides et candidates), `fonds/`. L'historique par langue (`comptes/kairn/historique/<langue>/`, suivi)
empêche de réutiliser une image et donne à la rédaction les sujets déjà traités.

`npm run livrer -- --bloc 1 [--cycle 1] [--reserve T4] [--a-blanc]` (racine) contrôle les carrousels contre le
calendrier, copie images et `legende.txt` dans `donnees/a-publier/cycle-01/<date>/<canal>-<heure>/`, inscrit les posts
au registre en « prévu » et écrit la planche du bloc. Rien n'est publié.

### Rigueur du type science

- `comptes/kairn/regles/references.json` est une bibliographie fermée : ce que chaque référence établit, ses limites,
  ses seuls chiffres citables. `node carrousels/scripts/verifier-references.mjs` vérifie les DOI auprès de Crossref.
- `carrousels/references.mjs` refuse une référence inconnue, un chiffre hors bibliographie, un neuromythe, et signale
  une slide produit mal placée. Une erreur relance la rédaction et bloque `images`. La relecture de `sources.md` reste
  obligatoire avant publication.
- Planches (couverture sans objet nommé) : Wellcome (licence relue), Commons (pas de CC BY-SA), rien de généré.

### Direction artistique et rédaction

- `carrousels/da.mjs`, `carrousels/da-science.mjs` et, pour la DA b (`da: "b"` dans `slides.json`),
  `carrousels/rendu-science-b.mjs` font foi pour les couleurs, polices et tailles ; `comptes/kairn/da/DA.md` les décrit.
- `comptes/kairn/voix/` : `regles-redaction.fr.md`, `regles-redaction.en.md` (la voix par langue), `regles-science.md`
  (structure et rigueur du type science), `exemples/memo/` et `exemples/science/` (exemples validés ; pour le type
  science, `index.json` dit lesquels, deux par langue, vont au modèle).
- `comptes/kairn/langues/<langue>.json` : lien, étiquettes.
- `--cible <id>` (obligatoire, une cible de `comptes/kairn/compte.yaml`) donne au modèle le public, la voix de la cible
  (lecteur, scènes, mots à employer et à éviter, question de la légende) et ses hashtags. Le nombre de hashtags vient
  des canaux de la langue ; les hashtags `reserves` d'une cible (ceux du témoin `etudiants`, dont `#studytok`) ne
  peuvent pas apparaître chez une autre.
- `images_a_eviter` (par cible, dans `compte.yaml`) : photos que le classement écarte (note 0, fin de classement) et
  que les consignes visuelles et requêtes d'images ne demandent pas, pour la cible lue dans `slides.json`. Liste vide
  ou cible absente : consigne inchangée. Le schéma de la cible refuse une clé inconnue.
- Slide produit (type `produit`, `kairn` accepté en alias) : position, titre, suite du corps, étiquette (ce que la
  cible colle) et « lien en bio » dans `comptes/kairn/regles/produit.yaml`, `slide_produit`, par langue et
  remplaçables par cible. En DA b, deux captures (`depot`, `concepts`) lues dans `donnees/assets/kairn/`. La règle
  est la 4e position ; `--produit 3` reste accepté hors plan. Les références sont dans `slides.json` et la légende.
- Banque de captures et de vidéos : générée depuis le dépôt de l'app (`assets:captures`, `assets:videos`, voir son
  `scripts/assets/README.md`), à plat en `<cible>-<langue>-<ecran>-<appareil>.png`, décrite par
  `donnees/assets/kairn/manifest.json` ; un dépôt par cible et par langue.
- Couleurs et polices de la DA : `node moteur/carrousels/scripts/aligner-jetons.mjs [--ecrire]` les relit dans le code
  de l'app, d'après la table `source` de `comptes/kairn/da/jetons.json` (rôle du studio → jeton de l'app).

## Base de savoir

`savoir/` : fiches de contenus gagnants (`savoir/domaines/<domaine>/<cible>/<plateforme>-<id>.md`) et leurs index,
écrites par `moteur/savoir/` seulement (`ecrire.mjs` valide, fusionne et écrit de façon atomique). La grille du
domaine (`grille.yaml`) porte les familles et les cibles. Séries, réécriture d'une fiche : `savoir/README.md`.

```bash
node moteur/savoir/importer.mjs --echantillon 10   # amorçage gratuit depuis la grosse passe (sans --echantillon : tout)
npm run savoir:index                               # régénère les index
npm run savoir:check                               # schéma, familles, cibles, sections, liens, index, empreintes
```

## Registre des posts

`comptes/<compte>/posts/` (suivi) : `registre.jsonl` (un post, ses étiquettes), `releves.jsonl` (un relevé de
compteurs, jamais réécrit), `entonnoir.jsonl` (visites, essais, inscriptions par jour et par source),
`apparitions.jsonl` (nos posts vus en recherche). Seul `moteur/stats/registre.mjs` les écrit : schéma Zod, listes
fermées de `compte.yaml` (canal, cible, cadre, famille de hook, variantes), écriture atomique, option `--a-blanc`.

```bash
npm run posts -- prevoir --canal tiktok-fr --cible langues --cadre 4-erreurs --hook-famille contradiction \
  --hook "…" --sujet "…" [--le 2026-12-14T18:30] [--sortie fr/<dossier>] [--slides 7] [--position-produit 4]
npm run posts -- publier "<url>" ["<url>" …]      # « publie », post TikTok retrouvé seul (Instagram : <id> "<url>")
npm run posts -- relever <id> --vues N [--likes N …] # relevé manuel
npm run posts -- relever --dry-run                # posts dus (J+1, J+2, J+7, J+30) et coût du relevé
npm run posts -- etat
```

Avec `--sortie`, le nombre de slides et la position du produit sont lus dans le `slides.json` du carrousel
rendu ; `--slides` et `--position-produit` les remplacent.

Les captures de TikTok Studio se déposent dans `donnees/captures/kairn/a-lire/` (un post par dossier ; les
fichiers posés à la racine forment un post) ; `node stats/lire-captures.mjs [--a-blanc] [--creer]` les lit par
`claude -p` (abonnement), rapproche le post (date de publication, puis titre de couverture), contrôle les
valeurs et écrit un relevé « capture » avec son audience ; une capture douteuse part dans `a-verifier/`.

Les compteurs publics viennent de `moteur/sources/nos-posts.mjs` (actor Apify clockworks) : une requête
par URL due, jamais une collecte de profil ; `relever --essai <urls>` vérifie ce que l'actor rend sans rien
écrire. Un historique s'importe par `node stats/importer.mjs collecter --dry-run`, puis `ecrire <table>`
une fois la table d'étiquettes validée (`comptes/kairn/posts/import-2026-10.json`).

## Montage

`kairn/montage/` : dérush et transcription d'une vidéo face caméra (`transcrire.mjs`, Groq),
composition Remotion (`montage/remotion/`). Le code de montage images + voix repris de projets
archivés attend son intégration dans `moteur/montage/a-integrer/`.

## Tests et contrôles

```bash
npm test                                         # tests du moteur puis des carrousels
npm run docs:check                               # docs : role:, chemins et scripts cités, budgets
npm run donnees:check                            # chaque sous-dossier de donnees/ a sa CLASSE
npm run sauvegarde -- --vers <dossier> --a-blanc # ce que la sauvegarde copierait ; sans --a-blanc, copie
```

## Docs

| Doc | Rôle |
|---|---|
| `CLAUDE.md` | aiguillage des sessions Claude |
| `docs/regles/README.md` | comment tenir les règles, et leur index |
| `docs/regles/couts.md` | plafonds de coût et dry-run |
| `docs/regles/donnees.md` | classes de données, ce qui est suivi ou non |
| `docs/decisions.md` | une ligne datée par décision |
| `docs/a-faire.md` | une ligne par reste à faire |
| `PLAN-2026-12.md` | plan d'exécution en cours, validé |
| `CADRAGE-2026-12.md`, `DIAGNOSTIC-2026-12.md` | décisions et état des lieux de décembre |

### Code tiers

`moteur/video/vendor/claude-video/` reprend sans modification trois fichiers de
[bradautomates/claude-video](https://github.com/bradautomates/claude-video) sous licence MIT, dont le
fichier `LICENSE` est conservé à côté.

## Licence

Code propriétaire, `UNLICENSED`. Toute réutilisation est soumise à autorisation préalable de
l'auteur. Le code tiers ci-dessus garde sa propre licence.
