---
role: État des lieux du 9 décembre 2026 (contenu Kairn, studio, veille, montage) ; fait foi sur l'état d'avant le plan de décembre.
---

# Diagnostic contenu Kairn — 9 décembre 2026

## 0. Méthode et limites

Lecture seule. Rien n'a été modifié, supprimé, déplacé ni lancé (aucun script des projets, aucun
`npm test`, aucun appel payant). Deux fichiers créés : ce diagnostic et le rappel « banque d'assets »
(`CLAUDE.local.md` du studio et `.claude/rules/rappel-banque-assets.md` de l'app).

Périmètre lu : `Desktop/kairn` (l'app), `Desktop/studio-contenu` (moteur, production Kairn, La Pie
Détective, commun), `Desktop/voix-off-bd`, les tâches planifiées Windows, les mémoires et transcripts
Claude des sessions du studio (`~/.claude/projects/…studio-contenu…`).

Légende :

- **[V]** vérifié dans le code, les fichiers, git ou le planificateur Windows ;
- **[D]** affirmé par un doc du dépôt, pas recoupé ailleurs ;
- **[S]** supposé ou déduit.

Conséquence de la lecture seule : pour chaque brique, « fonctionnel » veut dire « a produit des
sorties datées que j'ai vues », pas « relancé aujourd'hui avec succès ». Deux mois ont passé : les
identifiants de modèles, les actors Apify et les quotas ont pu changer. **[S]**

Dates clés **[V]** : dernier carrousel produit le 21/10/2026 ; dernier commit du studio le
22/10/2026 ; dernier commit de l'app le 20/10 sur `main` (une branche locale du 01/11).

---

## 1. Cartographie

### 1.1 Les trois dossiers

| Dossier | Nature | Git | Taille |
|---|---|---|---|
| `Desktop/kairn` | L'app web (Next.js 16, Prisma, Vercel). 677 commits, tag `v1.0.0` du 15/10. | `main` à jour avec `origin` (GitHub), arbre propre | — |
| `Desktop/studio-contenu` | Tout le contenu : veille, analyse, carrousels, montage, La Pie Détective | 102 commits, **aucun remote** | 7,6 Go |
| `Desktop/voix-off-bd` | BD animée avec voix (Remotion + ElevenLabs), 1 épisode | **pas un dépôt git** | 1,8 Go |

### 1.2 Arborescence commentée de `studio-contenu`

```
studio-contenu/
├── CLAUDE.md                 table d'orientation des 4 sous-dossiers (à jour au 22/10)
├── commun/
│   ├── .env                  clés partagées de TOUS les projets (15 variables, voir 1.4)
│   ├── .env.example          n'en documente que 6
│   └── assets/               banque de captures de l'app Kairn : 77 fichiers, 35 Mo, bureau/ + mobile/,
│                             générée le 28/09, 4 captures refaites le 12/10. Hors git sauf manifest.json
├── moteur/                   2,4 Go — veille + analyse
│   ├── veille.mjs            CLI de veille concurrentielle (Meta Ads + TikTok). Kairn uniquement
│   ├── config.json           config de la veille : annonceurs, mots-clés, hashtags, comptes, seuils, prix
│   ├── lib/                  code de la veille (sources, tri, sélection, analyse, rapport, budget)
│   │   └── sources/          meta-ads.mjs, tiktok.mjs : le « contrat de source »
│   ├── hooks.mjs             étude « hooks des 3 premières secondes » (projets de type format)
│   ├── moteur/banc.mjs       moteur d'analyse multi-projets (--projet <nom>), 72 fichiers dans moteur/lib/
│   ├── projets/
│   │   ├── kairn/            config de niche, 582 contenus analysés, grille, bibliothèque de patterns,
│   │   │                     registre des scripts, kairn.json (voix et affirmations autorisées)
│   │   ├── lapiedetective/   étude du format « images IA + voix off », 12 comptes (969 Mo, dont
│   │   │                     943 Mo d'images extraites) + mes-posts.json (stats saisies à la main)
│   │   ├── monsieurlingot/   1 compte, 13 vidéos (étude hooks du 08/10)
│   │   └── nous/             pseudo-projet : nos 5 vidéos de la pie passées dans les mêmes niveaux
│   ├── donnees/              état de la veille (historique, mots-clés, coûts, cache). 2 passages, 24-25/09
│   ├── rapports/             2 rapports de veille (24/09 et 25/09), Markdown + CSV
│   ├── fiches/, archives/    4 fiches TikTok décomposées + leurs 4 vidéos (36 Mo)
│   ├── docs/                 14 docs : brief stratégique, consignes de phase 0/1/3/4, rapports
│   ├── video/                outillage Python (images, plans, transcription) + code tiers MIT (vendor/)
│   ├── scripts/              tâche planifiée (installer-tache.ps1, planifie.cmd), comparer-actors, demucs
│   ├── tmp/                  262 Mo. Contient l'analyse des carrousels du 12/10 (20 scripts + données)
│   └── .venv-demucs/         687 Mo, environnement Python pour séparer la musique
├── kairn/                    2,2 Go — production Kairn
│   ├── carrousel.mjs         CLI : rediger / images / generer / remplacer / animer
│   ├── lib/                  DA (da.mjs, da-science.mjs), gabarits, rédaction, images, rendu, contrôles
│   ├── langues/              fr.json, en.json : lien, hashtags, étiquettes, captures de la slide Kairn
│   ├── regles-*.md           voix FR, voix EN, règles du type science
│   ├── science/              bibliographie fermée (32 références, DOI vérifiables)
│   ├── exemples/             3 carrousels memo d'origine (PNG + JSON) + DA.md
│   ├── inspirations/         captures de comptes tiers + analyse-2026-10/ (rapport et 928 fichiers)
│   ├── sorties/              35 carrousels générés (18 FR, 17 EN), 464 Mo, hors git
│   ├── donnees/              historique par langue (sujets, images utilisées) + 10 couvertures IRM
│   ├── lots/                 2 lots de scripts face caméra (lot-1.md, lot-2026-10-01.md)
│   ├── videos/1/             la seule vidéo montée : script, rush, dérush, plan, sortie (176 Mo)
│   ├── montage/              dérush (Node), audio/détourage/effets (Python), Remotion, modèles ONNX,
│   │                         5 vidéos d'inspiration analysées (1,3 Go, surtout node_modules et références)
│   ├── posts/                1 dossier du 22/09 : 6 clips + final.mp4 (démo produit « surligner »)
│   └── culture-g.json        entrée du carrousel « culture générale » du 30/09
├── lapiedetective/           2,7 Go — chaîne La Pie Détective : 10 vidéos rendues
└── .claude/worktrees/        1 worktree périmé (voir §5)
```

Liens avec l'app **[V]** : `Desktop/kairn/scripts/assets/` génère la banque de captures ;
`studio-contenu/kairn/montage/depot/*.ts` s'exécute depuis le dépôt de l'app et importe son code
(`@/scripts/assets/…`) ; `proxy.ts` porte les liens courts des bios (`/tt`, `/en/tt`).

### 1.3 Services externes

| Service | Sert à | Coût connu | État du compte |
|---|---|---|---|
| **Apify** | Collecte Meta Ad Library et TikTok | Plan gratuit 5 $/mois par compte, renouvelé le 3 **[D]** | 7 jetons définis (voir §5.2) |
| ↳ `igolaizola/facebook-ad-library-scraper` | Pubs Meta, actor principal | 0,00075 $/pub + 0,0075 $/recherche | |
| ↳ `apify/facebook-ads-scraper` | Pubs Meta, secours automatique | 0,0058 $/pub | |
| ↳ `clockworks/tiktok-scraper` | Découverte TikTok, stats créateur | 0,0037 $/vidéo | |
| ↳ `apidojo/tiktok-scraper` | Fichier vidéo seulement | 0,0003 $/vidéo, plafonné à ~10/run **[D]** | désactivé dans `projets/kairn/config.json` |
| ↳ `scrapeforge/tiktok-comments-extractor` | Commentaires | 0,0005 $/commentaire | secours : `clockworks/tiktok-comments-scraper` |
| **Anthropic API** | Tri (Haiku) et analyse (Sonnet) de la veille ; rédaction et classement d'images des carrousels | carrousel complet 0,10-0,20 $ **[D]** | clé définie |
| **OpenRouter** | Tous les modèles du moteur (Luna, Qwen, Gemini Flash, Sonnet 5.5), images Seedream Flash | grosse passe : 10,44 $ de modèles | clé dédiée `MOTEUR_OPENROUTER_API_KEY` |
| **Groq** | Transcription Whisper (veille, moteur, dérush) | quota gratuit ; 0,72 $ sur la grosse passe | clé définie |
| **Unsplash** | Photos des carrousels memo | gratuit, **mode démo 50 requêtes/h** **[D]** | clé définie |
| **Pexels** | Photos, seconde source | gratuit | **clé vide** |
| **Wikimedia Commons** | Gravures et figures du type science | gratuit, sans clé | — |
| **Crossref** | Vérification des DOI de la bibliographie | gratuit | — |
| **Meta (API officielle Ad Library)** | Collecte UE gratuite | gratuit | **clé vide, pas branchée** |
| **ElevenLabs** | Voix de La Pie et de voix-off-bd | plan gratuit 10 000 crédits/mois **[D]** | clé définie |
| **BytePlus ModelArk** | Images Seedream de La Pie | quotas gratuits : ~13 images restantes en 4.0, ~35 en 4.5 **[V, décompte local]** ; Flash 0,018 $/image | clé définie |
| **CLI `claude -p`** | Vérification d'images de La Pie, sur l'abonnement | abonnement | — |
| **ffmpeg / ffprobe 8.1.2, Python 3.14, Node 24, Playwright, Remotion 4.0.534, demucs, RVM, RNNoise** | Outils locaux | gratuit | installés **[V]** |
| Outils manuels | Sketchfab (cerveau 3D), app iPhone de conversion en Live Photo, TikTok Studio (stats) | — | hors code |

Dépenses retrouvées **[V, fichiers `couts.json` et rapports]** : veille de septembre 6,21 $ ·
benchmark 3,95 $ · pilote 3,95 $ (même chiffre que le benchmark dans `moteur/CLAUDE.md` : l'un des
deux est peut-être une recopie **[S]**) · grosse passe 22,43 $ · étude du format La Pie ~6,3 $ ·
analyse des carrousels du 12/10 : 2,83 $. Ordre de grandeur total : ~45 $.

### 1.4 Variables d'environnement (noms seulement)

`studio-contenu/commun/.env` **[V]** — définies : `ANTHROPIC_API_KEY`, `APIFY_TOKEN`,
`APIFY_TOKEN_1` à `APIFY_TOKEN_5`, `APIFY_TOKEN_IMAGES_IA`, `GROQ_API_KEY`, `UNSPLASH_ACCESS_KEY`,
`MOTEUR_OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`, `BYTEPLUS_ARK_API_KEY`. Vides :
`META_ACCESS_TOKEN`, `PEXELS_API_KEY`.

Lues par le code mais absentes du `.env` : `FAL_KEY`, `OPENROUTER_API_KEY` (repli), `CLAUDE_EXE`
(optionnelle). `moteur/.env` existe mais ne définit rien. `commun/.env.example` ne liste que 6 des
15 noms.

App (`Desktop/kairn/.env.example`) : Neon (`DATABASE_URL`, `DIRECT_URL`), better-auth et Google,
modèle (`ANTHROPIC_API_KEY`, `AI_FOURNISSEUR`, `OPENROUTER_API_KEY`, `MOCK_AI`, `AI_ENABLED`,
plafonds), Resend, crons (`CRON_SECRET`, battements), Stripe, seed et admin. `voix-off-bd/.env` :
`ELEVENLABS_API_KEY` seule.

### 1.5 Tâches planifiées

| Tâche | Lance | Fréquence | Dernier passage | État |
|---|---|---|---|---|
| **`kairn-veille`** (Windows) | `Desktop\kairn-veille\scripts\planifie.cmd` | tous les 7 jours à 8 h, depuis le 01/10 | 03/12/2026 11:54, code `0x8007010B` (répertoire invalide) | **Cassée.** Le dossier visé n'existe plus (le code est dans `studio-contenu\moteur`). Prochain essai le 10/12 à 8 h, qui échouera aussi |
| `x-radar` (Windows) | `Desktop\x-radar\src\daemon\supervisor.ts` | en continu | en cours d'exécution | Autre projet, hors périmètre, non analysé |
| Tâches planifiées de l'app Claude | — | — | — | aucune |
| Crons de l'app Kairn | `/api/cron/jobs`, `/api/cron/rappels` | 10 min et 1 h **[D]** | — | déclenchés par un service externe non nommé ; `vercel.json` n'a pas de bloc `crons` **[V]** |

**Aucune exécution planifiée réussie de la veille n'est trouvable.** Les 3 journaux de
`moteur/donnees/journaux/` sont des dry-runs des 24 et 25/09. Les deux seules vraies collectes de
veille (24/09 et 25/09) ont été lancées à la main. La panne est connue et notée « pas urgent » dans
`moteur/CLAUDE.md`.

Incohérences mineures sur cette tâche : le déclencheur réel est 7 jours à 8 h, le commentaire de
`planifie.cmd` dit 14 jours, le README dit 9 h.

---

## 2. État par brique

### 2.1 Veille concurrentielle (`moteur/veille.mjs`)

**Ce qui existe [V].** Un CLI à deux sources qui partagent tri, liste fermée d'angles et rapport.

- **Publicités Meta** (FR et US) : 7 annonceurs suivis (Speechify, Headway, Blinkist, Imprint,
  Quizlet, Readwise, Knowt) et des mots-clés par pays. Gagnante = diffusée ≥ 60 jours, ou ≥ 30 jours
  avec ≥ 3 variantes.
- **TikTok organique FR** : 9 hashtags, 9 mots-clés, 8 comptes (robin.stud, farida_autrice,
  appinglish, hola_en_francais, betheone00, mrmalalenglish, erina..smr, tresor.english). Gagnante =
  surperformance face au créateur (likes ≥ 10× sa moyenne, ou vues ≥ 5× la médiane de ses 10
  dernières vidéos).
- Aucune source Instagram organique, YouTube ou X.

**Flux.** Collecte Apify (cache 3 jours) → tri pertinence et langue (Haiku) → regroupement des
créations identiques → sélection → analyse des 15 premiers gagnants (images et transcription
extraites en code, puis Sonnet avec schéma imposé) → rapport Markdown + CSV.

**Champs collectés et analysés.** Hook (visuel, parlé, écrit), angle parmi 7, promesse, cible, CTA,
format, structure horodatée, apparition du produit, durée de diffusion et variantes (Meta), vues,
likes, partages, enregistrements, surperformance (TikTok), transcription Groq, 30 commentaires les
plus likés classés en citations exactes de douleur, de solutions abandonnées et de questions.

**Mots-clés : exploration automatique [V].** Chaque candidat est sondé, promu au-dessus de 30 % de
résultats utiles, retiré sous 10 %. État au 25/09 : 14 actifs, 5 en surveillance, 14 retirés
(dont `retenir`, `oublier`, `flashcards` seuls, trop bruités).

**Stockage.** JSON dans `moteur/donnees/` (historique 355 Ko, gagnants, mots-clés, coûts), rapports
dans `moteur/rapports/`, fiches dans `moteur/fiches/`.

**État : partiel, à l'arrêt.**

- A tourné réellement 2 fois (24 et 25/09), puis plus jamais.
- TikTok est désactivé dans la config depuis le 29/09 (`active: false`) pour économiser le quota.
- La tâche planifiée est cassée (§1.5).
- 86 gagnants Meta attendent toujours leur analyse (file reportée, journal du 24/09).

**Exemple réel de sortie** (`moteur/rapports/2026-09-25.md`) :

| Créateur | Vues | Surperformance | Enreg./vues | Format | Hook |
|---|--:|---|--:|---|---|
| @robin.stud | 315 800 | ×268 vues | 7,6 % | Face caméra | « 4 techniques illégales pour apprendre l'anglais depuis ton canapé tellement facilement que ça va te paraître illégal. » |
| @farida_autrice | 32 000 | ×30 vues | 8,4 % | Face caméra | « Voici exactement ce que tu dois faire pour faire monter ta moyenne à 18 cette année sans passer des heures à étudier. » |

Chaque gagnante a une fiche avec chronologie seconde par seconde (ce qu'on voit, texte à l'écran, ce
qui est dit, rôle du moment). Qualité : bonne, exploitable telle quelle.

### 2.2 Moteur de hooks et de scripts (`moteur/moteur/banc.mjs`, `veille.mjs scripts`)

**Il existe, et c'est la brique la plus aboutie [V].**

**Flux.** Comptes choisis à la main → filtre de pertinence sur les métadonnées → collecte de 50
contenus par créateur → niveaux 0 à 4 (métadonnées, transcription + hook, 3 premières secondes en
images, décomposition des réussites et des flops, commentaires) → grille fermée validée par Romain
(hook, sujet, structure, format + traits) → classement de tous les contenus → **lift par pattern,
calculé à l'intérieur de chaque compte**, puis réplication sur deux moitiés de créateurs → synthèse
en bibliothèque de patterns → générateur de scripts par lots de 5.

**Résultats [V].**

- Grosse passe du 01/10 : 14 créateurs FR, **582 contenus**, 22,43 $.
- Bibliothèque : 60 patterns calculés, 19 rédigés (`projets/kairn/rapports/bibliotheque-patterns.md`).
- **Un seul pattern réplique vraiment** : le format « face caméra gros plan » (×1,4). Tendances :
  public très étroit (×2,0), chiffre dans le hook (×1,8), sujet « organisation et vie étudiante »
  (×1,8), promesse de facilité (×1,5). À éviter : « affirmation choc », « titre ou fiche
  pédagogique », carrousel chez ces créateurs (×0,4, un seul compte).
- Le rapport le dit lui-même : la plupart des lignes sont « non concluant ».

**Générateur [V].** Un appel Sonnet 5.5 par script, puis garde-fous en code : pas de suite de 8
mots commune avec une transcription de la veille, pas de chiffre inventé, pas de promesse produit
hors de `kairn.json`, longueur à ±15 %, phrase Kairn variée. Chaque script porte sa traçabilité
(patterns, lifts, comptes, liens). Coût 0,10 à 0,20 $ par lot.

**Sorties.** 2 lots, 10 scripts, dans `kairn/lots/` et dans le registre
`projets/kairn/donnees/scripts/registre.json`.

**Exemple réel** (lot du 01/10, script S-20261001-4, langues) :

> **Hook (0-3 s).** It rings a bell. It rings a bell. Une cloche qui sonne, tu vois le sens ?
> […] Et pour que ça devienne un vrai souvenir, mets tes expressions dans kairn. Il te les redemande
> quelques jours plus tard, pile quand elles commencent à s'effacer. Lien dans la bio.
> *Traçabilité : hook « Expression répétée puis question de sens » — signature, lift ×4,8, vu chez
> tresor.english.*

**État : fonctionnel, mais jamais bouclé.**

- **Les 10 scripts du registre sont au statut `a_tourner`, aucun n'a d'URL de post.** Les champs
  J+2 et J+7 sont vides partout.
- Une seule vidéo a été tournée et montée (variante du script 5 du lot 1) ; rien n'indique dans les
  fichiers qu'elle ait été publiée.
- La phase 5 (boucle sur ses propres posts) n'a pas été construite. La recollecte J+7 prévue le
  06/10 : aucune trace.
- Le générateur est verrouillé sur Kairn dans le code (`veille.mjs` refuse tout autre projet).
- L'en-tête du lot 2 affiche « Composition : {} ; sous-niches : {} » : défaut d'affichage.

### 2.3 Carrousels (`kairn/carrousel.mjs`)

**Ce qui existe [V].** Un générateur local qui remplace l'outil Rerun. Deux paramètres : langue
(`fr`, `en`) et type (`memo`, `science`).

**Flux.** Sujet → rédaction Sonnet (qui s'arrête pour validation) → contrôle de rigueur en code
(type science) → recherche d'images (Unsplash, Commons) → classement par Haiku vision sur le texte
de la slide → rendu HTML/CSS vers PNG avec Playwright → planche de revue HTML → remplacement
d'image à la demande → couverture animée en MP4 (`animer`).

**Sorties par carrousel.** PNG TikTok 1080×1440 et Instagram 1080×1350, `slides.json`,
`description.txt` (légende et hashtags), `sources.md`, `credits.txt`, `planche.html`.

**DA actuelle [V, `lib/da.mjs` et `lib/da-science.mjs`].**

- Palette alignée le 12/10 sur la palette « lavis » de l'app : papier `#eef5f7`, encre `#0d2236`,
  accent clair `#86b7f0`, accent `#1b4fc4` (pavé « Lien en bio »), gris `#345770`, vert lichen
  `#9fc22e` réservé à la bonne réponse. Ancienne charte : lime `#c6de85`.
- Polices locales : Bricolage Grotesque (titres), Satoshi (corps), Geist Mono (étiquettes).
- Gabarit **memo** : photo plein cadre assombrie, bloc de texte ancré en bas (sixième inférieur
  libre pour l'interface TikTok), `#N`, « LA TECHNIQUE », « LE RÉFLEXE », corps, slide de fin.
- Gabarit **science** : page claire, un mécanisme par slide, mots soulignés, photo en encart, source
  imprimée sur chaque slide, gravure anatomique en couverture, slide Kairn en 4ᵉ position avec deux
  captures de l'app, slide « tier list » (styles `galets` et `revue`).

**Exemples réels regardés.** `sorties/en/2026-10-13-4-things-that-stop-you…/tiktok/01.png` (titre
encre sur papier, gravure de crâne et cerveau, mention « with the studies behind it ») et `04.png`
(« Kairn fixes #2 for you. », deux écrans de l'app côte à côte, « Miss it: the question comes back
sooner », pavé bleu « Link in bio »). Rendu propre, lisible, cohérent avec l'app **d'avant la
refonte**. Le carrousel du 30/09 (`sorties/fr/2026-09-30-…/tiktok/02.png`) est encore en ancienne
charte lime.

**État : fonctionnel, c'est la brique la plus utilisée.** 35 carrousels produits du 30/09 au 21/10.
Limites :

- Sur le type science, le texte de Sonnet a dû être réécrit à la main (constaté pour les
  carrousels du 09/10 et du 19/10 : causalités non testées, titres trop mous, une slide refusée par
  le contrôle). La relecture de `sources.md` reste obligatoire.
- 9 fichiers modifiés non commités depuis le 14/10 (style « revue » de la tier list, image fournie
  à la main).
- Les couvertures « figure de revue » et les animations des 14-21/10 ont été faites avec des
  prototypes (`figures.mjs`, `anim-couv.mjs`) restés dans un dossier temporaire de session. **Je ne
  les ai pas retrouvés sur le disque.** La commande `animer` du dépôt ne respecte pas la règle
  apprise depuis (3 secondes en boucle).
- Unsplash en mode démo : épuisé dès le deuxième carrousel du même jour **[D]**. Pexels vide.
- Aucun exemple science validé n'est fourni au modèle (`exemples/science/` n'existe pas).

### 2.4 Montage vidéo (`kairn/montage/`)

**Ce qui existe [V].** Un pipeline face caméra en 5 étapes, utilisé une fois.

1. **Dérush** (`derush.mjs`) : lit `script.md` (une ligne = un plan), transcrit le rush mot à mot
   (Groq), mesure les silences avec ffmpeg, retient la dernière prise complète et fluide de chaque
   ligne, écrit `edl.json` et un rapport lisible.
2. **Audio** (`traiter-audio.py`, `sfx.py`, `mixer.py`) : voix brute normalisée à −14 LUFS, effets
   sonores synthétisés sur les transitions, pas de musique.
3. **Détourage** (`detourer.py`, modèle RVM) pour poser un élément derrière la tête.
4. **Composition Remotion** (`remotion/src/`) : 12 composants (titre d'ouverture, sous-titres,
   écran coupé, insert vidéo, capture Kairn, contour flou…) et 6 illustrations, pilotés par
   `plan.json`.
5. **Contrôle** (`references.py`, `comparer.py`, `planche-rendu.py`) : comparaison côte à côte avec
   les vidéos d'inspiration.

**Règles de montage décidées [V, `plan.json`, `docs/montage/inspirations.md`, mémoires].**
Sous-titres en Unbounded capitales, toujours une ligne, mots à venir grisés, mot-clé surligné par un
bloc bleu clair ; un seul élément animé à la fois, fondu et glissement de 12 px, jamais de rebond ni
de lueur ; contour flou léger ; au plus 2 écrans coupés et 1 élément derrière la tête par vidéo.
Inspirations : 5 vidéos de tiers analysées plan par plan.

**Points de facecam.** Une seule prise continue, 1080×1920, 30 i/s. Le script se lit ligne par
ligne, plusieurs prises par ligne possibles, le dérush choisit. Aucune consigne écrite de cadrage,
lumière ou micro. **[V : non trouvé]**

**Automatisé vs manuel.** Automatisés : dérush, transcription, coupe des silences, audio, rendu.
Manuels : tourner, écrire `plan.json` (quel visuel à quel moment), écrire la composition
(`Video1.tsx` est propre à la vidéo 1), fournir les captures de l'app.

**Exemple réel** (`videos/1/derush/rapport.md`) : rush de 87 s ramené à 31,3 s, 9 lignes, prises
écartées listées avec leur raison (« hésitation de 3,5 s au milieu »).

**État : partiel.** Une vidéo validée le 09/10 (`videos/1/sortie/video1-v7.mp4`). Pas de deuxième
vidéo : la part réutilisable sans réécriture n'est pas prouvée. Le rendu demande un contournement
(le ffmpeg intégré de Remotion plante, on rend en images puis ffmpeg système). Un son d'apparition
attendu de Romain n'a jamais été ajouté.

Le montage de La Pie Détective (`lapiedetective/monter.mjs`) est un **second pipeline, séparé** :
images fixes animées, voix ElevenLabs, sous-titres ASS, ffmpeg pur, sans Remotion. Il a produit 10
vidéos.

### 2.5 Publication

**Rien n'existe [V].** Aucun code de publication, de planification ni d'appel à une API TikTok ou
Instagram (recherche dans tout le dépôt). Le seul fichier qui touche une API Meta est la lecture de
la bibliothèque publicitaire.

Processus réel, reconstitué des conversations **[V, transcripts]** : Romain transfère les PNG sur
son téléphone, convertit la couverture animée en Live Photo, publie à la main dans TikTok, colle la
légende de `description.txt`, ajoute la musique dans l'appli pour La Pie. Aucune trace de
publication sur Instagram, alors que chaque carrousel est rendu aussi au format Instagram.

### 2.6 Analytics et performances

**Aucune récupération automatique [V].** Ce qui existe :

| Support | Contenu | État |
|---|---|---|
| `moteur/tests.csv` | prévu pour « mes tests » de la veille | **vide** (en-tête seul) |
| `projets/kairn/donnees/scripts/registre.json` | champs J+2 / J+7 par script | **vides** |
| `projets/lapiedetective/donnees/mes-posts.json` | 5 vidéos de la pie, saisies à la main le 08/10 | rempli, date de publication absente pour 4 sur 5 |
| Transcript Claude du 19/10 | stats de 21 carrousels Kairn dictées dans la conversation | **seule copie des chiffres** |
| Mémoire Claude `stats-carrousels-oct.md` | conclusions du bilan du 19/10 | texte, sans les chiffres |

Les stats de Kairn ne sont donc dans **aucun fichier de données**. Elles sont reproduites en §3.2
pour ne pas dépendre d'un transcript. La question « comment récupérer automatiquement les stats de
ses propres posts » figure dans les points ouverts du brief depuis le 29/09.

### 2.7 Banque d'assets de l'app

**État [V].** 77 fichiers dans `commun/assets` (bureau et mobile : landing, tarifs, dépôt, concepts,
question, session, tableau, cairn, email de rappel). Générée le 28/09 par
`Desktop/kairn/scripts/assets/` (Playwright + compte de démo + vraie génération). 4 captures
refaites le 12/10 après le changement de palette et l'arrivée de l'anglais ; **le reste est dans
l'ancienne palette.** Les images du README de l'app (`docs/images/`) aussi.

**Fragilité face à la refonte [V].** Les scripts de capture s'appuient sur des sélecteurs
(`textarea[name="texte"]`, `#trou`, `[data-cairn]`), des libellés de boutons en français
(« Déposer », « Vérifier », « Terminer ») et des routes. Toute refonte de l'UI les casse. Leur
dossier de sortie par défaut vise `Desktop/contenu/commun/assets`, **qui n'existe pas** : sans la
variable `ASSETS_OUT_DIR`, les captures partent dans un dossier fantôme.

### 2.8 La Pie Détective (hors Kairn, même studio)

Pipeline complet **[V]** : script écrit à la main → contrôle du hook → images Seedream avec
références du personnage → vérification par vision avec 5 niveaux d'escalade → montage ffmpeg avec
voix ElevenLabs. 10 vidéos rendues du 05 au 12/10. Stats connues pour 5 : 255 à 911 vues, 28 à 42 %
de spectateurs restants à 3 s. Les vidéos 7 à 10 n'ont ni verdict ni trace de publication. Les
références du personnage (`tests-modeles/refs/`) sont hors git.

---

## 3. Historique contenu et cible

### 3.1 Ce qui a été publié

Sources : dossiers de sortie, stats dictées le 19/10, messages de Romain dans les transcripts.

| Compte | Ce qui est établi | Ce qui manque |
|---|---|---|
| **TikTok FR @jretiensrien** | Ouvert « depuis plus d'un mois » au 19/10, donc vers la mi-septembre. Bio : « Tu lis, tu comprends, mais tu oublies. On va régler le troisième. kairn.me ». Au moins 3 carrousels memo faits avec Rerun (séries, lecture, vocabulaire anglais), 1 vidéo de démo produit du 22/09, 1 carrousel « culture générale » du 30/09, puis 9 carrousels science mesurés du 09 au 15/10 | Nombre total de posts, stats d'avant le 09/10, abonnés |
| **TikTok EN (cible États-Unis)** | Créé le 09/10. 12 carrousels science mesurés du 09 au 15/10, 2 à 3 posts par jour au début | Le pseudo du compte, abonnés |
| **Après le 15/10** | 3 carrousels produits par langue (19, 20 et 21/10) | Publiés ou non, stats |
| **Vidéo face caméra** | 1 montée le 09/10 | Publiée ou non |
| **Instagram, X, LinkedIn** | Formats Instagram rendus ; un visuel LinkedIn sur le moteur le 07/10 | Aucune trace de publication |
| **La Pie Détective** | 5 vidéos avec stats, 1 fichier nommé « publiée-v1 » | Dates, les 4 dernières |

### 3.2 Performances connues — carrousels science (relevé du 19/10, heures françaises)

**Compte EN — 12 posts, 18 141 vues, 0 commentaire**

| Publié | Titre | Vues | Likes | Saves | % en slide 2 |
|---|---|--:|--:|--:|--:|
| 13/10 18:41 | 4 things that stop you from remembering… | **5 046** | 338 | 107 | 78 |
| 11/10 21:16 | 4 memory myths that sound true | **4 824** | 212 | 63 | 80 |
| 09/10 17:05 | Why studying that feels harder sticks better | 1 366 | 148 | 55 | 70 |
| 13/10 00:18 | What to do after class… | 1 173 | 118 | 47 | 70 |
| 12/10 18:16 | Why explaining it helps… | 1 085 | 147 | 34 | 75 |
| 09/10 14:56 | Why you forget what you studied | 962 | 39 | 10 | 61 |
| 10/10 19:37 | How many times do you need to review… | 953 | 33 | 9 | 60 |
| 14/10 18:43 | Study timing tier list | 824 | 17 | 2 | 25 |
| 14/10 00:06 | Study methods tier list | 545 | 39 | 26 | 62 |
| 15/10 18:38 | Researchers made a tier list of study methods | 530 | 29 | 14 | 46 |
| 15/10 02:19 | The forgetting curve | 490 | 18 | 4 | 37 |
| 10/10 10:20 | What happens to a memory after… | 343 | 13 | 7 | 66 |

**Compte FR — 9 posts, 9 135 vues, 1 commentaire**

| Publié | Titre | Vues | Likes | Saves | % en slide 2 |
|---|---|--:|--:|--:|--:|
| 13/10 15:25 | Quoi faire après un cours pour ne pas l'oublier | **1 688** | 155 | 94 | 70 |
| 09/10 14:06 | Pourquoi tu oublies ce que tu as révisé | 1 583 | 143 | 67 | 74 |
| 12/10 15:52 | 4 idées reçues sur la mémoire | 1 204 | 70 | 23 | 76 |
| 10/10 16:19 | Ce qui arrive à un souvenir quand tu fermes le cours | 1 131 | 80 | 30 | 75 |
| 15/10 18:29 | La courbe de l'oubli | 959 | 54 | 18 | 43 |
| 14/10 21:40 | Tier list des moments pour réviser | 870 | 10 | 5 | 32 |
| 12/10 19:21 | Pourquoi l'expliquer t'aide à le retenir | 767 | 66 | 21 | 74 |
| 14/10 14:00 | Tier list des méthodes de révision | 569 | 29 | 8 | 58 |
| 09/10 19:46 | Pourquoi tu retiens mieux quand tu galères | 364 | 33 | 7 | 68 |

Lecture faite le 19/10 **[V, mémoire Claude]** :

- le signal le plus net est la part de spectateurs qui passent en slide 2 : 60 à 80 % pour les
  formats « 4 choses / mythes / mécanismes », 25 à 46 % pour les tier lists et la courbe de l'oubli,
  qui livrent la réponse dès la couverture ou la slide 2 ;
- les deux posts à ~5 000 vues ont le même contenu que d'autres à ~1 000 : c'est le cadrage
  (« tu fais ça de travers », un item par slide, couverture sans réponse) qui change ;
- « après un cours » marche dans les deux pays ;
- la slide Kairn en 4ᵉ ne provoque pas de décrochage anormal ;
- animation de couverture et heure de publication : pas de conclusion possible.

**Conversion : zéro inscription attribuée** au moment du post à 5 000 vues (message de Romain du
12/10). Aucune donnée après. Les liens courts `/tt` et `/en/tt` ont été ajoutés à l'app le 15/10 ;
je n'ai trouvé aucun relevé de leurs clics.

Avertissement : au plus un post par format, sur une semaine. Ce sont des indices.

### 3.3 Chronologie des décisions sur la cible et les angles

| Date | Décision ou constat | Justification écrite | Source |
|---|---|---|---|
| 11/08 | L'angle « développeurs » est abandonné : produit généraliste, « pour retenir n'importe quoi » | décision produit | `kairn/.archive/phase-3.5-prompt.md` **[D]** |
| 18/08 | Le `CLAUDE.md` de l'app dit encore « développeurs et apprentissage technique continu » | — (périmé) | `kairn/CLAUDE.md`, ignoré par git |
| ~mi-sept. | Compte FR ouvert. Premiers carrousels memo : séries, lecture, vocabulaire anglais | non trouvée | `studio-contenu/kairn/exemples/` |
| 24-25/09 | Veille. **Langues** : validé par deux sources (pub Reverso diffusée 279 jours ; 3 gagnantes TikTok sur 4). **Lecteurs / BookTok** : « terrain vierge ou sans demande, non tranché ». **Étudiants** : cible gardée, « le bachotage colle mal à la répétition espacée » | veille Meta + TikTok | `moteur/docs/moteur-hooks-brief.md` §2 |
| 29/09 | **Niche large validée par Romain** : retenir ce qu'on apprend, segmentée par le geste. Sous-niches : révision, langues, lecture, autoformation (tech, IA, pro), culture générale. Productivité = adjacent | alignement sur `PRODUCT.md` | brief §8, `projets/kairn/config.json` |
| 30/09 | Test d'un carrousel **culture générale** avec le hook « techniques illégales » | hook le plus fort de la veille | `kairn/culture-g.json` |
| 01/10 | Grosse passe FR. Part de réussites : révision 57 %, langues 54 %, culture G 51 %. Mais la culture G n'a que 6 % de commentaires de niche (public de divertissement). « Mémoire » pure : 22 % de réussites sur 9 contenus | 582 contenus, 14 créateurs | `rapport-grosse-passe.md` §7 |
| 01-03/10 | Générateur réglé sur **2 révision, 2 langues, 1 mémoire, jamais de culture G**. Format : face caméra uniquement | conséquence de la grosse passe | `docs/phase-4-generateur.md` |
| 08-09/10 | Première vidéo face caméra (« Arrête d'enregistrer tes TikToks ») | angle « universel » du brief §2 | `kairn/videos/1/` |
| 09/10 | **Création du compte EN, cible États-Unis**, et du type « science », calqué sur 3 comptes américains (@slowinternetclub, @amayareading, @acealevellaw) | **non trouvée par écrit** : les conversations d'avant le 09/10 n'existent plus | `kairn/CLAUDE.md` (studio), `inspirations/README.md` |
| 12/10 | 5 000 vues, 0 inscription → **slide Kairn déplacée en 4ᵉ position**, plus explicite | « on mentionne Kairn à la toute fin, peu de gens l'ont vu » | transcript, `kairn/CLAUDE.md` |
| 12/10 | Analyse de 8 comptes de carrousels américains (322 posts). Conclusions : peu de commentaires = norme du genre ; les tier lists « prove me wrong » font commenter ; l'app en slide 3 à 5 est la règle ; les listes « à garder » font sauvegarder | 322 posts, 1 271 commentaires, 2,83 $ | `inspirations/carrousels/analyse-2026-10/rapport.md` |
| 13-15/10 | Tests : tier lists, couvertures animées, cerveau 3D | issus de l'analyse du 12/10 | sorties |
| 14/10 | Retour vers des couvertures « brutes, scientifiques » ; plus de 3D | les posts 3D ont moins pris | mémoire Claude |
| 15/10 | On peut recycler un sujet après quelques jours avec une autre structure | le stock de sujets s'épuise à 1 post par jour et par compte | mémoire Claude |
| 19/10 | Bilan stats : revenir aux « 4 erreurs / mythes », couverture = promesse sans réponse | stats §3.2 | mémoire Claude |
| 21/10 | Dernier carrousel | — | sorties |

### 3.4 Testé en publication, ou seulement décidé

| Angle / cible | Conclusion de veille | Réellement publié | Verdict |
|---|---|---|---|
| **Développeurs + IA** | aucune ; abandonné le 11/08 | rien | jamais testé. Reste en sous-niche « autoformation » : 2 contenus sur 582 |
| **Généraliste (« tout le monde »)** | c'est la position de `PRODUCT.md` | les memo du début | pas de stats retrouvées |
| **Langues / vocabulaire anglais** | **l'angle le mieux étayé par la veille** | 1 carrousel memo ; 4 scripts écrits, 0 tourné | **quasi pas testé** |
| **Étudiants FR / révision** | meilleure part de réussites (57 %) | 9 carrousels science mesurés | testé : 364 à 1 688 vues |
| **Étudiants US** | aucune veille par le moteur ; analyse de 8 comptes de carrousels | 12 carrousels mesurés | testé : 343 à 5 046 vues |
| **Culture générale** | écartée (public de divertissement) | 1 carrousel le 30/09 | stats non retrouvées |
| **Lecture** | non tranché | 1 carrousel memo | stats non retrouvées |
| **Face caméra** | seul pattern qui réplique | 1 vidéo montée | publication non vérifiable |

Constat : **ce qui a été le plus étudié (moteur FR, face caméra, langues) n'est pas ce qui a été
publié.** Les 21 posts mesurés viennent d'une autre source d'inspiration (carrousels américains),
choisie le 09/10, et l'analyse qui les fonde a été faite après coup (12/10), dans `moteur/tmp/`,
hors du moteur.

### 3.5 Cible « officielle » aujourd'hui : quatre formulations qui ne s'accordent pas

| Où | Formulation |
|---|---|
| `kairn/PRODUCT.md` (13/10, suivi par git) | « Toute personne qui reçoit une information qu'elle veut retenir […]. Kairn ne segmente pas son audience par domaine ni par métier — il segmente par le geste » |
| `kairn/CLAUDE.md` de l'app (18/08) | « développeurs et personnes en apprentissage technique continu » — périmé |
| `moteur/projets/kairn/config.json` | « Cœur de cible : élèves/étudiants et apprenants de langues » |
| `studio-contenu/kairn/langues/*.json` | FR : « étudiants et adultes qui apprennent » ; EN : « American high school and college students, and adults who study on their own » |

En pratique, depuis le 09/10, tout le contenu publié vise des **étudiants** (FR et US) avec l'angle
« science de la mémoire appliquée aux révisions ».

Autre contradiction : `projets/kairn/kairn.json` interdit encore au générateur de dire qu'il existe
une version anglaise, alors que l'app est servie sous `/en` depuis le 12/10.

---

## 4. Réutilisabilité pour d'autres comptes

### 4.1 Déjà générique

- **Le moteur d'analyse est multi-projets et l'a prouvé** : 4 projets existent (`kairn`,
  `lapiedetective`, `monsieurlingot`, `nous`), chacun avec `config.json` (niche, langue, pays,
  catégories, comptes, plafonds), ses données et ses rapports. Deux types de projets : niche et
  format.
- **Le contrat de source** (`lib/sources/`) : ajouter une source = un module qui rend le format
  commun.
- **La mécanique de coût** : dry-run, plafond par exécution et par jour, disjoncteur, cache par
  empreinte, reprise sans double paiement.
- **Le dérush** : aucune connaissance de Kairn, hors un fichier de corrections de noms propres.
- **Les scripts audio** (normalisation, effets, mixage) et l'outillage vidéo Python.
- **Le moteur de rendu des carrousels** : HTML/CSS → PNG, formats TikTok et Instagram, planche de
  revue, historique d'images, plafond de coût. La langue est déjà un paramètre.
- **Chemins relatifs partout** dans le studio : le dossier est déplaçable. **[V]**

### 4.2 Codé en dur pour Kairn — points de couplage

| Couplage | Où | Nature |
|---|---|---|
| La veille concurrentielle n'a qu'un seul « projet » | `moteur/veille.mjs`, `moteur/config.json`, `moteur/donnees/` à la racine | annonceurs, mots-clés, hashtags, comptes dans une config unique ; `--projet` accepté mais seul `kairn` passe |
| Le critère de pertinence est écrit dans le code | `moteur/lib/pertinence.mjs` | prompt « la personne visée apprend ou veut retenir des connaissances » |
| Les 7 angles et leurs exemples | `moteur/lib/analyse.mjs` | exemples « oublier ce qu'on lit », « Anki » |
| Le générateur de scripts | `moteur/moteur/lib/generateur.mjs` (57 occurrences de « kairn ») | sous-niches `revision/langues/memoire` et leurs expressions régulières, `kairn.json`, import de `lot-1.md`, refus explicite d'un autre projet |
| La synthèse | `moteur/moteur/lib/synthese.mjs` | champs `pertinence_kairn`, `declinaisons_kairn` |
| La DA des carrousels | `kairn/lib/da.mjs`, `da-science.mjs` | couleurs, polices et tailles en constantes de code |
| Le gabarit | `kairn/lib/gabarit.mjs`, `rendu-science.mjs` | un type de slide s'appelle `kairn` (deux captures de l'app, règle de répétition espacée) |
| La rigueur « science » | `kairn/science/references.json`, `lib/references.mjs` | bibliographie de la mémoire, liste de neuromythes |
| La voix | `regles-redaction.*.md`, `langues/*.json` | « la voix Kairn », lien `kairn.me`, hashtags d'études |
| Le montage | `Video1.tsx`, `CaptureKairn.tsx`, `da.ts`, `montage/depot/*.ts` | composition par vidéo ; les scripts de dépôt importent le code de l'app |
| La banque d'assets | `commun/assets`, `Desktop/kairn/scripts/assets` | rangée dans « commun » mais 100 % Kairn |
| Les noms | dossier `kairn/`, paquets `kairn-veille`, `kairn-studio`, `kairn-montage`, tâche `kairn-veille` | le compte est dans le nom de l'outil |
| Les clés et les coûts | un seul `commun/.env`, des `couts.json` par outil | pas de séparation par compte : impossible de dire ce qu'un client a coûté |
| La plateforme | TikTok partout | aucune source Instagram organique, aucune lecture de stats Instagram |
| La langue de la veille TikTok | `tiktok.pays: FR`, tri « garder le français » | une seule langue par source |
| La machine | `planifie.cmd` (chemins `C:\Python314`, profil utilisateur), police `C:/Windows/Fonts/arial.ttf` | Windows et ce poste |
| La mémoire de travail | mémoires et transcripts Claude | règles de production (Live Photo 3 s, son, recyclage des sujets) hors dépôt |

### 4.3 Ce qu'il faudrait changer pour séparer moteur et config par compte

État des lieux seulement, sans architecture.

1. **Tout ce qui décrit un compte est éparpillé en quatre endroits** : `moteur/projets/kairn/`
   (niche, comptes suivis), `moteur/config.json` (veille pubs), `studio-contenu/kairn/` (DA, voix,
   langues, gabarits, historique, sorties) et `commun/assets`. Il n'existe pas d'objet « compte ».
2. **La DA et les gabarits sont du code**, pas des données. Un client avec sa charte demande
   aujourd'hui de dupliquer `kairn/lib/`.
3. **Le type « science » mélange un mécanisme générique** (bibliographie fermée + contrôle en code)
   **et un contenu Kairn** (la bibliographie elle-même). Pour un lieu de réception, le mécanisme n'a
   pas d'objet ; pour une entreprise à contenu réglementé, il en a un.
4. **La slide produit est un cas particulier câblé.** Chaque compte a la sienne (un lieu : photos
   et prise de contact ; une app : captures).
5. **Deux pipelines de montage coexistent** (Remotion face caméra, ffmpeg images + voix) sans
   tronc commun, plus un troisième dans `voix-off-bd`. Trois implémentations de la synchronisation
   texte-voix.
6. **La brique que les clients demandent en premier n'existe pas** : publication et boucle de stats.
   Pour Instagram, les stats passent par l'API Graph de Meta, donc par un compte professionnel relié
   à une page et une application Meta : rien n'est amorcé (`META_ACCESS_TOKEN` vide). **[V]**
7. **Les données de tiers** (vidéos et captures de concurrents) et **les coûts** ne sont pas
   cloisonnés par compte.
8. **La rotation de clés Apify** (§5.2) ne peut pas servir pour du travail client.

---

## 5. Problèmes

### 5.1 Risque de perte

- **`studio-contenu` n'a aucun remote [V].** 7,6 Go sur un seul disque. L'essentiel de la valeur est
  de toute façon hors git : sorties, données de la grosse passe, banque d'assets, références du
  personnage de La Pie.
- **9 fichiers modifiés non commités** depuis le 14/10 dans `kairn/`.
- **Prototypes perdus** : `figures.mjs` et `anim-couv.mjs` (couvertures « figure de revue »,
  animations en boucle), jamais rentrés dans le dépôt, non retrouvés.
- **Les stats de 21 posts** ne vivaient que dans un transcript de conversation.
- **`voix-off-bd` n'est pas versionné du tout.**

### 5.2 Comptes Apify multiples

`commun/.env` définit 7 jetons Apify. `moteur/lib/apify-cles.mjs` les décrit comme des « comptes
séparés » et bascule automatiquement sur le suivant quand un quota gratuit est épuisé. Or le brief
(§14) pose : « Un seul compte par service. Pas de rotation de comptes gratuits. » **Le code
contredit la règle écrite.** Si ce sont bien plusieurs comptes gratuits, c'est à vérifier contre les
conditions d'Apify (risque de fermeture des comptes), et ce n'est pas présentable pour un client.
**[V pour le code, S pour la nature des comptes]**

### 5.3 Ce qui est cassé ou à l'arrêt

- Tâche planifiée `kairn-veille` : échoue à chaque passage, aucune réussite trouvée.
- Veille : dernière collecte le 25/09 ; TikTok désactivé ; 86 gagnants Meta jamais analysés.
- Dossier de sortie par défaut de la banque d'assets : inexistant.
- L'email capturé dans la banque contient des liens vers `kairn.app` au lieu de `kairn.me`.
- Commande `animer` : en retard sur les règles validées.
- Unsplash en mode démo, Pexels sans clé : pas tenable à un carrousel par jour et par compte.
- Identifiants de modèles figés dans les configs (`claude-sonnet-5`, `claude-haiku-4-5`,
  `anthropic/claude-sonnet-5.5`, `google/gemini-3.1-pro-preview`, modèles Qwen). L'un d'eux
  (`qwen3-vl-32b`) n'était déjà plus listé le 12/10. À revérifier avant toute relance. **[S]**
- Quotas gratuits d'images de La Pie presque épuisés.

### 5.4 Docs qui contredisent le code

| Doc | Ce qu'il dit | Réalité |
|---|---|---|
| `moteur/CLAUDE.md`, « État et à faire » | s'arrête au pilote ; « prochaine étape : passe 2 » | la grosse passe, la synthèse et le générateur sont faits depuis le 01-03/10 |
| `moteur/README.md` | « la seule source branchée est `meta_ads` » | deux sources, dit le même fichier plus bas |
| `moteur/package.json` | nom `kairn-veille`, « veille sur la bibliothèque publicitaire de Meta » | contient aussi tout le moteur multi-projets |
| Brief §14 | pas de rotation de comptes | rotation codée |
| Brief §1 et §14, README des assets | chemins `kairn/code`, `contenu/veille`, `contenu/studio` | n'existent plus depuis le 07/10 |
| `commun/.env.example` | 6 variables | 15 utilisées, plus 3 lues par le code |
| `projets/kairn/kairn.json` | « pas de version anglaise » | version anglaise en ligne |
| `kairn/inspirations/carrousels/README.md` | « vert lime Kairn » | bleu depuis le 12/10 |
| `kairn/README.md` | couverture animée « ~4 s » | règle validée : 3 s en boucle |
| `kairn/CLAUDE.md` de l'app | Next.js 15, cible développeurs, commits directs sur `main` | Next 16, cible généraliste, `main` protégée |
| `lapiedetective/CLAUDE.md` | état au 07/10, capitales 46 px, 124 images restantes | 10 vidéos, 52 px, ~13 restantes |
| `mes-posts.json` | `dossier` et `dossierDeclare` différents pour la vidéo 2 | incohérence de saisie |

Nature des docs : `moteur/docs/` contient surtout des **consignes de phase adressées à Claude**
(« STOP », « retour à Romain en 10 lignes ») et un brief stratégique. Ce sont des documents de
pilotage et de planning, pas de la référence technique. Même constat dans l'app pour
`docs/campagne-modeles.md` (planning, budget) et `PRODUCT.md` (prix, coût par dépôt), qui sont
**suivis par git dans un dépôt poussé sur GitHub**. `.env.example` de l'app expose une adresse IP du
réseau local. Une branche du 01/11 (`chore/product-brief-local`) retire `PRODUCT.md` de git, mais
supprime aussi `LICENSE` ; elle n'est pas fusionnée.

### 5.5 Doublons, fichiers morts, données inexploitées

- **`moteur/moteur/`** : un dossier `moteur` dans `moteur`, avec deux `lib/` (une vingtaine et 72 fichiers) et
  deux `config.mjs`, `budget.mjs`, `collecte.mjs` de même nom.
- **L'analyse des carrousels du 12/10** (20 scripts, celle qui a orienté tout le contenu publié)
  vit dans `moteur/tmp/analyse-complete/`, « hors moteur », non réutilisable telle quelle.
- **Trois implémentations du montage** et de la synchronisation voix-texte (§4.3).
- `enParallele` écrit deux fois dans La Pie ; `decouperTitre` mort.
- **Poids mort** : `.venv-demucs` 687 Mo ; images extraites de l'étude La Pie 943 Mo ; caches de La
  Pie ~660 Mo ; `voix-off-bd/out` 977 Mo de rendus d'essai ; inspirations de montage 329 Mo ;
  vidéos du pseudo-projet `nous` 168 Mo ; `lapiedetective/atelier-pie` et `tests-modeles` (226 Mo,
  figés — mais `tests-modeles/refs` reste **indispensable** à la production).
- **Données accumulées non exploitées** : la bibliothèque de 60 patterns et les 10 scripts ; 86
  gagnants Meta ; les rendus Instagram de 35 carrousels ; `kairn/posts/` (un seul dossier, du
  22/09) ; `tests.csv` vide.
- **Worktree périmé** : `studio-contenu/.claude/worktrees/reverent-engelbart-a71087`, branche
  `claude/kairn-carousel-stats-549917`, propre, aucun commit propre, en retard d'un commit sur
  `main`. Supprimable (non supprimé, lecture seule).
- App : 5 branches distantes déjà fusionnées, 5 branches Dependabot périmées, une migration vide
  (`20261015105318_code_send_limits`).

### 5.6 Outillage

- Studio : pas de `package.json` racine, pas de CI, pas de hooks, 3 `node_modules` séparés, 43
  fichiers de tests jamais lancés automatiquement. Non relancés aujourd'hui.
- Mélange Node et Python (`.mjs`, `.ts`, `.py`) sans gestion de dépendances Python déclarée, hors
  un venv de 687 Mo.
- Dépendances : `@anthropic-ai/sdk ^0.128` dans le studio contre `^0.133` dans l'app ; Remotion
  épinglé en 4.0.534 ; Playwright `^1.48`. Rien d'alarmant, tout a deux mois. **[S : non comparé aux
  versions publiées]**

---

## 6. Structure, docs et nettoyage : faut-il refaire ?

**Le code, non. L'organisation, oui.**

Ce qui tient : le rangement du 07/10 en quatre dossiers est lisible ; les chemins sont relatifs ;
les garde-fous de coût sont sérieux ; les secrets ne sont pas dans git ; les licences sont
restrictives partout (`UNLICENSED`, notice « autorisation préalable »), aucun README ne contient
d'identifiant de test ni de secret.

Ce qui ne tient pas comme base pour plusieurs comptes :

1. **L'unité d'organisation est l'outil, pas le compte.** Kairn est à la fois le nom d'un dossier
   de production, d'un projet du moteur, d'une app et d'une tâche planifiée.
2. **Code, données, sorties et contenus de tiers partagent la même arborescence.** 7,6 Go dont
   une petite part est du code. Rien ne dit ce qui est jetable, régénérable (payant ou non) ou
   irremplaçable.
3. **La connaissance utile est hors dépôt** : règles de production dans les mémoires Claude, stats
   dans un transcript, justification du pivot US nulle part.
4. **Les docs sont des consignes de chantier**, et les mémos de reprise ont dérivé (§5.4). Un doc
   qui contredit le code est pire que pas de doc : `moteur/CLAUDE.md` section « État », le
   `CLAUDE.md` de l'app et le brief sont à réécrire ou à archiver, pas à rafistoler.
5. **Aucune sauvegarde.**

Liste de nettoyage (rien n'a été fait) :

- Avant tout : donner un remote privé à `studio-contenu`, versionner `voix-off-bd`, commiter ou
  jeter le travail en cours du 14/10.
- Désinstaller ou réinstaller la tâche `kairn-veille`.
- Supprimer le worktree périmé. Depuis `studio-contenu` :
  `git worktree remove .claude/worktrees/reverent-engelbart-a71087` puis
  `git branch -d claude/kairn-carousel-stats-549917`.
- Sortir l'analyse du 12/10 de `tmp/`. Vider le reste de `tmp/`.
- Décider du sort des gros dossiers régénérables (§5.5).
- Mettre les références du personnage de La Pie à l'abri.
- Mettre `.env.example` à niveau.
- App : trancher la branche `chore/product-brief-local`, supprimer les branches mortes, refaire les
  images du README après la refonte.
- Sortir ce diagnostic du dépôt de l'app.

---

## 7. `voix-off-bd` : ce qui vaut d'être récupéré

Projet du 26-27/09 : un épisode JSON + des images de cases faites à la main → MP4 vertical avec
voix ElevenLabs, texte en machine à écrire calé sur la voix, caméra, ambiances. Un épisode rendu
(`out/ep01.mp4`), 11 fichiers d'essai. La Pie Détective en a déjà repris des morceaux.

Par ordre d'intérêt :

1. `tools/voices/audio.mjs` — post-traitement de voix sans dépendance (silences raccourcis, bruit de
   fin coupé, normalisation, recalage des temps).
2. `tools/voices/generate.mjs` + `lib.mjs` — voix ElevenLabs avec horodatage au caractère, cache par
   empreinte, plafond de crédits, solde affiché, contexte des répliques voisines, relance ciblée.
3. `src/lib/timing.ts` + `src/components/Typewriter.tsx` — synchronisation texte-voix au caractère,
   durée calculée depuis l'audio, ambiance baissée sous la voix.
4. `tools/voices/search.mjs` + `html.mjs` — choix d'une voix sans dépenser de crédit (notation, page
   d'écoute). Utile pour attribuer une voix à un compte.
5. Composants Remotion : grain, transition, lignes de vitesse, caméra, et `DebugOverlay.tsx` (zone
   de sécurité TikTok simulée).
6. `docs/guide-prompts-images.md` — méthode de prompt d'images (9 règles, stratégie de relance).

Sans intérêt ici : le placement des bulles, les sons synthétiques provisoires, l'univers de la BD.

---

## 8. Top 5 des constats qui comptent le plus

1. **La boucle n'existe pas.** Veille planifiée cassée (aucune exécution réussie trouvée, dernière
   collecte à la main le 25/09), publication manuelle, stats dictées dans une conversation, zéro donnée de conversion.
   C'est précisément la partie que les futurs clients veulent (publication + analyse de stats
   Instagram), et il n'y a rien à réutiliser.
