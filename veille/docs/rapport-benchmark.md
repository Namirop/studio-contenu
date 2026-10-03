# Rapport de benchmark (Arrêt C) — CLOS

Décisions finales de Romain intégrées (T1–T4 tranchés). Correspondance ouverte après ses confirmations.
Règle §8 appliquée dans sa version affinée (invention **grave** — hook, 0–3 s, promesse, sens, structure,
timecodes faux sur toute la vidéo — au plus 1, sinon éliminé ; invention **mineure** — détail périphérique
— comptée mais non éliminatoire ; à économie < 2 $ sur la grosse passe, on prend **le plus fiable**).

## 0. En un coup d'œil

| Tâche | Proposé | Mode | Coût réel /contenu | Réf. (statut) | Pourquoi |
|---|---|---|---|---|---|
| **T1** | **luna** (`openai/gpt-5.6-luna`) | texte + couverture | ~0,0015 $ | haiku (battue) | meilleur premiers_mots (90 %), #1 à l'aveugle, le moins cher |
| **T2** | **qwen-vl** (`qwen/qwen3-vl-32b-instruct`) | **images (a)** | ~0,0005 $ | haiku (**éliminée**) | (a) : visage 100 %, 0 invention. réf. haiku éliminée (2 visages inventés) |
| **T3** | **qwen-omni** (`qwen/qwen3.8-omni-flash`) | vidéo native | ~0,009 $ | sonnet (secours) | 0 invention, vidéo complète. Verbatim : réinjecté du texte Groq par timecodes au pilote (fidélité modèle sans objet) |
| **T4** | **gemini-flash** (`google/gemini-3.7-flash`, Flex) | 30 commentaires | ~0,005 $ | haiku (**éliminée**) | 93 % exact, **0 faux question_app** (haiku : 24 faux) ; §8 le plus fiable |

⚠ **Fragilité fournisseur** : qwen-vl et qwen-omni sont **mono-fournisseur (Alibaba)** sur OpenRouter → secours câblés au pilote : **T2 → gemini-flash**, **T3 → sonnet** (§8).

**Aucun gagnant n'est une référence Anthropic** : Luna (OpenAI, US) en T1, Qwen (Alibaba, non-US) en T2/T3, Gemini Flash (Google, US) en T4 — tous nettement moins chers à qualité égale ou supérieure.

## 1. T1 — hook / structure / niche → **luna**

- **Factuel (grille or)** : luna premiers_mots **90 %** exact, dans_niche 93 %, sous_niche 93 %. haiku (réf.) 50 %/79 %/93 %. gemini-flash 30 %/93 %/100 %.
- **Aveugle (toi)** : contenu 7642009435614842145 → **A>B=C**, soit **luna > gemini-flash = haiku**, tout exact.
- **Coût réel** : luna 0,03 $ / haiku 0,11 $ / gemini-flash 0,09 $ (sur 20).
- **Verdict** : luna gagne sur la qualité **et** le coût. Aucun compromis. Le suivant (gemini-flash) coûte 3× plus et transcrit mal le hook (30 %).

## 2. T2 — 3 premières secondes → **qwen-vl**, mode images (a)

- **Factuel** : gemini-flash et qwen-vl → visage 100 %, texte ~90 %, **0 invention**. haiku et luna → **2 visages inventés chacun** (visage affirmé absent) = invention grave ×2 → **éliminés**.
- **Mode a vs b** : qwen-vl **images (a) = visage 100 %, 0 invention** ; **mosaïque (b) = visage 93 %, 1 invention**. La mosaïque ne tient donc PAS l'égalité ici. L'économie (a) vs (b) sur la grosse passe est < 2 $ → règle §8 « le plus fiable » → **on prend (a) images**. (correction de la version précédente qui disait (b).)
- **Coût réel** : qwen-vl 0,00–0,01 $ / gemini-flash 0,05–0,13 $ (sur 20).
- **Verdict** : **qwen-vl mode (a)** — le moins cher ET le plus fiable. **La référence haiku est éliminée** (invente des visages). Suivant propre : gemini-flash (aussi 0 invention, ~10× plus cher) = **secours** (qwen-vl est mono-fournisseur).
- Vidéo native (c) légèrement en dessous sur le texte (83 %) : pas retenue pour T2.

