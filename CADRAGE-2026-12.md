---
role: Décisions de Romain du 9 décembre 2026 pour la reprise du contenu Kairn et le studio multi-comptes ; source du plan de décembre.
---

# Cadrage — reprise du contenu Kairn et studio multi-comptes

Date : 9 décembre 2026. À lire avec `DIAGNOSTIC-2026-12.md`, qui fait foi sur l'état des lieux.
Ce document fixe les décisions prises par Romain. Il ne contient pas le plan d'exécution : c'est le livrable demandé.

> Ne pas commiter ce fichier dans le dépôt public de l'app. Il vit dans `studio-contenu`.

## 1. Méthode de travail

- Le plan est écrit par Fable dans Claude Code, validé par Romain, puis implémenté lot par lot par Opus.
- Fable relit seulement les pièces critiques : critères « gagnant », juge de hooks, générateur.
- Chaque lot livre quelque chose d'utilisable. On ne bloque pas la reprise des publications sur la restructuration.
- On ne réécrit pas ce qui marche : on déplace, on paramètre, on complète.

## 2. Règles non négociables

1. Rien de destructif (suppression, déplacement de gros dossiers, réécriture d'historique git) sans accord explicite de Romain.
2. Aucune valeur de secret affichée ni commitée.
3. Tout appel payant passe d'abord par un dry-run chiffré, avec plafond par exécution et par jour.
4. Les fichiers de la base de savoir sont écrits par des scripts, jamais édités à la main ni par un agent en production. Les index sont régénérés automatiquement. Un script de validation signale tout fichier mal formé.
5. Les stats et données internes d'un compte restent dans ce compte, jamais dans le savoir partagé.
6. Les coûts sont étiquetés par compte.
7. Les médias (vidéos, images, sorties, caches) restent hors git.
8. Rien de nouveau n'est codé en dur pour Kairn : niche, cibles, DA, voix, liens, mots-clés sont des données de compte.
9. Pas de contenu « AI slop ». Le premier mois, Romain valide chaque lot de contenus avant publication.

## 3. Décisions actées

### Cible

- Les étudiants sont mis de côté comme cible principale.
- Trois sous-cibles en test, définies par un geste :
  - **Langues** : le vocabulaire qu'on apprend et qu'on reperd.
  - **Lecteurs et podcasts** : « tu lis, tu comprends, tu oublies ».
  - **Ceux qui enregistrent sans jamais revoir** : contenus sauvegardés, tutos, autoformation, IA et tech.
- Protocole : même cadre de carrousel pour les trois (« 4 erreurs / mythes », couverture = promesse sans la réponse, un item par slide, slide produit en 4ᵉ position). Seule la cible change.
- Un seul lien en bio, donc pas d'attribution par post : publication par blocs de 4 à 5 jours par cible.
- Critère de jugement : clics et inscriptions pour 1 000 vues. Les vues seules ne décident rien.
- Aucune décision sur une variante en dessous d'un nombre minimum de posts (seuil à proposer dans le plan).
- D'autres sous-cibles viendront de la veille (champ « cible » des gagnants, commentaires), pas d'un brainstorm.

### Comptes et rythme

- TikTok FR `@jretiensrien` et TikTok EN `@inonear.outtheother` sont conservés, en compte non Business.
- Comptes Instagram Kairn : créés par Romain le 10/12.
- Rythme visé : 2 carrousels par jour et par compte (FR, adaptés en EN), plus 1 vidéo par jour côté FR à terme (face caméra ou 100 % automatisée). Pas de face caméra en anglais.
- Publication manuelle au début. Planification par cycles de 2 semaines, bilan chaque semaine.

### Périmètre

- Hors périmètre : La Pie Détective, `voix-off-bd`, `x-radar`. Les deux premiers sont archivés après extraction de ce qui sert (lot 0).
- Deux clients potentiels utiliseront le même système plus tard : une entreprise (Instagram d'abord : veille, montage, publication, boucle sur ses stats) et un lieu de réception (communication multi-plateformes). On ne construit rien pour eux maintenant.
- Refonte de l'UI de Kairn en cours, fin prévue sous 1 à 2 jours. La slide produit et la banque d'assets sont finalisées en dernier. Le rappel « refaire la banque d'assets » reste actif.
- Apify : le mécanisme de clés existant est conservé. Ajouter une alerte quand le crédit restant devient bas.

## 4. Architecture cible (principes, le détail est à proposer)

Trois zones dans un dépôt privé avec remote :

```
studio/
  moteur/     code : sources, veille, analyse, générateur, carrousels, montage, stats, publication
  savoir/     partagé, données publiques uniquement, .md générés + index.md régénérés
    domaines/<domaine>/<sous-cible>/   fiches de contenus gagnants
    formats/                           patterns par format, avec lifts et exemples
    hooks/                             bibliothèque de hooks typés
  comptes/
    <compte>/  compte.yaml (niche, cibles, sources, mots-clés, langue, liens),
               da/ (jetons de DA et gabarits en données), voix/, regles/,
               posts/ (registre + stats), savoir/ (ce que le compte a appris)
  donnees/    hors git : brut, caches, médias, sorties
```

- L'unité d'organisation est le compte, pas l'outil.
- Chaque dossier lourd est classé : jetable, régénérable gratuitement, régénérable en payant, irremplaçable.
- Pour les conventions de documentation, regarder ce que Romain a fait récemment dans ses dépôts Vivier et Limier.

## 5. Lots

### Lot 0 — Sécurité et nettoyage (une demi-journée)

- Remote privé pour `studio-contenu`, `.gitignore` des médias, aucun fichier de plus de 100 Mo.
- Trier les 9 fichiers modifiés non commités (commit ou abandon).
- Supprimer le worktree périmé et sa branche.
- Désinstaller la tâche planifiée `kairn-veille` cassée. Elle sera réinstallée proprement au lot 2.
- Sortir `DIAGNOSTIC-2026-12.md` du dépôt public de l'app.
- Branche `chore/product-brief-local` de l'app : fusionner le retrait de `PRODUCT.md`, conserver `LICENSE`.
- Extraction avant archivage (Romain copie d'abord les deux projets sur son disque dur) :
  - de `voix-off-bd` : `tools/voices/audio.mjs`, `tools/voices/generate.mjs` + `lib.mjs`, `src/lib/timing.ts` + `Typewriter.tsx` ;
  - de La Pie : le montage images + voix + sous-titres (`monter.mjs`) et le contrôle du hook.
  - Objectif : une seule implémentation de la synchronisation voix-texte au lieu de trois.
  - Ensuite, dire à Romain précisément quoi supprimer et combien d'espace ça libère.
- Fusionner `moteur/moteur`, sortir l'analyse des carrousels de `tmp/`, vider le reste de `tmp/`.
- `.env.example` à niveau. Docs périmés (§5.4 du diagnostic) : réécrits ou archivés.

### Lot 1 — Mesure et reprise des carrousels (J1 à J3)

- **Attribution dans l'app** : la source d'arrivée (`/tt`, `/en/tt`, `/ig`, `/en/ig`) est enregistrée à la première visite, rattachée à l'essai anonyme et au compte créé. Vue « entonnoir » par source et par jour : visites, essais, inscriptions. Vérifier la page de confidentialité.
- **Registre unique des posts par compte** : chaque post porte cible, type de hook, angle, format, cadre, sujet, langue, date et heure, URL. Y importer les stats des 21 posts du §3.2 du diagnostic.
- **Stats de nos posts** :
  - compteurs publics (vues, likes, commentaires, partages, enregistrements) relevés chaque jour avec le scraper existant, à J+1, J+2, J+7 ;
  - analytics privées TikTok (courbe de rétention, temps moyen, % en slide 2, sources de trafic) : dossier où Romain dépose ses captures de TikTok Studio, lecture automatique, écriture dans le même registre.
- **Carrousels** :
  - rejouer l'analyse du 12/10 sur les 8 comptes américains, 60 derniers jours, intégrée au moteur comme source « carrousels » (elle sert aussi à repérer de nouvelles DA) ;
  - ajouter des exemples validés pour le type science (les deux carrousels à ~5 000 vues, ceux réécrits à la main) ;
  - mettre `kairn.json` à jour (version anglaise, nouvelles cibles) ;
  - slide produit paramétrable, captures remplacées à la fin de la refonte ;
  - préparer 28 sujets (environ 9 par cible), FR et EN, validés par Romain ;
  - calendrier de 2 semaines par blocs de cible.
- Côté Romain : passer Unsplash en production, créer la clé Pexels.

### Lot 2 — Veille v2 et base de savoir (J2 à J7)

- **Critères « gagnant »** :
  - TikTok : une seule règle, vues ÷ médiane des 20 à 30 dernières vidéos du créateur, avec un plancher absolu de vues ;
  - prise en compte de l'âge : relevés à J0, J+2, J+7, deux statuts (« en train de percer », « confirmé ») ;
  - second type de gagnant : fort taux d'enregistrements et de partages ;
  - Meta : durée de diffusion, encore active aujourd'hui, nombre de variantes.
  - Rejouer ces critères sur les 582 contenus déjà collectés et livrer un comparatif avant / après à Romain.
- **Champs à ajouter** : relevés dans le temps, abonnés du créateur, texte de couverture et nombre de slides pour les carrousels.
- **Collecte incrémentale** : registre des identifiants déjà vus, on ne repaie pas l'analyse d'un contenu connu.
- **Découverte par mots-clés, tous les jours** :
  - les mots-clés sont des formulations de douleur ou de recherche, telles qu'on les tape dans l'app, par sous-cible et par langue ; pas de thèmes larges ;
  - nouveaux candidats tirés des légendes, hashtags et commentaires des gagnants ; promotion et retrait automatiques (mécanisme existant), par sous-cible et par marché ;
  - rotation : chaque mot-clé actif est re-sondé selon son rendement, sous un plafond de coût quotidien ;
  - pour chaque vidéo pertinente d'un créateur inconnu, récupérer sa base (dernières vidéos, mise en cache) pour calculer la surperformance.
- **Promotion automatique des comptes** : un créateur passe en « suivi » après au moins 2 gagnants pertinents ; retrait s'il devient inactif ou hors sujet. Liste des promus soumise à Romain.
- **Fréquences** : comptes suivis 2 fois par semaine, découverte tous les jours, pubs Meta toutes les 2 semaines, nos posts tous les jours. Chaque passage journalise le nombre de nouveaux gagnants ; la fréquence s'ajuste selon ce rendement.
- **Sources** :
  - API officielle Meta Ad Library pour la France et l'UE (vérifier au branchement que la portée par pub est bien renvoyée) ; Apify reste pour les États-Unis ;
  - Reels Instagram : comparer les acteurs avec le script existant avant de choisir ;
  - Creative Center de TikTok : regard manuel d'abord, pas de code.
- **Pérennité** : par pattern, dates de première et dernière apparition, nombre de créateurs distincts, plateformes. Durable = plusieurs créateurs sur plusieurs mois. Tendance = rafale courte.
- **Grille de patterns** : regrouper les valeurs proches pour le calcul statistique (viser 15 à 20), garder les étiquettes fines comme description. Proposition de regroupement à valider par Romain.
- **Coûts** : analyses par `claude -p` sur l'abonnement quand c'est possible.
- **Base de savoir** : format de fiche (frontmatter fixe + texte), index régénérés, script de validation, consignes de navigation dans `CLAUDE.md`.
- **Multi-comptes** : pertinence, angles, annonceurs et mots-clés sortent du code et passent en configuration de compte.
- Tâche planifiée réinstallée avec chemins relatifs, journal et code de retour vérifiable.

### Lot 3 — Hooks et scripts (J5 à J10)

- **Juge de hooks calibré** : sur des paires de hooks d'un même créateur (un gagnant, un flop), mesurer si un modèle retrouve le gagnant. C'est aussi le benchmark des modèles (candidats via `claude -p` et OpenRouter). Sans avance nette sur le hasard, le tri reste humain.
- **Tournoi de hooks** : 20 à 30 hooks par sujet, tri par le juge puis par Romain. Le hook est séparé du corps du script.
- **Benchmark de rédaction** : plusieurs modèles, mêmes sujets, classement à l'aveugle par Romain.
- **Voix** : fichier « voix Romain » tiré d'environ 10 minutes de transcription de lui qui parle ; vraies transcriptions orales en exemples.
- **Garde-fous** : conservés. Ajustements : longueur en fourchette par format, banque de vrais chiffres fournie au modèle.
- Générateur déverrouillé : sous-cibles et répartition en configuration de compte.
- Premiers scripts face caméra, un lot par cible.

### Lot 4 — Boucle, montage, Instagram (J10 à J14)

- **Bilan hebdomadaire automatique** : lit le registre, compare par étiquette, applique la règle du nombre minimum de posts, propose le plan de la semaine suivante, écrit ce qu'il a appris dans le savoir du compte.
- **Montage** : composition générique pilotée par `plan.json`, lui-même généré depuis le script ; deuxième vidéo face caméra comme preuve. Objectif : Romain se filme en lisant, le reste part seul.
- **Vidéos automatisées** : voix clonée (plan ElevenLabs payant nécessaire), enregistrements d'écran de l'app, montage images + voix + sous-titres.
- **Instagram** : publication et lecture des stats par l'API pour le compte Kairn. Avancé si le client Instagram signe.

## 6. Ce que le plan doit contenir

Pour chaque lot : tâches ordonnées, fichiers touchés, dépendances, coût estimé des appels payants, ce qui demande une action de Romain, critère de fin vérifiable, risques. Le lot 0 est détaillé jusqu'aux commandes. Une section « Désaccords » si le code contredit ce cadrage. Une section « Questions pour Romain ».

## 7. En attente côté Romain

- Fin de la refonte de l'UI (1 à 2 jours).
- Création des comptes Instagram Kairn.
- Copie de La Pie et de `voix-off-bd` sur le disque dur.
- Clés Unsplash (production) et Pexels.
- Accès à l'API Meta Ad Library (confirmation d'identité à prévoir).
