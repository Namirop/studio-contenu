---
role: Une ligne par reste à faire hors du plan de décembre ; une ligne supprimée une fois faite.
---

# À faire

- `moteur/lib/format*.mjs`, la commande `format` de `banc.mjs` et le type de projet « format » sont
  gardés dormants (décision de Romain, 10/12/2026) : ils ne servaient qu'aux projets de La Pie, archivés
  sur disque. À reprendre ou à archiver le jour où un projet « format » revient.
- `Desktop/kairn/CLAUDE.md` (local, hors git de l'app) : à réécrire depuis une session lancée dans
  l'app (Next 16, cible alignée sur le cadrage, commits selon le CONTRIBUTING de l'app).
- Aucun modèle de rédaction française pour les carrousels : toute l'inspiration est américaine. Romain choisit 8 à 10
  comptes dans `comptes/kairn/carrousels-proposes.md`. Compléter ensuite memoire et enregistreurs : aucune recherche de
  photos n'y avait tourné au 15/12/2026.
- DA de carrousel n° 2 : à tester au cycle 2, pas avant. Romain fournira 5 à 10 comptes (FR ou US) avec une DA
  différente comme base. Le rejeu mensuel des carrousels signale les DA qui reviennent chez plusieurs comptes.
- À la toute fin du chantier : un document court et clair qui explique toute la logique du workflow (veille en
  priorité : sources, rythmes, règles gagnant, mots-clés, promotion des comptes, fiches, coûts), pour que Romain
  s'y retrouve sans relire le code.
- Mots-clés de la découverte : élaguer après deux semaines de rotation (vers le 28/12/2026), d'après la ligne
  « Mots-clés sans gagnant depuis 14 jours » du bilan hebdomadaire.
- Pubs Meta, avant le passage du 28/12/2026 : choisir le découpage de l'angle « Méthode »
  (`comptes/kairn/angles-proposes.yaml`, essai à blanc par `node outils/reclasser-pubs.mjs --angles <fichier>` dans
  `moteur/`). Au oui de Romain : recopier `angles` et `contenu` (sous `pertinence`) dans `comptes/kairn/veille.yaml`,
  sans toucher à `pertinence.version`, puis supprimer le fichier. Les analyses gardées sous « methode » se reclassent.
- Premier tri des pubs Meta : sur le texte seul, Haiku change d'avis d'une fois sur l'autre (Speechify écarté deux fois
  sur trois). Une fois le second tri en service, lui demander de garder dans le doute.
- Reels Instagram (tâche 2.10), test en attente d'accord, 0,30 $ au plus : `apify/instagram-reel-scraper` (référence,
  par compte seulement), `deepmine/instagram-reels-search` (recherche par mots, transcription comprise) et
  `data-slayer/instagram-post-details` (seul à annoncer les enregistrements).
  `moteur/scripts/comparer-actors.mjs` ne compare que des pubs Meta : il faudra un script à part.
- `kairn/polices/` reste dans `kairn/` : `montage/planche-rendu.py` le lit en dur. Il rejoint
  `donnees/medias/` avec le montage (étape H, lot 4).
- **Entre le 24 et le 29/12/2026** — Mesurer le tri sur des vidéos neuves : tirer 30 vidéos des vrais passages de la
  découverte dans `donnees/brut/tiktok/tris.jsonl` (0 $, déjà collectées), dont 8 à 10 « aucune » et toutes les
  repêchées (`relu`), une ligne par créateur au plus ; tableau par `moteur/outils/tableur-banc.py` pour Romain, puis
  accord global, par cible et sur les « aucune ». Les 125 vidéos déjà jugées ont servi à écrire les règles : elles ne
  mesurent plus rien.
- Carrousel anglais de secours : « 4 reading myths that sound true », sauté le 14/12/2026 sur TikTok, pas encore sorti.
  Prêt dans `donnees/a-publier/cycle-01/2026-12-14/`. S'il part sur TikTok :
  `npm run posts -- publier kairn-tiktok-en-20261214-2 "<url>"`.
