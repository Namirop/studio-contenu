# Arrêt A — pilote du moteur de hooks

Rendu de l'Arrêt A (fiche `docs/phase-1-pilote.md` §10). **STOP** : rien n'est émis au-delà du Niveau 1 avant ton go.

Créateurs retenus : **robin.stud, mrmalalenglish, tresor.english** (robin.stud = créateur 1 ; mrmalalenglish pour la variété ; tresor.english pour le contraste ; les deux « langues » = premier test de réplication, non concluant).

## 1. Profil des comptes passés au filtre (§4.2)

| Compte | Contenus | Dans la niche | Indéterminés | Décision | Sous-niche dominante |
|---|---|---|---|---|---|
| betheone00 | 50 | 73 % | 40 % | a_regarder | langues |
| erina..smr | 50 | 30 % | 0 % | a_regarder | langues |
| hola_en_francais | 44 | 100 % | 0 % | retenu | langues |
| mrmalalenglish | 50 | 95 % | 22 % | retenu | langues |
| robin.stud *(c1)* | 48 | 98 % | 0 % | retenu | revision |
| tresor.english | 50 | 100 % | 2 % | retenu | langues |

- **mrmalalenglish** — ex. légendes : « VOYELLES LONGUES EN ANGLAIS : MAÎTRISEZ CES SONS ET AMÉLIORE » · « 6 sons anglais que les francophones prononcent souvent mal ! » · « Apprenez 20 phrases essentielles à la banque en anglais et e »
- **robin.stud** — ex. légendes : « 4 moments dans l’année qu’un étudiant ne peut pas rater. 📚  » · « 4 techniques illégales pour réussir ton année scolaire 📚 #s » · « 4 techniques illégales pour arrêter d’oublier tes cours #stu »
- **tresor.english** — ex. légendes : « So far so good 🇺🇸🇬🇧 Qu’est ce que cela veut dire ? Appre » · « You can’t make me 😳 Qu’est ce que cela veut dire ? Apprends » · « No guts , no glory 😳 Qu’est ce que cela veut dire ? Apprend »

## 2. Collecte des créateurs retenus

| Créateur | Contenus | Vidéos | Carrousels | Épinglés (exclus) | réussite / flop / en attente |
|---|---|---|---|---|---|
| robin.stud | 48 | 48 | 0 | 0 | 23 / 25 / 0 |
| mrmalalenglish | 50 | 40 | 10 | 3 | 20 / 16 / 14 |
| tresor.english | 50 | 50 | 0 | 3 | 27 / 20 / 3 |

Taux de remplissage des champs clés (audit §5.1), par créateur :

- **robin.stud** : ⚠️ sous 90 % — hashtags 71 %.
- **mrmalalenglish** : tous les champs clés ≥ 90 %.
- **tresor.english** : tous les champs clés ≥ 90 %.

> Le champ `hashtags` dédié de l'API est incomplet par nature (fiche §5) ; les hashtags sont extraits de la **légende** au niveau 0. Un taux bas sur ce champ n'est donc pas un manque bloquant.

## 3. Répartition dans la niche / hors niche (après Niveau 1)

| Créateur | oui | partiel | non | non jugé |
|---|---|---|---|---|
| robin.stud | 46 | 2 | 0 | 0 |
| mrmalalenglish | 48 | 2 | 0 | 0 |
| tresor.english | 50 | 0 | 0 | 0 |

## 4. Contrastés (top / bas 15 %, dans la niche) et écart réussites/flops

| Créateur | contrastés (hauts × bas) | lift médian haut | lift médian bas | écart |
|---|---|---|---|---|
| robin.stud | 8 × 8 | 7.09 | 0.088 | ×80.8 |
| mrmalalenglish | 6 × 6 | 15.02 | 0.347 | ×43.3 |
| tresor.english | 8 × 8 | 20.92 | 0.206 | ×101.5 |

Contrastés retenus (ids), à analyser aux niveaux 2–4 :

- **robin.stud** — hauts : 7642009435614842145, 7645186818308115745, 7653062748493925665, 7657530666363440416, 7649287223032040737, 7658991010483047712, 7684219987589958945, 7658393981688040736 ; bas : 7646556762161581345, 7654987958403075360, 7646716938546154785, 7642363077035445537, 7647912249444601120, 7652432965426793760, 7657880813266013472, 7659732329660828961
- **mrmalalenglish** — hauts : 7683462214124162337, 7622695627645783318, 7686999073500482849, 7683828956621016353, 7690156680398638368, 7687293588337593633 ; bas : 7687871468067179808, 7684709130283552032, 7688490973868936481, 7684238539655105825, 7688034452194315552, 7687126223817854241
- **tresor.english** — hauts : 7649418191357218080, 7650861119195630880, 7649759481110203681, 7659442867303189793, 7666910967925706016, 7686920264545881376, 7685055913803205921, 7660529535720361248 ; bas : 7685444409432821024, 7685005732034530593, 7684681934571621664, 7657132416322096416, 7664640108267834657, 7662744615140822305, 7685445195890003232, 7660139428144319776

## 5. Écart pré-filtre / Niveau 1 (§4.2)

| Créateur | comparés | accord | désaccord | taux de désaccord |
|---|---|---|---|---|
| robin.stud | 48 | 47 | 1 | 2 % |
| mrmalalenglish | 50 | 37 | 13 | 26 % |
| tresor.english | 50 | 49 | 1 | 2 % |

**Désaccord global : 10 %** (seuil de vigilance fiche §4.2 : > 20 % ⇒ corriger le pré-filtre avant la grosse passe). ✅ sous le seuil.

À surveiller malgré tout : mrmalalenglish 26 % dépassent 20 % **individuellement**. Le pré-filtre (légende seule) sous-classe les comptes à légendes vagues (indéterminés que la transcription remet dans la niche). Piste grosse passe : abaisser le seuil de déclenchement du 2ᵉ regard, ou classer une part sur la couverture d'office.

## 6. Dry-run chiffré du reste (indicatif, §9)

| Poste | Effectif | Estimation |
|---|---|---|
| Niveau 2 (qwen-vl, dans la niche) | 148 | 0.15 $ |
| Niveaux 3-4 (contrastés) | 44 | 0.53 $ |
| Commentaires (scrapeforge, 30/contenu) | 44 | 0.66 $ |
| Grille passe 1 (Sonnet 5.5) | — | 1.00 $ |
| Passe 2 (2 candidats + arbitrage) | — | 0.30 $ |
| Recollecte J+7 (métadonnées) | — | 0.40 $ |
| **Total reste** | | **3.04 $** |

## 7. Budget

Dépensé sur le plafond de phase : **6.05 $ / 8.00 $** → reste **1.95 $** sous le plafond.

⚠️ **Le plafond de phase (8 $) est partagé avec la Phase 0** (banc, ~3,96 $ déjà comptés dans le même `couts.json`). Le reste du pilote est estimé à **3.04 $**, au-dessus des 1.95 $ restants. Avant les niveaux 2-4 : soit relever le plafond (le 8 $ de la fiche visait la Phase 1 seule, hors Phase 0), soit archiver les coûts de la Phase 0. Côté quota Apify : la veille TikTok est en pause, le reste du pilote est surtout modèles/Groq (peu d'Apify) ; le crédit gratuit se renouvelle le 03/10.

## Suite

**STOP.** Après ton go : niveaux 2 (qwen-vl, dans la niche), 3 (qwen-omni, contrastés) et 4 (gemini-flash, commentaires), puis grille passe 1 (Arrêt B). La réplication robin / mrmal / tresor sera affichée par pattern, toujours marquée non concluante (2-3 créateurs).