2. **Le travail le plus coûteux n'a jamais été mis à l'épreuve.** Le moteur (≈ 30 $, 582 contenus,
   60 patterns, 10 scripts) recommande le face caméra et les langues. 0 script sur 10 publié. Les 21
   posts mesurés viennent d'un autre fil (carrousels américains), décidé le 09/10 sans trace écrite
   de la raison.
3. **La cible n'est pas tranchée.** Quatre formulations dans quatre fichiers. En pratique :
   étudiants FR et US. Résultat mesuré : ~27 000 vues sur 21 posts en une semaine, 1 commentaire,
   0 inscription connue. Le cadrage « 4 erreurs / mythes » est le seul signal positif net.
4. **Tout repose sur un disque.** `studio-contenu` sans remote, `voix-off-bd` sans git, travail non
   commité, prototypes déjà perdus, règles de production dans des mémoires de conversation.
5. **Réutilisable à moitié, et la refonte de l'UI va casser la moitié visuelle.** L'analyse est
   déjà multi-projets. La production (DA, gabarits, slide produit, montage, veille pubs, générateur)
   est écrite pour Kairn. La banque d'assets et ses scripts dépendent de l'UI actuelle : sélecteurs,
   libellés, palette recopiée à la main dans trois fichiers du studio.

---

