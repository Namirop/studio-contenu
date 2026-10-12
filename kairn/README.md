# studio — générateur de carrousels

Outil local qui produit des carrousels TikTok et Instagram (texte + photo) à partir d'un sujet ou
d'un texte fourni : rédaction par Claude Sonnet, recherche et classement d'images (Unsplash /
Pexels / Wikimedia Commons + Claude Haiku vision), rendu HTML/CSS → PNG avec Playwright. Polices
chargées en local.

Deux paramètres indépendants :

- **la langue**, `--lang fr | en` (défaut `fr`) : règles de voix, lien, hashtags, historique et
  dossier de sortie propres à chaque langue. Le texte s'écrit directement dans la langue, jamais
  traduit ;
- **le type**, `--type memo | science` (défaut `memo`) : `memo` = le gabarit d'origine (photo plein
  cadre, techniques) ; `science` = page claire éditoriale, un mécanisme de la mémoire par slide,
  chaque affirmation adossée à une bibliographie fermée, `sources.md` à relire avant publication.

> Emplacement : `studio-contenu/kairn` (ex `studio/`). Dépôt git unique à la racine `studio-contenu`
> (avec `moteur/`, `lapiedetective/` et `commun/`). Les clés sont lues dans `../commun/.env`.

## Prérequis

- Node ≥ 22.
- Clés dans `commun/.env` (voir `commun/.env.example`) :
  - `ANTHROPIC_API_KEY` — rédaction (Sonnet) et classement des images (Haiku). Obligatoire hors `--dry-run`.
  - `UNSPLASH_ACCESS_KEY` et/ou `PEXELS_API_KEY` — recherche de photos. Au moins une des deux.
  - Wikimedia Commons (type science) ne demande pas de clé.

## Installation

```bash
cd kairn
npm install
npx playwright install chromium        # navigateur pour le rendu PNG
node scripts/telecharger-polices.mjs   # télécharge les polices dans polices/ (une fois)
npm test                               # tests (langue, gabarits, rigueur, licences)
```

## Utilisation

Deux modes de rédaction :

**1. Un sujet → Claude rédige, puis s'arrête pour validation.**

```bash
node carrousel.mjs rediger --sujet "réviser sans relire ses cours en boucle" --cible "étudiants"
node carrousel.mjs rediger --lang en --type science --nb 4 --sujet "why you forget what you studied"
```

Écrit le texte dans `sorties/<langue>/AAAA-MM-JJ-<sujet>/slides.json` et l'affiche. **Valide ou
édite ce fichier** (type science : relis aussi `sources.md`), puis lance la suite (images + rendu) :

```bash
node carrousel.mjs images "sorties/fr/2026-09-27-reviser-sans-relire-ses-cours-en-boucle"
```

Pour enchaîner sans t'arrêter : `rediger ... --continuer`. La langue et le type sont enregistrés
dans `slides.json` : `images` et `remplacer` les relisent.

**2. Texte fourni → rendu direct.**

Prépare un JSON de carrousel (même forme que `exemples/séries.json` ; `"gabarit"` et `"langue"`
facultatifs, `memo` / `fr` par défaut) et lance :

```bash
node carrousel.mjs generer mon-texte.json
```

Si chaque slide a déjà une photo (`image.chemin` vers un fichier local), le rendu est immédiat,
sans appel payant. Sinon, la recherche + le classement d'images tournent.

### Remplacer une image sans tout refaire

La planche de revue (`planche.html`) montre, sous chaque slide, ses autres candidates avec la
commande à copier :

```bash
node carrousel.mjs remplacer "sorties/<langue>/<dossier>" --slide 3 --candidate 2
node carrousel.mjs remplacer "sorties/<langue>/<dossier>" --slide 3 --requete "warm evening desk lamp"
node carrousel.mjs remplacer "sorties/<langue>/<dossier>" --slide 1 --commons "brain engraving 18th century"
```

### Couverture animée (TikTok)

```bash
node scripts/couvertures-irm.mjs                       # une fois : banque des 10 réseaux IRM (donnees/couvertures/irm)
node carrousel.mjs animer "sorties/<langue>/<dossier>" --irm
```

Écrit `tiktok/01-anime.mp4` (~4 s) : la couverture reste identique, seule l'image enchaîne
d'autres réseaux en fondus puis revient au départ. Sur l'iPhone, convertir le MP4 en Live Photo
(app du type intoLive) et la poser en première image du carrousel : TikTok l'anime à l'affichage
de la couverture et à chaque retour dessus. `--images a.png,b.png` pour d'autres images.
Instagram ne joue pas les Live Photos : y garder `instagram/01.png`.

### Options

- `--lang fr|en`, `--type memo|science` — voir plus haut (`rediger`, `generer`).
- `--nb N` — nombre de techniques / mécanismes (science : 3 à 5, soit 5 à 7 slides).
- `--formats tiktok,instagram` — formats à produire (défaut : les deux).
- `--dry-run` — estime le coût, n'appelle rien.
- `--forcer` — passe outre le contrôle de rigueur du type science (à éviter).

## Type science : rigueur

- `science/references.json` est une **bibliographie fermée** : le modèle ne peut citer que ces
  identifiants. Pour chacun : ce que la référence établit, ses limites, les seuls chiffres
  citables. `node scripts/verifier-references.mjs` vérifie les DOI auprès de Crossref.
