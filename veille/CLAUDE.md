# kairn-veille — mémo de reprise

Ce fichier suffit à reprendre le projet sans l'historique des conversations. Le détail
technique vit dans `README.md` ; ici : le pourquoi, les seuils, le calibrage et l'état.

> Emplacement : `kairn/contenu/veille`. Dépôt git unique à la racine `kairn/contenu`
> (avec `studio/` et `commun/`). L'app Kairn est séparée dans `kairn/code` (ne pas y toucher).

## Objectif

Outil CLI de **veille concurrentielle** pour Kairn (apprentissage / mémorisation). Il
collecte des contenus d'acteurs proches, garde ceux qui réussissent, en extrait hook, angle,
promesse, cible, CTA (et pour la vidéo le découpage, la structure, le rythme). **Il ne
rédige aucun contenu** : il trouve, classe et décompose des angles. Deux sources partagent le
tri, la liste fermée d'angles et le rapport, pour être comparées.

## Sources et critère « gagnante »

- **Publicités Meta** (`lib/sources/meta-ads.mjs`), jugées sur la **durée de diffusion** :
  gagnante si **≥ 60 j**, ou **≥ 30 j avec ≥ 3 variantes** ; campagnes terminées comptées sur
  leur durée totale. Au-delà de **365 j** sans variantes ni portée **≥ 100 000**, marquée
  « permanente, signal faible » et classée après les autres.
- **TikTok organique FR** (`lib/sources/tiktok.mjs`), jugé sur la **surperformance face au
  créateur**, en trois temps (`tiktok.surperformance`) :
  1. likes / moyenne de likes du créateur : **≥ 10×** = gagnante ; **< 3×** = écartée, sauf
     **repêchage** si vues ≥ abonnés ;
  2. filtre grossier gratuit entre les deux : vues ≥ abonnés, ou ≥ 50 000 vues pour un compte
     < 5 000 abonnés ;
  3. médiane des vues des 10 dernières vidéos (cache 30 j, `donnees/medianes-tiktok.json`,
     25 max/exécution) : gagne à **≥ 5×** cette médiane.

  Classement et choix des 8 analysées (`gagnantesMax`) sur la **marge au-dessus du seuil de
  chaque base** (×20 likes pour un seuil de 10 vaut ×10 vues pour un seuil de 5).

## Décisions de calibrage (et pourquoi)

- **Le filtre grossier ne passe pas en premier** : les vues d'un compte moyen/gros restent
  normalement sous ses abonnés ; en tête, il écarterait leurs surperformances avant tout calcul.
- **Repêchage via la moyenne de likes, pas la médiane** : la moyenne est calculée sur toute la
  carrière ; un ancien succès la gonfle et ferait écarter une vraie surperformance récente.
- **Deux actors Apify pour Meta** : `igolaizola/facebook-ad-library-scraper` (économique,
  principal, 0,00075 $/pub + 0,0075 $/recherche) et `apify/facebook-ads-scraper` (officiel,
  0,0058 $/pub) en **secours automatique** (échec, délai 8 min dépassé, ou vide inattendu après
  une recherche déjà fructueuse — `donnees/recherches-fructueuses.json`). Recouvrement mesuré au
  **24/09/2026 : 94,2 % des pubs, 96,3 % des gagnants**, sans écart de champ. L'officiel est le
  seul à retrouver une pub par son identifiant.
- **TikTok : `apidojo/tiktok-scraper` ne sert qu'à récupérer le fichier vidéo** (0,0003 $) :
  comparé à `clockworks`, seulement **4 % de vidéos en commun** et **aucune stat de créateur**.
  Découverte, likes et médianes viennent donc de `clockworks`.
- **Commentaires : `scrapeforge/tiktok-comments-extractor`** (0,0005 $/commentaire, **-60 %** vs
  `clockworks/tiktok-comments-scraper` à 0,00125 $), `clockworks` en **secours automatique** (échec
  ou vide inattendu). Choisi après comparaison du catalogue Apify le **29/09/2026** : schéma d'entrée
  identique à clockworks (`postURLs`/`commentsPerPost`/`maxRepliesPerComment`), champs équivalents
  (texte, `diggCount`, date, `replies`), 30 commentaires triés par likes rendus au test. Les moins
  chers écartés : `apidojo`/`epctex` **plafonnent à 10 commentaires/vidéo** ; `novi`/`xtdata`
  (0,0003 $) imposent un plafond de run **≥ 3 $** qu'un compte Apify **gratuit** ne peut pas réserver.
  Détail dans `docs/arret-a-commentaires.md`. Sortie ramenée à la forme commune par
  `depuisCommentaire` (`lib/sources/tiktok.mjs`) : l'aval (paroles, banc) est inchangé.
