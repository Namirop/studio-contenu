---
role: Plafonds de coût des appels payants du studio, et le dry-run qui les précède.
---

# Coûts

## Dry-run avant tout appel payant

Toute commande qui dépense a une option qui chiffre sans appeler, et elle passe en premier :

| Commande | Dry-run | Plafond par exécution | Où il est réglé |
|---|---|---|---|
| `node veille.mjs` (dans `moteur/`) | `--dry-run` | 5 $ (Apify, Claude, Groq) | `moteur/config.json`, `couts.plafondUsdParExecution` |
| `node veille.mjs quotidien` (dans `moteur/`) | `--dry-run`, `--date AAAA-MM-JJ` pour un autre jour | 0,60 $ par jour pour la découverte (réglage fixe ; voir « Budget adaptatif »), 0,80 $ par passage des comptes suivis, 1,50 $ par passage des pubs Meta | `comptes/<compte>/veille.yaml`, section `quotidien` |
| `node banc.mjs <étape>` (dans `moteur/`) | par défaut ; `--emettre` dépense | 8 $ par exécution, 15 $ par jour, 25 $ pour la phase | `comptes/kairn/banc/config.json`, `plafonds` |
| `npm run posts -- relever` | `--dry-run` | 0,15 $ par jour | `comptes/<compte>/compte.yaml`, `plafonds.releve_quotidien_usd` |
| `node stats/importer.mjs collecter` (dans `moteur/`) | `--dry-run` | 0,50 $ | `comptes/<compte>/compte.yaml`, `plafonds.collecte_profils_usd` |
| `node outils/banc-motscles.mjs sonder` (dans `moteur/`) | par défaut ; `--lancer` dépense | 6 $ (`--plafond`) | option de la commande |
| `node outils/collecter-bases.mjs` (dans `moteur/`) | par défaut ; `--lancer` dépense | 0,80 $ (`--plafond`) | option de la commande |
| `npm run savoir:retranscrire` | par défaut ; `-- --lancer` dépense | 0,60 $ (`--plafond`) | option de la commande |
| `node sources/carrousels.mjs rejeu` (dans `moteur/`) | `--dry-run` (coût par poste) | 3 $ | `comptes/<compte>/compte.yaml`, `plafonds.rejeu_carrousels_usd` |
| `node carrousel.mjs` (dans `moteur/`) | `--dry-run` (0 $ pour ce qui passe par `claude -p`) | 0,75 $ par carrousel, appels à l'API seulement | `moteur/carrousels/config.json`, `couts.plafondUsdParCarrousel` |

Un appel qui ferait passer le plafond n'est pas lancé : la commande s'arrête proprement et dit ce
qui reste à faire. Le coût estimé vient de moyennes mesurées (`couts.estimationsUsd`).

## Budget adaptatif de la découverte

Le crédit d'un compte Apify gratuit se perd à son renouvellement. `quotidien.decouverte.adaptatif` (`veille.yaml`)
remplace, quand il est actif, le plafond fixe de la découverte par un budget du jour
(`moteur/lib/budget-adaptatif.mjs`, assemblé par `moteur/sources/budget-jour.mjs`) :

- chaque clé garde une marge et réserve sa part des postes fixes (nos posts, comptes suivis, pubs Meta) jusqu'à son
  renouvellement ; le reste se répartit sur ses jours restants ;
- la somme, sous un plafond par jour, paie un socle de sondes, puis les bases des créateurs en attente, puis d'autres
  sondes et recherches de photos ;
- le budget d'un jour est fixé à son premier passage (`donnees/journaux/budgets.jsonl`) ; les runs partent sur la clé
  qui se renouvelle le plus tôt ;
- une clé illisible, ou sans date de renouvellement, remet le réglage fixe et pose une alerte.

`node veille.mjs quotidien --dry-run` affiche le calcul complet, même quand il est inactif.

## Modèles

Canal et modèle de chaque tâche : `moteur/modeles.json`. `claude-cli` passe par l'abonnement et ne coûte rien ;
`api-anthropic` et `openrouter` se paient. Un canal en échec n'est jamais remplacé par un autre : rien ne devient
payant sans changer la table. Le bilan hebdomadaire de la veille donne le prix catalogue de chaque tâche.

Whisper (transcription par OpenRouter à 0,00045 $ la minute, Groq en secours à 0,00185 $) est hors de cette table : la
CLI ne lit pas le son. Il se paie dans la matière des fiches, et dans les pubs Meta sous
`quotidien.pubs_meta.transcription_usd` (0 = aucune transcription).

## Journal des coûts

Chaque exécution réelle écrit ce qu'elle a dépensé : `moteur/donnees/couts.json` pour la veille,
`donnees/banc/<nom>/couts.json` pour un banc, `donnees/journaux/depenses.jsonl` pour la commande quotidienne (après
chaque appel payant : un second passage le même jour n'a que le reste du plafond) et `donnees/journaux/modeles.jsonl`
pour les appels aux modèles.

## Comptes gratuits

Apify tourne sur des comptes gratuits : 5 $ de crédit par mois, parfois plus (plafond de chaque clé lu sur l'API).
Les clés de rotation sont décrites dans `.env.example` ; leur ordre d'usage est dans `comptes/<nom>/compte.yaml`,
`apify.ordre_cles` (et, pour un banc, dans `comptes/<nom>/banc/config.json`, `apify.ordreCles`).
