# Arrêt A — préparation du banc (rendu pour validation)

Rendu de l'Arrêt A de la Phase 0 (voir `docs/phase-0-benchmark.md`). **STOP** : rien n'est émis vers
les modèles avant ton go. Dépense engagée à ce stade : **collecte seulement, 0,398 $ Apify** (plafond
0,50 $ tenu). Ce qu'il te reste à faire est listé en fin de document (§8).

---

## 0. Résumé

- Socle (garde-fous, compteur, cache, disjoncteur) en place, 22 tests moteur verts, `npm test` global vert.
- Collecte du jeu faite via `lib/sources/` uniquement (aucun appel Apify ailleurs). **0,398 $** réels.
- Jeu de **20 contenus figé** (`donnees/moteur/jeu-banc.json`) : 8 carrousels + 12 vidéos.
- Catalogue OpenRouter vérifié : **une seule clé suffit** (pas de clé Gemini séparée).
- Plan à sec : le banc émis coûterait **~2,5 $** (modèles + Groq + Apify commentaires), sous le plafond 5 $.
- Grille or à remplir par toi : `donnees/moteur/or-a-remplir.md` (~30 min).

---

## 1. Vérification de la collecte (§5.1)

Profils collectés via `clockworks` (format commun `depuisTiktok`) : @robin.stud, @appinglish, @hola_en_francais + 3 posts de Romain.

**Champ × taux de remplissage** (sur robin.stud 48 + appinglish 10 + hola 12 = 70 contenus) :

| Champ | Rempli | Non nul | Verdict |
|---|---|---|---|
| vues, likes, commentaires, partages | 100 % | 100 % | ✅ |
| **enregistrements** (saves) | 100 % | 100 % | ✅ le signal clé est bien exposé |
| abonnés (créateur) | 100 % | 100 % | ✅ |
| durée | 100 % | vidéos oui, carrousels = 0 | ✅ (0 attendu pour un carrousel) |
| date/heure, légende, son (musicMeta), lien | 100 % | — | ✅ présents |
| **hashtags** (tableau dédié) | robin 71 %, appinglish 90 % | — | ⚠️ **peu fiable**, mais les hashtags sont dans la légende (100 %) → à extraire du texte |

