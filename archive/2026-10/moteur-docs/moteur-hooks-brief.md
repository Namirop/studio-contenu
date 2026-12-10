# Moteur de hooks et de scripts TikTok — brief de départ

Document de passation. À coller en début de nouvelle conversation, avec le
CLAUDE.md de `studio-contenu/moteur`.

---

## 0. Où on en est (mis à jour le 29/09/2026)

**Phase 0 (benchmark) : close.** Rapport : `docs/rapport-benchmark.md`. Banc réel : 3,95 $.

Modèles retenus (secours entre parenthèses) :
- niveau 1, hook/structure/niche : **Luna** (OpenAI) ;
- niveau 2, 3 premières secondes : **qwen3-vl-32b** en images séparées (gemini-flash) ;
- niveau 3, décomposition : **qwen3.8-omni-flash** en vidéo native (Sonnet), avec le texte parlé exact réinjecté depuis Groq par timecodes ;
- niveau 4, commentaires : **gemini-3.7-flash** en Flex (Luna) ;
- grille (passe 1) et synthèse : **Sonnet 5.5**.

Éliminés : Haiku (visages inventés, faux « question sur l'app »), Gemini Pro et Flash en T3 (timecodes inventés, ×1,4 à ×1,6). Projection de la grosse passe : **~15 à 18 $** (contre 30 à 50 $ estimés au départ). Le coût se déplace vers Apify (collecte, commentaires).

Leçons du banc : garder les timecodes vérifiés en code, compter les appels échoués dans le budget, se méfier des modèles servis par un seul fournisseur (les Qwen), et ne pas comparer au mot près avec Groq, qui déforme les noms propres (« Jan.ai » pour Diane AI).

**Phase en cours : 1, le pilote** (`docs/phase-1-pilote.md`). 2 créateurs × 50 contenus pour valider toute la chaîne : grille de classement validée par Romain, classement, lift, 30 ou 50 contenus, seuil d'âge. Aucune conclusion sur les patterns à ce stade.

**Où chercher si quelque chose casse** :
- collecte (données manquantes, Apify) : `lib/sources/tiktok.mjs` ;
- images, plans, transcription : `video/analyser_video.py`, `video/planche.py`, `moteur/lib/runner.mjs` ;
- appels aux modèles et secours : `moteur/lib/openrouter.mjs` ;
- dépenses, plafonds, cache : `moteur/lib/` et `projets/kairn/donnees/couts.json` ;
- réglages de la niche (comptes, plafonds, modèles) : `projets/kairn/config.json`.

---

## 1. Contexte

**Kairn** (kairn.me) : app web française de répétition espacée. On colle un
texte ou une capture, l'app extrait les concepts, génère des questions et les
repose aux bons moments. En production, paiement en place, français uniquement.
Construit seul par Romain, développeur freelance.

**Distribution** : organique, TikTok en tête (compte @jretiensrien), plus X et
LinkedIn. Pas de budget pub.

**Organisation des dossiers** :
```
kairn/code/               l'app (dépôt séparé, public plus tard)
studio-contenu/           dépôt privé
├── moteur/               veille Meta Ad Library + TikTok organique, moteur d'analyse (projets/<nom>/)
├── kairn/                production Kairn : carrousels (Unsplash/Pexels + Claude), lots de scripts
├── lapiedetective/       production de la chaîne La Pie Détective
└── commun/               .env partagé, assets, historique des images
```
Règle : Claude Code se lance dans un sous-dossier pour travailler sur un outil ; la racine de
`studio-contenu/` sert au rangement transversal.

---

## 2. Ce qu'on a appris (septembre 2026)

**Sur la cible**
- L'angle « apprentissage des langues » est validé par deux sources
  indépendantes : pub Meta Reverso (279 jours en France, « tu apprends un mot,
  tu l'oublies deux jours plus tard ») et 3 gagnantes TikTok sur 4 au premier
  passage.
- Les lecteurs (BookTok) parlent de recommandations et d'émotions, pas de
  retenir ce qu'on lit. Terrain vierge ou sans demande, non tranché.
- Les étudiants restent une cible, mais le bachotage colle mal à la
  répétition espacée.

**Sur les formats**
- Le hook « N techniques illégales pour apprendre X » est décliné par un même
  créateur sur plusieurs domaines, avec succès : formule reproductible.
- Les vidéos de vocabulaire répétitives et animées (2 M de vues) sont un format
  entièrement automatisable, et décrivent exactement le contenu que la cible
  enregistre puis oublie : c'est l'étape d'avant Kairn.
- Angle universel à exploiter : « tes TikToks enregistrés pour apprendre, tu
  les as revus combien de fois ? »
- Dans cette niche, les gens enregistrent beaucoup et commentent peu.

**Sur la mesure**
- En organique, les vues absolues ne veulent rien dire. La bonne mesure : un
  créateur comparé à lui-même.
- Erreur corrigée : filtrer sur « vues ≥ 3 × abonnés » ne laissait passer que
  les petits comptes (4 gagnantes → 9 après correction).
- La moyenne de likes d'un créateur est gonflée par ses anciens succès :
  n'écarter par les likes que si la vidéo a aussi moins de vues que d'abonnés.

**Sur ses propres carrousels**
- Format « mémo » : couverture, 4 slides (#N, LA TECHNIQUE, LE RÉFLEXE, corps),
  slide de fin avec Kairn. Chaque slide utile seule, Kairn seulement à la fin,
  en une phrase qui dit le mécanisme en entier.
- Les images doivent illustrer le texte de leur slide, pas le thème général.
  Lumière chaleureuse, entre-deux sombre/clair.
- Chute de lecture entre la slide 3 et 4 ; la slide 2 doit ouvrir, pas
  conclure.

**Coûts mesurés** (utiles pour chiffrer)
- Apify : clockworks ~0,0037 $/vidéo, téléchargement apidojo ~0,0003 $/vidéo,
  commentaires ~0,00125 $/commentaire.
- Tri Haiku : 314 messages pour 0,05 $.
- Analyse vidéo Sonnet : 0,02 à 0,05 $ par vidéo.
- Transcription Groq : ~0,02 $ pour une vingtaine de vidéos.

---

## 3. Le projet : ce qu'il est, et ce qu'il n'est pas

**Ce n'est pas** un générateur du « hook parfait ». Il n'existe pas de recette
qui rende négligeables la prestation, le sujet et le moment.

**C'est** un moteur qui :
1. identifie les patterns (hook, script, format, montage) qui **augmentent la
   probabilité** de surperformer dans une niche ;
2. mesure pour chacun sa force, sa fiabilité, sa fraîcheur et la qualité
   d'audience qu'il attire ;
3. génère des scripts prêts à tourner, étiquetés avec les patterns utilisés ;
4. apprend des résultats des posts de Romain, qui ont le dernier mot.

**Règle de validation** : un pattern n'est validé pour Kairn que s'il améliore
les performances de Romain sur plusieurs vidéos.

**Objectif final** : se filmer et lire un script calibré, avec des consignes de
tournage, puis un montage automatisé.

---

## 4. Principes de méthode

**4.1 Comparer à l'intérieur d'un même compte.**
Chez un même créateur, le visage, la voix, la crédibilité et l'audience sont
à peu près constants. Ce qui change d'une vidéo à l'autre, c'est surtout le
hook, le sujet, le format et le montage. C'est la meilleure réponse disponible
à l'objection « corrélation n'est pas causalité ».

**4.2 Analyser aussi les flops.**
Toutes les vidéos d'un créateur, pas seulement celles qui ont marché. Un
pattern présent aussi bien dans les réussites que dans les échecs n'explique
rien. Ce qui compte : ce qui sépare les vidéos à ×20 de celles à ×0,5 chez le
même créateur.

**4.3 Mesurer un « lift » par pattern.**
Pour chaque pattern : performance des vidéos qui l'utilisent, rapportée à la
médiane du créateur, comparée aux vidéos du même créateur qui ne l'utilisent
pas. Puis agrégation sur les créateurs.
Précautions (décidées le 28/09) :
- **Âge** : pas d'âge minimum pour être une réussite (ses vues ne peuvent que
  monter) ; il faut au moins 7 jours pour être classée flop et pour entrer
  dans la médiane du créateur. Entre les deux, la vidéo reste en attente et
  est réévaluée au passage suivant. Seuil de 7 j à mesurer au pilote
  (recollecte à une semaine d'écart), ce qui mesure aussi la vitesse de
  décollage.
- **Comptes en croissance** : comparer à une médiane glissante (les vidéos
  voisines dans le temps), pas à la médiane globale des 50.
- **Hook et sujet séparés** : deux axes distincts dans la grille, sinon le
  lift du hook absorbe celui du sujet.
- **Puissance** : s'attendre à 5-10 patterns solides, pas 40. Une régression
  avec effet créateur est à envisager au pilote plutôt que des médianes de
  lift agrégées.

**4.4 Exiger la réplication.**
Un pattern n'est retenu que s'il tient chez plusieurs créateurs. Et, pour se
protéger du hasard quand on teste beaucoup de patterns : on sépare les
créateurs en deux moitiés, le pattern doit tenir dans les deux.

**4.5 Afficher la confiance.**
Chaque pattern porte : nombre de créateurs, nombre de vidéos, lift médian,
dispersion. Un pattern vu chez 2 créateurs n'a pas le même poids qu'un pattern
vu chez 12.

**4.6 Fraîcheur et saturation.**
Pour chaque pattern, son lift et sa fréquence par fenêtre de temps (0–30 j,
30–90 j, 90–365 j). Étiquettes :
- **montant** : récent, lift élevé, encore peu répandu ;
- **stable** : présent et efficace sur toutes les fenêtres ;
- **déclinant** : efficace autrefois, moins aujourd'hui ;
- **saturé** : très répandu récemment, lift en baisse.
Un pattern ancien n'est pas jeté, il est pondéré.

**4.7 Qualité d'audience, pas seulement portée.**
Une vidéo à 1 M de vues qui attire n'importe qui vaut moins qu'une vidéo à
100 k qui touche la niche. Indicateurs :
- enregistrements / vues (intention de revenir, fort signal d'utilité) ;
- partages / vues ;
- commentaires classés par Haiku : intention liée à la niche (« c'est quoi
  l'app », « je veux apprendre », questions sur la méthode) vs hors sujet.

**4.8 Une grille de classement fixe, établie en deux passes.**
Pour compter combien de vidéos utilisent un type de hook, il faut que toutes
soient rangées dans les mêmes cases. Si le modèle invente ses étiquettes au
fil de l'eau, il écrira « question choc » pour une vidéo et « question
provocante » pour une autre, et le comptage ne veut plus rien dire.
Passe 1 : sur un échantillon (~100 vidéos), Sonnet décrit librement chaque
hook, puis regroupe ce qu'il a vu en une liste fermée de catégories (types de
hook, structures de script, formats, avec une définition et des exemples
chacune). Romain relit et valide la liste. Passe 2 : toutes les vidéos sont
classées dans ces catégories, et seulement celles-là (Haiku, avec une case
« autre » à surveiller : si elle grossit, on révise la grille).

**4.9 Tout format.**
Vidéos et carrousels. Les carrousels alimentent directement le studio.

**4.10 Vidéos hors niche : étiquetées, pas supprimées.**
Un compte suivi publie aussi hors de la niche (vlog, sujet perso). Chaque
contenu reçoit au niveau 1 un champ `dans_niche` (oui / non / partiel) et une
`sous_niche`. On les garde dans la médiane du créateur (sinon elle est
faussée). Les niveaux 2-3 (les plus chers) ne tournent que sur les contenus
dans la niche. Au calcul, on regarde si un pattern marche dans et hors niche
ou seulement dans la niche. Un créateur avec moins de 20 contenus dans la
niche est écarté ou pondéré.

---

## 5. Données : tout exploiter, sans surcoût quand c'est possible

**Gratuit (déjà dans la collecte)** : vues, likes, commentaires, partages,
enregistrements, durée, date et heure de publication, légende, hashtags, son
(original ou non), carrousel ou vidéo, nombre d'images, abonnés et statistiques
du créateur.

**Dérivé, gratuit** : ratios rapportés aux vues, ratios rapportés à la médiane
du créateur, heure et jour de publication, longueur de légende.

**Détection d'anomalies, presque gratuit** : pour chaque métrique, la valeur
attendue vu le nombre de vues. Deux vidéos proches en vues mais très
différentes en enregistrements : la paire est signalée et comparée par un
modèle pour chercher la cause.

**Tiré de la transcription** : débit de parole (mots par seconde), longueur,
présence d'une question dans les 3 premières secondes, moment où la promesse
est tenue.

**Tiré des premières images** : visage à l'écran dès la première image, texte
incrusté, cadrage, hook visuel. C'est là que se voient les hooks que les
commentaires et la transcription ne capturent pas. Méthode : ffmpeg extrait
2 à 3 images par seconde sur les 3 premières secondes, les images sont
envoyées au modèle avec la transcription de ce passage, il décrit ce qui se
passe et classe le hook visuel. Alternatives testées au benchmark : les mêmes
images en une seule mosaïque 3×3 (moins chère), et un modèle qui accepte la
vidéo directement, son compris (Gemini), sans extraction.

**Calculé en code, jamais demandé au modèle** : nombre de plans et coupes par
minute (détection de plans de `video/analyser_video.py`), débit de parole,
durée, nombre d'images.

**Non disponible pour les autres** : la rétention et le temps de visionnage.
Disponible pour les vidéos de Romain, via TikTok Studio.

---

## 6. Architecture en niveaux (le coût est porté par le haut de la pyramide)

| Niveau | Quoi | Sur quelles vidéos | Modèle |
|---|---|---|---|
| 0 | Métadonnées et ratios | toutes | aucun |
| 1 | Transcription + légende + couverture → hook, sujet, structure de script, dans la niche ou non | toutes | Groq + Haiku |
| 2 | 3 premières secondes en images → hook visuel, cadrage, texte | celles dans la niche | Haiku (vision) |
| 3 | Décomposition complète : chronologie, montage, rétention, gabarit | les vidéos contrastées dans la niche (voir ci-dessous) | Sonnet |
| 4 | Commentaires → intention, paroles de spectateurs | les mêmes vidéos contrastées | Haiku |
| 5 | Synthèse : bibliothèque de patterns | une passe | Sonnet |

**Vidéos contrastées** : chez chaque créateur, on classe ses vidéos de la
plus surperformante à la moins performante (par rapport à sa médiane). Les
15 % du haut (ses réussites) et les 15 % du bas (ses flops) passent à
l'analyse lourde ; le milieu s'arrête aux niveaux 0 à 2. Sur 50 vidéos, ça
fait environ 7 réussites et 7 flops par créateur. C'est l'écart entre les
deux groupes qui dit ce qui fait marcher une vidéo, et c'est ce qui divise
par trois le coût de l'analyse lourde.

Les modèles indiqués sont des points de départ : le benchmark (section 11)
tranche, tâche par tâche, y compris hors Anthropic.

Leviers de coût à appliquer partout :
- **traitement en lot (Batch)** pour tout ce qui n'est pas urgent : au lieu
  d'appeler le modèle requête par requête, on envoie un fichier de centaines
  de requêtes, le résultat revient dans les heures qui suivent, pour environ
  moitié prix. Anthropic le propose, d'autres fournisseurs aussi ; parfait
  pour une grosse passe qui n'a pas besoin de répondre dans la seconde ;
- **mise en cache du prompt** pour la taxonomie et les consignes partagées ;
- le modèle le moins cher qui fait le travail, tâche par tâche ;
- vidéos supprimées après analyse, données dérivées conservées.

**Conserver les données brutes** (métadonnées, transcriptions, descriptions
d'images) : si la taxonomie change, on relance seulement les modèles, sans
repayer la collecte. Il n'y a donc pas de « passe unique » : la collecte se
fait une fois, l'analyse peut se refaire à bas coût.

---

## 7. Estimation pour une grosse passe (à vérifier par le pilote)

Hypothèse : 20 créateurs × 50 contenus = 1 000 contenus.

| Poste | Ordre de grandeur |
|---|---|
| Collecte Apify (métadonnées + téléchargements) | ~5 $ |
| Transcription Groq | ~1 $ |
| Niveau 1 Haiku | ~3 à 5 $ |
| Niveau 2 Haiku vision | ~5 à 10 $ |
| Niveau 3 Sonnet (~300 contenus) | ~6 à 15 $ |
| Niveau 4 commentaires (~300 × 20) | ~7 $ + Haiku |
| Synthèse | ~2 à 5 $ |
| **Total** | **~30 à 50 $**, avant réduction Batch sur la partie modèles |

**Budget** : objectif autour de 50 $, **jamais au prix de la qualité**. Aucune
étape n'est rognée pour tenir le chiffre. Si le chiffrage réel du pilote
dépasse, on décide ensemble, poste par poste, en connaissant ce que chaque
économie ferait perdre.

**Sécurités de coût (obligatoires)** :
- côté fournisseurs : une seule clé modèle dédiée au moteur,
  `MOTEUR_OPENROUTER_API_KEY`, avec limite de crédit (tous les modèles, Claude
  compris, passent par OpenRouter), séparée de celle de l'app Kairn ; clé
  Gemini directe seulement si OpenRouter ne sert pas la vidéo native ; limite
  mensuelle Apify et Groq ;
- côté code : estimation obligatoire avant exécution (dry-run), plafond par
  exécution, plafond par jour, compteur de dépense réelle mis à jour après
  chaque appel (coût renvoyé par le fournisseur), arrêt propre et reprise
  possible si un plafond est atteint ;
- disjoncteur : arrêt immédiat si le coût réel dépasse de plus de 50 % le coût
  estimé pour une étape, ou si une même requête échoue plus de 3 fois (boucle).

---

## 8. Sélection des comptes

- Point de départ : créateurs des gagnantes de la veille, comptes suivis
  (robin.stud, farida_autrice, appinglish, hola_en_francais, betheone00,
  mrmalalenglish, erina..smr, tresor.english), et les créateurs des vidéos
  que Romain a enregistrées pendant sa veille manuelle.
- **Les vidéos enregistrées par Romain servent aussi de contrôle** : si le
  moteur les classe comme réussites de leur créateur, il voit ce que Romain a
  vu ; s'il les rate, c'est un signal sur la méthode, à comprendre avant la
  grosse passe.
- Comptes manuels d'abord (pilote et grosse passe), découverte automatique
  ensuite : on calibre sur des comptes dont on connaît la pertinence.
- 2 ou 3 sous-niches : langues, méthodes de révision, et une troisième à
  choisir.
- Critères : francophone, actif sur les 90 derniers jours, au moins 20
  contenus dans la niche (voir 4.10), tailles de compte variées.
- **Filtre de pertinence avant toute analyse payante** (décidé le 29/09) :
  sur les légendes et hashtags des 50 derniers contenus (métadonnées seules,
  environ 0,20 $ par compte), un modèle bon marché classe chaque contenu. Le
  compte est retenu si au moins 60 % de son contenu est dans la niche, remonté
  à Romain entre 30 et 60 %, écarté en dessous. Objectif : ne jamais analyser
  un compte parce qu'une seule de ses vidéos a percé dans la niche. Le profil
  du compte (part dans la niche, sous-niches) accompagne toutes les sorties.
- **La niche de Kairn est large** (validée par Romain le 29/09) : retenir ce
  qu'on apprend, comme PRODUCT.md, qui segmente par le geste et non par
  domaine. Cœur : mémorisation et méthodes pour retenir. Sous-niches :
  révision (élèves et étudiants), langues, lecture, autoformation (tech, IA,
  pro, cours en ligne), culture générale. Adjacent, collecté seulement sur
  validation : productivité et prise de notes. Un compte peut couvrir
  plusieurs sous-niches ; le classement admet « indéterminé ».
- **Témoin externe** : une vidéo de la niche qui perce sur un compte hors
  niche n'entre pas dans le calcul du lift (la médiane de son créateur
  reflète une autre audience), mais elle est analysée à part pour vérifier
  si elle utilise les mêmes codes que les gagnantes de la niche.
- Découverte automatique ensuite : tout créateur qui produit une gagnante dans
  la veille devient candidat.

---

## 9. Ce que le moteur produit

1. **Bibliothèque de patterns** : pour chacun, description, lift, confiance,
   fraîcheur, qualité d'audience, exemples (liens), formats où il marche,
   comptes et sous-niches où il a été vu, et **déclinabilité** : sur combien
   de sujets différents il a déjà été utilisé avec succès (ex. « N techniques
   illégales pour X », décliné par un même créateur sur les maths, l'anglais,
   la PACES…). Un pattern déclinable est une source de scripts en série.
2. **Gabarits** : structures abstraites réutilisables, seconde par seconde.
3. **Scripts prêts à tourner** pour Kairn, par lots de 5 (souhait de Romain,
   29/09) :
   - essentiel : le **hook** et le **script** complets, à lire tels quels ;
   - léger et facultatif : texte à l'écran, une ou deux indications de
     tournage ; rien qui enferme ;
   - chaque script indique d'où il vient : le pattern utilisé, les comptes
     où il a été observé (avec leur sous-niche), son lift et sa confiance ;
   - **régénération à la demande** à partir de la bibliothèque déjà
     construite : quelques centimes par lot, sans recollecte ni nouvelle
     analyse. La collecte et l'analyse lourdes se font une fois, puis une
     mise à jour incrémentale (seulement les nouveaux contenus) de temps en
     temps.
4. **Carrousels** : même logique, transmise au studio.
5. **Comparatif des sous-niches** : laquelle concentre le plus de
   surperformances, avec quelle qualité d'audience, et laquelle écrase les
   autres le cas échéant. Réserve : c'est un classement de ce qui marche chez
   les autres ; ce sont les posts de Romain (section 10) qui confirment
   laquelle marche pour Kairn.

---

## 10. La boucle sur les posts de Romain

Chaque post publié est enregistré avec : les étiquettes de patterns du script,
le format, la date et l'heure, puis à J+2 et J+7 : vues, enregistrements,
partages, commentaires, visites de profil, rétention et temps de visionnage
(TikTok Studio), inscriptions si mesurables.

Chaque semaine : comparaison des patterns sur ses propres posts. Un pattern
qui marche chez les autres et pas chez lui est déclassé pour lui, pas
supprimé de la bibliothèque.

Réalisme : sur un compte neuf, la variance est énorme. Valider un pattern
prend plusieurs semaines à 3-5 posts par semaine. Ne faire varier qu'un
pattern à la fois.

---

## 11. Ordre de construction

0. **Benchmark coût/qualité** (en cours, voir section 0 et
   `docs/phase-0-benchmark.md`), sur 20 contenus figés :
   - modèles, tâche par tâche : hook verbal et structure (T1), 3 premières
     secondes (T2, dont mosaïque et vidéo native), décomposition complète
     (T3), commentaires (T4). Anthropic contre les modèles d'OpenRouter ;
   - transcription : Groq seulement, `whisper-large-v3` contre `-turbo` ;
   - collecte : pas de comparaison d'outils (gain maximal ~4-5 $ sur la
     grosse passe, pour beaucoup de fragilité) ; on vérifie seulement que
     la collecte donne les champs utiles. On cherchera une alternative
     seulement s'il manque un champ important ;
   - classement dans la grille et synthèse : non testables sans grille ni
     données, reportés au pilote ;
   - critère : le modèle le moins cher dont la qualité est jugée suffisante,
     avec grille or remplie par Romain et jugement à l'aveugle.
   Rapport chiffré, décision de Romain avant la suite.
1. **Pilote** sur 2 créateurs, 50 contenus chacun :
   valider la grille de classement, les coûts réels, la qualité des
   extractions, le seuil d'âge de 7 jours. Ajuster.
   **Et trancher 30 ou 50 contenus par créateur** : on refait l'analyse du
   pilote sur les 30 plus récents seulement, et on compare. Si les
   conclusions sont les mêmes, la grosse passe se fait à 30 (environ 40 %
   moins cher) ; sinon, à 50.
2. **Grosse passe** sur 15 à 25 créateurs.
3. **Synthèse** et bibliothèque de patterns.
4. **Générateur de scripts** étiquetés.
5. **Boucle** sur ses propres posts.
6. Ensuite seulement : Instagram, autres niches.

Pendant la construction, les publications continuent avec les outils actuels :
la boucle a besoin de données de ses propres posts dès le début.

---

## 12. Pour plus tard

- **Plusieurs niches** : tout ce qui est propre à Kairn (description de la
  niche, hashtags, comptes de départ) vit dans une config, pour que le moteur
  puisse tourner sur une autre niche sans réécriture.
- **Coût par passe** journalisé en détail : c'est la donnée de base si l'outil
  devient un jour un service.
- **Instagram** : les Reels reprennent largement les codes TikTok ; à ajouter
  une fois le moteur calibré.
- **Changer d'outil de collecte** (yt-dlp, autre actor) : possible sans rien
  casser, tant que la nouvelle source sort le format commun de
  `lib/sources/`.

---

## 13. Points ouverts

- Troisième sous-niche à analyser.
- Seuils exacts (lift minimal, nombre de créateurs pour valider un pattern).
- Comment récupérer automatiquement les statistiques de ses propres posts,
  rétention comprise.

## 14. Décidé

- Le moteur vit dans `contenu/veille` (analyse). `contenu/studio` reste la
  production : carrousels, assets, découpes, et plus tard le montage
  automatisé avec sa banque d'éléments.
- Ce document est le contexte stratégique. Il est aussi versionné dans
  `studio-contenu/moteur/docs/` pour que Claude Code puisse le lire, mais Claude
  Code reçoit ses consignes phase par phase (benchmark, pilote, grosse
  passe…), jamais ce document comme liste de tâches.
- Un seul compte par service. Pas de rotation de comptes gratuits.
- Le moteur lit les contenus uniquement via le format commun de
  `lib/sources/` : aucun appel Apify direct ailleurs.
- Le moteur réutilise l'outillage vidéo Python existant (`video/`) au lieu de
  le réécrire.
