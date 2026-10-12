# Hooks : ce qui sépare une vidéo qui perce d'une vidéo qui flop (format « images IA + voix off »)

Étude du 08/10/2026 — projet `lapiedetective` (12 comptes), `monsieurlingot` (13 vidéos), nos 5 vidéos. Analyse et rapport seulement : aucune recommandation de production. Planche des premières images : [planche-hooks-images-ia.html](planche-hooks-images-ia.html).

## 0. Résumé

**Ce que l'étude peut et ne peut pas dire.** Elle compare des vues (lift face à la médiane du compte), pas de la rétention : TikTok n'expose la courbe de rétention que pour nos propres vidéos. On ne peut donc pas mesurer chez les autres la perte « avant 2 s » ; on mesure ce qui sépare, au sein de chaque compte, les vidéos qui font ≥ ×2 de celles qui font ≤ ×0,5.
- **Aucun trait des 3 premières secondes ne sépare réussites et flops avec une confiance « élevée ».** Sur 45 traits testés (a à g, plus 5 étiquettes de la passe 2), 3 atteignent « moyenne » : *sous-titres de 1 mot à la fois* (57 % des réussites contre 42 % des flops), *chiffre ou somme dans le hook* (41 % contre 56 %, lu comme négatif chez 7 comptes sur 7 qui diffèrent) et *aucune coupe dans les 3 premières secondes* (33 % contre 20 %, 6 comptes ↑, 0 ↓). Aucun des trois ne tient au seuil ×3 / ×0,33, et avec 45 traits testés on s'attend à en voir quelques-uns par hasard.
- **Hypothèse des sous-titres (c) : non soutenue.** La phrase du hook est lisible en entier avant 2 s dans 13 % des réussites et 15 % des flops ; seuls 6 des 12 comptes le font au moins une fois (zentech2d, cacestle, storydkr, poorclean, monsieur_pourquoi, 1min2droit). Les sous-titres de 1 mot, qui n'affichent que des fragments, sont même un peu plus fréquents chez les réussites. L'hypothèse reste non testable à une échelle plus fine : 20 vidéos seulement ont une phrase lisible.
- **Le hook du format est très homogène** : premier mot à 0 s dans 95 % des vidéos (la voix de synthèse démarre tout de suite), une coupe et un titre fixe dans un cas sur deux, musique sous la voix dans ~3 vidéos sur 4. Ce qui varie, c'est le style du compte, pas la vidéo : l'essentiel de l'écart entre comptes ne dit rien sur ce qui sépare deux vidéos d'un même compte.
- **Règles du brief** : *pas de chiffre ou de prix dans le hook* → **à nuancer** (le signal, modeste, porte sur le chiffre écrit à l'écran, pas sur le chiffre dit, et s'efface à ×3) ; *pas d'objet du quotidien nommé* → **à jeter comme règle** (aucune séparation réussites / flops, signe inversé à ×3) ; *le réseau de mascottes s'essouffle* → **à nuancer** (le déclin de 3 comptes sur 4 est réel et résiste à l'effet d'âge, mais il n'y a ni témoin ni test, et le « modèle mascotte en costume » n'est pas isolé des sujets ni du réseau).
- **Musique** : mesurée par séparation voix / musique sur les 141 vidéos de la sélection. Elle est présente dans ~77 % des réussites comme des flops : elle ne sépare rien. monsieurlingot et nos 5 vidéos n'en ont aucune dans leur fichier.
- **Nos 5 vidéos** : rétention moyenne 71 % à 1 s, 46 % à 2 s, 37 % à 3 s. Par rapport aux profils des 12 comptes, elles se distinguent par une 1re phrase plus longue (12 à 22 mots, 3 à 6 s, contre 12 mots et 3 s), des sous-titres de 2-3 mots plus petits (3,2 à 4,6 % de la hauteur, contre 4,7 %), aucun titre fixe, aucun chiffre dans le hook, et une 1re image « mascotte seule sur fond uni » dans 2 vidéos sur 5 (2 réussites sur 82 chez les concurrents, 0 flop). Ce sont des écarts de description : aucun n'est démontré comme cause de la perte à 2 s.
- **monsieurlingot** : le hit (227 800 vues, ×124 sa médiane) n'est pas un cas particulier de format (même mascotte, mêmes sous-titres d'un mot, pas de musique, durée identique). Aucun trait de la grille ne le distingue seul de ses voisines ; ce qui ressort : un partage exceptionnel (×15 la médiane du compte), un sujet qui oppose deux placements, et un script plein de montants que le public conteste dans les commentaires. Voir §10.

## 1. Méthode et définitions

- **Réussite** = vidéo à ≥ ×2 la médiane glissante des vues de son créateur ; **flop** = ≤ ×0,5 et publiée depuis au moins 7 jours (avant, une vidéo sous la médiane est « en attente », pas un flop) ; entre les deux = normale. Médiane glissante = les 10 vidéos voisines dans le temps du même compte, hors épinglées et hors vidéos de moins de 7 jours (même calcul que toute l'étude du 04/10).
- **Plafond** : au plus 10 réussites et 10 flops par compte (les plus extrêmes). Il a écarté 6 réussites et 1 flop au total (loeil.du.hibou4 : 5 réussites, 0 flop, monsieur_pourquoi : 1 réussite, 0 flop, docccash : 0 réussite, 1 flop). Test de sensibilité : seuils ×3 et ×0,33 (60 réussites, 28 flops).
- **Périmètre** : 330 vidéos au format (conformes et variantes) des 12 comptes, soit toutes celles qui ont un lift. Les comptes sans réussite ou sans flop sont signalés plus bas, pas forcés. poorclean (13 vidéos, sous le seuil de 15 du protocole du 04/10) n'a aucun flop ; il reste dans les tableaux de groupes mais ne pèse pas dans les lifts intra-créateur (qui exigent 5 vidéos de chaque côté).
- **Deux lectures de chaque trait.** (1) *Contraste réussites / flops* : part du trait chez les réussites vs chez les flops, rapport, test exact de Fisher, intervalle à 95 % obtenu en rééchantillonnant les **comptes** (les vidéos d'un même compte ne sont pas indépendantes), et sens de l'écart compte par compte. (2) *Lift intra-créateur* sur toutes les vidéos : lift médian des vidéos avec le trait divisé par celui des vidéos sans, dans le même compte (≥ 5 de chaque côté), puis niveau par les règles habituelles (réplique / tendance / à éviter / signature, validées dans deux moitiés de comptes).
- **Confiance** : *élevée* = p < 0,05 et intervalle excluant 0 et ≥ 6 comptes comparables dont ≥ 70 % vont dans le même sens ; *moyenne* = p < 0,05, ou (p < 0,15, intervalle excluant 0, ≥ 4 comptes dont ≥ 70 % concordent) ; *faible* = le reste ; *trop peu* = moins de 5 réussites ou 5 flops renseignés, ou moins de 8 vidéos porteuses du trait. Les vidéos d'un même compte partagent style, sujets et audience : tout écart se lit d'abord comme « compte par compte », jamais comme un effet démontré.
- **Mesures.** Image : 9 images par vidéo (3 par seconde de 0 à 2,67 s) décrites par qwen3-vl-32b (secours gemini-flash) ; le modèle décrit (texte lu image par image, type de plan, titre), le code décide (mots à la fois, lisibilité, coupes). Taille du texte : boîtes englobantes demandées au modèle, en % de la hauteur de l'image (une ligne), seuils = quartiles des 12 comptes. Audio : mots horodatés des 12 premières secondes (Groq whisper-large-v3-turbo) : premier mot, 1re phrase (jusqu'à la 1re ponctuation forte). Coupes : détection de plans ffmpeg (0–3 s). Chiffre : chiffres, devises, % et nombres en lettres ≥ 2 dans les paroles des 3 premières secondes, ou écrits à l'écran. Son : métadonnées TikTok (son original ou non). Musique : séparation voix / accompagnement par demucs htdemucs en local sur les 30 premières secondes, niveau = accompagnement − voix en dB (étalonnage plus bas).
- **Phrase du hook lisible en entier avant 2 s** : la 1re phrase prononcée (ses 12 premiers mots au plus : personne ne lit 25 mots en 2 s) est lisible en entier si **tous** ses mots figurent ensemble sur une même image (sous-titre + titre fixe) à un instant ≤ 2 s.

## 2. État des données (point 1)

Pour les 12 comptes (330 vidéos au format, 30 par compte au plus ; 13 à 30 selon l'âge du compte) :

| Compte | Contenus au format | N0 transcription + mesures | N1 | N2 sous-titres (3 images) | N3 avant l'étude | N3 ajouté | Grille du hook (9 images) | Hook audio (mots horodatés) | Taille du texte | Musique (demucs) |
|---|---|---|---|---|---|---|---|---|---|---|
| loeil.du.hibou4 | 30 | 30 | 30 | 30 | 12 | 4 | 30 | 30 | 30 | 15 |
| storydkr | 30 | 30 | 30 | 30 | 10 | — | 30 | 30 | 30 | 7 |
| cacestle | 30 | 30 | 30 | 30 | 12 | 6 | 30 | 30 | 30 | 18 |
| lefutetfute | 29 | 29 | 29 | 29 | 10 | 1 | 29 | 29 | 29 | 9 |
| monsieur_pourquoi | 29 | 29 | 29 | 29 | 8 | 7 | 29 | 29 | 29 | 17 |
| poorclean | 13 | 13 | 13 | 13 | 0 | 4 | 13 | 13 | 13 | 4 |
| tincelle.mentale | 19 | 19 | 19 | 19 | 8 | 4 | 19 | 19 | 19 | 12 |
| lesbonstuyaux3 | 30 | 30 | 30 | 30 | 10 | 1 | 30 | 30 | 30 | 9 |
| user857623571 | 30 | 30 | 30 | 30 | 12 | — | 30 | 30 | 30 | 5 |
| 1min2droit | 30 | 30 | 30 | 30 | 10 | 5 | 30 | 30 | 30 | 15 |
| docccash | 30 | 30 | 30 | 30 | 12 | 7 | 30 | 30 | 30 | 19 |
| zentech2d | 30 | 30 | 30 | 30 | 10 | 1 | 30 | 30 | 30 | 11 |
| **Total** | 330 | 330 | 330 | 330 | 114 | 40 | 330 | 330 | 330 | 141 |

Pour monsieurlingot et nos 5 vidéos (mêmes niveaux, mêmes mesures) :

| Projet | Vidéos | N0 (transcription, mesures) | N1 | N2 (sous-titres) | N3 | N4 (commentaires) | Grille du hook | Hook audio | Taille du texte | Musique (demucs) |
|---|---|---|---|---|---|---|---|---|---|---|
| monsieurlingot | 13 | 13 | 13 | 13 | 13 | 11 (2 sans commentaire) | 13 | 13 | 13 | 13 |
| nous | 5 | 5 | 5 | 5 | 5 | sans objet | 5 | 5 | 5 | 5 |

**Réponse au point 1.** Les 330 vidéos des 12 comptes ont un niveau 1 et un « niveau 2 », mais ce niveau 2 existant lit les **sous-titres** sur 3 images prises à 1/3, 2/3 et en fin de vidéo : il ne regarde pas les 3 premières secondes. Il n'existait donc, pour aucune des 330 vidéos, de lecture des 3 premières secondes. Je l'ai produite pour toutes (grille du hook à 9 images, taille du texte, première image, hook audio) : 330 sur 330, aucune lacune. Niveau 3 : 114 avant l'étude (anciens contrastés à 20 %), 40 ajoutés pour couvrir les réussites et flops de la nouvelle définition, soit 154 ; **2 vidéos de la sélection restent sans niveau 3** (le fournisseur renvoie une erreur 400 sur leur fichier, y compris à la reprise : 7681735177411792161 et 7682871144348650784) ; la musique n'en dépend pas.
Le champ « musique » de l'analyse automatique d'origine (« oui » / « inconnu ») ne mesurait que la présence d'une piste audio : il n'a pas été utilisé.

## 3. Réussites et flops, créateur par créateur

| Compte | Vidéos | ≥ ×2 | ≥ ×3 | ≥ ×5 | ≤ ×0,5 | ≤ ×0,33 | ≤ ×0,5 mais < 7 j (en attente) | Réussites retenues (plafond 10) | Flops retenus (plafond 10) | Signalé | Irrégularité (écart-type géométrique des lifts) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| loeil.du.hibou4 | 30 | 15 | 12 | 8 | 5 | 2 | 1 | 10 (5 écartées) | 5 | — | ×4,3 |
| storydkr | 30 | 3 | 2 | 2 | 4 | 2 | 3 | 3 | 4 | — | ×2,7 |
| cacestle | 30 | 10 | 7 | 0 | 8 | 5 | 2 | 10 | 8 | — | ×3,0 |
| lefutetfute | 29 | 6 | 3 | 2 | 3 | 1 | 2 | 6 | 3 | — | ×2,9 |
| monsieur_pourquoi | 29 | 11 | 6 | 3 | 7 | 3 | 5 | 10 (1 écartées) | 7 | — | ×3,9 |
| poorclean ᵃ | 13 | 4 | 4 | 3 | 0 | 0 | 2 | 4 | 0 | aucun flop | ×5,4 |
| tincelle.mentale | 19 | 7 | 6 | 5 | 5 | 3 | 1 | 7 | 5 | — | ×4,8 |
| lesbonstuyaux3 | 30 | 6 | 5 | 3 | 3 | 0 | 3 | 6 | 3 | — | ×3,4 |
| user857623571 | 30 | 3 | 2 | 1 | 2 | 0 | 0 | 3 | 2 | — | ×1,9 |
| 1min2droit | 30 | 9 | 6 | 4 | 6 | 4 | 4 | 9 | 6 | — | ×3,3 |
| docccash | 30 | 9 | 7 | 6 | 11 | 6 | 2 | 9 | 10 (1 écarté) | — | ×4,9 |
| zentech2d | 30 | 5 | 2 | 1 | 6 | 2 | 5 | 5 | 6 | — | ×2,9 |
| **Total** | 330 | 88 | 62 | 38 | 60 | 28 | 30 | 82 | 59 |  |  |

ᵃ trop peu de vidéos pour un lift fiable (13 < 15) : gardé dans les tableaux de groupes, absent des lifts intra-créateur.

Régularité : les comptes les plus irréguliers (écart-type géométrique des lifts le plus haut) sont poorclean, docccash, tincelle.mentale et loeil.du.hibou4 ; les plus réguliers sont user857623571 et storydkr. Aucun compte n'est sans réussite ; poorclean est le seul sans flop (13 vidéos, dont 2 trop jeunes pour trancher). Le plafond de 10 n'a écarté que 6 réussites et 1 flop : il ne change rien aux résultats.
Onze comptes ont à la fois des réussites et des flops : les contrastes reposent sur ces 11 comptes, avec souvent 2 à 8 vidéos de chaque côté par compte.

## 4. Tableau de synthèse : réussites, flops, monsieurlingot, nous

| Trait | 12 comptes — réussites (≥ ×2) (n=82) | 12 comptes — flops (≤ ×0,5) (n=59) | monsieurlingot — hit (n=1) | monsieurlingot — 12 autres (n=12) | Nous (5 vidéos) (n=5) |
|---|---|---|---|---|---|
| **Vues** (médiane) | 161 050 | 11 300 | 227 800 | 1 842 | 880 |
| **Lift** vs médiane glissante du compte (médiane) | ×4,55 | ×0,35 | — | — | — |
| **a) 1re image à 0:00** | mascotte en situation 68 % · scène sans mascotte 16 % · objet seul 13 % | mascotte en situation 59 % · objet seul 20 % · scène sans mascotte 19 % | mascotte en situation 100 % | mascotte en situation 58 % · mascotte seule, fond uni 25 % · objet seul 17 % | mascotte en situation 60 % · mascotte seule, fond uni 40 % |
|    dont image floue ou en fondu | 7 % | 12 % | 0 % | 0 % | 0 % |
| **b) titre fixe dès 0:00** | 48 % | 49 % | 100 % | 75 % | 0 % |
|    position (si titre) | haut 41 % · centre 4 % · bas 2 % | haut 42 % · centre 3 % · bas 3 % | haut 100 % | haut 75 % | — |
|    contenu (si titre) | promesse 17 % · question 15 % · autre 12 % | promesse 24 % · question 15 % · autre 8 % | question 100 % | question 58 % · chiffre_ou_somme 8 % · promesse 8 % | — |
| **c) sous-titres : aucun dans les 3 s** | 34 % | 37 % | 0 % | 0 % | 0 % |
|    mots affichés à la fois (médiane des écrans non vides) | 1,0 | 1,0 | 1,0 | 1,0 | 2,0 |
|    répartition 1 / 2 / 3 / 4+ mots | 1 mot 57 % · 2 mots 9 % | 1 mot 42 % · 2 mots 12 % · 3 mots 5 % | 1 mot 100 % | 1 mot 100 % | 2 mots 60 % · 3 mots 40 % |
|    position | centre 55 % · bas 40 % · haut 4 % | centre 49 % · bas 49 % · haut 2 % | bas 100 % | bas 100 % | centre 80 % · bas 20 % |
|    hauteur d'une ligne, % de l'image (médiane) | 4,7 | 4,7 | 4,5 | 4,5 | 3,9 |
|    **phrase du hook lisible en entier avant 2 s** | 13 % | 15 % | 0 % | 0 % | 0 % |
|    part de la phrase visible d'un coup (médiane, meilleure image ≤ 2 s) | 25 % | 42 % | 43 % | 38 % | 25 % |
| **d) premier mot** (s, médiane) | 0,00 | 0,02 | 0,00 | 0,00 | 0,00 |
|    1re phrase : mots (médiane) | 12 | 12 | 7 | 10 | 17 |
|    1re phrase : durée en s (médiane) | 3,0 | 3,2 | 2,5 | 3,1 | 4,8 |
|    1re phrase = question | 16 % | 19 % | 100 % | 67 % | 0 % |
| **e) coupes dans les 3 s** (médiane) | 1 | 1 | 0 | 0 | 1 |
|    0 / 1 / 2+ coupes | 1 coupe 34 % · 0 coupe 33 % · 2 coupes ou plus 33 % | 1 coupe 42 % · 2 coupes ou plus 37 % · 0 coupe 20 % | 0 coupe 100 % | 0 coupe 92 % · 1 coupe 8 % | 1 coupe 80 % · 0 coupe 20 % |
|    mouvement dans l'image | 21 % | 15 % | 0 % | 0 % | 0 % |
| **f) chiffre ou somme dans le hook** (dit ou écrit) | 41 % | 56 % | 0 % | 75 % | 0 % |
|    dit dans les 3 s | 34 % | 32 % | 0 % | 58 % | 0 % |
|    écrit à l'écran | 39 % | 51 % | 0 % | 50 % | 0 % |
| **g) son original** (et non tendance) | 79 % | 76 % | 100 % | 100 % | — |
|    musique sous la voix (demucs) | 77 % | 76 % | 0 % | 0 % | 0 % |
|    volume (accompagnement − voix, dB, médiane) | -19,3 | -19,8 | -33,7 | -34,2 | -35,2 |

