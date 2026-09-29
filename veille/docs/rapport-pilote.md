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

Pour chaque axe et créateur, la catégorie au lift le plus fort et le plus faible (lift = médiane du lift des contenus de la catégorie ÷ celle des autres contenus du créateur ; effectif entre parenthèses).

**hook**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Techniques illégales ×3.5 (n=34) | Injonction ou mise en garde ×0.3 (n=2) |
| mrmalalenglish | Question directe + liste chiffrée ×3.0 (n=24) | Autre ×0.4 (n=5) |
| tresor.english | Expression répétée + question de sens ×4.4 (n=28) | Autre ×0.1 (n=4) |

**sujet**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Organisation et rentrée ×2.0 (n=6) | Mémorisation et révision générales ×0.5 (n=16) |
| mrmalalenglish | Prononciation ×20.4 (n=3) | Autre ×0.4 (n=3) |
| tresor.english | Expressions idiomatiques anglaises ×5.4 (n=31) | Méthodes d'apprentissage des langues ×0.1 (n=3) |

**structure**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | Annonce de N techniques puis développement ×2.6 (n=38) | Problème, recadrage, méthode en étapes ×0.4 (n=10) |
| mrmalalenglish | Question, annonce de liste, énumération ×3.7 (n=28) | Question, temps de réflexion, révélation ×0.4 (n=2) |
| tresor.english | Répétition, question, traduction, exemple ×3.4 (n=24) | Autre ×0.1 (n=3) |

**format**

| Créateur | catégorie + forte | catégorie + faible |
|---|---|---|
| robin.stud | — | — |
| mrmalalenglish | Shadowing audio ×9.0 (n=3) | Autre ×0.4 (n=2) |
| tresor.english | Expression affichée et répétée ×4.1 (n=19) | Shadowing audio ×0.1 (n=2) |

## 3. Traits — lifts INTRA-créateur (l'axe qui varie dans un créateur)

Pour chaque créateur, la valeur de trait au lift le plus fort (ce que le pilote cherche : ce qui distingue une réussite d'un flop CHEZ un même créateur).

| Créateur | public | promesse | ouverture | chiffre_hook | mot_transgressif | adresse_tu |
|---|---|---|---|---|---|---|
| robin.stud | cible ×1.7 | resultat_chiffre ×4.0 | question ×3.9 | true ×5.1 | true ×2.2 | false ×1.9 |
| mrmalalenglish | large ×1.5 | facilite ×4.0 | question ×3.9 | true ×2.9 | — | true ×3.4 |
| tresor.english | large ×2.1 | aucune ×3.2 | question ×3.2 | true ×1.5 | — | false ×1.1 |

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

**Projection grosse passe (20 créateurs, mesures du pilote)** : modèles ~4–5 $ à 50 contenus/créateur (×1000), ~3 $ à 30 ; **−50 % avec OpenRouter `:batch`**. Apify ~4 $ (filtre ~20 comptes 3,8 $ + médias 0,30 $ AVEC le correctif apidojo, contre ~4 $ sans). Groq gratuit (quota) mais **~1,5 j** de transcription (2 modèles //). Total ~**8–10 $ à 50**, ~**6–8 $ à 30** hors durée ; ~5–7 $ avec Batch. Durée dominée par la transcription (§7 Arrêt B).

## 7. À faire avant la grosse passe (rappel Arrêt B)

- Correctif **apidojo** (cap ~10/run → lots de ≤ 10 URL, ~3,75 $ économisés sur 1000 vidéos).
- **2 modèles Groq en parallèle** (large-v3 + turbo) + pause/reprise → transcription ~1,5 j au lieu de ~3 j.
- **Durcir le 2ᵉ regard** du filtre (mrmalalenglish 26 % de désaccord pré-filtre/Niveau 1).
- **Décalé** : recollecte J+7 (seuil d'âge, §8) + re-mesure des 6 flops jeunes de mrmalalenglish.
