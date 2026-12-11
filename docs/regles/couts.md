---
role: Plafonds de coût des appels payants du studio, et le dry-run qui les précède.
---

# Coûts

## Dry-run avant tout appel payant

Toute commande qui dépense a une option qui chiffre sans appeler, et elle passe en premier :

| Commande | Dry-run | Plafond par exécution | Où il est réglé |
|---|---|---|---|
| `node veille.mjs` (dans `moteur/`) | `--dry-run` | 5 $ (Apify, Claude, Groq) | `moteur/config.json`, `couts.plafondUsdParExecution` |
| `node veille.mjs quotidien` (dans `moteur/`) | `--dry-run` | 0,60 $ par jour pour la découverte, 0,80 $ par passage des comptes suivis, 1,50 $ par passage des pubs Meta | `comptes/<compte>/veille.yaml`, section `quotidien` |
| `node banc.mjs <étape>` (dans `moteur/`) | par défaut ; `--emettre` dépense | 8 $ par exécution, 15 $ par jour, 25 $ pour la phase | `comptes/kairn/banc/config.json`, `plafonds` |
| `npm run posts -- relever` | `--dry-run` | 0,15 $ par jour | `comptes/<compte>/compte.yaml`, `plafonds.releve_quotidien_usd` |
| `node stats/importer.mjs collecter` (dans `moteur/`) | `--dry-run` | 0,50 $ | `comptes/<compte>/compte.yaml`, `plafonds.collecte_profils_usd` |
| `node outils/banc-motscles.mjs sonder` (dans `moteur/`) | par défaut ; `--lancer` dépense | 6 $ (`--plafond`) | option de la commande |
| `node outils/collecter-bases.mjs` (dans `moteur/`) | par défaut ; `--lancer` dépense | 0,80 $ (`--plafond`) | option de la commande |
| `node sources/carrousels.mjs rejeu` (dans `moteur/`) | `--dry-run` (coût par poste) | 3 $ | `comptes/<compte>/compte.yaml`, `plafonds.rejeu_carrousels_usd` |
| `node carrousel.mjs` (dans `moteur/`) | `--dry-run` (0 $ pour ce qui passe par `claude -p`) | 0,75 $ par carrousel, appels à l'API seulement | `moteur/carrousels/config.json`, `couts.plafondUsdParCarrousel` |

Un appel qui ferait passer le plafond n'est pas lancé : la commande s'arrête proprement et dit ce
qui reste à faire. Le coût estimé vient de moyennes mesurées (`couts.estimationsUsd`).

## Journal des coûts

Chaque exécution réelle écrit ce qu'elle a dépensé : `moteur/donnees/couts.json` pour la veille,
`donnees/banc/<nom>/couts.json` pour un banc. Le journal unique, étiqueté par compte,
arrive au lot 2 (`donnees/journaux/couts.jsonl`).

## Comptes gratuits

Apify tourne sur des comptes gratuits (5 $ de crédit par mois chacun). Les clés de rotation et leur
ordre d'usage par projet sont décrits dans `.env.example` ; l'ordre est dans
`comptes/<nom>/banc/config.json`, `apify.ordreCles`.
