# studio — générateur de carrousels

Outil local qui produit des carrousels TikTok et Instagram (texte + photo) à partir d'un sujet ou
d'un texte fourni : rédaction par Claude Sonnet, recherche et classement de photos (Unsplash /
Pexels + Claude Haiku vision), rendu HTML/CSS → PNG avec Playwright. Polices chargées en local.

> Emplacement : `studio-contenu/kairn` (ex `studio/`). Dépôt git unique à la racine `studio-contenu`
> (avec `moteur/`, `lapiedetective/` et `commun/`). Les clés sont lues dans `../commun/.env`.

## Prérequis

- Node ≥ 22.
- Clés dans `commun/.env` (voir `commun/.env.example`) :
  - `ANTHROPIC_API_KEY` — rédaction (Sonnet) et classement des images (Haiku). Obligatoire hors `--dry-run`.
  - `UNSPLASH_ACCESS_KEY` et/ou `PEXELS_API_KEY` — recherche de photos. Au moins une des deux.

## Installation

```bash
cd studio
npm install
npx playwright install chromium        # navigateur pour le rendu PNG
node scripts/telecharger-polices.mjs   # télécharge les polices dans polices/ (une fois)
```

## Utilisation

Deux modes de rédaction :

**1. Un sujet → Claude rédige, puis s'arrête pour validation.**

```bash
node carrousel.mjs rediger --sujet "réviser sans relire ses cours en boucle" --cible "étudiants"
```

Écrit le texte dans `sorties/AAAA-MM-JJ-<sujet>/slides.json` et l'affiche. **Valide ou édite ce
fichier**, puis lance la suite (images + rendu) :

```bash
node carrousel.mjs images "sorties/2026-09-27-reviser-sans-relire-ses-cours-en-boucle"
```

Pour enchaîner sans t'arrêter : `rediger ... --continuer`.

**2. Texte fourni → rendu direct.**

Prépare un JSON de carrousel (même forme que `exemples/séries.json`) et lance :

```bash
node carrousel.mjs generer mon-texte.json
```

Si chaque slide a déjà une photo (`image.chemin` vers un fichier local), le rendu est immédiat,
sans appel payant. Sinon, la recherche + le classement d'images tournent.

### Remplacer une image sans tout refaire

La planche de revue (`planche.html`) montre, sous chaque slide, ses autres candidates avec la
commande à copier :

```bash
node carrousel.mjs remplacer "sorties/<dossier>" --slide 3 --candidate 2
node carrousel.mjs remplacer "sorties/<dossier>" --slide 3 --requete "warm evening desk lamp"
```

### Options

- `--formats tiktok,instagram` — formats à produire (défaut : les deux).
- `--dry-run` — estime le coût, n'appelle rien.

## Sortie

`sorties/AAAA-MM-JJ-<sujet>/` :

- `tiktok/01.png … 06.png`, `instagram/01.png … 06.png` — les slides ;
- `slides.json` — état complet (texte + images + candidates classées) ;
- `description.txt` — la légende du post ;
- `credits.txt` — photographe et lien de chaque image ;
- `planche.html` — les six slides côte à côte, et sous chacune ses autres candidates ;
- `fonds/` — les photos retenues (fond des rendus).

## Coûts et garde-fous

- Deux modèles Claude : rédaction (Sonnet) et classement des images (Haiku, vision). Ids et prix
  dans `config.json` (`modeles`, `couts.claude`).
- **Plafond de coût par exécution** : `couts.plafondUsdParCarrousel` (défaut 0,75 $). Un appel qui
  le dépasserait lève une erreur avant de partir.
- `--dry-run` estime sans rien dépenser.
- Ordre de grandeur mesuré : rédaction ≈ 0,02 $ ; carrousel complet (consignes + classement de 6
  slides) ≈ 0,10 – 0,20 $.

## Direction artistique et rédaction

- `exemples/DA.md` — la DA mesurée (formats, couleurs, polices, tailles, traitement). Le code de
  rendu (`lib/da.mjs`) en est la source de vérité.
- `regles-redaction.md` — les règles suivies par le modèle de rédaction.
- `exemples/*.json` — les trois carrousels de référence (texte extrait des PNG d'origine).
- `scripts/calibrer-series.mjs` — refait « séries » depuis son JSON et fabrique les planches de
  comparaison côte à côte avec les originaux (calage de la typographie).

## Photos perso

`photos-perso/` — tes propres photos, prioritaires quand une photo taguée colle au texte d'une
slide. Voir `photos-perso/README.md`.

## Structure

```
carrousel.mjs            CLI (rediger / images / generer / remplacer)
config.json              formats, modèles, plafond de coût, prix
lib/
  da.mjs                 direction artistique (couleurs, formats, typo) — source de vérité
  gabarit.mjs            schéma d'un carrousel (Zod)
  rendu.mjs              HTML/CSS + capture Playwright → PNG
  redaction.mjs          rédaction du texte + consignes visuelles (Sonnet)
  images.mjs             recherche Unsplash / Pexels
  classement.mjs         classement des candidates (Haiku vision)
  historique.mjs         images déjà utilisées (pas de réutilisation) + photos perso
  planche.mjs            génération de planche.html
  sortie.mjs             écriture slides.json / description.txt / credits.txt
  config.mjs, budget.mjs, util.mjs
scripts/                 téléchargement des polices, calage, mesures
exemples/                carrousels de référence, DA.md
polices/                 polices locales (téléchargées, hors dépôt)
```

## Licence

Code client exposé en portfolio. Réutilisation soumise à autorisation préalable. `UNLICENSED`
(voir `package.json`), pas de licence permissive.