- **Mots-clés isolés retirés au profit d'expressions** : `retenir`, `mémoriser`, `oublier`,
  `flashcards`, `révision` mesurés puis retirés le 24/09 (trop bruités seuls) ; remplacés par des
  expressions (voir `donnees/mots-cles.json`, champ `note`).
- **Critère de pertinence versionné** (`CRITERE_VERSION` dans `lib/pertinence.mjs`) : le réviser
  fait **retrier tous les messages** à l'exécution suivante.
- **Cache des recherches : 3 jours** (`donnees/recherches/`) — au-delà, les URL de média signées
  expirent.

### Seuils (config.json)

- `selection` : `joursMin 60`, `joursMinAvecVariantes 30`, `variantesMin 3`, `joursPermanente 365`,
  `porteeForte 100000`, `filtrePertinence true`.
- `exploration` mots-clés : `seuilPromotion 0.30`, `seuilRetrait 0.10`, `seuilSaturation 0.10`,
  `sondePubs 20`, `vagueTaille 10`, `budgetSondeUsd 0.5`.
- `analyse` : `modele claude-sonnet-5` (effort `medium`), `modeleTri claude-haiku-4-5`,
  `maxPubsParExecution 15`. TikTok `gagnantesMax 8`, `commentairesParVideo 30`.

## Fréquences

- `sources.tiktok_organique.frequenceJours = 7`, `sources.meta_ads.frequenceJours = 14`.
- **TikTok en pause** (`sources.tiktok_organique.active = false`, décision 29/09) le temps du pilote
  du moteur, pour réserver le quota Apify gratuit au pilote ; la source resservira à la découverte
  de comptes. **Meta reste active.** Réactiver = repasser `active: true`.
- Tâche planifiée hebdomadaire (1 j de tolérance) : TikTok à chaque passage, Meta un sur deux.
- `--sources …` force des sources précises ; `--forcer` les force toutes.

## Comptes et annonceurs suivis (config.json)

- **Pays** : `FR`, `US` (TikTok : `FR`). `pageId` obligatoire aux `US` (sinon homonymes).
- **Annonceurs Meta** : Speechify, Headway, Blinkist, Imprint, Quizlet (avec `pageId`),
  Readwise, Knowt (US, sans `pageId`).
- **Comptes TikTok** : robin.stud, farida_autrice, appinglish, hola_en_francais, betheone00,
  mrmalalenglish, erina..smr, tresor.english.

## Coûts mesurés (`donnees/couts.json`)

Plafond **5 $/exécution** (`couts.plafondUsdParExecution`), Apify + Claude + Groq.

| Date | Apify | Claude | Groq | Note |
|---|---|---|---|---|
| 2026-09-24 | 2,47 | 0,94 | 0,04 | collecte officielle, comparaison actors, tests, 1er rapport |
| 2026-09-24 | 0,71 | 0 | 0 | exécution interrompue (bug tri : emoji coupé), collecte payée |
| 2026-09-24 | 0 | 0,51 | 0,02 | — |
| 2026-09-25 | 1,07 | 0,43 | 0,01 | — |

Estimations moyennes par unité (`couts.estimationsUsd`, pour le dry-run) : vidéo Meta 0,042 $,
image 0,01 $, texte 0,008 $, tri/message 0,0003 $, vidéo TikTok 0,10 $, carrousel TikTok 0,04 $,
commentaires/vidéo 0,004 $.

## Chemins, environnement, tâche planifiée

- **Multi-projets (moteur)** : tout ce qui est propre à une niche vit sous `projets/<nom>/` (`config.json`
  = ex-`moteur/config.json`, `donnees/` = ex-`donnees/moteur/`, `rapports/` = grilles, arrêt A, grosse
  passe, bibliothèque). `--projet <nom>` sur `moteur/banc.mjs` et `veille.mjs scripts`, « kairn » par
  défaut (`moteur/lib/projet.mjs`). Générateur de scripts propre à kairn (`projets/kairn/kairn.json`).
  La veille concurrentielle (Meta/TikTok : `config.json`, `donnees/`) reste mono-projet (kairn seul).
- **Racine** = dossier du script (`import.meta.dirname` / `dirname(fileURLToPath(...))`) : tout
  est résolu relativement, le projet est déplaçable.
