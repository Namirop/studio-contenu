---
role: Une ligne par reste à faire hors du plan de décembre ; une ligne supprimée une fois faite.
---

# À faire

- `moteur/lib/format*.mjs`, la commande `format` de `banc.mjs` et le type de projet « format » sont
  gardés dormants (décision de Romain, 10/12/2026) : ils ne servaient qu'aux projets de La Pie, archivés
  sur disque. À reprendre ou à archiver le jour où un projet « format » revient.
- `Desktop/kairn/CLAUDE.md` (local, hors git de l'app) : à réécrire depuis une session lancée dans
  l'app (Next 16, cible alignée sur le cadrage, commits selon le CONTRIBUTING de l'app).
- Aucun modèle de rédaction française pour les carrousels : toute l'inspiration est américaine. La découverte
  cherche aussi des posts photo depuis le 13/12/2026 ; en tirer 8 à 10 comptes à suivre dans la source
  « carrousels ».
- DA de carrousel n° 2 : à tester au cycle 2, pas avant. Romain fournira 5 à 10 comptes (FR ou US) avec une DA
  différente comme base. Le rejeu mensuel des carrousels signale les DA qui reviennent chez plusieurs comptes.
- À la toute fin du chantier : un document court et clair qui explique toute la logique du workflow (veille en
  priorité : sources, rythmes, règles gagnant, mots-clés, promotion des comptes, fiches, coûts), pour que Romain
  s'y retrouve sans relire le code.
- Mots-clés de la découverte : élaguer après deux semaines de rotation (vers le 28/12/2026), d'après la ligne
  « Mots-clés sans gagnant depuis 14 jours » du bilan hebdomadaire.
- Pubs Meta, avant le passage du 28/12/2026 (constats sur le rapport du 14/12) :
  - l'angle « Méthode » couvre 35 gagnants sur 62 et ne trie plus rien : le découper ou resserrer sa définition
    (`veille.yaml`, `angles`) ;
  - deux vidéos en arabe (LangBoost, App AI) sont passées : le tri lit la langue du texte de la pub, et la langue relue
    à l'analyse n'écarte que l'organique (`moteur/veille.mjs`, `horsLangue`). Ne pas écarter pour autant une pub
    d'apprentissage des langues qui mêle deux langues ;
  - Langla passe sous quatre noms de page et contourne le plafond de 3 lignes par annonceur
    (`moteur/lib/rapport.mjs`, `repartir`) : regrouper les pages d'une même marque.
- **Lot 3** — Horodatages fins des anciennes fiches : 86 fiches sur 132 ont des segments de plus de 12 s (118 minutes de
  vidéo), donc une accroche, une relance et une bascule toutes à 0 s. Les nouvelles vidéos sont recoupées par phrase
  (`moteur/lib/segments.mjs`) ; celles-ci demandent de retélécharger et de retranscrire : 0,08 $ si apidojo rend toutes
  les vidéos, 0,60 $ si tout passe par le secours clockworks. Puis `npm run savoir:refaire`.
- `kairn/polices/` reste dans `kairn/` : `montage/planche-rendu.py` le lit en dur. Il rejoint
  `donnees/medias/` avec le montage (étape H, lot 4).
- **Entre le 24 et le 29/12/2026** — Mesurer le tri sur des vidéos neuves : tirer 30 vidéos des vrais passages de la
  découverte dans `donnees/brut/tiktok/tris.jsonl` (0 $, déjà collectées), dont 8 à 10 « aucune » et toutes les
  repêchées (`relu`), une ligne par créateur au plus ; tableau par `moteur/outils/tableur-banc.py` pour Romain, puis
  accord global, par cible et sur les « aucune ». Les 125 vidéos déjà jugées ont servi à écrire les règles : elles ne
  mesurent plus rien.
