---
role: Une ligne par reste à faire hors du plan de décembre ; une ligne supprimée une fois faite.
---

# À faire

- `moteur/lib/format*.mjs`, la commande `format` de `banc.mjs` et le type de projet « format » sont
  gardés dormants (décision de Romain, 10/12/2026) : ils ne servaient qu'aux projets de La Pie, archivés
  sur disque. À reprendre ou à archiver le jour où un projet « format » revient.
- `Desktop/kairn/CLAUDE.md` (local, hors git de l'app) : à réécrire depuis une session lancée dans
  l'app (Next 16, cible alignée sur le cadrage, commits selon le CONTRIBUTING de l'app).
- Aucun modèle de rédaction française pour les carrousels : toute l'inspiration est américaine. Candidats dans
  `comptes/kairn/carrousels-proposes.md`, à trancher dans une session à part ; aucun n'est suivi.
- DA de carrousel n° 2 : à tester au cycle 2, pas avant. Romain fournira 5 à 10 comptes (FR ou US) avec une DA
  différente comme base. Le rejeu mensuel des carrousels signale les DA qui reviennent chez plusieurs comptes.
- À la toute fin du chantier : un document court et clair qui explique toute la logique du workflow (veille en
  priorité : sources, rythmes, règles gagnant, mots-clés, promotion des comptes, fiches, coûts), pour que Romain
  s'y retrouve sans relire le code.
- Mots-clés de la découverte : élaguer après deux semaines de rotation (vers le 28/12/2026), d'après la ligne
  « Mots-clés sans gagnant depuis 14 jours » du bilan hebdomadaire.
- Pérennité des patterns : revoir les seuils mi-janvier 2027, avec les nouveaux créateurs
  (`savoir/domaines/apprentissage/grille.yaml`, clé `perennite`). Au 16/12, 11 familles sur 14 sont déjà durables.
  D'ici là, le générateur ne lit pas la page.
- Reels Instagram (tâche 2.10) : à reprendre pour un compte client sur Instagram, ou quand le relecteur des fiches sera
  en service. Tester alors memoire et enregistreurs (résultats du premier essai : `docs/decisions.md`, 16/12/2026).
- API officielle de Meta (tâche 2.9) : mise de côté. Gratuite pour la France, elle ajoute le nombre de personnes
  touchées par pub. À reprendre pour un client qui suit ses concurrents en France. Il faudra que Romain confirme son
  identité, crée une app Meta et renouvelle le jeton environ tous les 60 jours, puis tester la collecte avant de
  l'activer (`moteur/config.json`, `collecte.sourceUE`, sur « apify » d'ici là).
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
- Relecture des fiches (`docs/regles/relecture.md`) : le tri complet et le contrôle de la semaine sont en service, le
  premier contrôle arrive au bilan du 21/12/2026. Le relecteur quotidien et les règles apprises sont codés, inactifs
  (`quotidien.relecture.actif` et `quotidien.relecture.regles.actif` de `veille.yaml`) : à décider après la mesure du 24
  au 29/12.
- Mesure du tri du 24 au 29/12/2026 : sur les vidéos neuves jugées par Romain, comparer aussi le tri complet et le
  relecteur (`node moteur/outils/essai-relecteur.mjs lire`), avant de décider si le relecteur vaut son temps.
- Pas de nouveau chantier sur la veille avant la mesure du 24 au 29/12/2026, sauf le radar à carrousels, prévu le
  week-end du 19 et 20/12 (prompt dans la passation du projet claude.ai).
- Vers le 28/12/2026 — Plancher de vues : compter, dans les données déjà collectées, les vidéos lecteurs, enregistreurs
  et memoire entre 5 000 et 10 000 vues en français, et entre 10 000 et 25 000 en anglais. Le seuil anglais n'a jamais
  été testé. Décider ensuite d'un seuil plus bas pour ces cibles.
- Voix de Romain pour les scripts : une seule prise retranscrite (31 s, `comptes/kairn/voix/exemples/oral/`). Dix
  minutes où il parle sans lire aideraient bien plus. Chaque nouvelle prise s'ajoute au dossier.
- Bibliothèque d'octobre (`donnees/banc/kairn/bibliotheque/`, `moteur/lib/synthese.mjs`) : à abandonner si Romain est
  d'accord. Posée sur les 5 sujets du lot du 21/12, elle n'apporte rien que la base n'ait déjà.