Les « mots à la fois » ne comptent que les écrans où un sous-titre est affiché. La part de phrase visible d'un coup est le plus grand pourcentage de mots de la 1re phrase présents ensemble à l'écran avant 2 s.

À lire en colonnes : les réussites et les flops des 12 comptes sont presque identiques sur tout le tableau (1re image, titre, sous-titres, 1re phrase, coupes, son). Les différences entre groupes tiennent surtout à qui est dans le groupe : monsieurlingot se distingue des 12 comptes par ses sous-titres d'un mot en bas de l'écran, sa 1re phrase courte et l'absence de musique ; nos vidéos par leurs sous-titres de 2-3 mots au centre, plus petits, et leur 1re phrase longue.

## 5. Les traits qui séparent le plus réussites et flops

Traits triés par écart de part entre réussites et flops (seuil ×2 / ×0,5), hors traits portés par moins de 8 vidéos ou écart inférieur à 5 points :

| Trait | Réussites | Flops | Écart | Rapport R/F | p (Fisher) | Intervalle 95 % (rééchantillonnage des comptes) | Comptes ↑ / ↓ (test du signe) | Lift intra-créateur · niveau | Confiance |
|---|---|---|---|---|---|---|---|---|---|
| c) sous-titres : 1 mot à la fois | 47/82 (57 %) | 25/59 (42 %) | +15 pts | ×1,35 | 0,090 | +4 pts à +32 pts | 5↑ / 1↓ (sur 11, signe p 0,219) | ×1,26 · non concluant (2↑ / 1↓ sur 3) | moyenne |
| f) chiffre ou somme dans le hook (dit ou écrit) | 34/82 (41 %) | 33/59 (56 %) | −14 pts | ×0,74 | 0,124 | −25 pts à −4 pts | 0↑ / 7↓ (sur 11, signe p 0,016) | ×0,82 · à éviter (2↑ / 6↓ sur 8) | moyenne |
| c) sous-titres au centre | 41/54 (76 %) | 23/37 (62 %) | +14 pts | ×1,22 | 0,170 | −4 pts à +28 pts | 2↑ / 1↓ (sur 7) | ×0,41 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) sous-titres en bas | 13/54 (24 %) | 14/37 (38 %) | −14 pts | ×0,64 | 0,170 | −28 pts à +4 pts | 1↑ / 2↓ (sur 7) | ×2,41 · signature (1↑ / 0↓ sur 1) | faible |
| e) aucune coupe dans les 3 premières secondes | 27/82 (33 %) | 12/59 (20 %) | +13 pts | ×1,62 | 0,127 | +5 pts à +22 pts | 6↑ / 0↓ (sur 11, signe p 0,031) | ×1,14 · tendance (5↑ / 3↓ sur 8) | moyenne |
| f) chiffre ou somme écrit à l'écran | 32/82 (39 %) | 30/59 (51 %) | −12 pts | ×0,77 | 0,174 | −24 pts à +1 pts | 2↑ / 6↓ (sur 11, signe p 0,289) | ×0,82 · à éviter (3↑ / 5↓ sur 8) | faible |
| c) sous-titres en petites lettres (< 4,2 % de la hauteur) | 14/52 (27 %) | 6/35 (17 %) | +10 pts | ×1,57 | 0,314 | −4 pts à +25 pts | 4↑ / 1↓ (sur 7, signe p 0,375) | ×1,35 · non concluant (3↑ / 0↓ sur 3) | faible |
| a) 1re image : mascotte en situation (décor, objet, action) | 56/82 (68 %) | 35/59 (59 %) | +9 pts | ×1,15 | 0,289 | −2 pts à +17 pts | 3↑ / 4↓ (sur 11, signe p 1,000) | ×0,59 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) sous-titres en grandes lettres (> 5,1 % de la hauteur) | 12/52 (23 %) | 11/35 (31 %) | −8 pts | ×0,73 | 0,460 | −25 pts à +12 pts | 2↑ / 3↓ (sur 7, signe p 1,000) | ×0,66 · à éviter (2↑ / 3↓ sur 5) | faible |
| e) 1 coupe dans les 3 premières secondes | 28/82 (34 %) | 25/59 (42 %) | −8 pts | ×0,81 | 0,379 | −18 pts à +3 pts | 3↑ / 5↓ (sur 11, signe p 0,727) | ×1,06 · tendance (6↑ / 4↓ sur 10) | faible |
| c) sous-titres : un mot mis en avant (couleur/taille) | 16/54 (30 %) | 14/37 (38 %) | −8 pts | ×0,78 | 0,498 | −23 pts à −0 pts | 0↑ / 5↓ (sur 7, signe p 0,063) | ×0,73 · non concluant (0↑ / 3↓ sur 3) | faible |
| c) sous-titres dès la 1re image (≤ 0,33 s) | 54/54 (100 %) | 34/37 (92 %) | +8 pts | ×1,09 | 0,064 | +2 pts à +23 pts | 1↑ / 0↓ (sur 7) | trop peu de comptes (≥ 5 vidéos de chaque côté) | faible |
| a) 1re image : objet seul | 11/82 (13 %) | 12/59 (20 %) | −7 pts | ×0,66 | 0,356 | −14 pts à +0 pts | 1↑ / 1↓ (sur 11) | ×2,22 · non concluant (2↑ / 0↓ sur 2) | faible |
| b) titre fixe = promesse | 14/82 (17 %) | 14/59 (24 %) | −7 pts | ×0,72 | 0,394 | −16 pts à +4 pts | 2↑ / 3↓ (sur 11, signe p 1,000) | ×1,34 · non concluant (2↑ / 0↓ sur 2) | faible |
| d) 1re phrase courte (≤ 8 mots) | 26/82 (32 %) | 15/59 (25 %) | +6 pts | ×1,25 | 0,457 | −9 pts à +21 pts | 6↑ / 3↓ (sur 11, signe p 0,508) | ×1,35 · tendance (4↑ / 1↓ sur 5) | faible |
| g) musique audible dans les 3 premières secondes (accompagnement ≥ −45 dBFS) | 69/82 (84 %) | 46/59 (78 %) | +6 pts | ×1,08 | 0,384 | −0 pts à +16 pts | 3↑ / 0↓ (sur 11) | ×2,76 · signature (1↑ / 0↓ sur 1) | faible |
| e) mouvement dans l'image (zoom, travelling, animation) | 17/82 (21 %) | 9/59 (15 %) | +5 pts | ×1,36 | 0,511 | −0 pts à +13 pts | 4↑ / 0↓ (sur 11, signe p 0,125) | ×2,01 · signature (1↑ / 0↓ sur 1) | faible |

**Tous les traits** (45) sont dans le tableau détaillé en annexe A.

Lecture prudente. Les écarts sont de 5 à 15 points de part entre réussites et flops, avec 82 et 59 vidéos : ils sont du même ordre que le bruit attendu. Les trois traits « moyenne » sont ceux où les comptes vont presque tous dans le même sens :
- **Sous-titres de 1 mot à la fois** : 5 comptes ↑ contre 1 ↓ ; test du signe non significatif (p 0,22) et 1 ↑ / 1 ↓ seulement à ×3 : c'est un style de compte (user857623571, 1min2droit, docccash, tincelle, poorclean…) plus qu'un levier démontré.
- **Chiffre ou somme dans le hook** : plus fréquent chez les flops dans les 7 comptes où les parts diffèrent (0 ↑ / 7 ↓, signe p 0,016), mais p de Fisher groupé 0,12 et l'écart ne tient que si l'on compte le chiffre écrit ; le chiffre dit seul est neutre (34 % contre 32 %).
- **Aucune coupe dans les 3 premières secondes** : 6 comptes ↑, 0 ↓ ; le lift intra-créateur donne « tendance » (×1,14, 5 ↑ / 3 ↓) ; disparaît à ×3.
Aucun trait du premier mot, de la musique, du son ou de la position / taille des sous-titres ne sépare quoi que ce soit : le temps avant le premier mot vaut 0 s presque partout (315 vidéos sur 330 sous 0,1 s), donc il ne peut pas discriminer dans ce format. Les écarts de taille ou de position des sous-titres vont dans des sens contradictoires selon le compte.

### 5.1 Sensibilité au seuil (×2 / ×0,5 contre ×3 / ×0,33)

| Trait | Écart ×2 / ×0,5 | Confiance | Écart ×3 / ×0,33 | Confiance | La lecture change ? |
|---|---|---|---|---|---|
| a) 1re image : mascotte en situation (décor, objet, action) | +9 pts | faible | +23 pts | moyenne | **oui** |
| e) 2 coupes ou plus dans les 3 premières secondes | −4 pts | faible | −20 pts | faible | non |
| c) sous-titres au centre | +14 pts | faible | +18 pts | faible | non |
| c) sous-titres en bas | −14 pts | faible | −18 pts | faible | non |
| c) sous-titres en petites lettres (< 4,2 % de la hauteur) | +10 pts | faible | +17 pts | faible | non |
| d) 1re phrase = question | −3 pts | faible | −14 pts | faible | non |
| f) chiffre ou somme dans le hook (dit ou écrit) | −14 pts | moyenne | −12 pts | faible | **oui** |
| c) sous-titres en grandes lettres (> 5,1 % de la hauteur) | −8 pts | faible | −12 pts | faible | non |
| c) sous-titres : 1 mot à la fois | +15 pts | moyenne | +12 pts | faible | **oui** |
| f) chiffre ou somme dit dans les 3 premières secondes | +2 pts | faible | +12 pts | faible | non |
| e) 1 coupe dans les 3 premières secondes | −8 pts | faible | +11 pts | faible | non |
| a) 1re image floue ou en fondu | −5 pts | faible | −11 pts | faible | non |
| c) pas de sous-titres dans les 3 premières secondes | −3 pts | faible | −11 pts | faible | non |
| a) 1re image : scène sans mascotte | −3 pts | faible | −10 pts | faible | non |
| a) 1re image : objet seul | −7 pts | faible | −10 pts | faible | non |
| e) aucune coupe dans les 3 premières secondes | +13 pts | moyenne | +9 pts | faible | **oui** |

Traits dont la lecture change (sens inversé, ou passage entre « faible » et « moyenne ou plus ») : sous-titres : 1 mot à la fois ; chiffre ou somme dans le hook (dit ou écrit) ; aucune coupe dans les 3 premières secondes ; 1re image : mascotte en situation (décor, objet, action).

Passer à ×3 / ×0,33 réduit à 60 réussites et 28 flops : les intervalles s'élargissent et trois des traits « moyenne » (1 mot, chiffre, aucune coupe) retombent à « faible », sans changer de sens. Un trait change de lecture dans l'autre sens : *1re image « mascotte en situation »* passe de +9 pts (faible) à +23 pts (moyenne, p 0,05) : les très grosses réussites ouvrent plus souvent sur la mascotte dans un décor ou avec un objet que les flops extrêmes, mais 4 comptes ↑ / 1 ↓ seulement. Conclusion : **les traits qui ressortent changent entre ×2 et ×3** ; seul « mascotte en situation » se renforce quand on durcit le seuil.

## 6. L'hypothèse des sous-titres (c)

Hypothèse : des sous-titres de 1 à 3 mots n'affichent que des fragments de la phrase du hook (« SI TON AVION »), donc le spectateur ne lit pas l'accroche avant de partir.

| Mesure | Réussites | Flops | Écart | p | Comptes ↑ / ↓ | Confiance |
|---|---|---|---|---|---|---|
| phrase du hook lisible en entier à l'écran avant 2 s | 11/82 (13 %) | 9/59 (15 %) | −2 pts | 0,809 | 1↑ / 3↓ (sur 11) | faible |
| (seuil ×3) phrase du hook lisible en entier à l'écran avant 2 s | 6/60 (10 %) | 4/28 (14 %) | −4 pts | 0,720 | 1↑ / 1↓ (sur 8) | faible |
| sous-titres : 1 mot à la fois | 47/82 (57 %) | 25/59 (42 %) | +15 pts | 0,090 | 5↑ / 1↓ (sur 11) | moyenne |
| pas de sous-titres dans les 3 premières secondes | 28/82 (34 %) | 22/59 (37 %) | −3 pts | 0,724 | 2↑ / 0↓ (sur 11) | faible |
| titre fixe visible dès 0:00 | 39/82 (48 %) | 29/59 (49 %) | −2 pts | 0,866 | 4↑ / 2↓ (sur 11) | faible |