- `lib/references.mjs` contrôle chaque carrousel : référence inconnue, pourcentage, nombre absent
  de la bibliographie, neuromythe (10 % du cerveau, cerveau gauche/droit, styles
  d'apprentissage…), point d'exclamation, emoji, Kairn hors dernière slide, slide tenue
  seulement par une enquête ou une synthèse (`appui: true`). Une erreur déclenche une relance
  corrective à la rédaction et bloque `images`.
- Ce contrôle est mécanique : il ne juge pas une causalité excessive ou une généralisation (il les
  signale au mieux en alerte). La relecture de `sources.md` (l'affirmation de chaque slide face à
  ce que la source établit) reste obligatoire avant publication.
- Images : couverture = illustration anatomique Wikimedia Commons (domaine public, CC0, CC BY ;
  CC BY-SA exclu), photos réelles Unsplash/Pexels ailleurs, images générées par IA écartées. Les
  crédits CC BY sont ajoutés à la légende.

## Sortie

`sorties/<langue>/AAAA-MM-JJ-<sujet>/` :

- `tiktok/01.png …`, `instagram/01.png …` — les slides ;
- `slides.json` — état complet (texte + images + candidates classées, langue, gabarit) ;
- `description.txt` — la légende du post (science : + études citées et crédits CC BY) ;
- `sources.md` — type science : affirmation de chaque slide et référence qui la soutient ;
- `credits.txt` — auteur, licence (Commons) et lien de chaque image ;
- `planche.html` — les slides côte à côte, et sous chacune ses autres candidates ;
- `fonds/` — les images retenues.

L'historique est séparé par langue (`donnees/<langue>/images-utilisees.json`, `sujets.json`) : une
image n'est jamais réutilisée sur un même compte, et la rédaction reçoit les sujets déjà traités
dans la langue.

## Coûts et garde-fous

- Deux modèles Claude : rédaction (Sonnet) et classement des images (Haiku, vision). Ids et prix
  dans `config.json` (`modeles`, `couts.claude`).
- **Plafond de coût par exécution** : `couts.plafondUsdParCarrousel` (défaut 0,75 $). Un appel qui
  le dépasserait lève une erreur avant de partir.
- `--dry-run` estime sans rien dépenser.
- Ordre de grandeur mesuré : rédaction ≈ 0,02 – 0,06 $ (relance comprise) ; carrousel complet
  (consignes + classement de 6 slides) ≈ 0,10 – 0,20 $.

## Direction artistique et rédaction

- `exemples/DA.md` — la DA mesurée du memo (formats, couleurs, polices, tailles, traitement) et
  celle du type science. Le code (`lib/da.mjs`, `lib/da-science.mjs`) fait foi.
- `regles-redaction.fr.md`, `regles-redaction.en.md` — la voix Kairn par langue ;
  `regles-science.md` — structure et rigueur du type science (s'ajoute à la voix).
- `langues/<langue>.json` — lien, étiquettes fixes du gabarit, hashtags, libellés de la légende.
- `exemples/*.json` — les trois carrousels memo de référence (texte extrait des PNG d'origine).
- `inspirations/carrousels/` — captures d'inspiration (images hors dépôt) et leur README.
- `scripts/calibrer-series.mjs` — refait « séries » depuis son JSON et fabrique les planches de
  comparaison côte à côte avec les originaux (calage de la typographie).

## Photos perso

`photos-perso/` — tes propres photos, prioritaires quand une photo taguée colle au texte d'une
slide. Voir `photos-perso/README.md`.

## Structure

```
carrousel.mjs            CLI (rediger / images / generer / remplacer), --lang, --type
config.json              formats, modèles, plafond de coût, prix
langues/                 fr.json, en.json : lien, étiquettes, hashtags par langue
regles-redaction.*.md    voix par langue ; regles-science.md : type science
science/references.json  bibliographie fermée du type science
lib/
  da.mjs                 direction artistique memo — source de vérité
  da-science.mjs         direction artistique du type science
  gabarit.mjs            schéma d'un carrousel (Zod), gabarits memo et science
  langue.mjs             chargement de langues/<langue>.json et des règles de voix
  references.mjs         bibliographie + contrôles de rigueur (type science)
  rendu.mjs              HTML/CSS + capture Playwright → PNG (memo ; délègue le science)
  rendu-science.mjs      HTML des slides science
  redaction.mjs          rédaction du texte + consignes visuelles (Sonnet)
  images.mjs             recherche Unsplash / Pexels
  commons.mjs            recherche Wikimedia Commons (licences filtrées)
  classement.mjs         classement des candidates (Haiku vision)
  historique.mjs         par langue : images déjà utilisées, sujets traités ; photos perso
  planche.mjs            génération de planche.html
  sortie.mjs             écriture slides.json / description.txt / credits.txt / sources.md
  config.mjs, budget.mjs, util.mjs
  *.test.mjs             tests (npm test)
scripts/                 polices, calage, mesures, vérification des DOI
exemples/                carrousels memo de référence, DA.md
polices/                 polices locales (téléchargées, hors dépôt)
sorties/<langue>/        carrousels générés (hors dépôt)
donnees/<langue>/        historique par langue (hors dépôt)
```

## Licence

Code client exposé en portfolio. Réutilisation soumise à autorisation préalable. `UNLICENSED`
(voir `package.json`), pas de licence permissive.
