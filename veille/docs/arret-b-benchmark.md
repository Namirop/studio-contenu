# Arrêt B — émission (rendu pour jugement)

Rendu de l'Arrêt B (voir `docs/phase-0-benchmark.md` §9). **STOP** : à toi de juger à l'aveugle avant
que j'ouvre la correspondance et applique la règle de décision (Arrêt C).

## 0. Résumé

- **318 appels modèles émis**, T1/T2/T4 sans accroc ; T3 a demandé un correctif de budget de sortie (ci-dessous).
- **Coût réel modèles : 3,28 $** (usage de la clé OpenRouter), total banc **≈ 3,95 $** (Apify 0,64 + Groq 0,03 + modèles 3,28), **sous le plafond 5 $**.
- Aucune **disqualification** finale : les 2 échecs de schéma initiaux (Sonnet, qwen-omni en T3) étaient des **troncatures** (budget de sortie trop court), pas une incapacité — corrigés.
- Fichiers à juger : `projets/kairn/donnees/jugement-t1.md` (colonnes A–C) et `projets/kairn/donnees/jugement-t3.md` (A–E). Correspondance scellée dans `correspondance.json` (je ne l'ouvre pas avant ton verdict).

## 1. Score automatique sur la grille or (champs factuels)

Modèles nommés ici (scoring factuel, pas le jugement aveuglé). Sur les 14 contenus de la grille A.

### T1 — premiers_mots (rappel verbatim) / dans_niche / sous_niche
| Colonne | premiers_mots exact | dans_niche | sous_niche |
|---|---|---|---|
| **luna** | **90 %** | 93 % | 93 % |
| haiku (réf.) | 50 % | 79 % | 93 % |
| gemini-flash | 30 % | 93 % | 100 % |

→ Luna domine nettement la transcription du hook parlé ; gemini-flash paraphrase (30 % verbatim) mais classe le mieux la niche.

### T2 — visage (1re image) / texte incrusté principal / inventions
| Colonne | visage | texte exact | partiel | inventions |
|---|---|---|---|---|
| gemini-flash:a | 100 % | 93 % | 0 | 0 |
| gemini-flash:b | 100 % | 93 % | 0 | 0 |
| **qwen-vl:a** | 100 % | 86 % | 0 | 0 |
| qwen-vl:b | 93 % | 86 % | 0 | 1 |
| gemini-flash:c | 100 % | 83 % | 1 | 0 |
| qwen-omni:c | 92 % | 83 % | 1 | 1 |
| luna:a | 86 % | 93 % | 0 | 2 |
| haiku:a (réf.) | 86 % | 86 % | 0 | 2 |
| haiku:b | 86 % | 86 % | 0 | 2 |
| luna:b | 86 % | 86 % | 0 | 2 |

→ **gemini-flash et qwen-vl** sont les plus fiables (visage 100 %, 0 invention). **La mosaïque (b) fait jeu égal avec les images séparées (a)** — donc, à modèle égal, (b) l'emporte (moins de tokens ; règle §8). haiku/luna « inventent » un visage 2 fois (disent oui là où l'or dit non). La vidéo native (c) est légèrement en dessous sur le texte.

> `inventions` ne compte ici que le visage affirmé à tort (mesurable sûrement). Les inventions de texte se jugent au fichier aveugle.

## 2. Coût réel par colonne vs estimation

Dry-run estimait **1,94 $** ; réel **3,28 $** (×1,7). Deux causes : tokens image plus chers que l'estimation (600/img trop bas), et **verbosité de Sonnet en T3**. Coût réel par colonne (appels réussis) :

| Tâche | Colonnes (coût réel) |
|---|---|
| T1 | haiku 0,11 · gemini-flash 0,09 · luna 0,03 |
| T2 | gemini-flash a/b/c 0,13/0,05/0,02 · haiku a/b 0,12/0,06 · qwen-vl a/b 0,01/0,00 · luna a/b 0,02/0,01 · qwen-omni:c 0,00 |
| T3 | **sonnet 0,95** · gemini-pro 0,40 · gemini-flash 0,12 · qwen-omni 0,09 · luna 0,08 |
| T4 | gemini-flash 0,04 · haiku 0,03 · luna 0,00 |

→ **T3 Sonnet est le poste dominant** (0,95 $ visible + ~0,9 $ de tentatives tronquées lors de la mise au point). Les candidats **non-US sont dérisoires** (qwen-vl 0,01 $, qwen-omni 0,00–0,09 $) pour une qualité de tête.

## 3. Incidents & robustesse (à connaître avant le pilote)

1. **Gemini 3 exige le reasoning** (« Reasoning is mandatory… cannot be disabled »). Activé pour les Gemini uniquement (exception fiche §6), budget de sortie élargi en conséquence. Coût reasoning inclus dans le réel.
2. **T3 tronquait à 1600 puis 4000 tokens** (Sonnet et qwen-omni, `finish_reason: length`) : Sonnet écrit une chronologie très longue. Budget T3 porté à **8000** → 0 échec. Ce n'était pas une incapacité (pas de disqualification), mais **Sonnet en T3 est cher et verbeux**.
3. **Bug de compteur corrigé** : les appels **échoués/tronqués coûtent** (tokens générés) mais n'étaient **pas comptés** au budget → la sécurité coût surveillait des chiffres incomplets (écart ~0,75 $, réconcilié via l'usage réel de la clé). Corrigé : les échecs sont désormais comptés. **À garder pour le pilote** — sinon le plafond dur n'est pas fiable.
4. **Alerte levée puis dissipée** : l'usage *du compte* OpenRouter (9,85 $) inclut tes autres usages ; l'usage *de la clé du moteur* est **3,28 $**.
5. **retry format** ajouté (fiche §« durcir : retry ») : un JSON invalide transitoire est réessayé (2×) avant disqualification ; aucun candidat n'a eu besoin de dépasser ce filet ici.
6. **Transcription** : large-v3 uniquement pour l'instant. La comparaison large-v3 vs turbo (fiche §2, quelques centimes) reste à faire — mineure.

## 4. Jugement aveuglé — à toi (STOP)

Sans ouvrir `correspondance.json` :

- **`projets/kairn/donnees/jugement-t1.md`** — 20 contenus, colonnes **A–C** (hook, promesse, sujet, structure).
- **`projets/kairn/donnees/jugement-t3.md`** — 10 contenus, colonnes **A–E** (chronologie, gabarit, hypothèse).

Pour chaque colonne : **exact** (oui/non), **utile** pour écrire un script (oui/non), **invention** (oui/non), puis **classe** les colonnes par contenu. Puis, pour **T4**, je te présenterai les catégories des 3 candidats à confirmer (vérification post-émission décidée à l'Arrêt A).

## 5. Ensuite (Arrêt C, après ton jugement)

J'ouvre la correspondance, j'applique la règle du §8 (le moins cher qui tient les conditions), et je rends
`docs/rapport-benchmark.md` : choix par tâche, coût projeté sur 1 000 contenus (avec/sans Batch), et ce qu'on
perdrait à prendre le suivant moins cher. **Proposition seulement — la décision est la tienne.**
