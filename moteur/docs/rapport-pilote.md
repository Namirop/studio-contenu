# Rapport du pilote — moteur de hooks (Arrêt C)

Chaîne complète validée sur 3 créateurs (robin.stud, mrmalalenglish, tresor.english), 148 contenus classés. **Tous les chiffres de lift sont NON CONCLUANTS** : 2-3 créateurs, aucune réplication possible (brief §4.4). Ce sont des ordres de grandeur pour valider la chaîne, pas des patterns établis.

## 1. Passe 2 : modèle retenu et accord

Deux candidats sur 148 contenus, arbitrage Sonnet 5.5 sur 124 désaccords. **Candidat retenu : gemini-flash** (accord avec Sonnet sur désaccords : Luna 79, gemini-flash 124).

| Axe / trait | Accord Luna↔gemini | Désaccords | Luna vs Sonnet | gemini vs Sonnet | « autre » |
|---|---|---|---|---|---|
| hook | 85 % | 22 | 5 | 13 |  6 % |
| sujet | 91 % | 13 | 7 | 6 |  2 % |
| structure | 84 % | 24 | 5 | 13 |  7 % |
| format | 75 % | 37 | 17 | 18 |  1 % |
| public | 77 % | 34 | 17 | 16 | — |
| promesse | 85 % | 22 | 6 | 16 | — |
| ouverture | 88 % | 18 | 11 | 7 | — |
| chiffre_hook | 93 % | 11 | 9 | 2 | — |
| mot_transgressif | 100 % | 0 | 0 | 0 | — |
| adresse_tu | 76 % | 35 | 2 | 33 | — |

## 2. Lifts par créateur et par axe (non concluant)

Catégorie au lift le plus fort / le plus faible par axe (lift = médiane du lift des contenus de la catégorie ÷ celle des autres contenus du créateur). **Effectif minimal 5** ; en dessous : « trop peu ».

**hook**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Techniques illégales ×3.5 (n=34) | Promesse forte (secret, garantie) ×0.3 (n=5) |
| mrmalalenglish | Question directe + liste chiffrée ×3.0 (n=24) | Autre ×0.4 (n=5) |
| tresor.english | Expression répétée + question de sens ×4.4 (n=28) | Défi de traduction avec temps de réflexion ×0.3 (n=5) |

**sujet**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Organisation et rentrée ×2.0 (n=6) | Mémorisation et révision générales ×0.5 (n=16) |
| mrmalalenglish | Phrases utiles en anglais ×1.2 (n=14) | Business English ×0.6 (n=7) |
| tresor.english | Expressions idiomatiques anglaises ×5.4 (n=31) | Traduction français vers anglais ×0.3 (n=5) |

**structure**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Annonce de N techniques puis développement ×2.6 (n=38) | Problème, recadrage, méthode en étapes ×0.4 (n=10) |
| mrmalalenglish | Question, annonce de liste, énumération ×3.7 (n=28) | Fiche expression : définition, contexte, exemple ×0.5 (n=5) |
| tresor.english | Répétition, question, traduction, exemple ×3.4 (n=24) | Question, temps de réflexion, révélation ×0.3 (n=5) |

**format**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | trop peu | — |
| mrmalalenglish | Screen-recording ou diaporama ×3.0 (n=29) | Carrousel ×0.5 (n=10) |
| tresor.english | Expression affichée et répétée ×4.1 (n=19) | Quiz ou test interactif ×0.3 (n=5) |

## 3. Traits — analyse STRATIFIÉE (dans le hook dominant de chaque créateur)

Le lift de chaque trait est calculé **parmi les seuls contenus du hook dominant du créateur** — pour séparer l'effet du trait de la signature (tous ces contenus partagent le même hook). Effectif minimal 5 dans le sous-ensemble.

| Créateur | hook dominant (n) | public | promesse | ouverture | chiffre_hook | mot_transgressif | adresse_tu |
|---|---|---|---|---|---|---|---|
| robin.stud | Techniques illégales (34) | large ×1.9 | rapidite ×3.1 | trop peu | trop peu | trop peu | true ×1.1 |
| mrmalalenglish | Question directe + liste chiffrée (24) | cible ×1.5 | facilite ×1.9 | trop peu | true ×3.5 | trop peu | true ×1.9 |
| tresor.english | Expression répétée + question de sens (28) | trop peu | trop peu | affirmation ×1.4 | trop peu | trop peu | true ×1.1 |

*Sous-ensembles restreints → beaucoup de « trop peu ». À la grosse passe (50/créateur × 20), les strates seront exploitables.*