Par compte : part des vidéos dont la 1re phrase est lisible en entier avant 2 s, mots à la fois (médiane) et longueur de la 1re phrase (médiane) :

| Compte | Vidéos | Phrase lisible < 2 s | Mots à la fois | Mots de la 1re phrase |
|---|---|---|---|---|
| loeil.du.hibou4 | 30 | 0 % | 1 | 15 |
| storydkr | 30 | 27 % | 0 | 8 |
| cacestle | 30 | 40 % | 0 | 10 |
| lefutetfute | 29 | 0 % | 1 | 14 |
| monsieur_pourquoi | 29 | 10 % | 0 | 8 |
| poorclean | 13 | 23 % | 1 | 11 |
| tincelle.mentale | 19 | 0 % | 1 | 32 |
| lesbonstuyaux3 | 30 | 0 % | 2 | 14 |
| user857623571 | 30 | 0 % | 1 | 12 |
| 1min2droit | 30 | 3 % | 1 | 17 |
| docccash | 30 | 0 % | 1 | 11 |
| zentech2d | 30 | 77 % | 0 | 6 |

**Avis : l'hypothèse n'est pas soutenue par ces données, sans être réfutée.**
- Les sous-titres de 1 à 3 mots n'affichent bien que des fragments : seuls 20 des 141 hooks de la sélection (14 %) ont leur phrase visible en entier avant 2 s, et ces vidéos viennent presque toutes de 5 comptes qui écrivent un titre ou le texte dans le dessin (zentech2d, cacestle, storydkr, monsieur_pourquoi, poorclean). Les comptes aux sous-titres mot à mot (hibou, furet, tuyau, renard, tincelle, docccash) n'ont jamais la phrase lisible (1min2droit : 3 %).
- Chez les concurrents, la lisibilité de la phrase ne distingue ni les réussites (13 %) ni les flops (15 %), ni à ×3 (10 % contre 14 %). La part de phrase visible d'un coup est même plus basse chez les réussites (25 % contre 42 % en médiane), sans doute parce que les comptes à titre fixe (zentech2d, cacestle, monsieur_pourquoi) ont beaucoup de flops : un effet de composition par compte, pas de la phrase.
- Le sous-titre d'un seul mot, qui est l'opposé de la lisibilité, est plus fréquent chez les réussites (57 % contre 42 %).
- **Ce que l'étude ne peut pas faire** : mesurer le départ avant 2 s chez les concurrents. Dans le test intra-créateur, la lisibilité est ↑ dans les 3 comptes où elle varie assez (×1,23), mais 3 comptes ne suffisent pas à conclure. Pour nous, les 5 vidéos ont 25 à 42 % de la phrase visible d'un coup, pour une rétention de 39 à 51 % à 2 s ; avec 5 vidéos on ne peut pas relier les deux.

## 7. Musique et ambiance (point 3)

**Ce qui existait** : le son de chaque contenu dans les métadonnées TikTok (original ou non, titre, auteur) et, pour 114 vidéos, la description de la musique par le niveau 3 (modèle qui écoute la vidéo). Le champ « musique » de l'analyse automatique (oui / inconnu) ne mesurait que la présence d'une piste audio, pas une musique. **Ce qui manquait** : une mesure fiable de la musique sous la voix, sur les réussites et flops. **Fait** : les 141 vidéos de la sélection ont été passées dans demucs (htdemucs, CPU, 30 premières secondes de l'audio déjà extrait, 0 $ ; ~15 s de calcul par vidéo) : niveau de la voix, niveau de l'accompagnement (batterie + basse + autres), et leur écart en dB. Pas de re-téléchargement : l'audio était déjà sur disque.

**Règle de décision et étalonnage.** Une musique est *présente* si l'accompagnement séparé est audible en absolu (dépasse −45 dBFS dans ≥ 30 % des fenêtres de 0,5 s, ou niveau médian ≥ −45 dBFS) : l'écart relatif seul trompe quand la voix est très basse (voix à −30 dBFS, résidu à −60 : −30 dB d'écart, aucune musique). Le volume (si présente) se lit sur l'écart accompagnement − voix : faible < −20 dB, moyenne −20 à −12, forte ≥ −12. **Témoin négatif** : nos 5 vidéos (voix de synthèse seule, passées dans la même chaîne 16 kHz mono) : −35 dB d'écart, accompagnement à −59 dBFS, actif 0 %. **Témoin positif** : les 31 vidéos dont le son TikTok n'est pas un son original (musique tierce) sont toutes détectées (0 faux négatif). Zone grise : une dizaine de vidéos entre 10 et 30 % de fenêtres actives (musique très discrète ou bruit) sont classées « aucune ».

| Groupe | Vidéos mesurées | aucune | faible (< −20 dB) | moyenne (−20 à −12) | forte (≥ −12) | Écart accompagnement − voix, médiane (dB) |
|---|---|---|---|---|---|---|
| Réussites (≥ ×2) | 82 | 23 % | 23 % | 27 % | 27 % | -19,3 |
| Flops (≤ ×0,5) | 59 | 24 % | 22 % | 25 % | 29 % | -19,8 |
| Son original (141 vidéos mesurées) | 110 | 30 % | 20 % | 26 % | 24 % | -20,0 |
| Son en tendance (métadonnées) — témoin positif | 31 | 0 % | 32 % | 26 % | 42 % | -18,2 |
| monsieurlingot (13 vidéos) | 13 | 100 % | 0 % | 0 % | 0 % | -34,1 |
| Nos 5 vidéos — témoin négatif | 5 | 100 % | 0 % | 0 % | 0 % | -35,2 |


Accord avec la description du niveau 3 : 94 vidéos sur 139 (68 %) ; le niveau 3 annonce de la musique que demucs n'entend pas dans 23 cas et l'inverse dans 22 cas. Le style de la musique n'a été relevé que par le niveau 3 (texte libre, peu fiable) ; la séparation donne la présence et le volume, pas le style.

- La musique sous la voix **ne sépare pas réussites et flops** : présente dans 77 % des réussites et 76 % des flops, de même volume médian (−19 dB sous la voix).
- Les vidéos qui utilisent un son en tendance (31 mesurées) ont toutes de la musique, plutôt plus forte (42 % « forte ») que les sons originaux, où 30 % n'ont pas de musique audible.
- La description du niveau 3 (un modèle qui « écoute » la vidéo) s'accorde avec la mesure dans 68 % des cas seulement : elle annonce volontiers une musique « discrète » sur des voix sans accompagnement (monsieur_pourquoi notamment). La séparation voix / musique est plus fiable que cette description ; le style de la musique n'est connu que par le niveau 3.
- monsieurlingot : aucune musique dans les 13 fichiers (écart −31 à −36 dB, au niveau du résidu de nos propres voix seules), alors que le niveau 3 en décrit une « lo-fi » sur le hit : la mesure ne la retrouve pas. Même profil que nos 5 vidéos. La musique ne distingue donc pas le hit.
- **Coût** : la mesure a été faite sur la sélection (141 vidéos) pour 0 $ et ~15 s de calcul par vidéo ; elle est donc applicable à toutes les prochaines collectes (le script est `scripts/separer-musique.py`, la commande `node hooks.mjs musique`).

## 8. Les règles à revérifier (point 4)

### 4.1 « Pas de chiffre ni de prix dans le hook » et « pas d'objet du quotidien nommé dans les 3 premières secondes »

**Origine.** Les deux règles viennent du rapport d'Arrêt 2 du 04/10/2026 (`projets/lapiedetective/rapports/rapport.md`, §1 Résumé et §3 Traits). Ce sont deux des six traits oui/non que la passe 2 (gemini-flash, sur un digest texte : légende, 1res paroles, hook visuel) a étiquetés sur chaque vidéo, avec la définition de la fiche (§5) : « chiffre ou prix dans le hook », « objet du quotidien nommé dans les 3 premières secondes ». Aucun des deux n'a été mesuré sur les images ni sur l'audio : ce sont des étiquettes de modèle sur du texte.

Chiffres du rapport du 04/10 : *chiffre ou prix dans le hook* = 35 % des vidéos, lift intra-créateur ×0,85, 1 ↑ / 6 ↓ sur 7 comptes comparables (112 vidéos, 8 comptes), niveau « à éviter » ; *objet du quotidien* = 32 % des vidéos, ×0,76, 3 ↑ / 5 ↓ sur 8 comptes (101 vidéos, 10 comptes), niveau « à éviter ». Niveau « à éviter » = ≥ 4 comptes comparables dont ≥ 60 % en baisse, sans seuil sur l'ampleur de l'effet.

**Remesure avec les mêmes étiquettes** (lift intra-créateur, vidéos avec le trait vs sans, ≥ 5 de chaque côté) :

| Règle (étiquette passe 2) | Vidéos portant le trait | Lift médian intra-créateur | Comptes ↑ / ↓ | Niveau |
|---|---|---|---|---|
| chiffre ou prix dans le hook | 118 vidéos (36 %), 9 comptes | ×0,89 | 2↑ / 6↓ sur 8 | à éviter |
| objet du quotidien (3 s) | 102 vidéos (31 %), 11 comptes | ×0,76 | 3↑ / 5↓ sur 8 | à éviter |

Par compte (lift médian des vidéos avec le trait / sans) :

- chiffre ou prix : loeil.du.hibou4 ×0,33 · lefutetfute ×0,94 · poorclean ×3,27 · lesbonstuyaux3 ×1,03 · user857623571 ×0,85 · 1min2droit ×0,74 · docccash ×0,92 · zentech2d ×0,50
- objet du quotidien : loeil.du.hibou4 ×0,60 · lefutetfute ×1,03 · tincelle.mentale ×2,72 · lesbonstuyaux3 ×1,49 · user857623571 ×0,91 · 1min2droit ×0,54 · docccash ×0,61 · zentech2d ×0,56

**Remesure par le contraste réussites (≥ ×2) vs flops (≤ ×0,5)** — mêmes étiquettes puis mesures directes sur le hook :

| Trait | Réussites | Flops | Écart | Rapport R/F | p (Fisher) | Intervalle 95 % (rééchantillonnage des comptes) | Comptes ↑ / ↓ (test du signe) | Lift intra-créateur · niveau | Confiance |
|---|---|---|---|---|---|---|---|---|---|
| [passe 2] chiffre ou prix dans le hook | 27/82 (33 %) | 17/59 (29 %) | +4 pts | ×1,14 | 0,713 | −7 pts à +17 pts | 4↑ / 2↓ (sur 11, signe p 0,688) | ×0,89 · à éviter (2↑ / 6↓ sur 8) | faible |
| f) chiffre ou somme dans le hook (dit ou écrit) | 34/82 (41 %) | 33/59 (56 %) | −14 pts | ×0,74 | 0,124 | −25 pts à −4 pts | 0↑ / 7↓ (sur 11, signe p 0,016) | ×0,82 · à éviter (2↑ / 6↓ sur 8) | moyenne |
| f) chiffre ou somme dit dans les 3 premières secondes | 28/82 (34 %) | 19/59 (32 %) | +2 pts | ×1,06 | 0,858 | −8 pts à +14 pts | 4↑ / 4↓ (sur 11, signe p 1,000) | ×0,87 · à éviter (2↑ / 6↓ sur 8) | faible |
| f) chiffre ou somme écrit à l'écran | 32/82 (39 %) | 30/59 (51 %) | −12 pts | ×0,77 | 0,174 | −24 pts à +1 pts | 2↑ / 6↓ (sur 11, signe p 0,289) | ×0,82 · à éviter (3↑ / 5↓ sur 8) | faible |
| [passe 2] objet du quotidien nommé dans les 3 premières secondes | 24/82 (29 %) | 19/59 (32 %) | −3 pts | ×0,91 | 0,715 | −17 pts à +10 pts | 3↑ / 5↓ (sur 11, signe p 0,727) | ×0,76 · à éviter (3↑ / 5↓ sur 8) | faible |

Même tableau au seuil ×3 / ×0,33 (test de sensibilité) :

| Trait | Réussites | Flops | Écart | Rapport R/F | p (Fisher) | Intervalle 95 % (rééchantillonnage des comptes) | Comptes ↑ / ↓ (test du signe) | Lift intra-créateur · niveau | Confiance |
|---|---|---|---|---|---|---|---|---|---|
| [passe 2] chiffre ou prix dans le hook | 22/60 (37 %) | 6/28 (21 %) | +15 pts | ×1,71 | 0,220 | −1 pts à +30 pts | 2↑ / 2↓ (sur 8, signe p 1,000) | ×0,89 · à éviter (2↑ / 6↓ sur 8) | faible |
| f) chiffre ou somme dans le hook (dit ou écrit) | 25/60 (42 %) | 15/28 (54 %) | −12 pts | ×0,78 | 0,360 | −33 pts à +5 pts | 1↑ / 5↓ (sur 8, signe p 0,219) | ×0,82 · à éviter (2↑ / 6↓ sur 8) | faible |
| f) chiffre ou somme dit dans les 3 premières secondes | 22/60 (37 %) | 7/28 (25 %) | +12 pts | ×1,47 | 0,336 | −3 pts à +26 pts | 3↑ / 2↓ (sur 8, signe p 1,000) | ×0,87 · à éviter (2↑ / 6↓ sur 8) | faible |
| f) chiffre ou somme écrit à l'écran | 24/60 (40 %) | 13/28 (46 %) | −6 pts | ×0,86 | 0,645 | −31 pts à +13 pts | 1↑ / 4↓ (sur 8, signe p 0,375) | ×0,82 · à éviter (3↑ / 5↓ sur 8) | faible |
| [passe 2] objet du quotidien nommé dans les 3 premières secondes | 21/60 (35 %) | 7/28 (25 %) | +10 pts | ×1,40 | 0,463 | −5 pts à +28 pts | 2↑ / 3↓ (sur 8, signe p 1,000) | ×0,76 · à éviter (3↑ / 5↓ sur 8) | faible |

### 4.2 « Le réseau de mascottes en costume s'essouffle »

**Ce qui a été mesuré exactement** (rapport du 04/10, §1 et §7) : pour chaque compte, la **médiane des vues des 10 premières vidéos** (métadonnées seules, collectées à part) comparée à la **médiane des vues des 30 dernières vidéos**. Sur les quatre comptes du « réseau » (hibou, furet, tuyau-robot, renard) : trois baissent fortement, un tient. Aucun groupe témoin ni test n'accompagne la phrase « modèle en saturation ».

| Compte (★ = réseau à mascotte) | Vues médianes 10 premières | 30 dernières | Rapport | 30 dernières hors < 14 j | Rapport (hors < 14 j) | Corrélation date / vues (ρ, vidéos ≥ 7 j) | Âge médian : premières → dernières | Remarque |
|---|---|---|---|---|---|---|---|---|
| loeil.du.hibou4 ★ | 15 418 | 14 250 | ×0,92 | 11 300 | ×0,73 | 0,02 | 68 j → 13 j |  |
| storydkr | 135 000 | 98 250 | ×0,73 | 88 900 | ×0,66 | 0,14 | 138 j → 14 j |  |
| cacestle | 78 950 | 130 350 | ×1,65 | 132 300 | ×1,68 | -0,25 | 108 j → 20 j |  |
| lefutetfute ★ | 52 800 | 8 816 | ×0,17 | 11 500 | ×0,22 | -0,41 | 97 j → 13 j |  |
| monsieur_pourquoi | 31 150 | 116 200 | ×3,73 | 150 200 | ×4,82 | -0,32 | 121 j → 21 j |  |
| poorclean | 1 024 | 1 178 | ×1,15 | — | — | 0,22 | 11 j → 10 j | historique complet (chevauchement) |
| tincelle.mentale | 39 400 | 28 500 | ×0,72 | 33 600 | ×0,85 | -0,44 | 63 j → 55 j | historique complet (chevauchement) |
| lesbonstuyaux3 ★ | 115 350 | 3 928 | ×0,03 | 4 351 | ×0,04 | -0,22 | 112 j → 12 j |  |
| user857623571 ★ | 8 103 | 2 066 | ×0,25 | 2 091 | ×0,26 | -0,63 | 155 j → 28 j |  |
| 1min2droit | 20 350 | 12 150 | ×0,60 | 23 900 | ×1,17 | -0,38 | 68 j → 14 j |  |
| docccash | 38 900 | 14 550 | ×0,37 | 36 100 | ×0,93 | -0,11 | 529 j → 17 j |  |
| zentech2d | 54 350 | 123 500 | ×2,27 | 141 000 | ×2,59 | -0,24 | 112 j → 28 j |  |

