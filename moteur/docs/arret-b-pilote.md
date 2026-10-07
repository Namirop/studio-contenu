# Arrêt B — pilote du moteur de hooks

Rendu de l'Arrêt B (fiche `docs/phase-1-pilote.md` §10) : la grille est dans **`projets/kairn/rapports/grille-v1.md`** ;
ici, la couverture, le coût réel, les incidents, les durées mesurées + la projection de la grosse
passe, et les trois points demandés (apidojo, 2ᵉ regard, flops jeunes de mrmalalenglish). **STOP** :
rien n'est classé (passe 2) avant ta validation de la grille.

Créateurs : **robin.stud** (révision), **mrmalalenglish** (langues, varié), **tresor.english** (langues,
mono-format). Les deux « langues » servent de premier test de réplication, **non concluant** (2 comptes).

## 1. La grille (`projets/kairn/rapports/grille-v1.md`)

Passe 1 (Sonnet 5.5, un appel, 0,12 $) sur 148 contenus dans la niche, 4 axes séparés :

| Axe | Catégories (hors « autre ») | « autre » | Têtes de file |
|---|---|---|---|
| Type de hook | 12 | 4 (2,7 %) | Techniques illégales (34), Question + liste chiffrée (34), Expression répétée + question de sens (36) |
| Sujet | 13 | 3 (2,0 %) | Expressions idiomatiques (36), Phrases utiles EN (24), Mémorisation/révision (14) |
| Structure | 10 | 6 (4,0 %) | Annonce N techniques (34), Question→liste→énumération (32), Répétition→sens→traduction (34) |
| Format | 7 | 7 (4,7 %) | Texte + voix off (50), Face caméra (40), Expression affichée/répétée (25) |

**Hook et sujet sont bien séparés** (« Techniques illégales » = hook ; « Méthodes par matière » = sujet).
Chaque créateur a sa signature : robin = techniques illégales / révision / face caméra ; mrmal = question +
liste chiffrée / phrases-vocabulaire / texte à l'écran ; tresor = expression répétée / idiomes / expression
affichée. Toutes les cases « autre » sont **sous 10 %** → pas de révision imposée. **À valider par toi**
(renommer / fusionner / scinder). *Note : les effectifs de la passe 1 sont estimés par le modèle (léger
surcompte) ; la passe 2 fera le classement exact.*

## 2. Couverture des niveaux

| Niveau | Modèle | Cible | Réussis | Échecs |
|---|---|---|---|---|
| 1 (hook/sujet/structure + niche) | Luna | 148 | **148** | 0 |
| 2 (3 premières secondes) | qwen-vl (images) | 148 dans la niche | **138** | 10 échecs de format (sautés, pas de disqualification en cascade) |
| 3 (décomposition + verbatim Groq) | qwen-omni (vidéo) | 44 contrastés | **43** | 1 erreur persistante (vidéo) |
| 4 (commentaires) | gemini-flash | 44 contrastés | **44** (T4) | 372 commentaires ; 15 posts sans commentaire (flops peu commentés) |

Réinjection du verbatim Groq : **43 chronologies** enrichies (champ `verbatim` à côté du `entend` du modèle).

## 3. Coût réel et budget

**Phase 1 : 2,80 $** — Apify 1,83 $, Groq 0,34 $, modèles 0,63 $. Détail :

| Étape | Apify | Groq | Modèles |
|---|---|---|---|
| Filtre (6 comptes) | 1,09 | — | 0,01 |
| Collecte médias (138 vidéos, 20 images) | 0,55 | — | — |
| Niveau 1 (148) | — | 0,34 | 0,10 |
| Niveau 2 (138) | — | — | 0,07 |
| Niveau 3 (43) | — | — | 0,27 |
| Niveau 4 (comm. + 44) | 0,19 | — | 0,06 |
| Grille passe 1 | — | — | 0,12 |

