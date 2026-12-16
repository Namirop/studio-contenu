---
role: Comment tenir les règles du studio, et leur index.
---

# Règles du studio

Une règle par sujet, une seule version, au présent. Pas de date, pas de récit de ce qui a changé :
l'histoire va dans le message de commit, les options écartées dans `docs/decisions.md`.

Chaque fichier commence par un frontmatter `role:` d'une ligne, tient en 200 lignes et cite le code
qui porte la règle. `npm run docs:check` vérifie l'en-tête, les chemins cités et les budgets.

| Règle | Sujet |
|---|---|
| `docs/regles/couts.md` | plafonds de coût, dry-run, étiquetage des coûts |
| `docs/regles/donnees.md` | classes de données, ce qui est suivi par git, sauvegarde |
| `docs/regles/redaction.md` | langue d'écriture (jamais traduire), couverture qui se comprend seule, registre |
| `docs/regles/gagnants.md` | critères « gagnant » (contenus, pubs Meta), seuils dans `veille.yaml`, portée des niveaux de patterns |
| `docs/regles/tournage.md` | se filmer : cadrage, lumière, son, réglages du téléphone, dépôt du rush |
| `docs/regles/montage.md` | `npm run monter` : du rush à la vidéo, l'exemple suivi, corriger `plan.json`, changer de DA |
| `docs/regles/veille.md` | regard manuel sur le Creative Center de TikTok : quoi, quand, où le noter |

Les règles `carrousels` et `savoir` s'écrivent avec les lots 1 et 2.