## 9. Questions pour toi

**Refonte et assets**

1. Où vit la refonte de l'UI ? Je n'en trouve aucune trace dans `Desktop/kairn` (ni branche ni
   commit après le 20/10). Sur le portable, non poussée ?
2. La palette et les polices changent-elles encore ? La DA des carrousels et du montage les recopie.

**Comptes et publications**

3. Quel est le pseudo du compte anglais ? Y a-t-il des comptes Instagram, et as-tu déjà publié
   dessus ?
4. Les carrousels des 19, 20 et 21/10, le FR « 4 choses qui t'empêchent… » et la vidéo face caméra
   ont-ils été publiés ? As-tu publié quoi que ce soit depuis le 21/10 ?
5. Peux-tu exporter de TikTok Studio les stats de tous les posts des deux comptes, y compris ceux
   d'avant le 09/10 ? C'est la seule façon de reconstituer l'historique.
6. As-tu une mesure des visites et inscriptions venues de TikTok (liens `/tt`, `/en/tt`) ?

**Cible**

7. Qu'est-ce qui a motivé le compte US le 09/10 ? Et gardes-tu les deux comptes ?
8. Quelle cible fait foi : « tout le monde, par le geste » (PRODUCT.md) ou « étudiants » (la
   pratique) ? L'angle langues, le mieux étayé par la veille, est-il abandonné ou jamais commencé ?

**Outils et comptes de service**

9. Les 7 jetons Apify sont-ils 7 comptes distincts ? Si oui, on en garde un seul, payant ?
10. Rerun est-il résilié ?
11. La Pie Détective continue-t-elle ? Les vidéos 7 à 10 ont-elles été publiées ?
12. `x-radar` et le journal de build (`~/journal-build`) doivent-ils entrer dans le même système ?

**Clients**

13. Pour l'entreprise et le lieu de réception : quelles plateformes en priorité, et auras-tu accès à
    leurs comptes professionnels Meta (nécessaire pour lire les stats Instagram par l'API) ?

**Dépôt**

14. La branche `chore/product-brief-local` de l'app (retire PRODUCT.md, supprime LICENSE) : on
    fusionne sans la suppression de LICENSE, ou on abandonne ?
15. As-tu une copie des prototypes `figures.mjs` et `anim-couv.mjs` ?