Médiane des rapports « 30 dernières / 10 premières » : réseau ×0,21 (4 comptes), autres comptes à historique long ×1,19 (6 comptes) ; hors vidéos de moins de 14 jours : réseau ×0,24, autres ×1,43.


### Verdicts
- **« Pas de chiffre ou de prix dans le hook » — à nuancer.** Reproduite avec la même étiquette (×0,89, 2 ↑ / 6 ↓ sur 8 comptes, niveau « à éviter »), elle ne sépare pas réussites et flops (33 % contre 29 %, et 37 % contre 21 % à ×3 : plutôt l'inverse de la règle). Mesurée directement, la part de hooks avec un chiffre est plus basse chez les réussites (41 % contre 56 %, 0 ↑ / 7 ↓ sur 7 comptes départagés, signe p 0,016), mais c'est le chiffre **écrit** (39 % contre 51 %) qui porte le signal, le chiffre dit est neutre (34 % contre 32 %), et le signal tombe à « faible » à ×3. L'ampleur est modeste (×0,82 à ×0,89 en lift, soit 11 à 18 % de vues en moins en médiane intra-créateur). La règle « jamais de chiffre » est trop forte pour ce que les données montrent.
- **« Pas d'objet du quotidien nommé dans les 3 premières secondes » — à jeter comme règle.** Le chiffre du 04/10 se reproduit (×0,76, 3 ↑ / 5 ↓), mais il vient de comptes très hétérogènes (tincelle ×2,7 et lesbonstuyaux3 ×1,5 vont dans l'autre sens), les réussites et les flops portent le trait à parts égales (29 % contre 32 %) et le sens s'inverse à ×3 (+10 pts). Ce n'est pas une mesure de l'image ni du son : c'est une étiquette de modèle sur du texte. Elle ne justifie pas une interdiction.
- **« Le réseau de mascottes en costume s'essouffle » — à nuancer.** Mesuré : médiane des vues des 10 premières vidéos contre les 30 dernières, sur 4 comptes d'un même réseau. Le déclin de 3 d'entre eux (furet ×0,17, bons tuyaux ×0,03, renard ×0,25) est confirmé et ne vient pas des vidéos récentes encore en croissance (même rapport en retirant les vidéos de moins de 14 jours) ; le hibou tient (×0,92), et la corrélation date / vues parmi les 30 dernières est négative chez le renard (−0,63) et le furet (−0,41). Mais : (1) aucun test ni témoin : les 6 autres comptes à historique long ont un rapport médian de ×1,19 (3 montent, 3 baissent), donc le réseau se distingue ; (2) les 10 premières vidéos de chaque compte sont plus anciennes de 2 à 5 mois (17 mois pour docccash) et ont donc eu plus de temps pour cumuler des vues et sont aussi les plus mises en avant au démarrage (démarrage rapide 12 comptes sur 12) ; (3) les 4 comptes partagent mascotte, sujets (droit de la consommation), légendes et probablement l'opérateur : c'est un seul cas, et rien n'isole la mascotte en costume des sujets ou de la duplication entre comptes. Ce qui est établi : ces trois comptes ont perdu 75 à 97 % de leurs vues médianes ; ce qui ne l'est pas : que le format de la mascotte en costume en soit la cause.
- Sur le nombre de vidéos et de comptes : 118 vidéos (36 %) sur 9 comptes portent l'étiquette « chiffre ou prix » (112 sur 8 au 04/10 : l'écart vient de poorclean, ajouté ici) ; 102 vidéos (31 %) sur 11 comptes portent « objet du quotidien » (101 sur 10 au 04/10).

## 9. Nos 5 vidéos sur la même grille (point 5)

| Vidéo | Vues / likes / partages / enreg. | Restants à 1 s / 2 s / 3 s | Regardé en moyenne | Durée | a) 1re image | b) titre fixe 0:00 | c) sous-titres (mots, position, hauteur) | c) phrase lisible < 2 s (part visible) | d) hook audio | e) coupes 0–3 s | f) chiffre | g) musique dans le fichier |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| v1 (stats : « Ciclade ») → fichier video-01-ciclade | 880 / 21 / 1 / 7 | 64 / 39 / 28 % | 10 % | 1:12 | mascotte seule, fond uni | non | 2 mots, centre, 3,9 % | non (42 %) | « Il y a peut-être de l'argent » · 0,00 s · 19 mots / 4,9 s | 1 coupe(s) | non | musique aucune (-34,8 dB) |
| v2 (stats : « rétractation (grille-pain) ») → fichier video-03-garantie | 909 / 57 / 3 / 8 | 77 / 50 / 39 % | — | 1:04 | mascotte en situation | non | 3 mots, centre, 4,3 % | non (25 %) | « Quand un achat tombe en panne, beaucoup » · 0,00 s · 14 mots / 3,7 s | 1 coupe(s) | non | musique aucune (-35,2 dB) |
| v3 (stats : « garantie légale ») → fichier video-02-retractation | 911 / 41 / 0 / 7 | 70 / 46 / 40 % | 19 % | 1:10 | mascotte seule, fond uni | non | 2 mots, centre, 4,6 % | non (25 %) | « Il y a un droit que presque » · 0,00 s · 12 mots / 3,0 s | 0 coupe(s) | non | musique aucune (-35,3 dB) |
| v4 (stats : « résiliation ») → fichier video-04-resiliation | 799 / 34 / 1 / 2 | 74 / 51 / 42 % | 14 % | 1:05 | mascotte en situation | non | 3 mots, centre, 3,2 % | non (25 %) | « Si un abonnement te fait galérer pour » · 0,02 s · 17 mots / 4,8 s | 1 coupe(s) | non | musique aucune (-35,5 dB) |
| v5 (stats : « vol en retard ») → fichier video-05-retard-avion | 255 / 10 / 1 / 1 | 68 / 44 / 35 % | 10 % | 1:09 | mascotte en situation | non | 2 mots, bas, 3,5 % | non (25 %) | « Si ton avion a eu du » · 0,02 s · 22 mots / 6,2 s | 1 coupe(s) | non | musique aucune (-34,8 dB) |

Rétention moyenne de nos 5 vidéos : 71 % à 1 s, 46 % à 2 s, 37 % à 3 s.


**Sur la grille, nos 5 vidéos ressemblent à une version « lente » du profil des comptes à mascotte** :
- **a) 1re image** : mascotte en situation (3 vidéos) ou seule sur fond uni (2 : v1 Ciclade et v3). Chez les 12 comptes ce dernier cas est quasi absent (2 réussites sur 82, 0 flop sur 59) ; chez monsieurlingot, 3 vidéos l'utilisent et figurent parmi ses 7 moins vues.
- **b) titre fixe** : aucun, contre 48 % des réussites comme des flops (sans effet démontré) et 75 % des vidéos de monsieurlingot.
- **c) sous-titres** : 2 à 3 mots à la fois, au centre (4 vidéos sur 5), hauteur 3,2 à 4,6 % de l'image : plus petits que le médian des 12 comptes (4,7 %) et plus de mots à la fois (la médiane concurrente est 1 mot ; 3 mots ou plus ne se voit que dans 5 vidéos des 141 de la sélection, toutes des flops). Phrase lisible avant 2 s : jamais (25 à 42 % de la phrase visible d'un coup).
- **d) hook audio** : premier mot à 0 s (comme tout le monde) ; 1re phrase de 12 à 22 mots et 3 à 6,2 s (médiane concurrente : 12 mots, 3,0 s). La plus longue (v5, 22 mots, 6,2 s) est aussi celle qui a le moins de vues, mais elle a été publiée la veille.
- **e) coupes** : 0 à 1 dans les 3 premières secondes, pas de mouvement dans l'image (comme la plupart des comptes).
- **f) chiffre** : aucun dans les 5 hooks (41 % des réussites, 56 % des flops).
- **g) musique** : aucune dans les fichiers (mesure −35 dB, identique au témoin négatif). Romain ajoute la musique dans TikTok à la publication : ce que les spectateurs entendent n'est pas ce que le fichier contient, et le titre du son n'est pas connu (champ à remplir dans `mes-posts.json`).
**Rétention** : 64 à 77 % restent à 1 s, 39 à 51 % à 2 s, 28 à 42 % à 3 s. Les meilleures rétentions à 2 s (v4 résiliation 51 %, v2 grille-pain 50 %) et la plus basse (v1 Ciclade 39 %) n'ont pas de trait commun évident dans la grille : v1 ouvre sur la mascotte seule sur fond uni, mais v3, qui fait de même, est à 46 %. Avec 5 vidéos, tout rapprochement est anecdotique. Les rétentions des concurrents n'existent pas : on ne peut pas dire si 46 % à 2 s est bas pour le format.

## 10. monsieurlingot (point 6)

Compte : Monsieur Lingot (@monsieurlingot), 1 154 abonnés au moment de la collecte (2026-10-08), 13 vidéos collectées, toutes entre le 2026-10-01 et le 2026-10-08. Le champ « date de création du compte » de la fiche TikTok indique le 06/01/2025, ce qui ne colle pas avec « moins d'une semaine » : toutes les vidéos publiées datent d'octobre 2026.

### Toutes les vidéos, de la plus récente à la plus ancienne