## 3. T3 — décomposition → **qwen-omni** (mesures objectives, luna éliminée)

- **Invention grave = timecodes faux sur toute la vidéo** (fin > durée + 2 s, mesuré en code) :
  - **gemini-pro : 7/10** (inflation ×1,37–1,57 systématique) → **ÉLIMINÉ**
  - **gemini-flash : 3/10** → **ÉLIMINÉ**
  - luna 0/10, qwen-omni 0/10, sonnet 0/10 (1 chronologie [0-0s] sur un carrousel = 1 échec mineur, toléré)
- **Coût réel** (sur 10) : sonnet **0,95 $** (très verbeux) · gemini-pro 0,40 · gemini-flash 0,12 · qwen-omni 0,09 · luna 0,08.
- **Survivants** : sonnet (réf.), luna, qwen-omni — tous sans invention de timecode.
- **Mesures objectives** (moyennes sur les 8 vidéos T3) :

  | Modèle | segments | **fidélité verbatim** au texte parlé | coût |
  |---|---|---|---|
  | sonnet (réf.) | 18,6 | **91,5 %** | 0,95 $ |
  | **qwen-omni** | 8,4 | **78,5 %** | 0,09 $ |
  | luna | 11,4 | **39 %** | 0,08 $ |

  Fidélité = rappel des mots du texte parlé (Groq) dans le champ « entend », sans pénaliser les corrections (une correction = 1 mot sur des dizaines). L'« écart timecodes↔coupes » **ne discrimine pas** : ces vidéos n'ont aucune coupe franche (>0,2), talking-head/screen-rec.
- **Les mesures départagent** : qwen-omni (78,5 %) **écrase luna (39 %)** → pas de classement manuel nécessaire. luna est en plus désavantagée par le bug `framesT3` (images coupées à 120 s → 20–25 dernières s non vues sur 3 vidéos), mais l'écart est trop grand pour que ça change le verdict.
- **Décision (Romain) : qwen-omni.** Sonnet est plus fidèle au verbatim (+13 pts) mais ×10 le prix (~13 $ de plus sur la grosse passe), et **cet avantage disparaît au pilote** : le code réinjectera le **texte Groq exact dans chaque segment d'après les timecodes** (verbatim complet, gratuit). Le rôle du modèle T3 devient la décomposition **visuelle et structurelle** — là où qwen-omni (vidéo native + son, 0 invention) suffit. **Sonnet en secours** (qwen mono-fournisseur).

## 4. T4 — commentaires → **gemini-flash** (Flex)

