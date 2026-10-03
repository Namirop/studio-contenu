# Arrêt A — préparation du banc (rendu pour validation)

Rendu de l'Arrêt A de la Phase 0 (voir `docs/phase-0-benchmark.md`). **STOP** : rien n'est émis vers
les modèles avant ton go. Dépense engagée à ce stade : **collecte seulement, 0,398 $ Apify** (plafond
0,50 $ tenu). Ce qu'il te reste à faire est listé en fin de document (§8).

---

## 0. Résumé

- Socle (garde-fous, compteur, cache, disjoncteur) en place, 22 tests moteur verts, `npm test` global vert.
- Collecte du jeu faite via `lib/sources/` uniquement (aucun appel Apify ailleurs). **0,398 $** réels.
- Jeu de **20 contenus figé** (`projets/kairn/donnees/jeu-banc.json`) : 8 carrousels + 12 vidéos.
- Catalogue OpenRouter vérifié : **une seule clé suffit** (pas de clé Gemini séparée).
- Plan à sec : émission **~2,0 $**, banc total **~2,4 $** (avec Gemini Flash au palier Flex), sous le plafond 5 $.
- Grille or à remplir par toi : `projets/kairn/donnees/or-a-remplir.md` (12 contenus + 60 commentaires, ~30 min).
- **Décisions d'Arrêt A appliquées** (voir §9) : @appinglish gardé, T3 = gemini-3.1-pro-preview + 1 img/2 s (60 max), détecteur réparé, champ dans_niche/sous_niche ajouté, prix Gemini Flash corrigé.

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

`projets/kairn/donnees/jeu-banc.json`. Sélection **data-driven** : par créateur principal, la médiane de vues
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

1. **Détecteur de plans sur 0–3 s — RÉPARÉ et VERROUILLÉ à 0,2.** Le bug : un `-ss` avant `-i` (seek rapide) cassait la détection → 1 partout. Corrigé (détection sans seek + `_collapser` des doublons/rafales, seuil `--scene-threshold`). Au seuil **0,2** il rend **1 plan sur 0–3 s pour les 12 vidéos**, ce que **la grille or de Romain confirme** (aucune coupe franche dans les 3 s) → seuil **verrouillé à 0,2**, pas de recalage nécessaire. **Limite assumée** : le détecteur mesure le **changement visuel**, pas la coupe de montage — un screen-recording (ex. studyw.tok : rafale 5,7–8 s quand l'écran de l'app change) **gonfle `coupes/min`** (42,63). Donc `nb_plans_0_3s` est fiable ; `coupes/min` est **informatif** (rythme visuel), pas un compte de cuts éditoriaux. Sans impact sur la comparaison : les modèles ne comptent pas les plans.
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
| Gemini 3.7 Flash | `google/gemini-3.7-flash` | **0,375** (Flex) | **1,875** (Flex) | **oui** | oui |
| Gemini haut de gamme | `google/gemini-3.1-pro-preview` (retenu) | 2,00 | 12,00 | **oui** | partiel |

**Décision clé — clé Gemini** : OpenRouter **sert la vidéo native Gemini** (mp4 en base64 data-URL). Donc
**pas besoin de `MOTEUR_GEMINI_API_KEY`** : la seule clé `MOTEUR_OPENROUTER_API_KEY` suffit pour tout le banc.

Notes : Luna ne prend **ni vidéo ni audio** → il ne peut pas porter les modes vidéo de T2/T3 (cohérent avec
la fiche, qui les réserve à Gemini). Vidéo facturée en tokens d'entrée (~100–300 tok/s selon résolution).
Détail dans `projets/kairn/donnees/catalogue-openrouter.json`.

