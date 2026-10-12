# Montage face caméra — inspirations

Analyse des 5 vidéos de `kairn/montage/inspirations/` (outillage : `moteur/video/analyser_video.py`, une image par seconde).
Planches avec timecodes : `kairn/montage/inspirations/analyse/vN-planche.jpg` ; mesures (plans, coupes, transcription) :
`analyse/vN.json`. Timecodes en m:ss.

| Vidéo | Format | Durée | Plans | Rythme |
|---|---|---|---|---|
| V1 | 720×1280, 30 i/s | 1:04 | 12 | facecam continue, coupes vers des écrans coupés |
| V2 | 720×1280, 25 i/s | 0:16 | 8 | coupes rapides (0,4/s) |
| V3 | 1280×720, 24 i/s | 1:09 | 1 | plan unique, seule l'ouverture nous intéresse |
| V4 | 720×1280, 30 i/s | 0:47 | 29 | très découpé (0,6/s), un mot de sous-titre par écran |
| V5 | 720×1280, 30 i/s | 1:32 | 13 | facecam + captures d'écran plein cadre |

## Patterns réutilisables

| Pattern | Où le voir | Ce qui se passe | Pour la vidéo 1 |
|---|---|---|---|
| **Titre d'ouverture mot par mot** | V3 0:00–0:03 | « KEEP », « UPLOADING », « VIDEOS » apparaissent chacun à l'instant où il est dit (coupe sèche, sans animation), sur une ligne, jaune très gras, au-dessus des épaules ; disparaît à la fin de la phrase, puis petits sous-titres en bas. | « ARRÊTE / D'ENREGISTRER / TES TIKTOKS » empilé sur 2–3 lignes en vertical, même apparition au mot. |
| **Écran coupé (illustration en haut, facecam en bas)** | V1 0:11–0:15, 0:39–0:43 ; V4 0:08–0:17, 0:21–0:27, 0:30–0:32 | V1 : fond sombre dégradé, cartes empilées en haut ; facecam réduite dans un rectangle à coins arrondis en bas. V4 : moitié haute = visuel (code, schéma, site), moitié basse = facecam pleine largeur, coupure franche au milieu. | 2 passages max (budget). |
| **Cartes « verre »** | V1 0:00–0:10, 0:22–0:23, 0:34–0:35 | Panneau translucide sombre, bord fin clair, petit libellé au-dessus du texte ; listes qui se construisent ligne par ligne au rythme de la voix ; schéma pas à pas (0:39–0:43). | Avec parcimonie : une carte à la fois, pas de flou excessif. |
| **Illustration centrée sur la facecam** | V1 0:17–0:18 (lecteur audio), V1 0:34 | Petit élément au centre de l'image, la personne reste plein cadre derrière. | Au plus une à la fois. |
| **Élément derrière la personne** | V4 0:00–0:02 (logo), V5 0:04–0:07, 0:12–0:15 | Le logo / une image / des bulles sont posés entre le décor et la personne : sa tête et ses épaules passent devant. Demande un détourage image par image. | 1 seul (budget). |
| **Insert vidéo centré par-dessus le plan** | V4 0:33–0:37 | Capture large (~90 % de la largeur) posée dans le tiers haut-milieu ; la personne reste visible dessous et autour ; la capture défile. | Vidéo de dépôt sur « tu colles l'idée dans Kairn. Une phrase suffit. » |
| **Contour flou du cadre** | V5 toute la vidéo | Les bords de l'image sont flous (vignette de flou, pas d'assombrissement), le centre net. | Sur toute la vidéo, léger. |
| **Sous-titres mot à mot** | V4 (un mot, blanc gras, ombre, à mi-hauteur), V5 (un mot, minuscules, bas) ; V1 (1 à 3 mots, blanc, un mot-clé coloré souligné) | Un à trois mots par écran, calés sur la voix. | Base de nos sous-titres. |
| **Typo des sous-titres (V2)** | V2 0:07, 0:12, 0:14 | Grotesque **très large** (étendue), capitales, très grasse. Mise en page variable : une petite ligne blanche d'amorce + le mot fort en grand et en couleur (« PREMIER ARRIVÉ / **PREMIER SERVI** », « SI TU / **VEUX** »). Légère lueur derrière le texte. | Police : voir ci-dessous. Mise en page variable : pas en v1 (vidéo courte), éventuellement sur 1–2 mots forts. Pas de lueur (règle anti-« look IA »). |
| **Carte de fin** | V1 1:00–1:02 | Avatar, pseudo, bouton « Abonne-toi » qui se coche. | Non retenu pour la v1. |

## Police des sous-titres de V2

Une grotesque étendue extra-grasse, en capitales. Candidats (identification à l'œil, pas de métadonnées) :

- **Monument Extended** (Pangram Pangram) — la plus proche (R à jambe droite, S très large) ; gratuite pour un usage
  personnel seulement, licence payante pour un usage commercial.
- **Druk Wide** (Commercial Type) — payante.
- Équivalents **libres (OFL)** : **Unbounded** (Black / ExtraBold, Google Fonts) et **Archivo** en largeur
  Expanded (ExtraBold / Black). Choix à faire à l'étape 4 sur un rendu côte à côte.