Coûts Phase 0 archivés dans `projets/kairn/donnees/couts-phase0.json` : le plafond de phase 8 $ s'applique à la
Phase 1 seule (reste ~5,20 $). Quota Apify gratuit (5 $/mois, renouv. **03/10**) : veille TikTok en pause.

## 4. Incidents (et correctifs déjà en place)

- **apidojo n'a résolu que ~10 vidéos par run** (exactement 10 sur les 3 créateurs) → le secours clockworks
  a porté 108/138 vidéos, d'où médias à 0,55 $ au lieu de ~0,19 $. Voir §6.
- **10 échecs de format Niveau 2** (qwen-vl) : au banc, un échec de format écartait le candidat pour TOUTE
  la tâche (91 contenus sautés au 1ᵉ essai). Corrigé : au pilote (modèle unique retenu) un échec ne saute
  que **le contenu fautif**. 138/148 couverts après correctif.
- **Réinjection Niveau 3 muette** au 1ᵉ passage : le nom de colonne T3 inclut l'entrée
  (`qwen-omni_video`) ; corrigé (recherche par préfixe). 43/44 enrichies après relance (cache, ~0 $).
- **Sonnet 5.5 exige le reasoning** (HTTP 400 sinon) et, avec un digest de 33k tokens, épuisait la sortie
  en raisonnement (réponse vide). Corrigé : reasoning activé, digest trimé (13k tokens), budget de sortie
  relevé. Grille produite au 3ᵉ essai.
- 1 vidéo en erreur persistante au Niveau 3 ; 15 posts sans commentaire au Niveau 4 (flops peu engagés).

## 5. Durées mesurées et projection de la grosse passe

Instrumentation ajoutée en cours de pilote (`projets/kairn/donnees/durees.json`) : mesures fiables pour
**Niveau 4 (1330 s)** et **grille (48 s)** ; étapes antérieures reconstituées depuis les horodatages de
session (transcription + Niveau 1 ~20 min, médias ~12 min, Niveau 2 ~15 min, Niveau 3 ~15 min). Peu ou pas
d'attente quota au pilote (Groq large-v3 : 12 154 s d'audio, bien sous le quota de 28 800 s/j).

**Le vrai goulot de la grosse passe est la transcription, borné par le quota Groq** :

- Pilote : 142 vidéos, **12 154 s d'audio** (moyenne 86 s/vidéo).
- Grosse passe (20 × 50 = 1000 vidéos) : **~85 600 s d'audio (23,8 h)**.
- Quota transcription : **~3,0 jours avec 1 modèle Groq**, **~1,5 jour avec 2 modèles en parallèle**
  (large-v3 + turbo, quotas séparés de 28 800 s/j).

→ le plan « 2 modèles Groq en parallèle avec pause/reprise » est justifié : il divise par ~2 la durée de
transcription. Coût grosse passe (hors durée) projeté sur les mesures : ~8–12 $ **avec** le correctif
apidojo (§6), contre ~12–16 $ sans (médias qui explosent).

## 6. apidojo : cap à ~10 par run et projection médias (point 1)

`apidojo/tiktok-scraper` renvoie **exactement 10 vidéos résolues par run** (constant sur les 3 créateurs),
cohérent avec le modèle « 10 premiers gratuits par requête » de ses autres actors. Avec 48–50 URL dans un
seul run, ~10 passent par apidojo (0,0003 $) et le reste tombe sur le **secours clockworks** (~0,005 $/vidéo
avec téléchargement) : d'où 0,55 $ au lieu de 0,19 $.

**Correctif proposé pour la grosse passe** (à implémenter dans `lib/sources/tiktok.mjs` `completer`, partagé
avec la veille) : **découper les `startUrls` en lots de ≤ 10 par run apidojo** (frais de run apidojo = 0 $).
Projection sur 1000 vidéos : **~0,30 $ (tout apidojo) vs ~4,06 $ (comportement actuel) → ~3,75 $ économisés**.