**Prix Gemini 3.7 Flash (vérifié)** : OpenRouter expose **3 paliers de service** (pas un palier au volume) :
Flex **0,375 / 1,875** (ton chiffre d'août), Standard **0,75 / 3,75** (l'endpoint par défaut, lu par le
sous-agent), Priority 1,35 / 6,75. L'image/l'audio/la vidéo sont au **même tarif par token que le prompt**
dans chaque palier. Pour le banc (latence indifférente) : **on épingle Flex** (moitié prix), via les
préférences provider OpenRouter — sinon le routage par défaut peut prendre Standard. Prix réel appliqué à
nos entrées = **0,375 $/Mtok** (nos entrées sont petites, aucun palier au volume ne s'applique).

**Règle Flex (émission)** : une indisponibilité (timeout, 429, surcharge) n'est **pas** un échec de format et ne
disqualifie pas — on réessaie. Si le palier Flex est indisponible de façon répétée, on **bascule sur Standard**
(0,75/3,75) et on le **note au rapport avec l'écart de prix**. Seul un échec de format élimine un candidat.

**Gemini haut de gamme de T3** = **`gemini-3.1-pro-preview`** (ton choix).

**Candidats supplémentaires (balayage non-US, vérifiés sur l'API live le 2026-09-28)** — au plus 1 par créneau, comme demandé :

| Créneau | Candidat ajouté | Prix $/Mtok | Modalités | Justification |
|---|---|---|---|---|
| T2 (c) vidéo + T3 | `qwen/qwen3.8-omni-flash` | 0,15 / 0,47 | texte+image+**audio+vidéo**, 1M ctx, reasoning coupable | le non-Gemini le moins cher qui lit **vidéo + son** (moins cher que Gemini Flash Flex) |
| T2 images (a/b) | `qwen/qwen3-vl-32b-instruct` | 0,104 / 0,416 | texte+image, 131k ctx, pas de reasoning | vision **~1,9× moins chère que Luna** en entrée, sans taxe reasoning |

Balayage : beaucoup de modèles chinois lisent l'image, ~46 lisent la vidéo, mais seuls Qwen omni-flash, Xiaomi
MiMo et Perceptron lisent aussi l'**audio** (DeepSeek = image seule ; Kimi k3 / MiniMax m3 = vidéo sans son).
Mêmes règles que les autres candidats (même budget de sortie ; un seul échec de schéma = éliminé). Détail dans
`projets/kairn/donnees/catalogue-openrouter.json`.

## 5. Plan à sec chiffré (coût du banc émis)

Estimation (prompts pas encore figés → **ordres de grandeur**, à affiner à l'émission). Hypothèses : image
512 px ≈ 600 tok ; mosaïque ≈ 1 400 tok ; transcription ≈ 450 tok ; sorties JSON 200–1 200 tok ; **Gemini
Flash au palier Flex (0,375/1,875)** ; **T3 : 1 image/2 s, 60 max** pour Sonnet et Luna.

| Tâche | Colonnes (modèle × mode) | Contenus | Appels | Coût estimé |
|---|---|---|---|---|
| T1 hook/structure | haiku, luna, gemini-flash | 20 | ~60 | ~0,08 $ |
| T2 3 premières s | haiku (a,b), luna (a,b), gemini-flash (a,b,c) | 20 | ~124 | ~0,19 $ |
| T3 décomposition | sonnet (img 1/2 s, 60 max), gemini-flash (vidéo), gemini-3.1-pro-preview (vidéo), luna (img) | 10 | ~40 | **~1,40 $** |
| T4 commentaires | haiku, luna, gemini-flash | 8 | ~24 | ~0,08 $ modèles + ~0,19 $ Apify |
| Transcription Groq | large-v3 vs turbo | 12 | 24 | ~0,04 $ |
| **Total** | | | **~270** | **~2,0 $** |

**Le poste T3 reste dominant** (~1,40 $), tiré par Sonnet à 60 images/vidéo. Le plafond 60 images (au lieu de
~100 à 1 image/s) a déjà ramené T3 de ~1,87 $ à ~1,40 $.

**Surcoût des 2 candidats non-US : ~+0,04 $** (négligeable) — `qwen3-vl-32b` sur T2 a/b ≈ +0,014 $ ;
`qwen3.8-omni-flash` sur T2c + T3 ≈ +0,027 $ (les deux sont si peu chers qu'ils pourraient l'emporter à
l'Arrêt C si la qualité tient). **Émission ~2,05 $**, total banc (collecte 0,40 $ + émission) ≈ **2,45 $**, sous 5 $.

## 6. Grille or

`projets/kairn/donnees/or-a-remplir.md` — **Section A remplie par Romain** : **14 contenus** (8 réussites/flops
robin.stud + 2 contrôles + 2 carrousels @appinglish + 2 vidéos bonus), champs premiers mots, texte incrusté
0–3 s, visage 1re image, nb plans 0–3 s (N/A carrousels), promesse, **dans_niche + sous_niche**. ✅

**Section B (T4 commentaires) — vérification post-émission** : faute de temps pour pré-étiqueter 60
commentaires, Romain vérifiera les catégories rendues par les candidats après l'émission (accords confirmés
en bloc, désaccords arbitrés). Léger biais de confirmation assumé, limité aux désaccords.

## 7. Règle de décision (rappel, écrite avant les chiffres)

Par tâche, on retient le candidat **le moins cher** qui : zéro échec de schéma ; ≤ 1 invention sur les champs
or ; score or ≥ référence − 10 pts ; au jugement aveuglé, pas dernier sur plus d'un tiers des contenus et jugé
« utile » au moins autant que la référence. Économie projetée < 2 $ sur la grosse passe → on garde le plus
fiable. Pour T2, la mosaïque (b) l'emporte sur les images séparées (a) à modèle égal si elle tient.

## 8. À toi de jouer (avant le go émission)

1. ✅ `MOTEUR_OPENROUTER_API_KEY` créée + limite mensuelle ajustée (fait).
2. **Vérifier la limite de dépense mensuelle Apify** (et Groq si dispo). Anthropic/OpenAI/Google passent par le
   plafond OpenRouter → rien à régler chez eux.
3. ✅ Grille or section A remplie (14 contenus). Section B (commentaires) = vérification post-émission.
4. Donner le **go** → je branche T1–T4 (en épinglant le **palier Flex** de Gemini Flash et en calant le **seuil de
   détection de plans** sur tes valeurs `nb_plans_0_3s`), j'émets (Arrêt B), et je rends scores or + échecs de
   schéma + coût réel + fichier de jugement aveuglé.

## 9. Décisions d'Arrêt A appliquées

- **@appinglish gardé** comme 2ᵉ principal (pas de re-collecte).
- **T3** : Gemini haut de gamme = `google/gemini-3.1-pro-preview` ; Sonnet et Luna à **1 image / 2 s, 60 max**
  (identique). Figé dans `analyse.t3` de `projets/kairn/config.json`.
- **Grille or** : 2 carrousels @appinglish ajoutés (1 réussite, 1 flop), **12 contenus** ; nb_plans en N/A pour eux.
- **Détecteur de plans réparé** (bug du seek), seuil paramétrable, à caler sur la grille or.
- **Prix Gemini Flash corrigé** : 3 paliers (Flex 0,375/1,875 retenu, Standard 0,75/3,75, Priority 1,35/6,75).
- **Champ `dans_niche` + `sous_niche`** ajouté à T1 (jugé depuis transcription + légende vs `niche.description`),
  étiqueté aussi dans la grille or ; au pilote, il limitera les niveaux 2–3 aux contenus dans la niche.
- **Candidats supplémentaires non-US** (balayage gratuit, vérifiés API) : `qwen/qwen3.8-omni-flash` (T2c + T3,
  vidéo+son) et `qwen/qwen3-vl-32b-instruct` (T2 images). Surcoût ~+0,04 $. Voir §4/§5.
