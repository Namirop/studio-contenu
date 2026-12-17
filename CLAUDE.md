---
role: Aiguillage des sessions Claude dans studio-contenu — où lire avant de toucher quoi, et les règles qui valent partout.
---

# studio-contenu — aiguillage

Dépôt privé de production de contenu (remote `Namirop/studio-contenu`). L'app Kairn est un dépôt séparé,
`Desktop/kairn` : ne pas y toucher depuis ici. Démarrage, commandes et disposition : `README.md`.

## Tu touches… lis d'abord

| Tu touches… | Lis d'abord |
|---|---|
| la veille (`moteur/veille.mjs`, `moteur/lib/sources/`) | `README.md` § Moteur, `docs/regles/couts.md` |
| l'analyse par projet (`moteur/banc.mjs`, `comptes/kairn/banc/`) | `README.md` § Moteur, `docs/regles/couts.md` |
| les scripts face caméra (`veille.mjs scripts`, `moteur/lib/generateur.mjs`, `moteur/lib/scripts-*.mjs`) | `docs/regles/scripts.md` |
| un carrousel (`moteur/carrousel.mjs`, `moteur/carrousels/`) | `README.md` § Carrousels, `comptes/kairn/voix/regles-redaction.<langue>.md` |
| un texte de contenu, en français ou en anglais (couverture, slide, légende, script) | `docs/regles/redaction.md` |
| un carrousel science | en plus : `comptes/kairn/voix/regles-science.md`, `comptes/kairn/regles/references.json` |
| les images d'un carrousel (`moteur/carrousels/choix-b.mjs`) | `docs/regles/images.md` |
| le montage (`kairn/montage/`, `moteur/montage/a-integrer/`) | `moteur/montage/a-integrer/README.md` |
| un chemin entre dossiers (`comptes/`, `donnees/`, `kairn/`, `moteur/`) | `moteur/lib/chemins.mjs` : seul endroit qui le connaît |
| des clés API | `.env.example` (noms et rôles) ; jamais le `.env` lui-même |
| des données lourdes, la sauvegarde | `docs/regles/donnees.md` |
| un doc | `docs/regles/README.md`, puis `npm run docs:check` |
| le regard manuel sur le Creative Center de TikTok | `docs/regles/veille.md` |
| la cible d'une fiche, sa relecture, une règle de tri | `docs/regles/relecture.md`, `comptes/kairn/consignes-tri.yaml` |
| les critères « gagnant », leurs seuils | `docs/regles/gagnants.md` |
| un appel à un modèle (canal, modèle d'une tâche) | `moteur/modeles.json`, `moteur/lib/modeles.mjs` : seul point d'entrée |
| la base de savoir (`savoir/`, `moteur/savoir/`) | la section ci-dessous, puis `npm run savoir:check` |
| le plan en cours | `PLAN-2026-12.md` (validé), `CADRAGE-2026-12.md`, `DIAGNOSTIC-2026-12.md` |

L'histoire des décisions est dans `docs/decisions.md` ; ce qui reste à faire, dans `docs/a-faire.md`.
Les anciens mémos (`moteur/`, `kairn/`, La Pie) sont dans `archive/2026-10/claude/` : à lire pour retrouver un
pourquoi, jamais pour une règle en vigueur.

## Base de savoir : où lire

Les fiches de `savoir/` sont écrites par `moteur/savoir/` seulement, jamais à la main.

| Tu veux… | Lis | Ne lis pas |
|---|---|---|
| écrire pour une cible | `savoir/domaines/<domaine>/<cible>/index.md`, puis 5 fiches au plus | tout le dossier |
| savoir ce qui a marché pour nous | `comptes/<compte>/` (registre des posts) | `savoir/` |

Une fiche `matiere_douteuse` ne sert jamais de source : l'index la liste à part.
Les niveaux des familles viennent de vidéos françaises : ils ne s'appliquent pas tels quels aux carrousels.

## Règles qui valent partout

1. Aucune valeur de secret affichée, copiée ni commitée. Pour savoir si une clé existe, lire son **nom** seulement.
2. Tout appel payant passe d'abord par son `--dry-run` chiffré, sous le plafond de `docs/regles/couts.md`.
3. Rien de destructif (suppression, déplacement de gros dossier, réécriture d'historique) sans accord écrit de
   Romain dans la session.
4. Médias, sorties, caches et données lourdes restent hors git (`docs/regles/donnees.md`).
5. Rien de nouveau codé en dur pour Kairn : niche, cibles, DA, voix, liens et mots-clés sont des données de compte.
6. Un déplacement de fichier suivi se fait par `git mv`, un commit par déplacement.
7. Le premier mois, Romain valide chaque lot de contenus avant publication.

## Carrousels : lire une demande

| Romain dit… | Option |
|---|---|
| « les carrousels anglais », « en », « US », « le compte anglais » | `--lang en` |
| « fr », « français », rien sur la langue | `--lang fr` (défaut) |
| « science », « avec les études » | `--type science` |
| rien sur le type | `--type memo` (défaut) |

Flux : `rediger` → relecture de Romain (texte, et `sources.md` pour le type science) → `images` → revue de
`planche.html` → `remplacer` si besoin. Le texte anglais s'écrit en anglais, jamais traduit du français.
La slide produit montre une capture de l'app, choisie par cible et par langue dans `comptes/kairn/regles/produit.yaml`.
La banque (captures et vidéos) a été refaite le 12/12/2026, la landing (toutes ses sections) le 14/12/2026 :
`donnees/assets/kairn/manifest.json`.

## Git

- Commits directs sur `main`, en français, au format `type(portée): message`. Une branche seulement pour un
  déplacement risqué.
- Pousser sur `origin` à la fin de chaque étape.
- Avant de commiter : `npm test` à la racine (moteur et carrousels), `npm run docs:check` si un doc a bougé.
