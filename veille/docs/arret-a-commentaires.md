# Arrêt A — actor de commentaires TikTok (vérification pré-pilote)

Vérification du catalogue Apify demandée avant la collecte du pilote : existe-t-il un actor de
commentaires TikTok **nettement moins cher** que `clockworks/tiktok-comments-scraper` (~0,00125 $/
commentaire) qui tienne les mêmes garanties (champs texte, likes, date, réponses ; même nombre de
commentaires rendus ; tri par likes) ?

**Réponse : oui — `scrapeforge/tiktok-comments-extractor`, 0,0005 $/commentaire (−60 %).** Basculé en
primaire, `clockworks` gardé en secours automatique. Dépense de vérification : **~0,04 $** (quelques
centimes ; catalogue gratuit, quelques runs d'un test sur 1 vidéo). Un point de budget Apify est à
trancher pour le pilote (§4).

---

## 0. Résumé

- **Compte Apify = plan gratuit**, 5 $/mois d'usage plateforme, renouvelé le **3 de chaque mois**
  (conso ~2,58 $/5 $ au 29/09 ; prochain crédit **03/10/2026**). Ce plafond a filtré des candidats (§4).
- Catalogue : **88 actors** « tiktok + comment ». Prix normalisés au palier **FREE** (celui du compte).
- Le plus cher/le mieux établi est justement `clockworks` (0,00125 $, 44 668 users, 16 M runs).
- Testé sur 1 vidéo déjà collectée (@robin.stud/7653062748493925665, 30 commentaires côté clockworks) :
  - **`scrapeforge` tient** : ≥ 30 commentaires, tous les champs, tri par likes, schéma d'entrée
    identique à clockworks → **retenu**.
  - `apidojo` et `epctex` (0,0003 $) **plafonnent à 10 commentaires/vidéo** → écartés.
  - `novi` et `xtdata` (0,0003 $) **refusés (HTTP 402)** : plafond de run ≥ 3 $ impossible à réserver
    sur un compte gratuit à ~2,49 $ restants.
- **Appliqué** : bascule dans `lib/sources/tiktok.mjs`, config, README, CLAUDE.md ; `npm test` vert
  (66 tests) ; test d'intégration réel OK.

---

## 1. Catalogue et prix (palier FREE, gratuit à lister)

Prix par commentaire au palier du compte, écart vs clockworks (0,00125 $). Extrait des candidats
matures ou les moins chers (table complète : 88 actors ; beaucoup ont < 60 users).

| Actor | $/comm. | Écart | Frais fixes | users / runs | Verdict |
|---|---|---|---|---|---|
| **scrapeforge/tiktok-comments-extractor** | **0,0005** | **−60 %** | start 0,00005 | 338 / 287 500 | **RETENU** — schéma = clockworks, tient au test |
| clockworks/tiktok-comments-scraper | 0,00125 | ref | — | 44 668 / 16 M | **secours** (référence) |
| apidojo/tiktok-comments-scraper | 0,0003 | −76 % | — | 3 418 / 7,8 M | écarté : **plafonne à 10/vidéo** |
| epctex/tiktok-comment-scraper | 0,0003 | −76 % | list/reply-query 0,003 | 1 059 / 183 k | écarté : **plafonne à 10/vidéo** |
| novi/tiktok-comment-api | 0,0003 | −76 % | start 0,0001 | 565 / 2,7 M | écarté : **plafond run ≥ 3 $** (402 en gratuit) |
| xtdata/tiktok-comment-scraper | 0,0003 | −76 % | start 0,0001 | 589 / 80 k | écarté : **plafond run ≥ 3 $** (402 en gratuit) |
| thodor/tiktok-comment-exporter | 0,0005 | −60 % | start 0,00005 | 695 / 1 895 | non testé (scrapeforge suffit, plus mûr) |
| datadoping/tiktok-comment-reply-scraper | 0,00035 | −72 % | — | 38 / 11 644 | non testé (peu d'users) |

> `clockworks` est en **tarif par palier** : FREE 0,00125 → DIAMOND 0,00015. Le compte étant gratuit,
> la référence réelle payée est **0,00125 $**. La plupart des concurrents facturent un **prix fixe**
> (le palier du compte ne les fait pas baisser).

## 2. Test sur 1 vidéo déjà collectée

Vidéo : `https://www.tiktok.com/@robin.stud/video/7653062748493925665` (clockworks en rendait 30).

| Actor | commentaires rendus (maxItems 30–100) | texte | likes | date | réponses | tri likes |
|---|---|---|---|---|---|---|
| **scrapeforge** | **36** (≥ 30, même à commentsPerPost:30) | ✅ `text` | ✅ `diggCount` | ✅ `createTimeISO`+`createTime` | ✅ tableau `replies` + `replyCount` + `maxRepliesPerComment` | ✅ |
| apidojo | **10** (invariant, même maxItems:100, sur 3 vidéos) | ✅ | ✅ `likeCount` | ✅ `createdAt` | `replyCount` seul, `includeReplies` sans effet ici | ✅ |
| epctex | **10** (invariant) | ✅ | ✅ `digg_count` | ✅ `create_time` | `reply_comment_total` | ✅ |
| novi / xtdata | — refus HTTP 402 (plafond ≥ 3 $) | — | — | — | — | — |

Champs `scrapeforge` (1er item) : `commentId, text, diggCount, createTime, createTimeISO, replyCount,
replies, videoId, videoUrl, user, commentLanguage, commentUrl, isPinned`. Les réponses sont
**imbriquées** dans `replies[]` (pas des items séparés), peuplées quand `maxRepliesPerComment > 0`.

**Test d'intégration** (vrai `tiktok.commentaires()` via scrapeforge, budget réel) : **30**
commentaires rendus, budget +0,015 $ (30 × 0,0005), forme commune
`{cid, text, diggCount, videoId, createTimeISO, replyCount, replies}`, tri décroissant par likes,
tous liés au bon post. ✅

## 3. Ce qui a changé (bascule appliquée)

- `lib/sources/tiktok.mjs` :
  - `ACTORS.commentaires = scrapeforge~tiktok-comments-extractor` (primaire),
    `ACTORS.commentairesSecours = clockworks~tiktok-comments-scraper` (secours) ;
  - nouveau `depuisCommentaire(item)` : ramène **les deux** actors à la forme commune lue en aval
    (`paroles.mjs`, `moteur/banc.mjs` : `text` + `diggCount` ; `videoId` relie au post) ;
  - `commentaires()` : scrapeforge d'abord ; **secours clockworks** si le run échoue **ou** revient
    totalement vide (anomalie de l'actor, pas des vidéos sans commentaire) ; budget facturé selon
    l'actor réellement servi. Collecte toujours `maxRepliesPerComment: 0` (aval ne lit pas les
    réponses) ; la **capacité** réponses est vérifiée et conservée dans la forme commune.
- `config.json` / `lib/config.mjs` : `apifyTiktok.commentaire = 0,0005` (scrapeforge) +
  `commentaireSecours = 0,00125` (clockworks), schéma Zod mis à jour.
- Test : `lib/tiktok.test.mjs` couvre `depuisCommentaire` pour les deux formats. `npm test` = 66 verts.
- Docs : `README.md` (§ Commentaires) et `CLAUDE.md` (calibrage + budget Apify) alignés.

**Économie** : ~8 gagnantes × 30 commentaires × (0,00125 − 0,0005) = **~0,18 $/exécution TikTok**
(hebdo) → **~9–10 $/an**, secours clockworks intact si scrapeforge flanche.

## 4. Budget Apify (tranché : on reste en gratuit pour le pilote)

Le compte Apify **gratuit** donne **5 $/mois** d'usage plateforme, **renouvelé le 3 de chaque mois**
(cycle courant 03/09 → 02/10/2026 ; conso ~2,58 $/5 $ au 29/09 ; **prochain crédit le 03/10/2026**).

- Le **15–18 $** cité était la **grosse passe** (tous postes, `docs/rapport-benchmark.md`), **pas le
  pilote**. La part Apify du **pilote ≈ 2 $** : filtre comptes ~1 $ + téléchargements + commentaires
  ~0,45 $ + recollecte J+7. → **on reste en gratuit.**
- **À faire à l'Arrêt A du pilote** : chiffrer cette part Apify **précisément en dry-run**, en comptant
  ce que la **veille hebdo** consomme sur le **même quota** (5 $/mois partagé), pour vérifier qu'on
  tient sous le crédit du cycle.
- Les actors ≥ 3 $ de plafond de run (`novi`, `xtdata`) restent **inutilisables** en gratuit — d'où
  scrapeforge (aucun plancher). Un passage payant les débloquerait et ferait tomber clockworks
  lui-même à des paliers ≤ 0,0005 $, mais **rien ne l'impose pour le pilote**.

## 5. Décisions (29/09/2026)

- [x] **scrapeforge primaire / clockworks secours** validé et commité.
- [x] **Budget : on reste en gratuit** pour le pilote (part Apify ≈ 2 $, cf. §4). La grosse passe
  ~15–18 $ seule dépasse un cycle → décision reportée à ce moment-là.
- [x] Réponses : collecte à `maxRepliesPerComment: 0`, capacité conservée (rien à changer).
- [ ] **Reporté à l'Arrêt A du pilote** : chiffrer la part Apify du pilote en dry-run, veille hebdo
  comptée sur le même quota (§4).
