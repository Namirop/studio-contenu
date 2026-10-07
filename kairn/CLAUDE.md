# kairn-studio — mémo de reprise

Ce fichier suffit à reprendre le projet sans l'historique des conversations. Le détail d'usage vit
dans `README.md` ; ici : le pourquoi, les décisions et l'état.

> Emplacement : `studio-contenu/kairn` (ex `studio/`). Dépôt git unique à la racine `studio-contenu` (avec
> `moteur/`, `lapiedetective/` et `commun/`). L'app Kairn est séparée dans `Desktop/kairn/code` (ne pas y
> toucher). Clés dans `../commun/.env`. Les lots de scripts tournés (générés par le moteur) sont dans `lots/`.

## Objectif

Remplacer Rerun par un outil **local** qui génère des carrousels TikTok (1080×1440) et Instagram
(1080×1350) **identiques** à ceux déjà publiés. Deux entrées : un texte fourni, ou un sujet + une
cible (Claude Sonnet rédige, puis s'arrête pour validation avant toute recherche d'images).

## La DA est calée sur les originaux

`lib/da.mjs` est la source unique de vérité (couleurs, formats, tailles, traitement). Les valeurs
ont été **mesurées** sur les PNG d'origine (`scripts/echantillon-couleurs.mjs`, `scripts/mesures.mjs`)
puis calées en refaisant « séries » depuis son JSON et en le comparant slide à slide aux originaux
(`scripts/calibrer-series.mjs`). Résultat : quasi identique. Détail lisible dans `exemples/DA.md`.

Points saillants : accent `#c6de85`, blanc `#f2f2ef`, dégradé vers un noir chaud `rgb(12,9,6)` ;
bloc de texte ancré en bas (sixième inférieur libre sur TikTok pour l'interface) ; polices locales
Bricolage Grotesque (titres) / Satoshi (corps) / Geist Mono (étiquettes).

## Décisions (et pourquoi)

- **Rendu = HTML/CSS → PNG (Playwright), polices embarquées en base64.** Fidélité typographique
  maximale et zéro dépendance de police système. Un seul navigateur ouvert par exécution.
- **Calage sur fond plat, pas sur les originaux.** Les originaux portent déjà photo + traitement +
  texte : y superposer notre texte double le texte. On compare donc texte-sur-noir vs original pour
  la typo, et on cale le traitement (voile + dégradé) sur les couleurs mesurées, vérifié sur photos
  neuves.
- **Deux modèles Claude, imposés par le besoin** : Sonnet (`claude-sonnet-5`) rédige, Haiku
  (`claude-haiku-4-5`, vision) classe les images. Ids et prix dans `config.json` — à ajuster si l'API
  renomme un modèle.
- **La rédaction s'arrête avant les images** (`rediger` sans `--continuer`) : le texte se valide
  avant de dépenser en recherche d'images.
- **Classement des images sur le TEXTE de la slide** (pas le thème), lumière chaude de soirée, aspect
  photo de téléphone réelle, zone calme pour le texte. À défaut, un gros plan sur l'objet plutôt
  qu'un joli décor hors sujet. Photos perso prioritaires quand une photo taguée colle.
- **Aucune image réutilisée d'un carrousel à l'autre** : `donnees/images-utilisees.json` (les photos
  retenues sont exclues des recherches suivantes).
- **Plafond de coût par exécution** (`couts.plafondUsdParCarrousel`, défaut 0,75 $) vérifié avant
  chaque appel payant ; `--dry-run` estime sans dépenser.
- **Attribution** : `credits.txt` (photographe + lien) ; l'endpoint de téléchargement Unsplash est
  déclenché pour la photo retenue (règle d'API Unsplash).

## État

- Fait : extraction texte des 3 carrousels (`exemples/*.json`), `DA.md`, `regles-redaction.md`,
  moteur de rendu calé (« séries » quasi identique), pipeline complet (rédaction, images, classement,
  rendu, planche, credits, historique, remplacement, dry-run, plafond). Rédaction testée en réel
  (Sonnet) : conforme aux règles.
- **En attente pour un carrousel neuf de bout en bout** : les clés `UNSPLASH_ACCESS_KEY` /
  `PEXELS_API_KEY` dans `commun/.env` (recherche d'images non testée en réel sans elles), et le sujet
  à traiter.
- Non testés en réel faute de clés images : `images`, `generer` (mode recherche), `remplacer`,
  `classement.mjs`, `images.mjs`. Le rendu direct (`generer` avec photos fournies) et la rédaction
  sont, eux, vérifiés.

## Rappels

- `commun/.env` est ignoré par git ; ne jamais y toucher pour exposer une valeur. `.env.example`
  documente les noms de clés.
- `polices/`, `sorties/`, `donnees/`, `photos-perso/*` sont hors dépôt (régénérables ou perso).