## 7. 2ᵉ regard à durcir (point 2)

Le pré-filtre §4.2 (légende seule) et le Niveau 1 (transcription) sont d'accord à **90 % global**, mais
**mrmalalenglish à 26 %** de désaccord : ses légendes vagues (#fyp, « pt1 ») le font sous-classer, la
transcription le remet dans la niche. Le 2ᵉ regard qwen-vl (couverture) ne s'est déclenché qu'au-dessus de
30 % d'indéterminés et n'a pas suffi. **Pistes pour la grosse passe** : (a) abaisser le seuil de déclenchement
du 2ᵉ regard (ex. 15–20 %) ; (b) lire la couverture d'office pour tout indéterminé, pas seulement quand le
compte en cumule beaucoup ; (c) pondérer le profil du compte par la confiance du classement.

## 8. Flops jeunes de mrmalalenglish → à re-mesurer à J+7 (point 3)

mrmalalenglish poste souvent : ses 6 flops **analysés** (contrastés bas) ont 7 à 18 jours et un lift 0,18–0,42.

| id | âge | lift |
|---|---|---|
| 7688490973868936481 | 7 j | 0,33 |
| 7688034452194315552 | 8 j | 0,37 |
| 7687871468067179808 | 8 j | 0,18 |
| 7687126223817854241 | 10 j | 0,42 |
| 7684709130283552032 | 17 j | 0,30 |
| 7684238539655105825 | 18 j | 0,36 |

Lifts bas → sortie de la zone flop peu probable, mais **à confirmer à la recollecte J+7** (§8 de la fiche) :
re-mesurer ces 6 (et les 14 « en attente » de mrmal), signaler tout contenu dont le lift repasse au-dessus
de 1 — son analyse niveaux 3-4 serait alors requalifiée.

## 9. Comparaison Groq large-v3 vs turbo (préalable au plan 2-modèles)

Sur 8 vidéos déjà transcrites (gratuit, quota Groq) : turbo **~0,5 s/vidéo**, qualité comparable, souvent
**plus complète** (listes de métiers avec formes féminines, vocabulaire anglais que large-v3 laissait
tomber). Deux artefacts turbo : **duplication occasionnelle de la phrase d'ouverture** (« X. X. ») — gênant
pour les « premiers mots » — et une troncature rare. Les deux modèles écorchent pareillement les noms
propres (« Trésor » → « Trisorby »). **Verdict** : turbo est exploitable pour la grosse passe, à condition
d'un **dédoublonnage des phrases consécutives identiques** ; les deux modèles peuvent tourner en parallèle
sur leurs quotas séparés.

## 10. Reprise sans perte ni double paiement (point interruption)

**Prouvé par test** (`moteur/lib/cache.test.mjs`, « reprise après interruption ») : une passe interrompue
après 2 contenus, reprise par un **nouveau process** sur le cache disque, ne repaie aucun contenu déjà fait
et n'en perd aucun. Vérifié aussi en réel : Niveau 2 relancé = 56 cache-hits (0 $ dessus) ; Niveau 3 relancé
= 42 cache-hits. Le cache (`projets/kairn/donnees/cache/`, clé = contenu+modèle+mode+version) rend chaque étape
idempotente : PC éteint puis rallumé, on reprend où on s'était arrêté.

## Suite (après ton go)

- **Passe 2** : classer les 148 contenus dans la grille validée (Luna vs gemini-flash, arbitrage Sonnet 5.5),
  mesurer l'accord par axe.
- **Calcul du lift par catégorie et par créateur** + réplication robin / mrmal / tresor (toujours non
  concluante), hook × sujet, dans la niche / hors niche, déclinabilité.
- **À implémenter avant la grosse passe** : correctif apidojo (§6), 2 modèles Groq en parallèle + pause/reprise
  (§9), durcissement du 2ᵉ regard (§7).
- **Décalé** : recollecte J+7 (§8) et seuil d'âge.