| Publiée (Paris) | Vidéo | Vues | Likes / vues | Partages / vues | Enreg. / vues | Commentaires | Durée | 1re image | Titre fixe | Sous-titres (mots, taille %) | 1re phrase (mots) | Chiffre dans le hook |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| jeu 08/10/2026 09:28 | [Pourquoi la même robe se vend mieux à 39€ que 34€](https://www.tiktok.com/@monsieurlingot/video/7694195440786443553) | 1 061 | 4,4 % | 0,09 % | 0,19 % | 1 | 62 s | objet seul | chiffre_ou_somme (haut) | 1 / 4,0 | 12 | oui (dit+écrit) |
| mer 07/10/2026 17:55 | [Pourquoi ta couronne chez le dentiste te coûte 500 euros alors](https://www.tiktok.com/@monsieurlingot/video/7693955217699671329) | 1 409 | 5,0 % | 0,99 % | 1,42 % | 1 | 61 s | objet seul | promesse (haut) | 1 / 5,3 | 15 | oui (dit+écrit) |
| mer 07/10/2026 09:57 | [Pourquoi les box de stockage rapportent plus qu’un appartement](https://www.tiktok.com/@monsieurlingot/video/7693831992139386144) | 4 731 | 6,3 % | 1,56 % | 2,03 % | 1 | 62 s | mascotte en situation | question (haut) | 1 / 5,0 | 9 | oui (dit) |
| mar 06/10/2026 17:59 | [Ton livret A te rend plus pauvre sans que tu ne le saches](https://www.tiktok.com/@monsieurlingot/video/7693584965941906721) | 1 696 | 3,1 % | 0,00 % | 0,53 % | 1 | 61 s | mascotte en situation | question (haut) | 1 / 4,7 | 8 | oui (dit) |
| mar 06/10/2026 10:08 | [Pourquoi un parking rapporte plus qu’un appartement](https://www.tiktok.com/@monsieurlingot/video/7693463721041087777) **← hit** | 227 800 | 9,3 % | 2,26 % | 2,38 % | 56 | 66 s | mascotte en situation | question (haut) | 1 / 4,5 | 7 | non |
| lun 05/10/2026 17:57 | [Pourquoi les milliardaires empreintes même pour acheter un caf](https://www.tiktok.com/@monsieurlingot/video/7693213563300728097) | 1 422 | 5,6 % | 0,07 % | 1,48 % | 3 | 64 s | mascotte en situation | question (haut) | 1 / 5,1 | 14 | non |
| lun 05/10/2026 10:18 | [Pourquoi ta tablette de chocolat est plus petite qu’avant ?](https://www.tiktok.com/@monsieurlingot/video/7693095150079216929) | 3 726 | 3,1 % | 0,05 % | 0,38 % | 1 | 67 s | mascotte en situation | question (haut) | 1 / 4,4 | 9 | non |
| dim 04/10/2026 18:00 | [Comment être millionnaire sans presque rien, posséder à son no](https://www.tiktok.com/@monsieurlingot/video/7692843270065458465) | 841 | 4,9 % | 0,48 % | 0,71 % | 0 | 68 s | mascotte seule, fond uni | non | 1 / 4,1 | 2 | oui (dit) |
| dim 04/10/2026 10:38 | [On lui réclame 110 000€… monsieur lingot va trouver une soluti](https://www.tiktok.com/@monsieurlingot/video/7692729365687291169) | 1 988 | 5,8 % | 0,10 % | 1,51 % | 1 | 74 s | mascotte seule, fond uni | non | 1 / 3,7 | 9 | oui (dit+écrit) |
| sam 03/10/2026 20:46 | [Le fisc lui réclame 400 000 €, il en paye 150 000 de moins. Lé](https://www.tiktok.com/@monsieurlingot/video/7692514945535200545) | 873 | 5,5 % | 0,11 % | 1,26 % | 1 | 72 s | mascotte seule, fond uni | non | 1 / 3,7 | 9 | oui (dit+écrit) |
| ven 02/10/2026 20:40 | [Pourquoi les pauvres deviennent de plus en plus pauvres… penda](https://www.tiktok.com/@monsieurlingot/video/7692142189698157857) | 5 542 | 4,0 % | 0,23 % | 1,08 % | 2 | 62 s | mascotte en situation | question (haut) | 1 / 4,5 | 17 | oui (écrit) |
| ven 02/10/2026 11:55 | [Comment les criminels rendent leur argent sale parfaitement pr](https://www.tiktok.com/@monsieurlingot/video/7692006946710228257) | 4 023 | 4,9 % | 0,20 % | 0,92 % | 3 | 62 s | mascotte en situation | question (haut) | 1 / 4,6 | 11 | non |
| jeu 01/10/2026 21:46 | [Pourquoi les milliardaires ne laissent pas d’argent a leurs en](https://www.tiktok.com/@monsieurlingot/video/7691788181062077729) | 5 656 | 7,1 % | 0,18 % | 1,93 % | 1 | 63 s | mascotte en situation | question (haut) | 1 / 4,7 | 12 | oui (écrit) |

Médiane de ses autres vidéos : 1 842 vues ; le hit en a 227 800 (**×124** sa médiane, ×40 sa meilleure autre vidéo). Taux du hit : 9,3 % de likes, 2,26 % de partages, 2,38 % d'enregistrements, 56 commentaires (0,025 %). Médiane des autres : 4,9 % / 0,15 % / 1,17 %.

### Le hit

- **Vidéo** : [7693463721041087777](https://www.tiktok.com/@monsieurlingot/video/7693463721041087777) — « Pourquoi un parking rapporte plus qu'un appartement ? »
- **Publication** : mardi 06/10/2026 10:08 (heure de Paris), 2 jours avant la collecte ; durée 66 s.
- **Son** : son original ; musique sous la voix (demucs) : aucune (-33,7 dB sous la voix) ; musique décrite par le niveau 3 : oui (Lo-fi hip-hop instrumentale légère, discrete).
- **Sujet** : Rentabilité d’un parking comparée à celle d’un appartement (angle : comparaison).
- **Hook visuel** : Un caméléon en costume présente un petit parking avec barrière. — 1re image classée « mascotte en situation » ; titre fixe « IL A ACHETÉ UN PARKING AU LIEU D'UN APPART » (haut, 4,7 % de la hauteur) ; sous-titres : 1 mot à la fois, bas, 4,5 % de la hauteur, phrase lisible en entier avant 2 s : non (43 % de la phrase visible d'un coup, sous-titre et titre fixe compris).
- **Hook audio** : « Pourquoi un parking rapporte plus qu'un appartement ? » (7 mots, 2,5 s) ; premier mot à 0,00 s ; coupes dans les 3 premières secondes : 0 ; chiffre dans le hook : non.

**Structure du script** (niveau 1 et niveau 3) : 1. question d'accroche → 2. achat et aménagement du parking → 3. calcul des revenus → 4. problème juridique → 5. optimisation jour et nuit → 6. développement en plusieurs parkings → 7. question au spectateur.

**Texte intégral** (transcription) :

> Pourquoi un parking rapporte plus qu'un appartement ? Monsieur Lingot a acheté un parking parce qu'il déteste les locataires. Chaudière cassée, loyer impayé, avocat, tribunal. Alors il a acheté un parking vide en périphérie de Paris. 80 000 euros pour 40 places. Pas de mur, pas de toit, juste du béton et des lignes blanches. Il ajoute une barrière automatique et le paiement sans contact. Coût, 5 000 euros. Puis il facture 8 euros par jour. Quelques semaines plus tard, les 40 places sont pleines chaque matin. Résultat, environ 6 400 euros par mois. Sans locataire, sans réparation. Puis un problème arrive. Un utilitaire abandonné bloque une place depuis plusieurs jours. Lingo lance la procédure légale, fait enlever le véhicule, et la place rapporte de nouveau avant midi. Puis il remarque quelque chose. Le parking est plein le jour, mais vide la nuit. Alors il propose des abonnements de nuit aux habitants du quartier. 150 euros par mois, 22 personnes signent. Le même parking gagne maintenant de l'argent le jour et la nuit. Avec les bénéfices, Lingo achète un deuxième parking, puis un troisième. Aujourd'hui, il en possède 4, et il lui rapporte près de 40 000 euros par mois. cher c'est le plus simple à gérer et toi tu aurais acheté l'appartement ou le parking dit le en commentaire

**Relances** (niveau 3) : 29 s retournement ; 38 s nouvelle_question ; 58 s autre.

**Commentaires** : 56 au total sur 227 800 vues ; 30 récupérés (les plus likés). Classement : debat ou correction 14, reaction 8, question 1, hors sujet 6, temoignage 1. Les plus likés :

- 308 likes — « les voitures qui dorment la nuit vont gentillement s'en aller avant le levé du soleil bien sûr »
- 147 likes — « 40 places c’est bien plus que 80k »
- 69 likes — « Pour 1 place de parking aux alentours de Grenoble on m’a dit entre 8 et 15k euros frero t’es 80k 40 places ça existe pas »
- 64 likes — « 40 places c est jamais 80 000euros »
- 23 likes — « Aux États-Unis 60euro la journée c un truc de ouf la bas »
- 23 likes — « 🤣 N’importe quoi, juste l’équipement déjà il y en a au moins pour 25 000 € 🤣 »
- 13 likes — « tu trouve ou les emplacement/terrain pour construire ton parking ? svp »
- 11 likes — « Tu ne peux pas acheter de parking entier d’un coup, et encore moins rajouter une barrière de paiement sans autorisation. C’est la ville qui décide de si les places sont payantes ou non. Tu peux acheter une place seul et  »


### Ce qui change entre le hit et ses 12 autres vidéos, et ce que les 13 vidéos disent entre elles

| Trait (13 vidéos de monsieurlingot) | Vidéos | Vues médianes avec / sans | Test exact de permutation (p unilatéral) |
|---|---|---|---|
| titre fixe classé « question » par le modèle (certains sans point d'interrogation), en haut dès 0:00 | 8 | 4 377 / 1 061 | 0,0031 (plus vues) |
| titre fixe quel qu'il soit | 10 | 3 875 / 873 | 0,0385 (plus vues) |
| 1re image « mascotte seule sur fond uni » | 3 | 873 / 3 875 | 0,0385 (moins vues) |
| chiffre ou somme dans le hook | 9 | 1 696 / 3 875 | 0,1650 (moins vues) |


**Qu'est-ce qui change entre le hit et les autres.**
- **Pas le format** : même caméléon en costume, mêmes sous-titres d'un mot en bas, durée 61 à 74 s, aucune musique dans le fichier, premier mot à 0 s, zéro coupe dans les 3 premières secondes (12 vidéos sur 13).
- **Ce que le hit a, sans que ce soit propre à lui** : 1re phrase interrogative de 7 mots (8 de ses 12 autres vidéos ouvrent par une question, de 2 à 17 mots), aucun chiffre ni somme dans le hook (3 des 12 autres sont dans ce cas), un titre fixe en haut de l'écran qui s'écrit dès la 1re image (9 autres vidéos en ont un), et un sujet qui met deux placements en concurrence (parking contre appartement, un choix que chacun peut trancher). Aucun de ces traits n'est unique.
- **Ce qu'il partage avec ses meilleures vidéos** : 7 des 8 vidéos au titre fixe « question / pourquoi » ont fait 1 400 à 5 700 vues, contre 841 à 1 988 pour celles sans titre (test exact : les vidéos avec titre sont plus vues, p 0,003 sur 13 vidéos, avec l'avertissement que les 3 premières vidéos du 01 et 02/10 ont aussi bénéficié du démarrage du compte). À l'inverse, les 3 vidéos « mascotte seule sur fond uni » comptent parmi les moins vues (841, 873 et 1 988 vues). Mais ces traits-là ne distinguent pas le hit de ses quatre voisines à titre fixe et mascotte en situation (4 000 à 5 700 vues) : **le facteur ×40 par rapport à elles n'est expliqué par aucun trait de la grille.**
- **Engagement** : 9,3 % de likes, 2,26 % de partages et 2,38 % d'enregistrements, contre 4,9 %, 0,15 % et 1,17 % en médiane pour les 12 autres : c'est surtout le partage (×15) qui explose. En revanche seulement 56 commentaires sur 227 800 vues (0,025 %) : une vidéo partagée et enregistrée, très peu commentée.
- **Ce qui fait réagir dans les commentaires** : sur les 30 plus likés, 14 contestent ou corrigent, 8 réagissent, 6 sont hors sujet, 1 question, 1 témoignage. Les plus likés portent presque tous sur les **montants** : 40 places pour 80 000 € « n'existe pas », l'équipement à lui seul coûte plus, la ville décide du paiement. Le script avance beaucoup de chiffres précis (80 000 €, 40 places, 8 € par jour, 6 400 € par mois, 150 € la nuit, 40 000 € par mois) et finit par une demande explicite de répondre en commentaire (« appartement ou parking ? ») : le public répond surtout en contestant les prix. On ne peut pas dire si la contestation a nourri la diffusion ou si elle l'a suivie.
- **Structure du script** : question d'accroche → achat et aménagement → calcul des revenus → problème juridique (relance à 29 s) → optimisation jour / nuit (relance à 38 s) → développement en plusieurs parkings → question au spectateur. Un schéma « problème, correction, escalade » avec trois relances, plus riche en péripéties que les autres vidéos du compte (non mesuré : le niveau 3 de ses autres vidéos permet de le vérifier).
- **Date et heure** : mardi 06/10/2026 à 10:08 (Paris), cinq jours après le début du compte ; ses autres vidéos sont sorties vers 9-12 h ou 17-21 h aussi : pas d'effet d'horaire visible. Les 3 premières vidéos (01 et 02/10) avaient fait 4 000 à 5 700 vues, puis le compte est tombé à 800-3 700 vues avant le hit : une vidéo a été soudainement beaucoup plus diffusée, sans que l'étude puisse dire pourquoi.
**Comparaison avec les 12 comptes et nous.** monsieurlingot ressemble le plus au profil « hibou » (mascotte en costume, sous-titres d'un mot) mais avec un titre fixe plus fréquent (10 vidéos sur 13, dont 8 classées question), des sous-titres plus bas et sans musique ; nous n'avons ni titre fixe, ni 1re phrase interrogative (0 sur 5 contre 67 % chez lui), ni sous-titres d'un mot, ni mouvement.

## 11. Ce qui est solide, ce qui ne l'est pas

**Solide (mesuré directement, sur plusieurs comptes) :**
- Les mesures elles-mêmes : première image, texte des sous-titres, taille, coupes, premier mot, musique (validée par un témoin négatif — nos voix seules — et un témoin positif — les 31 vidéos au son en tendance, toutes détectées) ; lecture contrôlée visuellement sur une dizaine de vidéos.
- L'homogénéité du hook sur 12 comptes : voix immédiate, 1 coupe en médiane, sous-titres d'un mot dans environ la moitié des vidéos, titre fixe dans la moitié.
- **L'absence de séparation nette** : aucun trait « élevée » sur 45, ni à ×2 ni à ×3. Ce négatif est solide parce qu'il porte sur 11 comptes et 141 vidéos.
- La musique ne sépare pas réussites et flops (77 % contre 76 %).
- La phrase du hook lisible en entier avant 2 s ne distingue pas réussites et flops (13 % contre 15 %), et est rare (6 comptes sur 12).
- Le déclin de furet, bons tuyaux et renard (75 à 97 % de vues médianes en moins), indépendant de l'effet d'âge des dernières vidéos.
**Moyennement solide (1 à 2 signaux compatibles, tient à ×2 mais pas à ×3) :** sous-titres d'un mot plus fréquents chez les réussites (11 comptes comparables, 5 ↑ / 1 ↓) ; chiffre écrit plus fréquent chez les flops (11 comptes, 7 ↓ / 0 ↑ pour le chiffre au sens large) ; absence de coupe plus fréquente chez les réussites (6 ↑ / 0 ↓).
**Fragile ou non concluant :**
- Tout ce qui repose sur un seul compte (« signature » du lift intra-créateur : sous-titres en bas, mouvement dans l'image) : 1 compte.
- Position et taille des sous-titres (7 comptes avec sous-titres), 1re phrase courte (tendance ×1,35 sur 5 comptes, écart de 6 points), mascotte en situation (se renforce à ×3 : 4 ↑ / 1 ↓ sur 8 comptes).
- Le test du signe et le rééchantillonnage des comptes reposent sur 7 à 11 comptes : un intervalle qui exclut 0 ne veut pas dire un effet causal.
- monsieurlingot : 13 vidéos en 8 jours, un seul hit : on décrit, on n'explique pas. Les tests sur ses 13 vidéos (titre fixe, mascotte seule) sont exacts mais confondus avec la date de publication.
- Nos 5 vidéos : n = 5, stats de la veille pour la plus récente.
- Les règles du brief : voir §8. Aucune n'est démontrée comme causale ; l'une est à jeter comme règle, deux à nuancer.

## 12. Limites et anomalies

- **Niveau 2 « 3 premières secondes »** : n'existait pas (le niveau 2 d'origine lit les sous-titres) ; produit ici pour les 330.
- **Durées v2 / v3 inversées** : les durées déclarées (v2 1:04, v3 1:10) correspondent aux fichiers `video-03-garantie` (63,5 s) et `video-02-retractation` (70,2 s), pas à l'ordre des dossiers. J'ai rattaché les stats de v2 à `video-03` (la vidéo au grille-pain, qui est aussi celle que le libellé « v2 … (grille-pain) » désigne) et celles de v3 à `video-02` ; c'est une inférence. Elle ne change que l'appariement hook / rétention de ces deux vidéos. À confirmer par Romain ; `mes-posts.json` garde le dossier déclaré (`dossierDeclare`) et le dossier retenu (`dossier`).
- **Musique** : mesurée sur les 30 premières secondes de l'audio déjà extrait (16 kHz mono pour tout le monde, nos vidéos passées dans la même chaîne). Zone grise : 11 vidéos entre 10 et 30 % de fenêtres actives sont classées « aucune ». Pour nos vidéos, la musique ajoutée dans TikTok n'est pas dans les fichiers et les métadonnées de son ne sont pas connues : colonne « son original / tendance » vide pour nous.
- **Première image à 0 s** : floue ou en fondu dans 7 à 12 % des vidéos des 12 comptes ; classée d'après ce qu'elle laisse deviner. Chez monsieurlingot, le titre s'écrit lettre à lettre dès 0 s : « titre fixe dès 0:00 » compte aussi un titre à peine commencé.
- **Mesures lues par un modèle** (qwen3-vl-32b : texte des sous-titres, titre, taille, mouvement) : contrôlées visuellement sur une dizaine de vidéos, pas auditées une à une. Taille : hauteur d'une ligne à partir de boîtes englobantes (précision de l'ordre du dixième de pour cent). « Mouvement dans l'image » est rarement détecté (21 % des réussites, 15 % des flops) et sous-estime probablement les zooms lents.
- **Hook audio** : mots horodatés par Whisper sur 12 s ; précision ~0,1 s ; pour une 1re phrase plus longue que 12 s, sa longueur en mots vient de la transcription complète et sa durée est inconnue (colonne durée).
- **Réussites** : sans âge minimum (règle du 04/10) ; les flops exigent 7 jours. 30 vidéos « ≤ ×0,5 mais < 7 jours » sont en attente et ne sont pas des flops.
- **monsieurlingot** : la fiche TikTok donne une date de création du compte au 06/01/2025 alors que toutes les vidéos datent du 01 au 08/10/2026 ; collecte du 08/10, les vues ont pu bouger depuis. 30 commentaires récupérés sur 56 pour le hit (les plus likés) ; 2 vidéos n'ont aucun commentaire. Compte marqué « trop peu » (13 < 15) : pas de lift, comparaisons directes sur les vues.
- **Niveau 3** : 2 vidéos de la sélection sans niveau 3 (erreur 400 du fournisseur).
- **Cohérence avec le rapport du 04/10** : les étiquettes « chiffre ou prix » et « objet du quotidien » sont reprises telles quelles de la passe 2 ; la nouvelle mesure du chiffre (verbal + écrit, 3 premières secondes) en est distincte.

## 13. Coût réel

| Poste | Apify | Transcription Groq | Modèles (OpenRouter) | Total |
|---|---|---|---|---|
| 12 comptes — étude (08/10) | 0,01 $ | 0,04 $ | 0,47 $ | 0,53 $ |
| monsieurlingot (collecte, niveaux 0 à 4, grille, audio) | 0,09 $ | 0,01 $ | 0,09 $ | 0,19 $ |
| Nos 5 vidéos | 0,00 $ | 0,00 $ | 0,03 $ | 0,03 $ |
| **Total** | **0,10 $** | **0,06 $** | **0,59 $** | **0,75 $** |

Musique (demucs) : local, 0 $. Mesuré dans `couts.json` de chaque projet (étapes `hooks-*`). Rien n'a dépassé les plafonds du projet (Apify 8 $, OpenRouter 9 $).

## Annexe A — tous les traits (×2 / ×0,5)

| Trait | Réussites | Flops | Écart | Rapport R/F | p (Fisher) | Intervalle 95 % (rééchantillonnage des comptes) | Comptes ↑ / ↓ (test du signe) | Lift intra-créateur · niveau | Confiance |
|---|---|---|---|---|---|---|---|---|---|
| c) sous-titres : 1 mot à la fois | 47/82 (57 %) | 25/59 (42 %) | +15 pts | ×1,35 | 0,090 | +4 pts à +32 pts | 5↑ / 1↓ (sur 11, signe p 0,219) | ×1,26 · non concluant (2↑ / 1↓ sur 3) | moyenne |
| f) chiffre ou somme dans le hook (dit ou écrit) | 34/82 (41 %) | 33/59 (56 %) | −14 pts | ×0,74 | 0,124 | −25 pts à −4 pts | 0↑ / 7↓ (sur 11, signe p 0,016) | ×0,82 · à éviter (2↑ / 6↓ sur 8) | moyenne |
| c) sous-titres au centre | 41/54 (76 %) | 23/37 (62 %) | +14 pts | ×1,22 | 0,170 | −4 pts à +28 pts | 2↑ / 1↓ (sur 7) | ×0,41 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) sous-titres en bas | 13/54 (24 %) | 14/37 (38 %) | −14 pts | ×0,64 | 0,170 | −28 pts à +4 pts | 1↑ / 2↓ (sur 7) | ×2,41 · signature (1↑ / 0↓ sur 1) | faible |
| e) aucune coupe dans les 3 premières secondes | 27/82 (33 %) | 12/59 (20 %) | +13 pts | ×1,62 | 0,127 | +5 pts à +22 pts | 6↑ / 0↓ (sur 11, signe p 0,031) | ×1,14 · tendance (5↑ / 3↓ sur 8) | moyenne |
| f) chiffre ou somme écrit à l'écran | 32/82 (39 %) | 30/59 (51 %) | −12 pts | ×0,77 | 0,174 | −24 pts à +1 pts | 2↑ / 6↓ (sur 11, signe p 0,289) | ×0,82 · à éviter (3↑ / 5↓ sur 8) | faible |
| c) sous-titres en petites lettres (< 4,2 % de la hauteur) | 14/52 (27 %) | 6/35 (17 %) | +10 pts | ×1,57 | 0,314 | −4 pts à +25 pts | 4↑ / 1↓ (sur 7, signe p 0,375) | ×1,35 · non concluant (3↑ / 0↓ sur 3) | faible |
| a) 1re image : mascotte en situation (décor, objet, action) | 56/82 (68 %) | 35/59 (59 %) | +9 pts | ×1,15 | 0,289 | −2 pts à +17 pts | 3↑ / 4↓ (sur 11, signe p 1,000) | ×0,59 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) sous-titres : 3 mots ou plus à la fois | 0/82 (0 %) | 5/59 (8 %) | −8 pts | ×0,00 | 0,012 | −18 pts à −2 pts | 0↑ / 4↓ (sur 11, signe p 0,125) | ×0,31 · non concluant (0↑ / 1↓ sur 1) | trop peu |
| c) sous-titres en grandes lettres (> 5,1 % de la hauteur) | 12/52 (23 %) | 11/35 (31 %) | −8 pts | ×0,73 | 0,460 | −25 pts à +12 pts | 2↑ / 3↓ (sur 7, signe p 1,000) | ×0,66 · à éviter (2↑ / 3↓ sur 5) | faible |
| [passe 2] adresse en « tu » | 54/82 (66 %) | 34/59 (58 %) | +8 pts | ×1,14 | 0,379 | −0 pts à +16 pts | 1↑ / 2↓ (sur 11) | ×0,70 · non concluant (0↑ / 2↓ sur 2) | faible |
| e) 1 coupe dans les 3 premières secondes | 28/82 (34 %) | 25/59 (42 %) | −8 pts | ×0,81 | 0,379 | −18 pts à +3 pts | 3↑ / 5↓ (sur 11, signe p 0,727) | ×1,06 · tendance (6↑ / 4↓ sur 10) | faible |
| c) sous-titres : un mot mis en avant (couleur/taille) | 16/54 (30 %) | 14/37 (38 %) | −8 pts | ×0,78 | 0,498 | −23 pts à −0 pts | 0↑ / 5↓ (sur 7, signe p 0,063) | ×0,73 · non concluant (0↑ / 3↓ sur 3) | faible |
| c) sous-titres dès la 1re image (≤ 0,33 s) | 54/54 (100 %) | 34/37 (92 %) | +8 pts | ×1,09 | 0,064 | +2 pts à +23 pts | 1↑ / 0↓ (sur 7) | trop peu de comptes (≥ 5 vidéos de chaque côté) | faible |
| a) 1re image : objet seul | 11/82 (13 %) | 12/59 (20 %) | −7 pts | ×0,66 | 0,356 | −14 pts à +0 pts | 1↑ / 1↓ (sur 11) | ×2,22 · non concluant (2↑ / 0↓ sur 2) | faible |
| b) titre fixe = promesse | 14/82 (17 %) | 14/59 (24 %) | −7 pts | ×0,72 | 0,394 | −16 pts à +4 pts | 2↑ / 3↓ (sur 11, signe p 1,000) | ×1,34 · non concluant (2↑ / 0↓ sur 2) | faible |
| d) 1re phrase courte (≤ 8 mots) | 26/82 (32 %) | 15/59 (25 %) | +6 pts | ×1,25 | 0,457 | −9 pts à +21 pts | 6↑ / 3↓ (sur 11, signe p 0,508) | ×1,35 · tendance (4↑ / 1↓ sur 5) | faible |
| g) musique audible dans les 3 premières secondes (accompagnement ≥ −45 dBFS) | 69/82 (84 %) | 46/59 (78 %) | +6 pts | ×1,08 | 0,384 | −0 pts à +16 pts | 3↑ / 0↓ (sur 11) | ×2,76 · signature (1↑ / 0↓ sur 1) | faible |
| [passe 2] personnage présent dès la 1re image | 69/82 (84 %) | 46/59 (78 %) | +6 pts | ×1,08 | 0,384 | −1 pts à +14 pts | 3↑ / 2↓ (sur 11, signe p 1,000) | ×0,94 · non concluant (2↑ / 2↓ sur 4) | faible |
| e) mouvement dans l'image (zoom, travelling, animation) | 17/82 (21 %) | 9/59 (15 %) | +5 pts | ×1,36 | 0,511 | −0 pts à +13 pts | 4↑ / 0↓ (sur 11, signe p 0,125) | ×2,01 · signature (1↑ / 0↓ sur 1) | faible |
| a) 1re image floue ou en fondu | 6/82 (7 %) | 7/59 (12 %) | −5 pts | ×0,62 | 0,389 | −12 pts à +3 pts | 1↑ / 2↓ (sur 11) | ×0,49 · non concluant (0↑ / 1↓ sur 1) | faible |
| e) 2 coupes ou plus dans les 3 premières secondes | 27/82 (33 %) | 22/59 (37 %) | −4 pts | ×0,88 | 0,596 | −20 pts à +10 pts | 4↑ / 3↓ (sur 11, signe p 1,000) | ×1,21 · non concluant (2↑ / 2↓ sur 4) | faible |
| d) 1re phrase longue (16 mots et +) | 23/82 (28 %) | 19/59 (32 %) | −4 pts | ×0,87 | 0,709 | −19 pts à +8 pts | 3↑ / 5↓ (sur 11, signe p 0,727) | ×0,79 · à éviter (2↑ / 4↓ sur 6) | faible |
| [passe 2] chiffre ou prix dans le hook | 27/82 (33 %) | 17/59 (29 %) | +4 pts | ×1,14 | 0,713 | −7 pts à +17 pts | 4↑ / 2↓ (sur 11, signe p 0,688) | ×0,89 · à éviter (2↑ / 6↓ sur 8) | faible |
| b) titre fixe en grandes lettres (> 6,35 % de la hauteur) | 10/35 (29 %) | 6/24 (25 %) | +4 pts | ×1,14 | 1,000 | −23 pts à +19 pts | 2↑ / 2↓ (sur 5, signe p 1,000) | ×3,58 · signature (1↑ / 0↓ sur 1) | faible |
| c) sous-titres : 2 mots à la fois | 7/82 (9 %) | 7/59 (12 %) | −3 pts | ×0,72 | 0,575 | −16 pts à +6 pts | 1↑ / 3↓ (sur 11, signe p 0,625) | ×0,79 · non concluant (1↑ / 2↓ sur 3) | faible |
| c) pas de sous-titres dans les 3 premières secondes | 28/82 (34 %) | 22/59 (37 %) | −3 pts | ×0,92 | 0,724 | −13 pts à +6 pts | 2↑ / 0↓ (sur 11) | ×3,08 · non concluant (2↑ / 0↓ sur 2) | faible |
| g) son original (et non son en tendance) | 65/82 (79 %) | 45/59 (76 %) | +3 pts | ×1,04 | 0,685 | −6 pts à +14 pts | 2↑ / 4↓ (sur 11, signe p 0,688) | ×0,80 · non concluant (0↑ / 3↓ sur 3) | faible |
| [passe 2] objet du quotidien nommé dans les 3 premières secondes | 24/82 (29 %) | 19/59 (32 %) | −3 pts | ×0,91 | 0,715 | −17 pts à +10 pts | 3↑ / 5↓ (sur 11, signe p 0,727) | ×0,76 · à éviter (3↑ / 5↓ sur 8) | faible |
| a) 1re image : scène sans mascotte | 13/82 (16 %) | 11/59 (19 %) | −3 pts | ×0,85 | 0,658 | −10 pts à +5 pts | 2↑ / 3↓ (sur 11, signe p 1,000) | ×0,85 · non concluant (1↑ / 2↓ sur 3) | faible |
| d) 1re phrase = question | 13/82 (16 %) | 11/59 (19 %) | −3 pts | ×0,85 | 0,658 | −11 pts à +5 pts | 3↑ / 3↓ (sur 11, signe p 1,000) | ×1,15 · non concluant (1↑ / 0↓ sur 1) | faible |
| a) 1re image : mascotte seule sur fond uni | 2/82 (2 %) | 0/59 (0 %) | +2 pts | — | 0,510 | +0 pts à +6 pts | 2↑ / 0↓ (sur 11) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |
| d) 1re phrase moyenne (9 à 15 mots) | 33/82 (40 %) | 25/59 (42 %) | −2 pts | ×0,95 | 0,863 | −18 pts à +16 pts | 4↑ / 6↓ (sur 11, signe p 0,754) | ×0,94 · non concluant (4↑ / 5↓ sur 9) | faible |
| b) titre fixe = chiffre ou somme | 3/82 (4 %) | 1/59 (2 %) | +2 pts | ×2,16 | 0,640 | −3 pts à +7 pts | 2↑ / 1↓ (sur 11) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |
| f) chiffre ou somme dit dans les 3 premières secondes | 28/82 (34 %) | 19/59 (32 %) | +2 pts | ×1,06 | 0,858 | −8 pts à +14 pts | 4↑ / 4↓ (sur 11, signe p 1,000) | ×0,87 · à éviter (2↑ / 6↓ sur 8) | faible |
| c) phrase du hook lisible en entier à l'écran avant 2 s | 11/82 (13 %) | 9/59 (15 %) | −2 pts | ×0,88 | 0,809 | −10 pts à +8 pts | 1↑ / 3↓ (sur 11, signe p 0,625) | ×1,23 · non concluant (3↑ / 0↓ sur 3) | faible |
| b) titre fixe visible dès 0:00 | 39/82 (48 %) | 29/59 (49 %) | −2 pts | ×0,97 | 0,866 | −10 pts à +6 pts | 4↑ / 2↓ (sur 11, signe p 0,688) | ×1,15 · non concluant (4↑ / 3↓ sur 7) | faible |
| b) titre fixe en bas | 2/82 (2 %) | 2/59 (3 %) | −1 pts | ×0,72 | 1,000 | −2 pts à +0 pts | 1↑ / 0↓ (sur 11) | ×1,61 · non concluant (1↑ / 0↓ sur 1) | trop peu |
| b) titre fixe en haut | 34/82 (41 %) | 25/59 (42 %) | −1 pts | ×0,98 | 1,000 | −12 pts à +8 pts | 4↑ / 1↓ (sur 11, signe p 0,375) | ×1,25 · non concluant (2↑ / 1↓ sur 3) | faible |
| b) titre fixe = question | 12/82 (15 %) | 9/59 (15 %) | −1 pts | ×0,96 | 1,000 | −6 pts à +4 pts | 2↑ / 1↓ (sur 11) | ×1,04 · non concluant (1↑ / 0↓ sur 1) | faible |
| g) musique moyenne ou forte (≥ −20 dB sous la voix) | 44/82 (54 %) | 32/59 (54 %) | −1 pts | ×0,99 | 1,000 | −11 pts à +9 pts | 3↑ / 4↓ (sur 11, signe p 1,000) | ×0,37 · non concluant (1↑ / 2↓ sur 3) | faible |
| g) musique de fond sous la voix (demucs) | 63/82 (77 %) | 45/59 (76 %) | +1 pts | ×1,01 | 1,000 | −10 pts à +9 pts | 4↑ / 1↓ (sur 11, signe p 0,375) | ×2,76 · signature (1↑ / 0↓ sur 1) | faible |
| b) titre fixe au centre | 3/82 (4 %) | 2/59 (3 %) | +0 pts | ×1,08 | 1,000 | −5 pts à +4 pts | 1↑ / 1↓ (sur 11) | ×1,37 · non concluant (1↑ / 0↓ sur 1) | trop peu |
| [passe 2] question dans le hook | 14/82 (17 %) | 10/59 (17 %) | +0 pts | ×1,01 | 1,000 | −6 pts à +7 pts | 3↑ / 1↓ (sur 11, signe p 0,625) | ×1,53 · non concluant (2↑ / 0↓ sur 2) | faible |
| d) premier mot après 0,3 s | 0/82 (0 %) | 0/59 (0 %) | +0 pts | — | 1,000 | +0 pts à +0 pts | 0↑ / 0↓ (sur 11) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |

## Annexe B — tous les traits (×3 / ×0,33)

| Trait | Réussites | Flops | Écart | Rapport R/F | p (Fisher) | Intervalle 95 % (rééchantillonnage des comptes) | Comptes ↑ / ↓ (test du signe) | Lift intra-créateur · niveau | Confiance |
|---|---|---|---|---|---|---|---|---|---|
| a) 1re image : mascotte en situation (décor, objet, action) | 44/60 (73 %) | 14/28 (50 %) | +23 pts | ×1,47 | 0,052 | +6 pts à +41 pts | 4↑ / 1↓ (sur 8, signe p 0,375) | ×0,59 · non concluant (0↑ / 1↓ sur 1) | moyenne |
| e) 2 coupes ou plus dans les 3 premières secondes | 18/60 (30 %) | 14/28 (50 %) | −20 pts | ×0,60 | 0,096 | −35 pts à +2 pts | 1↑ / 5↓ (sur 8, signe p 0,219) | ×1,21 · non concluant (2↑ / 2↓ sur 4) | faible |
| [passe 2] adresse en « tu » | 41/60 (68 %) | 14/28 (50 %) | +18 pts | ×1,37 | 0,106 | −3 pts à +36 pts | 2↑ / 1↓ (sur 8) | ×0,70 · non concluant (0↑ / 2↓ sur 2) | faible |
| c) sous-titres au centre | 33/43 (77 %) | 10/17 (59 %) | +18 pts | ×1,30 | 0,209 | −9 pts à +38 pts | 1↑ / 1↓ (sur 4) | ×0,41 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) sous-titres en bas | 10/43 (23 %) | 7/17 (41 %) | −18 pts | ×0,56 | 0,209 | −38 pts à +9 pts | 1↑ / 1↓ (sur 4) | ×2,41 · signature (1↑ / 0↓ sur 1) | faible |
| c) sous-titres en petites lettres (< 4,2 % de la hauteur) | 12/41 (29 %) | 2/16 (13 %) | +17 pts | ×2,34 | 0,306 | −1 pts à +40 pts | 2↑ / 1↓ (sur 4) | ×1,35 · non concluant (3↑ / 0↓ sur 3) | faible |
| [passe 2] chiffre ou prix dans le hook | 22/60 (37 %) | 6/28 (21 %) | +15 pts | ×1,71 | 0,220 | −1 pts à +30 pts | 2↑ / 2↓ (sur 8, signe p 1,000) | ×0,89 · à éviter (2↑ / 6↓ sur 8) | faible |
| d) 1re phrase = question | 9/60 (15 %) | 8/28 (29 %) | −14 pts | ×0,53 | 0,154 | −33 pts à +1 pts | 1↑ / 3↓ (sur 8, signe p 0,625) | ×1,15 · non concluant (1↑ / 0↓ sur 1) | faible |
| [passe 2] personnage présent dès la 1re image | 53/60 (88 %) | 21/28 (75 %) | +13 pts | ×1,18 | 0,127 | +5 pts à +25 pts | 3↑ / 0↓ (sur 8) | ×0,94 · non concluant (2↑ / 2↓ sur 4) | faible |
| f) chiffre ou somme dans le hook (dit ou écrit) | 25/60 (42 %) | 15/28 (54 %) | −12 pts | ×0,78 | 0,360 | −33 pts à +5 pts | 1↑ / 5↓ (sur 8, signe p 0,219) | ×0,82 · à éviter (2↑ / 6↓ sur 8) | faible |
| c) sous-titres en grandes lettres (> 5,1 % de la hauteur) | 8/41 (20 %) | 5/16 (31 %) | −12 pts | ×0,62 | 0,483 | −33 pts à +16 pts | 2↑ / 2↓ (sur 4, signe p 1,000) | ×0,66 · à éviter (2↑ / 3↓ sur 5) | faible |
| c) sous-titres : 1 mot à la fois | 37/60 (62 %) | 14/28 (50 %) | +12 pts | ×1,23 | 0,357 | −4 pts à +38 pts | 1↑ / 1↓ (sur 8) | ×1,26 · non concluant (2↑ / 1↓ sur 3) | faible |
| f) chiffre ou somme dit dans les 3 premières secondes | 22/60 (37 %) | 7/28 (25 %) | +12 pts | ×1,47 | 0,336 | −3 pts à +26 pts | 3↑ / 2↓ (sur 8, signe p 1,000) | ×0,87 · à éviter (2↑ / 6↓ sur 8) | faible |
| e) 1 coupe dans les 3 premières secondes | 24/60 (40 %) | 8/28 (29 %) | +11 pts | ×1,40 | 0,348 | −3 pts à +27 pts | 5↑ / 2↓ (sur 8, signe p 0,453) | ×1,06 · tendance (6↑ / 4↓ sur 10) | faible |
| a) 1re image floue ou en fondu | 4/60 (7 %) | 5/28 (18 %) | −11 pts | ×0,37 | 0,136 | −23 pts à +0 pts | 0↑ / 2↓ (sur 8) | ×0,49 · non concluant (0↑ / 1↓ sur 1) | faible |
| c) pas de sous-titres dans les 3 premières secondes | 17/60 (28 %) | 11/28 (39 %) | −11 pts | ×0,72 | 0,333 | −31 pts à +1 pts | 1↑ / 0↓ (sur 8) | ×3,08 · non concluant (2↑ / 0↓ sur 2) | faible |
| a) 1re image : scène sans mascotte | 9/60 (15 %) | 7/28 (25 %) | −10 pts | ×0,60 | 0,373 | −20 pts à −1 pts | 1↑ / 4↓ (sur 8, signe p 0,375) | ×0,85 · non concluant (1↑ / 2↓ sur 3) | faible |
| [passe 2] objet du quotidien nommé dans les 3 premières secondes | 21/60 (35 %) | 7/28 (25 %) | +10 pts | ×1,40 | 0,463 | −5 pts à +28 pts | 2↑ / 3↓ (sur 8, signe p 1,000) | ×0,76 · à éviter (3↑ / 5↓ sur 8) | faible |
| a) 1re image : objet seul | 7/60 (12 %) | 6/28 (21 %) | −10 pts | ×0,54 | 0,333 | −22 pts à +0 pts | 0↑ / 1↓ (sur 8) | ×2,22 · non concluant (2↑ / 0↓ sur 2) | faible |
| e) aucune coupe dans les 3 premières secondes | 18/60 (30 %) | 6/28 (21 %) | +9 pts | ×1,40 | 0,452 | −5 pts à +19 pts | 2↑ / 2↓ (sur 8, signe p 1,000) | ×1,14 · tendance (5↑ / 3↓ sur 8) | faible |
| [passe 2] question dans le hook | 10/60 (17 %) | 7/28 (25 %) | −8 pts | ×0,67 | 0,393 | −27 pts à +5 pts | 2↑ / 2↓ (sur 8, signe p 1,000) | ×1,53 · non concluant (2↑ / 0↓ sur 2) | faible |
| b) titre fixe = promesse | 8/60 (13 %) | 6/28 (21 %) | −8 pts | ×0,62 | 0,360 | −27 pts à +4 pts | 2↑ / 2↓ (sur 8, signe p 1,000) | ×1,34 · non concluant (2↑ / 0↓ sur 2) | faible |
| b) titre fixe = question | 8/60 (13 %) | 6/28 (21 %) | −8 pts | ×0,62 | 0,360 | −26 pts à +3 pts | 1↑ / 1↓ (sur 8) | ×1,04 · non concluant (1↑ / 0↓ sur 1) | faible |
| b) titre fixe visible dès 0:00 | 28/60 (47 %) | 15/28 (54 %) | −7 pts | ×0,87 | 0,649 | −31 pts à +11 pts | 3↑ / 2↓ (sur 8, signe p 1,000) | ×1,15 · non concluant (4↑ / 3↓ sur 7) | faible |
| f) chiffre ou somme écrit à l'écran | 24/60 (40 %) | 13/28 (46 %) | −6 pts | ×0,86 | 0,645 | −31 pts à +13 pts | 1↑ / 4↓ (sur 8, signe p 0,375) | ×0,82 · à éviter (3↑ / 5↓ sur 8) | faible |
| g) musique audible dans les 3 premières secondes (accompagnement ≥ −45 dBFS) | 51/60 (85 %) | 22/28 (79 %) | +6 pts | ×1,08 | 0,545 | −2 pts à +18 pts | 2↑ / 0↓ (sur 8) | ×2,76 · signature (1↑ / 0↓ sur 1) | faible |
| c) sous-titres dès la 1re image (≤ 0,33 s) | 43/43 (100 %) | 16/17 (94 %) | +6 pts | ×1,06 | 0,283 | +0 pts à +22 pts | 1↑ / 0↓ (sur 4) | trop peu de comptes (≥ 5 vidéos de chaque côté) | faible |
| g) musique moyenne ou forte (≥ −20 dB sous la voix) | 33/60 (55 %) | 14/28 (50 %) | +5 pts | ×1,10 | 0,819 | −15 pts à +20 pts | 3↑ / 2↓ (sur 8, signe p 1,000) | ×0,37 · non concluant (1↑ / 2↓ sur 3) | faible |
| g) son original (et non son en tendance) | 50/60 (83 %) | 22/28 (79 %) | +5 pts | ×1,06 | 0,569 | −11 pts à +23 pts | 1↑ / 2↓ (sur 8) | ×0,80 · non concluant (0↑ / 3↓ sur 3) | faible |
| b) titre fixe en haut | 23/60 (38 %) | 12/28 (43 %) | −5 pts | ×0,89 | 0,816 | −24 pts à +10 pts | 3↑ / 1↓ (sur 8, signe p 0,625) | ×1,25 · non concluant (2↑ / 1↓ sur 3) | faible |
| c) phrase du hook lisible en entier à l'écran avant 2 s | 6/60 (10 %) | 4/28 (14 %) | −4 pts | ×0,70 | 0,720 | −23 pts à +13 pts | 1↑ / 1↓ (sur 8) | ×1,23 · non concluant (3↑ / 0↓ sur 3) | faible |
| b) titre fixe en grandes lettres (> 6,35 % de la hauteur) | 7/24 (29 %) | 4/12 (33 %) | −4 pts | ×0,88 | 1,000 | −50 pts à +24 pts | 1↑ / 1↓ (sur 4) | ×3,58 · signature (1↑ / 0↓ sur 1) | faible |
| c) sous-titres : 3 mots ou plus à la fois | 0/60 (0 %) | 1/28 (4 %) | −4 pts | ×0,00 | 0,318 | −15 pts à +0 pts | 0↑ / 1↓ (sur 8) | ×0,31 · non concluant (0↑ / 1↓ sur 1) | trop peu |
| g) musique de fond sous la voix (demucs) | 45/60 (75 %) | 22/28 (79 %) | −4 pts | ×0,95 | 0,794 | −23 pts à +11 pts | 2↑ / 0↓ (sur 8) | ×2,76 · signature (1↑ / 0↓ sur 1) | faible |
| c) sous-titres : 2 mots à la fois | 6/60 (10 %) | 2/28 (7 %) | +3 pts | ×1,40 | 1,000 | −12 pts à +16 pts | 1↑ / 1↓ (sur 8) | ×0,79 · non concluant (1↑ / 2↓ sur 3) | faible |
| c) sous-titres : un mot mis en avant (couleur/taille) | 14/43 (33 %) | 6/17 (35 %) | −3 pts | ×0,92 | 1,000 | −41 pts à +9 pts | 1↑ / 1↓ (sur 4) | ×0,73 · non concluant (0↑ / 3↓ sur 3) | faible |
| e) mouvement dans l'image (zoom, travelling, animation) | 12/60 (20 %) | 5/28 (18 %) | +2 pts | ×1,12 | 1,000 | −11 pts à +12 pts | 3↑ / 0↓ (sur 8) | ×2,01 · signature (1↑ / 0↓ sur 1) | faible |
| b) titre fixe au centre | 3/60 (5 %) | 2/28 (7 %) | −2 pts | ×0,70 | 0,651 | −13 pts à +4 pts | 0↑ / 2↓ (sur 8) | ×1,37 · non concluant (1↑ / 0↓ sur 1) | trop peu |
| d) 1re phrase courte (≤ 8 mots) | 16/60 (27 %) | 7/28 (25 %) | +2 pts | ×1,07 | 1,000 | −17 pts à +18 pts | 4↑ / 0↓ (sur 8, signe p 0,125) | ×1,35 · tendance (4↑ / 1↓ sur 5) | faible |
| b) titre fixe = chiffre ou somme | 3/60 (5 %) | 1/28 (4 %) | +1 pts | ×1,40 | 1,000 | −8 pts à +9 pts | 1↑ / 1↓ (sur 8) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |
| d) 1re phrase moyenne (9 à 15 mots) | 23/60 (38 %) | 11/28 (39 %) | −1 pts | ×0,98 | 1,000 | −19 pts à +19 pts | 1↑ / 5↓ (sur 8, signe p 0,219) | ×0,94 · non concluant (4↑ / 5↓ sur 9) | faible |
| d) 1re phrase longue (16 mots et +) | 21/60 (35 %) | 10/28 (36 %) | −1 pts | ×0,98 | 1,000 | −18 pts à +17 pts | 1↑ / 3↓ (sur 8, signe p 0,625) | ×0,79 · à éviter (2↑ / 4↓ sur 6) | faible |
| b) titre fixe en bas | 2/60 (3 %) | 1/28 (4 %) | −0 pts | ×0,93 | 1,000 | −2 pts à +2 pts | 1↑ / 0↓ (sur 8) | ×1,61 · non concluant (1↑ / 0↓ sur 1) | trop peu |
| a) 1re image : mascotte seule sur fond uni | 0/60 (0 %) | 0/28 (0 %) | +0 pts | — | 1,000 | +0 pts à +0 pts | 0↑ / 0↓ (sur 8) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |
| d) premier mot après 0,3 s | 0/60 (0 %) | 0/28 (0 %) | +0 pts | — | 1,000 | +0 pts à +0 pts | 0↑ / 0↓ (sur 8) | trop peu de comptes (≥ 5 vidéos de chaque côté) | trop peu |

