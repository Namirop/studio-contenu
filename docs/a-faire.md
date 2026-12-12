---
role: Une ligne par reste à faire hors du plan de décembre ; une ligne supprimée une fois faite.
---

# À faire

- `moteur/lib/format*.mjs`, la commande `format` de `banc.mjs` et le type de projet « format » sont
  gardés dormants (décision de Romain, 10/12/2026) : ils ne servaient qu'aux projets de La Pie, archivés
  sur disque. À reprendre ou à archiver le jour où un projet « format » revient.
- `Desktop/kairn/CLAUDE.md` (local, hors git de l'app) : à réécrire depuis une session lancée dans
  l'app (Next 16, cible alignée sur le cadrage, commits selon le CONTRIBUTING de l'app).
- Comptes de carrousels français : brancher la recherche de posts photo dans la découverte. L'essai du 12/12/2026
  a tranché : l'actor `scrapingmonkey/tiktok-scraper` (`mode: searchPhotos`, `country: FR`, `language: fr`) rend de
  vrais carrousels français, 0,0025 $ par résultat (20 sur 2 requêtes, 0,048 $) ; la section « Top » de clockworks
  n'en rend aucun sur 10. Ses sorties ne donnent pas les abonnés. Échantillon dans
  `donnees/brut/tiktok/essai-carrousels/`. Aujourd'hui toute l'inspiration carrousels est américaine.
- Consignes de tri par cible : corriger etudiants et lecteurs d'après la validation sur 30 résultats jamais vus
  (12/12/2026, accord de 67 %), puis mesurer sur un échantillon neuf, jamais sur ces 30.
- DA de carrousel n° 2 : à tester au cycle 2, pas avant. Romain fournira 5 à 10 comptes (FR ou US) avec une DA
  différente comme base. Le rejeu mensuel des carrousels signale les DA qui reviennent chez plusieurs comptes.
- À la toute fin du chantier : un document court et clair qui explique toute la logique du workflow (veille en
  priorité : sources, rythmes, règles gagnant, mots-clés, promotion des comptes, fiches, coûts), pour que Romain
  s'y retrouve sans relire le code.
- Mots-clés de la découverte : élaguer après deux semaines de rotation (vers le 28/12/2026), d'après la ligne
  « Mots-clés sans gagnant depuis 14 jours » du bilan hebdomadaire.
- `kairn/polices/` reste dans `kairn/` : `montage/planche-rendu.py` le lit en dur. Il rejoint
  `donnees/medias/` avec le montage (étape H, lot 4).
- Banque d'assets Kairn : reprendre les quatre captures de la landing (`commun-*-landing-*`) quand Romain aura corrigé
  sa version mobile dans l'app. Les images du README de l'app (`docs/images/`) datent d'avant la refonte de l'UI.