Vérification post-émission (méthode Arrêt A) : 237 commentaires, 59 % d'accord des 3 candidats, **98 désaccords
arbitrés** (`projets/kairn/donnees/arbitrage-t4.md`). Exactitude : **gemini-flash 93 %, 0 faux « question_app »** ;
luna 90 % ; **haiku (réf.) 65 % avec 24 faux « question_app »** (il pollue le signal de niche le plus précieux
— qui cherche l'app). Coût réel : gemini-flash 0,04 $, luna ~0,00 $, haiku 0,03 $. Écart de coût sur la grosse
passe < 2 $ → règle §8 **le plus fiable** → **gemini-flash**. Secours : luna (robuste).

## 5. Coût réel du banc vs estimation

- **Total banc réel ≈ 3,95 $** (Apify 0,64 + Groq 0,03 + modèles **3,28 $**), sous le plafond 5 $.
- Dry-run estimait 1,94 $ modèles → réel 3,28 $ (**×1,7**). Causes : tokens image sous-estimés (600/img trop bas) ; **verbosité de Sonnet en T3** (0,95 $ + tentatives tronquées pendant la mise au point) ; tokens de reasoning Gemini (obligatoire).
- **Ce qui a surpris** : (1) Gemini 3 impose le reasoning ; (2) Sonnet tronquait T3 à 1600/4000 tokens (budget porté à 8000) ; (3) le compteur ne comptait pas les appels échoués (corrigé) ; (4) les gagnants sont non-US et quasi gratuits.

## 6. Projection grosse passe (1 000 contenus, 20 créateurs × 50)

Avec les gagnants proposés, en réutilisant les coûts réels par contenu. Niveaux lourds (T3/T4) sur ~15 %
des contenus (≈ 150), niveaux légers (T1/T2) sur les 1 000.

| Poste | Sans Batch | Avec Batch (modèles ~½) | Estimation du brief |
|---|---|---|---|
| Collecte Apify (méta + téléchargements) | ~5 $ | ~5 $ | ~5 $ |
| Transcription Groq | ~1 $ | ~1 $ | ~1 $ |
| T1 luna (1 000) | ~1,5 $ | ~0,75 $ | 3–5 $ (Haiku) |
| T2 qwen-vl images (a) (1 000) | ~0,5 $ | ~0,25 $ | 5–10 $ (Haiku vision) |
| T3 qwen-omni (~150) | ~1,4 $ | ~0,7 $ | 6–15 $ (Sonnet) |
| T4 gemini-flash (~150 × 30) | ~0,75 $ | ~0,4 $ | 7 $ + Haiku |
| Commentaires Apify (~150 × 30) | ~5,6 $ | ~5,6 $ | (inclus ci-dessus) |
| Synthèse (niveau 5) | ~2–5 $ | ~1–2,5 $ | 2–5 $ |
| **Total** | **~18 $** | **~15 $** | **30–50 $** |

→ **Bien sous l'estimation du brief** : les gagnants bon marché (Qwen, Luna, Gemini Flash) rendent la couche
modèles quasi gratuite ; le coût se déplace vers **Apify (collecte + commentaires) et Groq**. Levier n°1 restant : les commentaires Apify (5,6 $)
et la collecte — pas les modèles. Si on prenait Sonnet en T3 (au lieu de qwen-omni), +~13 $ sur la grosse passe.

## 7. Décisions finales (Arrêt C clos)

| Tâche | Retenu | Secours | Coût /contenu |
|---|---|---|---|
| T1 | **luna** | — (7 fournisseurs) | ~0,0015 $ |
| T2 | **qwen-vl** mode (a) images | gemini-flash | ~0,0005 $ |
| T3 | **qwen-omni** (vidéo native ; verbatim réinjecté du Groq au pilote) | sonnet | ~0,009 $ |
| T4 | **gemini-flash** (Flex) | luna | ~0,005 $ |

Sonnet 5 servait de référence au banc ; **Sonnet 5.5** est réservé au **pilote** pour la **grille (passe 1)** et la **synthèse (niveau 5)**. **Arrêt C clos.**

## 8. Robustesse & notes pour le pilote

- **Fournisseurs (OpenRouter)** : qwen-omni et qwen-vl = **1 seul fournisseur (Alibaba)** → fragiles. luna 7, gemini-flash 6, sonnet (Anthropic/Bedrock) robuste. **Secours à câbler** : **T2 → gemini-flash**, **T3 → sonnet** (bascule automatique si le primaire est indisponible).
- Corriger `framesT3` (fait : `fps = min(0.5, 60/durée)`) ; rejouer T3 seulement si on veut lever le désavantage luna (sans objet vu l'écart).
- Garder le **retry format** et le **comptage des échecs** dans le budget (sinon plafond non fiable).
- Budget de sortie T3 généreux (8000) car chronologie longue.
- Épingler le **palier Flex** de Gemini ; reasoning obligatoire sur Gemini 3 (le signaler dans les coûts).
- Comparaison transcription **large-v3 vs turbo** encore à faire (mineure).
- **T3 verbatim** : au pilote, réinjecter le texte Groq dans chaque segment via les timecodes (verbatim exact gratuit ; le modèle ne fournit que le visuel/structurel).
- **Sonnet 5.5** (`anthropic/claude-sonnet-5.5-20260928`, même prix que 5) : réservé au pilote pour la **grille de classement (passe 1)** et la **synthèse (niveau 5)** — les deux étapes où la qualité de raisonnement prime.
