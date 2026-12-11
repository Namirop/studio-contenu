---
role: Une ligne par reste à faire hors du plan de décembre ; une ligne supprimée une fois faite.
---

# À faire

- `moteur/scripts/installer-tache.ps1` et `planifie.cmd` installent encore la tâche `kairn-veille` :
  à réécrire pour `studio-quotidien` (lot 2, tâche 2.16).
- `moteur/lib/format*.mjs`, la commande `format` de `banc.mjs` et le type de projet « format » sont
  gardés dormants (décision de Romain, 10/12/2026) : ils ne servaient qu'aux projets de La Pie, archivés
  sur disque. À reprendre ou à archiver le jour où un projet « format » revient.
- `Desktop/kairn/CLAUDE.md` (local, hors git de l'app) : à réécrire depuis une session lancée dans
  l'app (Next 16, cible alignée sur le cadrage, commits selon le CONTRIBUTING de l'app).
- Lot 2 : ajouter une source « comptes de carrousels français », 8 à 10 comptes. Le banc d'essai n'en a trouvé
  aucun : la recherche TikTok de clockworks (`searchSection: "/video"`) et ses pages de hashtags ne rendent que des
  vidéos (0 carrousel sur 1 138 résultats). Pistes à tester avec l'accord de Romain : la section « Top »
  (`searchSection: ""`) de clockworks, ou la recherche de posts photo de l'actor `scrapingmonkey/tiktok-scraper`
  (`mode: searchPhotos`, `country`, `language`). Sinon, 5 à 10 comptes donnés par Romain comme graine.
  Aujourd'hui toute l'inspiration carrousels est américaine : la rédaction française n'a aucun modèle.
- Commande `quotidien` : la veille des pubs Meta qu'elle lance (`veille.mjs --sources meta_ads`) applique le plafond
  par exécution de `config.json`, pas encore `quotidien.pubs_meta.plafond_passage_usd`. Les nouveaux candidats
  mots-clés proposés chaque semaine par `claude -p` (PLAN §6.5) ne sont pas encore écrits.
- `kairn/polices/` reste dans `kairn/` : `montage/planche-rendu.py` le lit en dur. Il rejoint
  `donnees/medias/` avec le montage (étape H, lot 4).
