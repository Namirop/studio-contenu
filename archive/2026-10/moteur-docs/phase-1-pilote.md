# Moteur de hooks — Phase 1 : pilote

Consigne pour Claude Code, à exécuter dans `studio-contenu/moteur`.
Contexte : `docs/moteur-hooks-brief.md` (stratégie, **pas une liste de tâches**) et `docs/rapport-benchmark.md` (modèles retenus).
Cette fiche est la seule consigne de la phase. Elle compte trois arrêts (§10), à ne pas franchir sans le go de Romain.

---

## 1. Objectif

Faire tourner **toute la chaîne du moteur** sur 2 créateurs × 50 contenus : collecte, analyse niveaux 0 à 4, grille de classement, classement, calcul du lift. Le but est de **valider la chaîne, pas de tirer des conclusions** : avec 2 créateurs, aucun pattern ne peut être répliqué (brief §4.4). Les résultats sont une photo de test.

Ce que le pilote doit trancher :
1. la grille de classement (types de hook, sujets, structures, formats), validée par Romain ;
2. le modèle qui classe dans la grille (passe 2) ;
3. le coût réel par contenu, pour chiffrer la grosse passe ;
4. **30 ou 50 contenus par créateur** (brief §11) ;
5. le seuil d'âge de 7 jours pour classer un flop (brief §4.3).

Le code du pilote est celui de la grosse passe : rien de jetable.

## 2. Hors périmètre

- Synthèse finale, bibliothèque de patterns rédigée, générateur de scripts : grosse passe et phases suivantes.
- Nouveau benchmark de modèles : les choix du rapport sont figés. Seul le classement de la passe 2 est testé (§6).
- Découverte automatique de comptes, Instagram.
- Ne pas toucher à `veille.mjs`, à la tâche planifiée `kairn-veille`, ni aux sections existantes de `config.json`.

## 3. Reprise du banc (déjà en place, à garder)

Garde-fous (plafonds, compteur incluant les échecs, cache, disjoncteur à +50 %, relance en cas de format invalide), collecte uniquement via `lib/sources/`, outillage vidéo `video/`, correctif `framesT3` (`fps = min(0.5, 60/durée)`), palier Flex de Gemini, secours par tâche.

Modèles (rapport §0) :

| Niveau | Tâche | Modèle | Secours |
|---|---|---|---|
| 1 | hook, sujet, structure, dans_niche | `openai/gpt-5.6-luna` | un autre fournisseur de Luna |
| 2 | 3 premières secondes | `qwen/qwen3-vl-32b-instruct`, images séparées | `google/gemini-3.7-flash` |
| 3 | décomposition | `qwen/qwen3.8-omni-flash`, vidéo native | `anthropic/claude-sonnet-5` |
| 4 | commentaires | `google/gemini-3.7-flash` (Flex) | Luna |
| grille (passe 1) | construction de la grille | Sonnet 5.5 (ID épinglé, prix vérifié) | Sonnet 5 |

Le basculement vers un secours est automatique en cas d'indisponibilité, journalisé, et signalé dans le rapport avec l'écart de coût.

## 4. Créateurs et collecte

### 4.1 La niche, dans la config (validée par Romain le 29/09)

La niche de Kairn est large : **retenir ce qu'on apprend** (PRODUCT.md : Kairn segmente par le geste, recevoir une info et vouloir la garder, pas par domaine). `projets/kairn/config.json` la décrit ainsi, et le moteur doit reconnaître seul ces catégories :