## Annexe C — créateur par créateur : réussites vs flops sur la grille a) à g)

### loeil.du.hibou4

30 vidéos : 10 réussites, 5 flops retenus. Lift médian des réussites ×9,56, des flops ×0,42.

| Trait | Réussites (n=10) | Flops (n=5) |
|---|---|---|
| a) 1re image : mascotte en situation | 100 % (10/10) | 100 % (5/5) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/10) | 0 % (0/5) |
| a) 1re image : scène sans mascotte | 0 % (0/10) | 0 % (0/5) |
| a) 1re image : objet seul | 0 % (0/10) | 0 % (0/5) |
| b) titre fixe dès 0:00 | 30 % (3/10) | 20 % (1/5) |
| b) titre : promesse ou question | 0 % (0/10) | 0 % (0/5) |
| b) hauteur du titre, % de l'image (médiane) | 5,2 | — |
| c) sous-titres affichés dans les 3 s | 100 % (10/10) | 100 % (5/5) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 1,0 |
| c) position : centre | 100 % (10/10) | 100 % (5/5) |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,7 | 4,7 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/10) | 0 % (0/5) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 15 | 13 |
| d) 1re phrase : durée en s (médiane) | 3,9 | 3,6 |
| e) coupes dans les 3 s (médiane) | 0 | 0 |
| e) mouvement dans l'image | 0 % (0/10) | 0 % (0/5) |
| f) chiffre ou somme dans le hook | 60 % (6/10) | 100 % (5/5) |
| g) son original | 100 % (10/10) | 80 % (4/5) |
| g) musique sous la voix | 100 % (10/10) | 100 % (5/5) |

### storydkr

30 vidéos : 3 réussites, 4 flops retenus. Lift médian des réussites ×5,81, des flops ×0,39.

| Trait | Réussites (n=3) | Flops (n=4) |
|---|---|---|
| a) 1re image : mascotte en situation | 0 % (0/3) | 50 % (2/4) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/3) | 0 % (0/4) |
| a) 1re image : scène sans mascotte | 100 % (3/3) | 50 % (2/4) |
| a) 1re image : objet seul | 0 % (0/3) | 0 % (0/4) |
| b) titre fixe dès 0:00 | 67 % (2/3) | 50 % (2/4) |
| b) titre : promesse ou question | 0 % (0/3) | 25 % (1/4) |
| b) hauteur du titre, % de l'image (médiane) | 5,0 | 7,4 |
| c) sous-titres affichés dans les 3 s | 0 % (0/3) | 50 % (2/4) |
| c) mots à la fois (médiane, écrans non vides) | — | 14,0 |
| c) position : centre | — | 0 % (0/2) |
| c) hauteur d'une ligne, % de l'image (médiane) | — | — |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/3) | 25 % (1/4) |
| d) premier mot (s, médiane) | 0,10 | 0,12 |
| d) 1re phrase : mots (médiane) | 7 | 9 |
| d) 1re phrase : durée en s (médiane) | 2,4 | 2,4 |
| e) coupes dans les 3 s (médiane) | 1 | 1 |
| e) mouvement dans l'image | 100 % (3/3) | 50 % (2/4) |
| f) chiffre ou somme dans le hook | 0 % (0/3) | 25 % (1/4) |
| g) son original | 33 % (1/3) | 75 % (3/4) |
| g) musique sous la voix | 100 % (3/3) | 75 % (3/4) |

### cacestle

30 vidéos : 10 réussites, 8 flops retenus. Lift médian des réussites ×3,62, des flops ×0,25.

