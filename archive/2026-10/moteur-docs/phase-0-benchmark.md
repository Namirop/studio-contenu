# Moteur de hooks — Phase 0 : benchmark coût/qualité

Consigne pour Claude Code, à exécuter dans `studio-contenu/moteur`.
Contexte stratégique : `docs/moteur-hooks-brief.md` (à lire, **ce n'est pas une liste de tâches**).
Cette fiche est la seule consigne de la phase. Elle s'arrête à trois arrêts (§8) : ne pas les franchir sans le go de Romain.

---

## 1. Objectif

Choisir, **tâche par tâche**, le modèle et le mode d'entrée les moins chers dont la qualité suffit, sur un jeu de 20 contenus figé.

Livrables : un rapport chiffré, un fichier de jugement aveuglé, une projection du coût de la grosse passe (1 000 contenus).

Le code du banc n'est pas jetable : collecte, extraction d'images, appels modèles, compteur de coûts et cache seront réutilisés tels quels par le pilote. Pas de code du moteur au-delà (pas de lift, pas de taxonomie, pas de synthèse).

## 2. Hors périmètre (décidé, ne pas rouvrir)

- **Comparaison d'outils de collecte** (autres actors Apify, yt-dlp, API tierces, dépôts GitHub) : non. `clockworks` + `apidojo` sont déjà mesurés, et le gain possible sur la grosse passe est inférieur à 1 $. On **vérifie** seulement que la collecte donne ce dont le moteur a besoin (§5).
- **Transcription** : Groq uniquement. Comparer `whisper-large-v3` et `whisper-large-v3-turbo` sur les 20 contenus (quelques centimes). Rien d'autre : le poste pèse ~1 $ sur la grosse passe.
- **Classement dans une grille** : la grille n'existe pas encore (elle naît en passe 1 du pilote). Le banc teste la **description structurée** ; le classement sera testé au pilote, relancé sur les descriptions stockées.
- **Synthèse (niveau 5)** : non testable sans données. Hors banc.
- Ne pas toucher à `veille.mjs`, à la tâche planifiée `kairn-veille`, ni aux sections existantes de `config.json`. La veille hebdomadaire doit continuer à tourner sans changement.

## 3. Emplacement et configuration

- Code : `moteur/moteur/` (point d'entrée `moteur/banc.mjs`).
- Config propre à la niche : `moteur/projets/kairn/config.json` (niche, comptes, sous-niches, plafonds). Rien de propre à Kairn en dur dans le code (brief §12).
- Données brutes : `moteur/projets/kairn/donnees/` — métadonnées, transcriptions horodatées, images extraites, sorties brutes des modèles, coûts. Tout est conservé (on doit pouvoir relancer un modèle sans repayer la collecte).
- Fichiers vidéo : conservés pour les 20 contenus du jeu jusqu'à la fin de la phase, supprimés ensuite. Le pilote les supprimera après extraction.
- Réutiliser `lib/config.mjs` (`chargerEnv`) et les chemins relatifs à la racine du script, comme le reste de la veille.

## 4. Sécurités de coût (obligatoires, avant tout appel payant)

**Clé dédiée** dans `../commun/.env` : une seule, `MOTEUR_OPENROUTER_API_KEY` (créée avec une limite de crédit à 5 $). Tous les modèles — Haiku, Sonnet, Luna, Gemini — passent par OpenRouter. `MOTEUR_GEMINI_API_KEY` **seulement si** l'arrêt A constate qu'OpenRouter ne sert pas l'entrée vidéo native de Gemini. Le socle (garde-fous, compteur, cache, disjoncteur) doit tourner et être testé **sans aucune clé modèle** ; la clé n'est exigée qu'au premier appel payant, avec un message clair si elle manque. **Jamais de repli** sur `ANTHROPIC_API_KEY` ni sur une clé de l'app.

**Côté code** :

- `--dry-run` par défaut : volumes, tokens estimés et coût par colonne, sans aucun appel payant. `--emettre` explicite pour dépenser.
- Plafond dur du banc : **5 $** tout compris (Apify + Groq + modèles). Plafond par exécution et par jour dans `projets/kairn/config.json`.
- Compteur `projets/kairn/donnees/couts.json`, séparé de celui de la veille, mis à jour **après chaque appel** avec le coût réel, pas l'estimation : usage accounting d'OpenRouter par appel (coût renvoyé dans la réponse), Groq à la durée, Apify au coût du run. Reprendre la **structure** de `lib/budget.mjs` mais **pas** `coutClaude` (ses multiplicateurs de cache sont propres à Anthropic, faux ailleurs).
- Disjoncteur : arrêt immédiat si le coût réel d'une étape dépasse de plus de 50 % son estimation, ou si une même requête échoue plus de 3 fois.
- Cache idempotent : clé = contenu + modèle + mode d'entrée + version du prompt. Un appel réussi n'est **jamais** repayé ; une reprise après arrêt repart où elle s'est arrêtée.
- Verdicts, sorties et coûts persistés au fil de l'eau (leçon Kairn : deux crashs ont coûté 0,74 $ faute de persistance).

**Côté fournisseurs** : c'est Romain qui pose les limites mensuelles. Rendre à l'arrêt A la liste exacte des réglages à faire (console, clé, montant proposé).

## 5. Jeu de test et vérification de la collecte

### 5.1 Vérifier la collecte (pas de comparaison)

Sur les 2 créateurs principaux du jeu, collecter le profil complet via `clockworks` :

- obtient-on bien les 50 derniers contenus, **carrousels inclus** ?
- tableau champ × taux de remplissage : vues, likes, commentaires, partages, **enregistrements**, durée, date et heure, légende, hashtags, son original ou non, carrousel ou vidéo, nombre d'images, abonnés ;
- les vidéos **épinglées** sont-elles identifiables ? (elles faussent l'ordre et la médiane) ;
- coût réel par contenu ;
- téléchargement `apidojo` : taux de succès, et les images des carrousels sont-elles récupérables ?

Tout champ manquant ou vide à plus de 10 % est **bloquant** et remonte à l'arrêt A.

### 5.2 Composer le jeu (20 contenus, figé)

- 2 créateurs principaux (CC propose, parmi les comptes suivis, les deux qui ont le plus de contenus et le plus d'écart entre réussites et flops) : 8 contenus chacun, 4 nettement au-dessus de leur médiane, 4 nettement en dessous. Plus 4 contenus d'autres créateurs.
- Couverture obligatoire : au moins 4 carrousels, 3 vidéos sans visage, 3 avec texte incrusté dès la première seconde, 2 sans parole (musique seule), 2 avec au moins 3 plans dans les 3 premières secondes, 3 vidéos enregistrées par Romain (il fournit les URL).
- Âge de chaque contenu : **les flops doivent avoir au moins 7 jours ; pas d'âge minimum pour les réussites** (vues stabilisées).
- Figé dans `projets/kairn/donnees/jeu-banc.json`, avec pour chaque contenu la raison de son inclusion. Le jeu ne change plus après l'arrêt A.

## 6. Tâches et candidats

**Règles communes** :

- Identifiants **épinglés** (jamais d'alias `latest`), prix et modalités acceptées (image, vidéo, audio) vérifiés sur le catalogue réel. Écart de prix de plus de 5 % avec la fiche : bloquant.
- Reasoning coupé, sauf pour un candidat qui ne rend rien sans ; dans ce cas, le signaler.
- **Même budget de sortie maximum** pour tous les candidats d'une tâche. Une sortie tronquée ou hors schéma = échec. Un seul échec de schéma sur le jeu disqualifie le candidat pour la tâche (leçon DeepSeek).
- **Indisponibilité ≠ échec de format.** Timeout, 429, surcharge, erreur serveur : ce sont des indisponibilités, elles **ne disqualifient pas** (on réessaie). Seul un **échec de format/schéma** disqualifie. En cas d'indisponibilité répétée d'un palier (ex. Gemini Flex), relancer sur le palier Standard et le **noter au rapport avec l'écart de prix**.
- Mêmes prompts pour tous les candidats d'une tâche. Prompts versionnés dans `moteur/prompts/`.
- Tout ce qui se calcule se calcule en code, pas par le modèle : débit de parole (mots/s depuis les horodatages Groq), durée, nombre d'images, présence d'une question dans les 3 s si la transcription suffit, **nombre de plans sur 0–3 s et coupes par minute** (par la détection de plans, jamais demandés aux modèles ; la grille or vérifie le détecteur).
- Extraction et planches d'images : réutiliser `video/analyser_video.py` et `video/planche.py` (même vendor, même ffmpeg), en n'ajoutant que les paramètres manquants (grille 3×3, 512 px, 3 images/s sur 0–3 s, sortie JSON des instants). Ne pas réécrire l'extraction en JS.

Les candidats ci-dessous sont un point de départ. CC peut en ajouter **un** par tâche s'il trouve sur le catalogue un modèle nettement moins cher qui accepte les bonnes modalités, en le justifiant à l'arrêt A.

### T1 — Hook verbal et structure (niveau 1)

Entrée : transcription horodatée + légende (+ image de couverture). Pour un carrousel : texte des slides (lu sur les images par le même modèle si nécessaire) + légende.

Sortie JSON : premiers mots prononcés, promesse en une phrase, hook décrit librement en une phrase, **sujet** en quelques mots (séparé du hook : « N techniques illégales pour X » a un hook et un sujet), structure du script en étapes, seconde où la promesse est tenue, **`dans_niche`** (oui / non / partiel) et **`sous_niche`** (langues / révision / autre) jugés depuis la transcription + la légende par rapport à `niche.description` de `projets/kairn/config.json`. Ce champ est étiqueté aussi dans la grille or ; au pilote, il servira à ne lancer les niveaux 2–3 que sur les contenus dans la niche.

Candidats : `anthropic/claude-haiku-4.5` (référence), `openai/gpt-5.6-luna`, `google/gemini-3.7-flash`.

### T2 — Les 3 premières secondes (niveau 2)

Trois modes d'entrée, à comparer entre eux autant qu'entre modèles :

- **a)** images séparées à 3 images/s sur 0–3 s (9 images, 512 px de large) + transcription 0–3 s ;
- **b)** les mêmes 9 images en **une seule mosaïque 3×3** + transcription 0–3 s (moins de tokens image) ;
- **c)** extrait 0–3 s en vidéo native, son compris (candidats Gemini uniquement).

Sortie JSON : visage à l'écran sur la première image (oui/non), texte incrusté **verbatim** avec son instant d'apparition, cadrage, hook visuel décrit en une phrase. (Le nombre de plans sur 0–3 s n'est pas demandé au modèle : il vient de la détection de plans.)

Candidats : Haiku 4.5 (réf.) en a et b, Luna en a et b, Gemini 3.7 Flash en a, b et c. Ajouts (arrêt A) : `qwen/qwen3-vl-32b-instruct` en a et b (vision ~1,9× moins chère que Luna en entrée, pas de taxe reasoning) ; `qwen/qwen3.8-omni-flash` en c (le non-Gemini le moins cher qui lit vidéo + son).

Carrousels : la première slide seule, mêmes champs sauf nombre de plans.

### T3 — Décomposition complète (niveau 3)

Sur **10 contenus seulement** : 4 réussites et 4 flops des créateurs principaux, 2 carrousels.

Sortie JSON : chronologie plan par plan (début, fin, ce qu'on voit, ce qu'on entend, texte à l'écran), gabarit abstrait seconde par seconde, hypothèse sur ce qui retient ou fait décrocher. Le rythme de montage (coupes par minute) est **calculé par la détection de plans**, pas demandé au modèle.

Candidats :

- `anthropic/claude-sonnet-5` (réf.) : images à **1 image / 2 s, 60 max**, + transcription complète ;
- Gemini 3.7 Flash en vidéo native, son compris ;
- `google/gemini-3.1-pro-preview` (le Gemini de gamme supérieure) en vidéo native ;
- Luna : images à **1 image / 2 s, 60 max** (même cadence que Sonnet) + transcription.
- Ajout (arrêt A) : `qwen/qwen3.8-omni-flash` en vidéo native, son compris (le non-Gemini le moins cher qui lit vidéo + audio).

Cadence et plafond d'images **identiques pour Sonnet et Luna** (`analyse.t3` dans `projets/kairn/config.json`).

Vérifier aussi comment le coût d'une vidéo native est compté (tokens par seconde, résolution choisie) et le rapporter.

### T4 — Commentaires (niveau 4)

Entrée : 30 commentaires pour chacun de 8 contenus du jeu (réutiliser ceux déjà collectés par la veille si possible).

Sortie JSON par commentaire : `question_app` (c'est quoi l'app, où la trouver), `intention_niche` (veut apprendre, question sur la méthode), `reaction` (émotion, blague, sans lien), `hors_sujet`. Plus, par contenu, 3 citations de spectateurs réutilisables pour écrire un script.

Candidats : Haiku 4.5 (réf.), Luna, Gemini 3.7 Flash.

## 7. Vérité terrain et jugement

**Grille or, remplie par Romain avant de voir la moindre sortie.** CC la prépare à l'arrêt A dans `projets/kairn/donnees/or-a-remplir.md` : les contenus du jeu, avec lien, et pour chacun les champs vérifiables : premiers mots, texte incrusté sur 0–3 s (verbatim), visage sur la première image, nombre de plans sur 0–3 s, promesse en une phrase, `dans_niche` et `sous_niche`.

**T4 (commentaires) — vérification post-émission** (décidé à l'arrêt A, faute de temps pour pré-étiqueter) : au lieu d'un gold de 60 commentaires étiquetés à l'avance, Romain vérifie **après l'émission** les catégories rendues par les candidats. CC présente chaque commentaire avec les étiquettes des 3 candidats ; accords confirmés en bloc, désaccords arbitrés par Romain. Nuance assumée : léger biais de confirmation vs un gold aveugle, limité en se concentrant sur les désaccords.

**Score automatique** sur les champs or : exact / partiel / faux, et **invention** (texte, visage ou événement absent du contenu) comptée à part.

Pour le **texte incrusté**, le score porte sur le texte **principal** (hook/titre, mots enseignés) ; le texte **secondaire** (noms sur maillots, @compte, texte de fond des feuilles) est neutre : l'**omettre n'est pas une erreur**, le **rapporter n'est pas une invention**. Les sous-titres automatiques sont traités de même (neutres). Le **`nb_plans_0_3s`** de la grille sert à **caler le seuil du détecteur** (le seuil retenu est celui qui reproduit le comptage manuel de Romain), pas à noter un modèle — les modèles ne comptent pas les plans.

**Jugement aveuglé** pour les champs libres de T1 (hook, structure) et pour T3 :

- fichier `projets/kairn/donnees/jugement-aveugle.md`, colonnes A/B/C/D mélangées **par contenu** ;
- correspondance dans `projets/kairn/donnees/correspondance.json`, jamais affichée ni résumée par CC avant le verdict de Romain ;
- pour chaque sortie, trois cases : exact (oui/non), utile pour écrire un script (oui/non), contient une invention (oui/non) ; puis un classement des colonnes par contenu.

## 8. Règle de décision (écrite avant les chiffres)

Pour chaque tâche, on retient le candidat **le moins cher** qui remplit toutes ces conditions :

- zéro échec de schéma sur le jeu ;
- au plus 1 invention sur les champs or du jeu ;
- score sur les champs or au moins égal à celui de la référence moins 10 points ;
- au jugement aveuglé, pas classé dernier sur plus d'un tiers des contenus, et jugé « utile » au moins aussi souvent que la référence.

Si l'économie projetée sur la grosse passe est inférieure à 2 $ pour une tâche, on garde le candidat le plus fiable, pas le moins cher.

Pour T2, le mode d'entrée fait partie du choix : si la mosaïque (b) tient les conditions, elle l'emporte sur les images séparées (a) à modèle égal.

## 9. Arrêts

**Arrêt A — préparation (dépense ≤ 0,50 $, collecte seulement).**
Rendre : vérification de la collecte (§5.1), jeu proposé avec raisons d'inclusion, catalogue vérifié (ID, prix, modalités), candidats ajoutés éventuels, plan à sec chiffré (appels, tokens estimés, $ par tâche et par colonne), grille or à remplir, liste des limites à poser côté fournisseurs. **STOP.**
Romain valide le jeu, remplit la grille or, pose les limites, donne le go.

**Arrêt B — émission.**
Émettre toutes les colonnes. Rendre : scores automatiques sur l'or, échecs de schéma, coût réel par colonne contre estimation, fichier de jugement aveuglé. **STOP.** Romain juge à l'aveugle.

**Arrêt C — rapport.**
Après le jugement : ouvrir la correspondance, appliquer la règle du §8, rendre `docs/rapport-benchmark.md` :

- par tâche : candidat, mode d'entrée, coût par contenu, coût projeté sur 1 000 contenus, score or, inventions, échecs de schéma, verdict aveuglé, latence (pour info) ;
- le choix proposé par tâche, et ce qu'on perdrait en prenant le suivant moins cher ;
- la projection de la grosse passe par niveau (brief §7), avec et sans Batch, comparée à l'estimation du brief ;
- coût réel du banc, écarts estimé/réel, ce qui a surpris.
  Proposition seulement : la décision revient à Romain.

## 10. Tests

`node --test` sur : extraction d'images (nombre, instants), construction de la mosaïque, calcul du débit de parole, compteur de coûts, cache idempotent (un appel en cache n'est pas refait), disjoncteur (+50 % et 3 échecs). `npm test` de la veille doit rester vert.

## 11. Commits

Petits commits séparés : garde-fous et compteur → collecte et jeu → extraction d'images → tâches T1 à T4 → rapport. Aucun secret ni fichier vidéo dans le dépôt : vérifier `.gitignore` pour `projets/kairn/donnees/` (garder les JSON du jeu et du rapport, ignorer vidéos et images).