- **Clés** : partagées dans **`../commun/.env`** (ANTHROPIC_API_KEY, APIFY_TOKEN, GROQ_API_KEY,
  META_ACCESS_TOKEN). Un `.env` local optionnel surcharge ; une variable d'environnement déjà
  posée (tâche planifiée) prime sur tout. Voir `lib/config.mjs` (`chargerEnv`). L'app `kairn/code`
  garde son propre `.env`.
- **Chemins fiche/archive stockés en relatif** dans `donnees/historique.json` et
  `donnees/gagnants/*.json`, résolus en absolu à la lecture (`lib/historique.mjs`, `absoudre`) :
  l'historique reste valide si le dossier est déplacé.
- **Tâche planifiée Windows `kairn-veille`** : la (ré)installer en **PowerShell administrateur**
  depuis ce dossier — `powershell -ExecutionPolicy Bypass -File scripts\installer-tache.ps1`
  (S4U, sans session). `scripts/planifie.cmd` fixe le `PATH` et écrit un journal dans
  `donnees/journaux/`. Le script recalcule ses chemins depuis son propre emplacement.

## État et à faire

- **Moteur de hooks — Phase 0 (benchmark) CLOSE** (voir `docs/rapport-benchmark.md`). Code du banc
  dans `moteur/` (réutilisable au pilote). Gagnants par tâche : **T1 luna**, **T2 qwen-vl images (a)**,
  **T3 qwen-omni** (verbatim réinjecté du Groq au pilote), **T4 gemini-flash Flex** ; secours T2 gemini-flash,
  T3 sonnet. Sonnet 5.5 réservé au pilote (grille passe 1 + synthèse). Banc réel **3,95 $** ; grosse passe
  projetée **~15–18 $** (coût dominé par Apify/Groq, pas les modèles). Correctifs déjà en place (framesT3,
  comptage des échecs, retry format, disjoncteur, palier Flex Gemini + reasoning obligatoire, mono-fournisseur
  Qwen).
