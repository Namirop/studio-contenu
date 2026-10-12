# studio-contenu

Dépôt privé de production de contenu (ex `Desktop/kairn/contenu`, rangé le 07/10/2026). L'app Kairn est
un dépôt séparé dans `Desktop/kairn/code` : ne pas y toucher depuis ici.

| Dossier | Rôle | Lancer Claude Code ici pour… |
|---|---|---|
| `moteur/` | Veille (Meta Ads, TikTok) et moteur d'analyse multi-projets, toujours avec `--projet <nom>` (`kairn`, `lapiedetective`). Tâche planifiée `kairn-veille`. | la veille hebdo, une analyse de format, les scripts Kairn |
| `kairn/` | Production Kairn : carrousels (`carrousel.mjs`, `--lang fr|en`, `--type memo|science`), lots de scripts tournés (`lots/`). | un carrousel, un lot de scripts |
| `lapiedetective/` | Production de la chaîne La Pie Détective : images, vérif, voix, montage. | une nouvelle vidéo de la pie |
| `commun/` | `.env` partagé (clés API) et assets. Jamais versionné, seul `.env.example` l'est. | — |
| `_a_supprimer/` | Fichiers sortis au rangement (vidéos de concurrents, doublons), hors git. Romain le vide lui-même. | — |

Chaque dossier a son `CLAUDE.md` (sauf `commun/`) et son `package.json` ; `npm install` dans chacun.
Les scripts résolvent leurs chemins depuis leur propre emplacement et lisent les clés dans `../commun/.env`.