- **cœur** `memoire` : mémorisation et méthodes pour retenir (répétition espacée, techniques de mémoire, « j'oublie tout », « apprendre plus vite ») ;
- `revision` : élèves et étudiants, méthodes de travail, examens ;
- `langues` : vocabulaire, apprentissage d'une langue ;
- `lecture` : retenir ce qu'on lit (livres, articles) ;
- `autoformation` : apprendre seul, pour le travail ou par intérêt (tech, IA, docs, cours en ligne, montée en compétence pro) ;
- `culture_g` : culture générale, « le saviez-vous », anecdotes, faits (un public qui aime apprendre et oublie) ;
- `adjacent_productivite` : productivité, prise de notes, « second cerveau ». **Adjacent** : ces contenus ne comptent pas dans la part « dans la niche » du compte ; un compte dominé par cette catégorie passe en « à regarder » ;
- `autre_niche` : dans la niche, mais aucune des précédentes ;
- `hors_niche` : vlog, humour sans lien, vie perso, etc. ;
- `indetermine` : la légende ne permet pas de trancher.

Un même compte peut couvrir plusieurs sous-niches. Le modèle **doit** répondre `indetermine` quand il n'est pas sûr (avec un indice de confiance de 0 à 1) plutôt que de forcer une case.

### 4.2 Filtre de pertinence des comptes, AVANT toute analyse payante

Un compte n'entre dans le moteur que si **l'essentiel de son contenu** est dans la niche, et pas seulement une vidéo qui a marché.

1. Collecter les **métadonnées seules** des 50 derniers contenus (clockworks, environ 0,19 $ par compte) : légendes, hashtags, texte des carrousels quand il est disponible.
2. Classer chaque contenu d'après sa légende et ses hashtags, avec un modèle texte bon marché (Luna, environ 0,001 $ par compte) : sous-niche ou `hors_niche`, plus un indice de confiance.
3. Calculer le **profil du compte** : part de contenus dans la niche, sous-niche dominante, autres sous-niches présentes.
4. Règle :
   - **retenu** si au moins 60 % des contenus sont dans la niche ;
   - **à regarder** entre 30 et 60 % : remonté à Romain avec des exemples de légendes ;
   - **écarté** sous 30 %.
5. Sauvegarder le profil dans `projets/kairn/donnees/comptes/<compte>.json`. Il accompagne toutes les sorties suivantes.

La légende ne suffit pas toujours à juger (une légende vide, « part 2 », des emojis seuls, des hashtags génériques comme #fyp). Les contenus `indetermine` sont comptés à part et ne pèsent pas dans le pourcentage. **Deuxième regard** : si un compte a plus de 30 % d'indéterminés, le texte de l'image de couverture de ces contenus est lu par qwen-vl (quelques centimes), puis le contenu est reclassé. Si le compte reste au-dessus de 30 % d'indéterminés, il passe en « à regarder ». Au niveau 1, le moteur rejuge chaque contenu retenu à partir de la transcription, et **l'écart entre le pré-filtre et le niveau 1** est mesuré au pilote. Si le pré-filtre se trompe trop (plus de 20 % d'écart), on le corrige avant la grosse passe.

**Témoin externe** : une vidéo de la niche qui perce sur un compte écarté (hors niche) n'entre pas dans le calcul du lift, puisque la médiane de son créateur reflète une autre audience. Elle est gardée à part, comme témoin externe : analysée seule (niveaux 1 à 3, quelques centimes), puis comparée aux patterns trouvés dans la niche. Si elle utilise les mêmes codes, c'est une confirmation forte que le pattern marche hors de son audience d'origine. Au pilote, on garde les témoins externes rencontrés pendant le filtre, sans en chercher activement.

Ce filtre sert aussi à la découverte automatique de comptes, plus tard : un créateur qui a une vidéo gagnante dans la veille ne devient candidat qu'après ce filtre.

### 4.3 Créateurs du pilote

- **Créateur 1 : @robin.stud** (48 contenus déjà collectés ; compléter jusqu'à 50 si possible). Il passe quand même le filtre du §4.2, pour étalonner le filtre.
- **Créateur 2 : sous-niche langues**, avec au moins 50 contenus et un écart net entre réussites et flops. Candidats dans `projets/kairn/config.json` : mrmalalenglish, tresor.english, hola_en_francais, betheone00, erina..smr. @appinglish est exclu (10 contenus). Tous les candidats passent le filtre du §4.2, et CC propose à l'arrêt A celui qui est retenu avec le meilleur écart.
- Collecte complète des 2 profils retenus : vidéos, images des carrousels, et commentaires **seulement pour les contenus contrastés** (§5).
- Contenus épinglés : identifiés (`isPinned`) et exclus des calculs de médiane et de lift.

## 5. Chaîne d'analyse

**Niveau 0 (code, gratuit)** : ratios aux vues (enregistrements, partages, commentaires, likes), heure et jour de publication, longueur de la légende, hashtags extraits de la légende (le champ dédié n'est pas fiable), âge du contenu.

**Performance relative (code)** :
- chaque contenu est comparé à la **médiane glissante** de son créateur (les 10 contenus les plus proches dans le temps, hors épinglés), et non à la médiane globale ;
- **règle d'âge** : aucun âge minimum pour être une réussite ; il faut au moins 7 jours pour être classé flop et pour entrer dans la médiane. Entre les deux, le contenu reste « en attente » ;
- **contrastés** = les 15 % du haut et les 15 % du bas de chaque créateur, **parmi les contenus dans la niche**.

**Niveau 1 (Luna, tous les contenus)** : sortie du banc (T1), dont `dans_niche` et `sous_niche`.

**Niveau 2 (qwen-vl, contenus dans la niche seulement)** : sortie du banc (T2).

**Niveau 3 (qwen-omni, contrastés seulement)** : sortie du banc (T3), puis **réinjection du texte parlé** : pour chaque segment de la chronologie, le code insère les phrases Groq dont l'horaire tombe dans le segment (une phrase à cheval va dans le segment qui en contient la plus grande part). Le texte du modèle est conservé à côté, dans un champ distinct. Test unitaire obligatoire.

**Niveau 4 (gemini-flash, contrastés seulement)** : 30 commentaires par contenu, conventions de `projets/kairn/donnees/arbitrage-t4.md` intégrées au prompt (une réponse au quiz vaut `niche` ; une question de méthode vaut `niche`, pas `app`).

**Contrôle automatique à chaque sortie** : timecodes au-delà de la durée réelle = échec (brief, rapport §3), relance puis secours.

## 6. Grille de classement

**Passe 1, construction (Sonnet 5.5)** : à partir des descriptions libres des niveaux 1 à 3 d'environ 100 contenus, le modèle propose une **liste fermée** sur **quatre axes séparés** :
- **type de hook** (la forme de l'accroche, indépendante du sujet) ;
- **sujet** (de quoi parle le contenu) ;
- **structure de script** ;
- **format** (face caméra, texte à l'écran, carrousel, animation…).

Pour chaque catégorie : un nom, une définition d'une phrase, 2 exemples tirés du jeu (avec lien), et le nombre de contenus concernés. Il faut **entre 6 et 15 catégories par axe**, plus une case « autre ». Hook et sujet ne doivent jamais se mélanger : « N techniques illégales pour X » est un type de hook, et « X » est un sujet.

**Arrêt B : Romain valide la grille** (§10). C'est sa seule tâche de lecture dans cette phase.

**Passe 2, classement** : chaque contenu est rangé dans une case par axe. Deux candidats, Luna et gemini-flash, sur tous les contenus du pilote :
- **accord entre les deux** mesuré par axe ;
- les désaccords sont tranchés par Sonnet 5.5, qui sert de référence, et on retient le candidat le plus souvent d'accord avec cette référence ;
- si l'écart de coût sur la grosse passe est inférieur à 2 $, on prend le plus fiable ;
- la case « autre » doit rester sous 10 % par axe. Au-delà, on révise la grille.

## 7. Calcul (code, pas de LLM)

Pour chaque catégorie de chaque axe, par créateur :
- nombre de contenus ;
- **lift** : la performance médiane des contenus de la catégorie (par rapport à la médiane glissante) divisée par celle des contenus du même créateur hors catégorie ;
- le même calcul sur les enregistrements par vue (qualité d'audience, brief §4.7).

**Traçabilité** : chaque chiffre renvoie aux contenus qui le composent (liens), et chaque contenu porte son compte, la sous-niche du compte et celle du contenu. Un pattern affiche toujours « vu chez : @compte (sous-niche, part dans la niche), … ».

**Déclinabilité** (mesurée dès le pilote, à confirmer à la grosse passe) : pour chaque type de hook, le nombre de **sujets différents** sur lesquels il a été utilisé, et le lift sur chacun. Un hook utilisé sur plusieurs sujets avec un lift qui tient est marqué **déclinable**, avec les sujets déjà couverts. Exemple : « N techniques illégales pour X » chez robin, décliné sur les maths, l'anglais, la PACES…

Deux sorties en plus :
- **hook × sujet** : un tableau croisé pour voir si un type de hook marche indépendamment du sujet ;
- **dans la niche / hors niche** : le lift calculé séparément (brief §4.10).

Avec 2 créateurs, aucune réplication n'est possible. Le rapport affiche ces chiffres comme **non concluants**, avec le nombre de contenus derrière chacun. Pas d'agrégation entre les 2 créateurs. Tester une régression avec effet créateur est facultatif ; si c'est fait, elle est présentée à part, avec ses limites.

## 8. Les deux décisions du brief

**30 ou 50 contenus** : refaire le calcul du §7 sur les 30 contenus les plus récents de chaque créateur, sans nouvel appel aux modèles (tout est en cache), puis comparer le classement des catégories par lift. Si les catégories en tête et en queue sont les mêmes, la grosse passe se fait à 30 ; sinon à 50. La comparaison est affichée, et c'est Romain qui décide.

**Seuil d'âge** : 7 jours après la première collecte, recollecter **les métadonnées seulement** des 2 créateurs (environ 0,40 $), puis mesurer la hausse des vues selon l'âge du contenu au premier relevé (moins de 3 j, 3 à 7 j, 7 à 14 j, plus de 14 j). Le seuil retenu est l'âge à partir duquel la hausse passe sous 10 %. Au passage, mesurer la **vitesse de décollage** (vues à J+x rapportées aux vues finales). Cette étape tourne en décalé : elle ne bloque pas l'arrêt C, mais elle doit être faite avant la grosse passe.

## 9. Coûts et plafonds

Estimation indicative, que CC chiffre en dry-run à l'arrêt A :

| Poste | Estimation |
|---|---|
| Filtre de pertinence (~6 comptes × 50 légendes, 2e regard compris) | ~1,20 $ |
| Collecte complète (2 × 50, vidéos et images) | ~0,30 $ |
| Groq | ~0,10 $ |
| Niveaux 1 et 2 | ~0,20 $ |
| Niveaux 3 et 4 (~30 contrastés) | ~0,45 $ |
| Commentaires Apify (~30 × 30, scrapeforge à 0,0005 $) | ~0,45 $ |
| Grille passe 1 (Sonnet 5.5) | ~0,50 à 1,50 $ |
| Passe 2 (2 candidats + arbitrage) | ~0,30 $ |
| Recollecte à J+7 | ~0,40 $ |
| **Total** | **~5 $** (dont Apify ~2 $, dans le crédit gratuit) |

> **Quota Apify partagé.** Le crédit gratuit (5 $/mois d'usage plateforme, renouvelé le **3 de chaque
> mois** : cycle courant → 02/10, prochain crédit **03/10/2026**) est **commun avec la veille hebdo**.
> Au dry-run de l'arrêt A, chiffrer la part Apify du pilote **et** ce que la veille consomme sur le
> même cycle, pour confirmer qu'on tient sous les 5 $ (sinon décaler la grosse dépense après le 3).

**Plafond dur de la phase : 8 $.** Plafond par jour et par exécution dans `projets/kairn/config.json`. Si le coût réel dépasse de plus de 50 % l'estimation d'une étape, le disjoncteur coupe. La clé OpenRouter dédiée est à remonter à 8 $ par Romain avant l'arrêt A.

## 10. Arrêts

**Arrêt A : filtre, collecte et plan (dépense ≤ 2 $).**
Rendre : le profil de chaque compte passé au filtre (§4.2 : part dans la niche, sous-niches, décision, 3 exemples de légendes par compte), le créateur 2 proposé avec sa raison, la collecte des 2 profils (taux de remplissage des champs, épinglés, contenus « en attente » selon la règle d'âge), la répartition dans la niche / hors niche une fois le niveau 1 passé, la liste des contrastés, et le dry-run chiffré du reste. **STOP.**

**Arrêt B : grille (après les niveaux 1 à 4 et la passe 1).**
Rendre : `projets/kairn/rapports/grille-v1.md`, lisible par un humain : pour chaque axe, les catégories avec définition, 2 exemples cliquables et effectif. Rendre aussi le coût réel à ce stade et les incidents (secours déclenchés, échecs). **STOP.** Romain valide, renomme, fusionne ou scinde des catégories.

**Arrêt C : rapport du pilote.**
Rendre `docs/rapport-pilote.md` :
- le modèle de la passe 2 retenu, avec l'accord mesuré et le taux de « autre » par axe ;
- le tableau des lifts par créateur et par axe, marqué **non concluant**, avec les effectifs ;
- hook × sujet, dans la niche / hors niche, et la déclinabilité par type de hook ;
- la fiabilité du pré-filtre de comptes (écart avec le niveau 1) ;
- 30 contre 50, avec la proposition ;
- le coût réel par contenu et par niveau, puis la projection de la grosse passe (20 créateurs × 30 ou × 50, avec et sans Batch) ;
- les incidents, et ce qui a surpris ;
- le seuil d'âge s'il est déjà mesuré, sinon la date prévue de la recollecte.
Proposition seulement : la décision revient à Romain.

## 11. Tests

`node --test` : profil de compte et règle 60/30 % (indéterminés exclus), médiane glissante (épinglés exclus), règle d'âge (réussite, flop, en attente), sélection des contrastés parmi les contenus dans la niche, réinjection Groq dans les segments (phrase à cheval), détection des timecodes hors durée, calcul du lift sur un petit jeu construit à la main, comparaison 30 contre 50. `npm test` de la veille doit rester vert.

## 12. Commits

Petits commits séparés : collecte et règles d'âge et de médiane → niveaux 0 à 4 et réinjection → grille passe 1 → passe 2 → calcul et rapport. Aucune vidéo ni aucun secret dans le dépôt.
