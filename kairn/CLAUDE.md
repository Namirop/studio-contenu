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

## Langue et type : comment interpréter une demande

Deux comptes TikTok : français (`--lang fr`, lien `kairn.me`) et anglais, cible États-Unis
(`--lang en`, lien `kairn.me/en`), un carrousel par jour. Deux gabarits : `--type memo` (l'original)
et `--type science` (un mécanisme de la mémoire par slide, sourcé).

| Romain dit… | Commande |
|---|---|
| « fais les carrousels anglais », « en », « US », « le compte anglais » | `--lang en` |
| « fais les carrousels fr », « français » | `--lang fr` (défaut) |
| « science », « un carrousel scientifique », « avec les études » | `--type science` |
| rien sur le type | `--type memo` (défaut) |

Sans sujet donné : en proposer un, absent de `donnees/<langue>/sujets.json` (la rédaction reçoit
cette liste). Flux : `rediger` → **relecture** (texte + `sources.md` pour le science : chaque phrase
face à `etabli` / `limites` de sa référence) → `images` → revue de `planche.html` → `remplacer` si
besoin. Le texte anglais s'écrit en anglais, jamais traduit du français.

## La DA est calée sur les originaux

`lib/da.mjs` est la source unique de vérité (couleurs, formats, tailles, traitement). Les valeurs
ont été **mesurées** sur les PNG d'origine (`scripts/echantillon-couleurs.mjs`, `scripts/mesures.mjs`)
puis calées en refaisant « séries » depuis son JSON et en le comparant slide à slide aux originaux
(`scripts/calibrer-series.mjs`). Résultat : quasi identique. Détail lisible dans `exemples/DA.md`.

Points saillants (couleurs alignées le 12/10/2026 sur la palette « lavis » de l'app) : accent
`#86b7f0`, blanc `#eef5f7`, dégradé vers le bleu nuit `#0b1c2c` (ancienne charte : lime `#c6de85`) ;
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
- **Aucune image réutilisée d'un carrousel à l'autre sur un même compte** :
  `donnees/<langue>/images-utilisees.json` (les photos retenues sont exclues des recherches
  suivantes de cette langue ; une même photo peut servir sur les deux comptes).
- **La langue est un paramètre, pas une copie du projet** : `langues/<langue>.json` (lien,
  étiquettes, hashtags) + `regles-redaction.<langue>.md` (voix) ; historique et sorties séparés par
  langue. Le lien de fin vient de la langue, jamais du modèle.
- **Type science = format « science-editorial » des inspirations** (3 comptes, même grammaire :
  page claire, une idée par slide, mots soulignés, photo en encart), pas le type « real dopamine »
  (gardé pour plus tard). Ramené à la charte (papier/encre/lime Kairn, mêmes polices) et rendu plus
  rigoureux que les modèles : la source est imprimée sur chaque slide.
- **Rigueur = bibliographie fermée + contrôle au code** (`science/references.json`,
  `lib/references.mjs`) : le modèle ne cite que des ids vérifiés (DOI contrôlés par Crossref),
  aucun chiffre hors de ceux listés par référence, neuromythes refusés, une relance corrective
  automatique. Constat sur les premiers essais : Sonnet passe les contrôles mais glisse encore des
  causalités non testées (« c'est pour ça que… ») — la relecture humaine de `sources.md` reste la
  vraie garantie.
- **Slide Kairn en 4e position (12/10/2026)** : à ~5k vues, zéro inscription avec Kairn en
  dernière slide (peu vue). Ordre science : couverture, #1, #2 (le mécanisme que Kairn fait),
  slide `kairn` (deux captures de l'appli : dépôt + question, règle FSRS « raté → revient plus tôt,
  juste → plus tard »), mécanismes suivants, fin. « Lien en bio » sur la slide Kairn et la fin
  (`kairn.me` écrit n'est pas cliquable). Captures lues dans `../commun/assets` via
  `langues/<langue>.json` → `kairn.captures` (EN : `cours-biologie.en.png` + `mcq-faux.en.png`,
  refaites le 12/10 avec les nouvelles couleurs ; capture absente → repli FR signalé). La banque se
  régénère depuis l'app (`Desktop/kairn/scripts/assets`, options `--langue en` et `--seulement`),
  écran entier, base kairn-dev uniquement.
- **Couverture « scan »** (`image.style: "scan"`) : IRM fonctionnelle sur fond noir, affichée en
  couleur dans les marges (style des inspirations). Source : figure de Heine et al. 2012
  (CC BY 3.0, Commons), dix réseaux disponibles, recadrés côte à côte (sagittal + axial).
- **Couverture animée (13/10/2026)** : chez @veydra.cs, l'image de couverture s'anime puis
  s'arrête, et rejoue au retour : c'est une **Live Photo** (testé par Romain sur TikTok). `animer
  --irm` produit `tiktok/01-anime.mp4` (texte fixe, réseaux IRM en fondus, retour à l'image de
  départ) ; Romain le convertit en Live Photo sur l'iPhone. Banque : `scripts/couvertures-irm.mjs`.
- **Images science** : cerveau = gravure anatomique Wikimedia Commons (Wellcome Collection, CC BY
  4.0, ou domaine public), jamais d'image générée ; CC BY-SA exclu (le partage à l'identique
  s'étendrait à la slide). Crédit CC BY ajouté à la légende.
- **Plafond de coût par exécution** (`couts.plafondUsdParCarrousel`, défaut 0,75 $) vérifié avant
  chaque appel payant ; `--dry-run` estime sans dépenser.
- **Attribution** : `credits.txt` (photographe + lien) ; l'endpoint de téléchargement Unsplash est
  déclenché pour la photo retenue (règle d'API Unsplash).

## État

- Fait : extraction texte des 3 carrousels (`exemples/*.json`), `DA.md`, règles de rédaction,
  moteur de rendu calé (« séries » quasi identique), pipeline complet (rédaction, images, classement,
  rendu, planche, credits, historique, remplacement, dry-run, plafond), testé de bout en bout avec
  Unsplash.
- Fait (09/10/2026) : langue en paramètre (fr / en), type science (gabarit, DA, bibliographie,
  contrôles, Commons, `sources.md`), tests `npm test`. Le memo rend au pixel près comme avant
  (comparaison pixelmatch sur le carrousel du 30/09). Premier carrousel science en anglais et le
  même sujet en français dans `sorties/en/` et `sorties/fr/` (texte relu et réécrit à la main
  après le jet de Sonnet).
- **Clés images** : `PEXELS_API_KEY` est vide dans `commun/.env` (Pexels inactif) ; l'app Unsplash
  est en mode démo (50 requêtes/heure, épuisé dès le deuxième carrousel du même jour). Pour un
  carrousel par jour et par langue : renseigner Pexels et/ou passer l'app Unsplash en production.
- À faire : exemples science validés à donner au modèle (`exemples/science/<langue>/`) une fois
  les premiers carrousels publiés ; type « real dopamine » plus tard.

## Rappels

- `commun/.env` est ignoré par git ; ne jamais y toucher pour exposer une valeur. `.env.example`
  documente les noms de clés.
- `polices/`, `sorties/`, `donnees/`, `photos-perso/*` sont hors dépôt (régénérables ou perso), ainsi
  que les images de `inspirations/` (contenus de tiers).
- Ajouter une référence à `science/references.json` : vérifier la source primaire, puis
  `node scripts/verifier-references.mjs`.