- **50 derniers contenus, carrousels inclus ?** robin.stud **48** ✅, hola **12** (demandé 12), **appinglish n'a rendu que 10** (compte peu actif depuis juillet) — les carrousels sont bien renvoyés (appinglish : 9). ⚠️ voir §3 sur appinglish.
- **Épinglées identifiables ?** ✅ le champ `isPinned` est présent sur les items bruts (aucune épinglée dans nos collectes ; détection de secours par rupture de l'ordre « latest » aussi en place).
- **Coût réel par contenu** : 0,2741 $ / 73 contenus = **0,00375 $/contenu** (conforme au prix clockworks 0,0037).
- **Téléchargement apidojo** : **12/12 vidéos récupérées, 0 échec** → 10 en direct apidojo (**83 %**), 2 par secours clockworks (100 % avec secours).
- **Images de carrousels récupérables ?** ✅ 8/8 carrousels, **40 images** téléchargées (via le store Apify, jeton requis).

> Constat mesuré : `usageTotalUsd` d'Apify est **en retard** à la fin d'un run (lu à 0 juste après). Le
> compteur retombe désormais sur l'estimation par items quand c'est le cas, et le coût réel a été
> réconcilié via `/v2/actor-runs`. **Aucun champ bloquant** hors la fiabilité du tableau `hashtags`.

## 2. Le jeu (20 contenus figés)

`donnees/moteur/jeu-banc.json`. Sélection **data-driven** : par créateur principal, la médiane de vues
sépare 4 réussites (au-dessus) et 4 flops (en dessous, ≥ 7 j).

| Rôle | Créateur | Contenus | Détail |
|---|---|---|---|
| principal 1 | @robin.stud (médiane 7 526) | 8 vidéos | réussites ×64,6 à ×42,3 ; flops ×0,1. **Contraste idéal**, même formule « N techniques illégales… » |
| principal 2 | @appinglish (médiane 28 550) | 8 (7 carrousels + 1 vidéo) | réussites ×12,1 à ×2,8 ; flops ×0,2–0,3 |
| contrôle | @studyw.tok, @laurevread_, @slowinternetclub | 3 (2 vidéos + 1 carrousel) | vidéos fournies par Romain |
| autre | @hola_en_francais | 1 vidéo | grand compte (variété de taille) |

**Couverture (§5.2)** — vérifiée par extraction (locale, sans Groq) + lecture des mosaïques :

| Exigence | État | Preuve |
|---|---|---|
| ≥ 4 carrousels | ✅ **8** | format |
| 3 vidéos sans visage | ✅ | studyw.tok (b-roll notes), appinglish (vidéo animée « 8 phrases »), hola (cartoon IA) |
| 3 avec texte incrusté dès 1 s | ✅ | quasi tous (robin en overlay, studyw.tok, laurevread_, appinglish, hola) |
| 3 vidéos de Romain | ✅ | studyw.tok, laurevread_, slowinternetclub |
| **2 sans parole (musique seule)** | ⚠️ **indéterminé** | pas de transcription au banc (Groq coupé) — candidats : appinglish animé, hola. À confirmer à l'émission |
| **2 avec ≥ 3 plans sur 0–3 s** | ⚠️ **à confirmer** | le détecteur annonce **1 plan pour les 12 vidéos** → sous-comptage probable (studyw.tok = 42 coupes/min). La grille or tranchera (voir §7) |

## 3. Points à corriger / surveiller avant l'émission

1. **Détecteur de plans sur 0–3 s** : annonce 1 partout, incohérent avec studyw.tok (42 coupes/min au total). À durcir (seuil de scène, fenêtre) et à valider contre la grille or (`nb_plans_0_3s`). C'est prévu par la fiche (« la grille or vérifiera le détecteur »).
2. **@appinglish n'a rendu que 10 contenus** (juillet), 9/10 carrousels. Le contraste tient (×12→×0,2) mais le jeu penche côté carrousels appinglish. Si tu préfères, on peut remplacer le 2ᵉ principal par un compte plus fourni (mais re-collecte = re-dépense). **À valider.**
3. **« Sans parole »** non déterminable sans transcription : sera tranché à l'émission (Groq).
4. **Compteur / coût réel Apify** : corrigé (retombe sur l'estimation si `usageTotalUsd` en retard) ; couts.json réconcilié.

## 4. Catalogue OpenRouter (§6, vérifié le 2026-09-28)

Tous les slugs existent, épinglables, **prix Anthropic identiques à la référence (écart 0 %, rien de bloquant)**.

| Candidat | Slug | Entrée $/Mtok | Sortie $/Mtok | Vidéo native | Reasoning coupable |
|---|---|---|---|---|---|
| Haiku 4.5 (réf. T1/T2/T4) | `anthropic/claude-haiku-4.5` | 1,00 | 5,00 | non | oui |
| Sonnet 5 (réf. T3) | `anthropic/claude-sonnet-5` | 2,00 | 10,00 | non | oui |
| GPT-5.6 Luna | `openai/gpt-5.6-luna` | 0,20 | 1,20 | **non (ni audio)** | oui |
| Gemini 3.7 Flash | `google/gemini-3.7-flash` | 0,75 | 3,75 | **oui** | oui |
| Gemini haut de gamme | `google/gemini-2.5-pro` (GA) ou `google/gemini-3.1-pro-preview` | 1,25 / 2,00 | 10,00 / 12,00 | **oui** | oui / partiel |

**Décision clé — clé Gemini** : OpenRouter **sert la vidéo native Gemini** (mp4 en base64 data-URL). Donc
**pas besoin de `MOTEUR_GEMINI_API_KEY`** : la seule clé `MOTEUR_OPENROUTER_API_KEY` suffit pour tout le banc.

Notes : Luna ne prend **ni vidéo ni audio** → il ne peut pas porter les modes vidéo de T2/T3 (cohérent avec
la fiche, qui les réserve à Gemini). Vidéo facturée en tokens d'entrée (~100–300 tok/s selon résolution).
Détail dans `donnees/moteur/catalogue-openrouter.json`.

**Candidats ajoutés** : aucun. Pour le Gemini haut de gamme de T3, je propose `gemini-2.5-pro` (GA, stable,
1,25/10) plutôt que le `3.1-pro-preview` (preview, 2/12) — à trancher par toi.

## 5. Plan à sec chiffré (coût du banc émis)

Estimation (prompts pas encore figés → **ordres de grandeur**, à affiner à l'émission). Hypothèses : image
512 px ≈ 600 tok ; mosaïque ≈ 1 400 tok ; transcription ≈ 450 tok ; sorties JSON 200–1 200 tok.

| Tâche | Colonnes (modèle × mode) | Contenus | Appels | Coût estimé |
|---|---|---|---|---|
| T1 hook/structure | haiku, luna, gemini-flash | 20 | ~60 | ~0,10 $ |
| T2 3 premières s | haiku (a,b), luna (a,b), gemini-flash (a,b,c) | 20 | ~124 | ~0,24 $ |
| T3 décomposition | sonnet (img 1/s), gemini-flash (vidéo), gemini-2.5-pro (vidéo), luna (img) | 10 | ~40 | **~1,87 $** |
| T4 commentaires | haiku, luna, gemini-flash | 8 | ~24 | ~0,09 $ modèles + ~0,19 $ Apify |
| Transcription Groq | large-v3 vs turbo | 12 | 24 | ~0,04 $ |
| **Total** | | | **~270** | **~2,5 $** |

**Le poste T3 domine** (~1,87 $), tiré par Sonnet à 1 image/s sur des vidéos de 100–140 s (~100 images/vidéo).
**Levier** : plafonner à ~20 images (ou 1 image/2 s) ferait tomber T3 à ~0,5 $ sans perte évidente. À décider
au moment de câbler T3. Total banc (collecte 0,40 $ déjà payée + émission ~2,5 $) ≈ **2,9 $**, sous le plafond 5 $.

## 6. Grille or

`donnees/moteur/or-a-remplir.md` : 10 contenus (les 8 réussites/flops de robin.stud + 2 contrôles de Romain)
avec liens, à remplir (premiers mots, texte incrusté 0–3 s verbatim, visage 1re image, nb plans 0–3 s,
promesse) + **60 commentaires à étiqueter** (question_app / intention_niche / reaction / hors_sujet).
Environ 30 min, **avant** de voir la moindre sortie de modèle.

## 7. Règle de décision (rappel, écrite avant les chiffres)

Par tâche, on retient le candidat **le moins cher** qui : zéro échec de schéma ; ≤ 1 invention sur les champs
or ; score or ≥ référence − 10 pts ; au jugement aveuglé, pas dernier sur plus d'un tiers des contenus et jugé
« utile » au moins autant que la référence. Économie projetée < 2 $ sur la grosse passe → on garde le plus
fiable. Pour T2, la mosaïque (b) l'emporte sur les images séparées (a) à modèle égal si elle tient.

## 8. À toi de jouer (avant le go émission)

1. **Créer `MOTEUR_OPENROUTER_API_KEY`** dans `../commun/.env` : une clé OpenRouter dédiée, **limite de crédit
   réglée à 5 $** côté console OpenRouter (openrouter.ai → Keys → credit limit). Aucune autre clé modèle nécessaire.
2. **Vérifier les limites mensuelles côté fournisseurs** : Apify (limite de dépense mensuelle), Groq (idem si dispo).
   Anthropic/OpenAI/Google passent tous par le plafond OpenRouter (5 $) → rien à régler chez eux.
3. **Remplir la grille or** (`or-a-remplir.md`), ~30 min, sans regarder les sorties.
4. **Valider le jeu** (§2/§3), notamment : garde-t-on @appinglish (10 contenus) comme 2ᵉ principal ?
5. **Trancher** : `gemini-2.5-pro` (GA) ou `gemini-3.1-pro-preview` pour T3 ; plafond d'images T3.
6. Donner le **go** → je branche T1–T4, j'émets (Arrêt B), je rends scores or + échecs de schéma + coût réel + fichier de jugement aveuglé.