## 4. Hook × sujet et déclinabilité

Un hook **déclinable** = utilisé sur plusieurs sujets avec un lift qui tient. Tous créateurs confondus (prudence, 2-3 comptes).

| Type de hook | contenus | sujets différents | lift médian |
|---|---|---|---|
| Question directe + liste chiffrée | 27 | 8 | ×1.1 |
| Injonction ou mise en garde | 8 | 6 | ×0.4 |
| Liste chiffrée en titre | 8 | 5 | ×0.6 |
| Techniques illégales | 34 | 5 | ×1.2 |
| Autre | 9 | 5 | ×0.2 |
| Frustration partagée / urgence | 5 | 3 | ×0.6 |
| Promesse forte (secret, garantie) | 5 | 3 | ×0.3 |
| Personnalité ou extrait comme support | 5 | 3 | ×0.3 |

*Dans la niche / hors niche : non calculable ici (les 148 contenus sont tous « dans la niche » au Niveau 1 ; aucun hors-niche à comparer).*

## 5. 30 contenus contre 50 (§8)

Tête et queue du classement hook, recalculées sur les 30 contenus les plus récents de chaque créateur (sans nouvel appel modèle).

| Créateur | tête @50 | tête @30 | même ? | queue @50 | queue @30 | même ? |
|---|---|---|---|---|---|---|
| robin.stud | Techniques illégales | Techniques illégales | ✅ | Injonction ou mise en garde | Promesse forte (secret, garantie) | ❌ |
| mrmalalenglish | Question directe + liste chiffrée | Confusion + règle simple | ❌ | Autre | Titre explicite du thème | ❌ |
| tresor.english | Expression répétée + question de sens | Expression répétée + question de sens | ✅ | Autre | Autre | ✅ |

**Proposition : grosse passe à **50** contenus/créateur** (1/3 créateurs ont même tête ET même queue à 30 et 50). Décision à toi.

## 6. Coût, durée et projection de la grosse passe

Coût réel Phase 1 : **3.95 $** (Apify 1.83 $, Groq 0.34 $, modèles 1.78 $) pour 148 contenus, soit ~0.03 $/contenu.

**Projection complète de la grosse passe (20 créateurs × 50 = 1000 contenus, ~300 contrastés), par service** (mesures du pilote) :

| Service | Poste | Estimation |
|---|---|---|
| **Apify** | Filtre ~30 comptes candidats (métadonnées 50) | ~5,7 $ |
| Apify | Collecte médias 1000 vidéos (AVEC correctif apidojo) | ~0,3 $ |
| Apify | Commentaires ~300 contrastés (scrapeforge) | ~1,5 $ |
| Apify | Recollecte J+7 « en attente » (métadonnées 20 comptes) | ~3,8 $ |
| **Apify total** | | **~11 $** |
| **OpenRouter** | Niveaux 1-2 (1000) | ~1,4 $ |
| OpenRouter | Niveaux 3-4 (~300 contrastés) | ~2,3 $ |
| OpenRouter | Grille passe 1 + passe 2 (1000) | ~4,3 $ |
| OpenRouter | Synthèse Sonnet 5.5 | ~0,7 $ |
| OpenRouter | Classement du filtre (~30 comptes) | ~0,1 $ |
| OpenRouter | STT whisper (85 600 s) si voie OpenRouter | ~0,7 $ |
| **OpenRouter total** | | **~9,5 $** (−50 % sur le batchable avec `:batch` → ~6–7 $) |
| **Groq** | Transcription (85 600 s d'audio) | **0 $** (quota gratuit), ~1,5 j à 2 modèles // |

**Total ~18–20 $** (dominé par Apify : filtre + recollecte), **~15–16 $ avec `:batch`**. Durée dominée par la transcription. Cohérent avec l'estimation ~15–18 $ de la fiche §9.

## 7. À faire avant la grosse passe (rappel Arrêt B)

- Correctif **apidojo** (cap ~10/run → lots de ≤ 10 URL, ~3,75 $ économisés sur 1000 vidéos).
- **2 modèles Groq en parallèle** (large-v3 + turbo) + pause/reprise → transcription ~1,5 j au lieu de ~3 j.
- **Durcir le 2ᵉ regard** du filtre (mrmalalenglish 26 % de désaccord pré-filtre/Niveau 1).
- **Décalé** : recollecte J+7 (seuil d'âge, §8) + re-mesure des 6 flops jeunes de mrmalalenglish.
