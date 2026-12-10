---
role: Plafonds de coût des appels payants du studio, et le dry-run qui les précède.
---

# Coûts

## Dry-run avant tout appel payant

Toute commande qui dépense a une option qui chiffre sans appeler, et elle passe en premier :

| Commande | Dry-run | Plafond par exécution | Où il est réglé |
|---|---|---|---|
| `node veille.mjs` (dans `moteur/`) | `--dry-run` | 5 $ (Apify, Claude, Groq) | `moteur/config.json`, `couts.plafondUsdParExecution` |
| `node banc.mjs <étape>` (dans `moteur/`) | par défaut ; `--emettre` dépense | 8 $ par exécution, 15 $ par jour, 25 $ pour la phase | `moteur/projets/kairn/config.json`, `plafonds` |
| `node carrousel.mjs` (dans `kairn/`) | `--dry-run` | 0,75 $ par carrousel | `kairn/config.json`, `couts.plafondUsdParCarrousel` |

Un appel qui ferait passer le plafond n'est pas lancé : la commande s'arrête proprement et dit ce
qui reste à faire. Le coût estimé vient de moyennes mesurées (`couts.estimationsUsd`).

## Journal des coûts

Chaque exécution réelle écrit ce qu'elle a dépensé : `moteur/donnees/couts.json` pour la veille,
`moteur/projets/<nom>/donnees/couts.json` pour un projet. Le journal unique, étiqueté par compte,
arrive au lot 2 (`donnees/journaux/couts.jsonl`).

## Comptes gratuits

Apify tourne sur des comptes gratuits (5 $ de crédit par mois chacun). Les clés de rotation et leur
ordre d'usage par projet sont décrits dans `commun/.env.example` ; l'ordre est dans
`moteur/projets/<nom>/config.json`, `apify.ordreCles`.