| Trait | Réussites (n=10) | Flops (n=8) |
|---|---|---|
| a) 1re image : mascotte en situation | 90 % (9/10) | 75 % (6/8) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/10) | 0 % (0/8) |
| a) 1re image : scène sans mascotte | 10 % (1/10) | 25 % (2/8) |
| a) 1re image : objet seul | 0 % (0/10) | 0 % (0/8) |
| b) titre fixe dès 0:00 | 100 % (10/10) | 100 % (8/8) |
| b) titre : promesse ou question | 100 % (10/10) | 100 % (8/8) |
| b) hauteur du titre, % de l'image (médiane) | 7,2 | 6,5 |
| c) sous-titres affichés dans les 3 s | 0 % (0/10) | 0 % (0/8) |
| c) mots à la fois (médiane, écrans non vides) | — | — |
| c) position : centre | — | — |
| c) hauteur d'une ligne, % de l'image (médiane) | — | — |
| c) phrase du hook lisible en entier avant 2 s | 40 % (4/10) | 50 % (4/8) |
| d) premier mot (s, médiane) | 0,02 | 0,02 |
| d) 1re phrase : mots (médiane) | 9 | 12 |
| d) 1re phrase : durée en s (médiane) | 2,8 | 3,1 |
| e) coupes dans les 3 s (médiane) | 0 | 1 |
| e) mouvement dans l'image | 0 % (0/10) | 0 % (0/8) |
| f) chiffre ou somme dans le hook | 0 % (0/10) | 0 % (0/8) |
| g) son original | 100 % (10/10) | 100 % (8/8) |
| g) musique sous la voix | 100 % (10/10) | 100 % (8/8) |

### lefutetfute

29 vidéos : 6 réussites, 3 flops retenus. Lift médian des réussites ×3,50, des flops ×0,38.

| Trait | Réussites (n=6) | Flops (n=3) |
|---|---|---|
| a) 1re image : mascotte en situation | 83 % (5/6) | 100 % (3/3) |
| a) 1re image : mascotte seule, fond uni | 17 % (1/6) | 0 % (0/3) |
| a) 1re image : scène sans mascotte | 0 % (0/6) | 0 % (0/3) |
| a) 1re image : objet seul | 0 % (0/6) | 0 % (0/3) |
| b) titre fixe dès 0:00 | 17 % (1/6) | 33 % (1/3) |
| b) titre : promesse ou question | 0 % (0/6) | 0 % (0/3) |
| b) hauteur du titre, % de l'image (médiane) | 3,6 | 5,8 |
| c) sous-titres affichés dans les 3 s | 100 % (6/6) | 100 % (3/3) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 2,0 |
| c) position : centre | 100 % (6/6) | 100 % (3/3) |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,8 | 4,5 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/6) | 0 % (0/3) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 14 | 14 |
| d) 1re phrase : durée en s (médiane) | 3,3 | 2,9 |
| e) coupes dans les 3 s (médiane) | 1 | 1 |
| e) mouvement dans l'image | 0 % (0/6) | 0 % (0/3) |
| f) chiffre ou somme dans le hook | 67 % (4/6) | 67 % (2/3) |
| g) son original | 100 % (6/6) | 100 % (3/3) |
| g) musique sous la voix | 100 % (6/6) | 100 % (3/3) |

### monsieur_pourquoi

29 vidéos : 10 réussites, 7 flops retenus. Lift médian des réussites ×3,50, des flops ×0,36.

| Trait | Réussites (n=10) | Flops (n=7) |
|---|---|---|
| a) 1re image : mascotte en situation | 10 % (1/10) | 14 % (1/7) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/10) | 0 % (0/7) |
| a) 1re image : scène sans mascotte | 60 % (6/10) | 43 % (3/7) |
| a) 1re image : objet seul | 30 % (3/10) | 43 % (3/7) |
| b) titre fixe dès 0:00 | 100 % (10/10) | 86 % (6/7) |
| b) titre : promesse ou question | 100 % (10/10) | 71 % (5/7) |
| b) hauteur du titre, % de l'image (médiane) | 5,9 | 5,7 |
| c) sous-titres affichés dans les 3 s | 0 % (0/10) | 14 % (1/7) |
| c) mots à la fois (médiane, écrans non vides) | — | 3,0 |
| c) position : centre | — | 0 % (0/1) |
| c) hauteur d'une ligne, % de l'image (médiane) | — | 6,7 |
| c) phrase du hook lisible en entier avant 2 s | 20 % (2/10) | 0 % (0/7) |
| d) premier mot (s, médiane) | 0,00 | 0,02 |
| d) 1re phrase : mots (médiane) | 9 | 10 |
| d) 1re phrase : durée en s (médiane) | 2,2 | 3,1 |
| e) coupes dans les 3 s (médiane) | 2 | 2 |
| e) mouvement dans l'image | 90 % (9/10) | 71 % (5/7) |
| f) chiffre ou somme dans le hook | 10 % (1/10) | 29 % (2/7) |
| g) son original | 90 % (9/10) | 100 % (7/7) |
| g) musique sous la voix | 10 % (1/10) | 0 % (0/7) |

### poorclean

13 vidéos : 4 réussites, 0 flop retenus — **aucun flop**. Lift médian des réussites ×11, des flops —.

| Trait | Réussites (n=4) | Flops (n=0) |
|---|---|---|
| a) 1re image : mascotte en situation | 75 % (3/4) | — |
| a) 1re image : mascotte seule, fond uni | 0 % (0/4) | — |
| a) 1re image : scène sans mascotte | 25 % (1/4) | — |
| a) 1re image : objet seul | 0 % (0/4) | — |
| b) titre fixe dès 0:00 | 50 % (2/4) | — |
| b) titre : promesse ou question | 25 % (1/4) | — |
| b) hauteur du titre, % de l'image (médiane) | 4,3 | — |
| c) sous-titres affichés dans les 3 s | 100 % (4/4) | — |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | — |
| c) position : centre | 25 % (1/4) | — |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,0 | — |
| c) phrase du hook lisible en entier avant 2 s | 50 % (2/4) | — |
| d) premier mot (s, médiane) | 0,07 | — |
| d) 1re phrase : mots (médiane) | 10 | — |
| d) 1re phrase : durée en s (médiane) | 2,8 | — |
| e) coupes dans les 3 s (médiane) | 1 | — |
| e) mouvement dans l'image | 0 % (0/4) | — |
| f) chiffre ou somme dans le hook | 75 % (3/4) | — |
| g) son original | 100 % (4/4) | — |
| g) musique sous la voix | 50 % (2/4) | — |

### tincelle.mentale

19 vidéos : 7 réussites, 5 flops retenus. Lift médian des réussites ×8,77, des flops ×0,30.

| Trait | Réussites (n=7) | Flops (n=5) |
|---|---|---|
| a) 1re image : mascotte en situation | 100 % (7/7) | 80 % (4/5) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/7) | 0 % (0/5) |
| a) 1re image : scène sans mascotte | 0 % (0/7) | 20 % (1/5) |
| a) 1re image : objet seul | 0 % (0/7) | 0 % (0/5) |
| b) titre fixe dès 0:00 | 57 % (4/7) | 60 % (3/5) |
| b) titre : promesse ou question | 0 % (0/7) | 40 % (2/5) |
| b) hauteur du titre, % de l'image (médiane) | 5,0 | 4,8 |
| c) sous-titres affichés dans les 3 s | 100 % (7/7) | 100 % (5/5) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 1,0 |
| c) position : centre | 86 % (6/7) | 80 % (4/5) |
| c) hauteur d'une ligne, % de l'image (médiane) | 3,7 | 3,9 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/7) | 0 % (0/5) |
| d) premier mot (s, médiane) | 0,02 | 0,02 |
| d) 1re phrase : mots (médiane) | 30 | 33 |
| d) 1re phrase : durée en s (médiane) | 7,3 | 8,0 |
| e) coupes dans les 3 s (médiane) | 1 | 1 |
| e) mouvement dans l'image | 29 % (2/7) | 20 % (1/5) |
| f) chiffre ou somme dans le hook | 0 % (0/7) | 40 % (2/5) |
| g) son original | 43 % (3/7) | 60 % (3/5) |
| g) musique sous la voix | 100 % (7/7) | 100 % (5/5) |

### lesbonstuyaux3

30 vidéos : 6 réussites, 3 flops retenus. Lift médian des réussites ×10, des flops ×0,44.

| Trait | Réussites (n=6) | Flops (n=3) |
|---|---|---|
| a) 1re image : mascotte en situation | 83 % (5/6) | 100 % (3/3) |
| a) 1re image : mascotte seule, fond uni | 17 % (1/6) | 0 % (0/3) |
| a) 1re image : scène sans mascotte | 0 % (0/6) | 0 % (0/3) |
| a) 1re image : objet seul | 0 % (0/6) | 0 % (0/3) |
| b) titre fixe dès 0:00 | 0 % (0/6) | 0 % (0/3) |
| b) titre : promesse ou question | 0 % (0/6) | 0 % (0/3) |
| b) hauteur du titre, % de l'image (médiane) | — | — |
| c) sous-titres affichés dans les 3 s | 100 % (6/6) | 100 % (3/3) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 2,0 |
| c) position : centre | 100 % (6/6) | 100 % (3/3) |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,6 | 4,5 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/6) | 0 % (0/3) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 13 | 16 |
| d) 1re phrase : durée en s (médiane) | 2,9 | 3,0 |
| e) coupes dans les 3 s (médiane) | 1 | 1 |
| e) mouvement dans l'image | 0 % (0/6) | 0 % (0/3) |
| f) chiffre ou somme dans le hook | 67 % (4/6) | 67 % (2/3) |
| g) son original | 100 % (6/6) | 100 % (3/3) |
| g) musique sous la voix | 0 % (0/6) | 33 % (1/3) |

### user857623571

30 vidéos : 3 réussites, 2 flops retenus. Lift médian des réussites ×3,56, des flops ×0,46.

| Trait | Réussites (n=3) | Flops (n=2) |
|---|---|---|
| a) 1re image : mascotte en situation | 100 % (3/3) | 100 % (2/2) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/3) | 0 % (0/2) |
| a) 1re image : scène sans mascotte | 0 % (0/3) | 0 % (0/2) |
| a) 1re image : objet seul | 0 % (0/3) | 0 % (0/2) |
| b) titre fixe dès 0:00 | 0 % (0/3) | 0 % (0/2) |
| b) titre : promesse ou question | 0 % (0/3) | 0 % (0/2) |
| b) hauteur du titre, % de l'image (médiane) | — | — |
| c) sous-titres affichés dans les 3 s | 100 % (3/3) | 100 % (2/2) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 2,0 |
| c) position : centre | 100 % (3/3) | 50 % (1/2) |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,1 | 3,8 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/3) | 0 % (0/2) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 11 | 12 |
| d) 1re phrase : durée en s (médiane) | 3,8 | 2,9 |
| e) coupes dans les 3 s (médiane) | 0 | 1 |
| e) mouvement dans l'image | 0 % (0/3) | 0 % (0/2) |
| f) chiffre ou somme dans le hook | 67 % (2/3) | 100 % (2/2) |
| g) son original | 100 % (3/3) | 100 % (2/2) |
| g) musique sous la voix | 100 % (3/3) | 50 % (1/2) |

### 1min2droit

30 vidéos : 9 réussites, 6 flops retenus. Lift médian des réussites ×4,15, des flops ×0,22.

| Trait | Réussites (n=9) | Flops (n=6) |
|---|---|---|
| a) 1re image : mascotte en situation | 100 % (9/9) | 100 % (6/6) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/9) | 0 % (0/6) |
| a) 1re image : scène sans mascotte | 0 % (0/9) | 0 % (0/6) |
| a) 1re image : objet seul | 0 % (0/9) | 0 % (0/6) |
| b) titre fixe dès 0:00 | 0 % (0/9) | 0 % (0/6) |
| b) titre : promesse ou question | 0 % (0/9) | 0 % (0/6) |
| b) hauteur du titre, % de l'image (médiane) | — | — |
| c) sous-titres affichés dans les 3 s | 100 % (9/9) | 100 % (6/6) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 1,0 |
| c) position : centre | 100 % (9/9) | 100 % (6/6) |
| c) hauteur d'une ligne, % de l'image (médiane) | 4,8 | 4,6 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/9) | 0 % (0/6) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 17 | 17 |
| d) 1re phrase : durée en s (médiane) | 3,7 | 4,6 |
| e) coupes dans les 3 s (médiane) | 2 | 2 |
| e) mouvement dans l'image | 0 % (0/9) | 0 % (0/6) |
| f) chiffre ou somme dans le hook | 33 % (3/9) | 67 % (4/6) |
| g) son original | 44 % (4/9) | 17 % (1/6) |
| g) musique sous la voix | 100 % (9/9) | 100 % (6/6) |

### docccash

30 vidéos : 9 réussites, 10 flops retenus. Lift médian des réussites ×6,49, des flops ×0,27.

| Trait | Réussites (n=9) | Flops (n=10) |
|---|---|---|
| a) 1re image : mascotte en situation | 44 % (4/9) | 30 % (3/10) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/9) | 0 % (0/10) |
| a) 1re image : scène sans mascotte | 22 % (2/9) | 30 % (3/10) |
| a) 1re image : objet seul | 33 % (3/9) | 30 % (3/10) |
| b) titre fixe dès 0:00 | 22 % (2/9) | 20 % (2/10) |
| b) titre : promesse ou question | 0 % (0/9) | 20 % (2/10) |
| b) hauteur du titre, % de l'image (médiane) | — | — |
| c) sous-titres affichés dans les 3 s | 100 % (9/9) | 100 % (10/10) |
| c) mots à la fois (médiane, écrans non vides) | 1,0 | 1,0 |
| c) position : centre | 0 % (0/9) | 10 % (1/10) |
| c) hauteur d'une ligne, % de l'image (médiane) | 5,7 | 5,6 |
| c) phrase du hook lisible en entier avant 2 s | 0 % (0/9) | 0 % (0/10) |
| d) premier mot (s, médiane) | 0,02 | 0,02 |
| d) 1re phrase : mots (médiane) | 8 | 13 |
| d) 1re phrase : durée en s (médiane) | 2,1 | 2,7 |
| e) coupes dans les 3 s (médiane) | 2 | 2 |
| e) mouvement dans l'image | 33 % (3/9) | 10 % (1/10) |
| f) chiffre ou somme dans le hook | 67 % (6/9) | 70 % (7/10) |
| g) son original | 100 % (9/9) | 100 % (10/10) |
| g) musique sous la voix | 78 % (7/9) | 70 % (7/10) |

### zentech2d

30 vidéos : 5 réussites, 6 flops retenus. Lift médian des réussites ×2,76, des flops ×0,41.

| Trait | Réussites (n=5) | Flops (n=6) |
|---|---|---|
| a) 1re image : mascotte en situation | 0 % (0/5) | 0 % (0/6) |
| a) 1re image : mascotte seule, fond uni | 0 % (0/5) | 0 % (0/6) |
| a) 1re image : scène sans mascotte | 0 % (0/5) | 0 % (0/6) |
| a) 1re image : objet seul | 100 % (5/5) | 100 % (6/6) |
| b) titre fixe dès 0:00 | 100 % (5/5) | 100 % (6/6) |
| b) titre : promesse ou question | 100 % (5/5) | 83 % (5/6) |
| b) hauteur du titre, % de l'image (médiane) | 4,2 | 4,3 |
| c) sous-titres affichés dans les 3 s | 0 % (0/5) | 0 % (0/6) |
| c) mots à la fois (médiane, écrans non vides) | — | — |
| c) position : centre | — | — |
| c) hauteur d'une ligne, % de l'image (médiane) | — | — |
| c) phrase du hook lisible en entier avant 2 s | 60 % (3/5) | 67 % (4/6) |
| d) premier mot (s, médiane) | 0,00 | 0,00 |
| d) 1re phrase : mots (médiane) | 5 | 6 |
| d) 1re phrase : durée en s (médiane) | 1,5 | 1,8 |
| e) coupes dans les 3 s (médiane) | 0 | 2 |
| e) mouvement dans l'image | 0 % (0/5) | 0 % (0/6) |
| f) chiffre ou somme dans le hook | 100 % (5/5) | 100 % (6/6) |
| g) son original | 0 % (0/5) | 17 % (1/6) |
| g) musique sous la voix | 100 % (5/5) | 100 % (6/6) |