- **Phase 1 pilote — Arrêt C ATTEINT / chaîne complète validée** (`docs/rapport-pilote.md`, STOP ; décisions
  30/50 et patterns à Romain). Créateurs : **robin.stud + mrmalalenglish + tresor.english** (2 langues = 1er
  test de réplication, **non concluant**). Faits : filtre §4.2, collecte (148 contenus), niveaux 1-4, grille
  **v2 validée** (`projets/kairn/rapports/grille-v2.md` : hook 12 / sujet 14 / structure 11 / format 9 + **5e axe traits**
  multi-étiquettes), passe 2 (classement 5 axes, **gemini-flash retenu** vs Luna 124/79 face à Sonnet),
  calcul des lifts par créateur/axe/**trait intra-créateur**, hook×sujet, déclinabilité, 30 vs 50 (→ 50).
  **Coût Phase 1 : 3,95 $** (Apify 1,83 / Groq 0,34 / modèles 1,78), ~0,03 $/contenu. Code pilote dans
  `moteur/lib/` (`filtre`, `performance`, `niveau0`, `classement`, `reinjection`, `grille`, `passe2`,
  `calcul`, `rapport-c`, `arret-a`, `pilote`) + commandes banc `filtre`/`collecte-pilote`/`niveau1..4`/
  `grille`/`passe2`/`arret-a`/`arret-c`. Grille validée locale : `projets/kairn/donnees/grille-validee.json`.
  Correctifs en route : disqualification format (banc→pilote), reinjection T3 (`_video`), Sonnet 5.5 reasoning
  + digest trimé, **emoji coupé** (demi-surrogate → JSON rejeté par le fournisseur) au digest passe 2.
- **À implémenter avant la grosse passe** (dans `docs/arret-b-pilote.md`) : (1) correctif **apidojo** (cap
  ~10/run → lots de ≤ 10 URL, ~3,75 $ économisés sur 1000 vidéos) ; (2) **2 modèles Groq en parallèle**
  (large-v3 + turbo, quotas séparés 28 800 s/j) + pause/reprise → transcription grosse passe **~1,5 j** au
  lieu de ~3 j ; (3) **durcir le 2e regard** (mrmal 26 % de désaccord pré-filtre/N1). Reprise sans perte ni
  double paiement **prouvée par test** (cache). Comparaison **turbo vs large-v3** faite (turbo ~= qualité,
  plus rapide, dédoublonner l'ouverture).
- **Prochaine étape (après validation grille) : passe 2 (classement) + calcul du lift → Arrêt C** (rapport
  pilote), puis recollecte J+7 (§8) décalée.
- **Quota Apify (plan gratuit) : 5 $/mois d'usage plateforme, renouvelé le 3 de chaque mois** (cycle
  courant 03/09 → 02/10/2026 ; **prochain crédit le 03/10/2026**). Conso au 29/09 : **~2,58 $ / 5 $**.
  Trois points : (1) les actors imposant un plafond de run ≥ 3 $ (`novi`, `xtdata`) sont **refusés
  (HTTP 402)** en gratuit ; (2) le **pilote reste en gratuit** — part Apify **≈ 2 $** (filtre comptes
  ~1 $ + téléchargements + commentaires ~0,45 $ + recollecte J+7), **à chiffrer précisément au dry-run
  de l'Arrêt A du pilote**, en comptant ce que la **veille hebdo** consomme sur le même quota ;
  (3) seule la **grosse passe ~15–18 $** (tous postes, `docs/rapport-benchmark.md`) dépasse un cycle
  gratuit → l'étaler sur plusieurs mois ou passer à un plan payant.
- **API officielle Meta** (`lib/meta.mjs`, `ads_archive`) prête mais **non branchée** :
  `sourceUE: "auto"` ne s'en sert que si `META_ACCESS_TOKEN` est défini (vide aujourd'hui).
  L'activer donnerait une collecte UE gratuite.
- **Robustesse de l'analyse** : le 24/09, Sonnet a renvoyé une fois un `angle` hors énumération
  (1 échec sur 15). À surveiller / durcir (retry ou contrainte plus stricte du schéma).
- **Bug historique corrigé à surveiller** : une exécution du 24/09 s'est interrompue sur un
  « emoji coupé » au tri, collecte payée pour rien.
- **Sécurité repo** : ce `CLAUDE.md` contient des notes internes (coûts, calibrage). Le dépôt
  `kairn/contenu` est **privé**. S'il devait devenir public/portfolio, sortir ce fichier du dépôt
  (gitignore) et repasser le repo au skill `cleanrepo`.

## Projet images-ia (format « images IA + voix off »)

- Fiche : `projets/images-ia/fiche.md`. Pipeline `node moteur/banc.mjs format --projet images-ia`.
- **Arrêt 1 passé et grille validée le 04/10/2026** (`projets/images-ia/rapports/arret-1.md`,
  `grille-validee.md`). Coût cumulé ~3,3 $ (Apify 2,04 / OpenRouter ~1,3),
  plafonds 8 $ / 9 $. Clé Apify dédiée `APIFY_TOKEN_IMAGES_IA` (pas de repli sur celle de la veille).
- **Décisions du 04/10 (après Arrêt 1)** : (1) rythme — un essai pHash (recadrage central, 4 img/s,
  plateaux) puis méthode hybride (planches numérotées de 24 images + modèle vision, du moins cher au plus
  cher) : **rien ne passe < 20 % sur les 5 vidéos manuelles** (pHash −53 % sur monsieur_pourquoi, Luna
  meilleur modèle à +26 %) → comptages manuels = référence, pHash publié « non fiable » (coût 0,13 $,
  `rapports/etalonnage-rythme.md`, `etalonnage-rythme-vision.mjs`) ; (2) démarrage rapide durci (une des
  10 premières vidéos ≥ médiane des 30 dernières) → **toujours 12/12** : ces comptes ont démarré au
  niveau de leur médiane actuelle ou au-dessus (plusieurs ont décliné depuis).
- **Arrêt 2 passé et rapport validé le 04/10/2026** (`rapports/rapport.md`, lignes rédigées dans
  `notes-arret2.json` ; code `moteur/lib/format-suite.mjs` + `format-rapport.mjs`). Coût total ~6,3 $
  (Apify 2,98 / OpenRouter 3,33). Rythme : comptages manuels = référence (pas de passe Luna). Vidéos
  supprimées (dérivés gardés). Référence scripts : `rapports/reussites-transcriptions.md` (20 plus forts lifts).
- **Vérification auto des images (06/10/2026)** : `production/verifier-images.mjs` + `lib/verification.mjs`, Claude
  headless (`claude -p`, abonnement : ANTHROPIC_API_KEY retirée de l'env de l'enfant), mode **ombre** par défaut dans
  `generer-images.mjs` (`--verif ombre|auto|non`), escalade `--refaire` (marches 1-5, essais dans `validation.json`).
  Calibration v2+v3 (`production/calibration/`) : 0 refus raté sur 15, mais 38 faux positifs sur 53 (20 = ailes
  pendantes que Romain tolère, 10 = vrais défauts passés à la validation). Vidéo 4 (seedream-4.5) générée le 06/10.
- **Atelier pie (06/10/2026, `production/atelier-pie/fiche.md` + `atelier.mjs`)** : pie redéfinie, design **V2** (bras dans
  les manches, gants seuls, aucune aile, trench fermé, plastron blanc dans le V du col). Refs `tests-modeles/refs/`
  `ref-34`, `ref-34-gauche`, `ref-profil` (anciennes dans `refs/archive/`). Blocs v2 dans `blocs-communs.md` (scènes
  balisées `[DÉCOR]` / `[FOND UNI]` / `waist-up`, lues par `lib/scenes.mjs`), vérif **grille v2** (`lib/verification.mjs`,
  `--design v1` pour recalibrer l'ancienne pie ; ailes pendantes = refus, `validation.json` v2/v3 reclassés). Arrêt 3
  atteint, pie validée sur 4.5 / 4.0 / Flash (préférence Flash, 4.5, 4.0). Retour arrêt 3 appliqué : vérif à **deux
  niveaux** (bloquant = escalade ; mineur = noté), cadrage large sans « ½ hauteur » ni waist-up, zoom lent vers le
  visage sur la dernière image au montage (`zoomVisage` 1,3, visage localisé par Claude), règle « pas de gestes fins »,
  scripts qui échouent bruyamment (vérif relancée 3× avec délai). Accord vérif/Romain 86/92 (93 %,
  `calibration/verif-2026-10-06-20-06.md`). **Vidéo 4 refaite** (arrêt 4, 06/10) : 18 scènes régénérées (`--refonte`),
  vérif 15 OK / 3 refus (10, 13, 22). Validation Romain : refus 01, 06, 07, 10, 13, 19, 22, 23 → règles ajoutées
  (images 1-3 et dernière : tout défaut visible bloquant ; bloquants objet incohérent / meuble incomplet / personnage
  en trop), scènes réécrites, `--refaire` (marche 1) : vérif 7 OK, 22 encore refusée (enseigne « SYMENS »).
  Accord vérif/Romain : vidéo 4 24/26, vidéos 2-3 63/68. 22 : marche 3 refusée (« EXIT »), repli marche 5 = image 06.
  **Vidéo 4 montée** (06/10, `video-04-resiliation/sortie/coupe.mp4`, 65,4 s, sans musique : aucune piste sur le disque,
  les vidéos 1 à 3 n'en avaient pas non plus ; `musique.volumeDb` passé à −23 dB). Quota 4.5 : 87/200.
  Sous-titres réduits (taille 86, contour 7, hauteur 0,64) le 07/10. **Vidéo 4 validée par Romain le 07/10/2026**
  (musique ajoutée par lui dans TikTok à la publication).
- **Vidéo 5 (retard d'avion, seedream-4.0) : premier test de la vérif en mode auto (07/10/2026)**. `--verif auto` :
  plafond `--essais-max 3` (initiale comprise, le dernier essai change de marche), images traitées 3 en parallèle,
  replis faits en fin d'exécution ; marche 2 sans waist-up (pie en pied, plus grande) ; règle §4 « aéroports » ajoutée.
  Résultat : 20/25 OK du premier coup, 9 régénérations, 1 repli (03 ← 15), 34 images de quota 4.0 (124 restantes).
  Planche avec bilan, historique des essais et champ « décision de la vérif » (exporté : `decisionVerif`, `noteVerif`).
  Choix de Romain sur la planche : essais 03-v2, 17-v1 et 21-v1 retenus (`retenir-essai.mjs`, refus trop sévères).
  **Vérif recalibrée le 07/10** (`lib/verification.mjs`) : image propre et lisible, **test des 1,5 s** (un défaut qu'on ne
  remarque pas en 1,5 s est rétrogradé en mineur, y compris sur les images strictes), garde-fou des justifications,
  code « autre » jamais bloquant. Rejeu sans régénération (`verifier-images.mjs`, attendus dans
  `calibration/attendus-video-05-retard-avion.json`) : **34/34** d'accord avec Romain (ancienne grille 27/34).
  **Vidéo 5 montée** le 07/10 (`video-05-retard-avion/sortie/coupe.mp4`, 68,8 s, 25 images, 0 écartée, sans musique).

## Commandes

```bash
npm test                          # tests unitaires (node --test)
node veille.mjs --dry-run         # aucun appel payant : volumes et coûts estimés
node veille.mjs --collecte-seule  # collecte (payante), sélection, estimation, arrêt
node veille.mjs                   # collecte, tri, analyse, rapport
node veille.mjs --sans-analyse    # rapport sur la collecte, sans appel à Claude
```
