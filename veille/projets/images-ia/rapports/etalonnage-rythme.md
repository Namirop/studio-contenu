# Étalonnage de la détection des changements d'image (§6)

04/10/2026. Script : `projets/images-ia/etalonnage-rythme.mjs` (local, gratuit, reproductible).

**Règle** : appliquer un nouveau réglage seulement si l'écart avec le comptage manuel est **< 20 % sur les 5 vidéos**.
**Verdict : non appliqué.** Aucun réglage testé ne passe sous 20 % partout (meilleur : 33 %). La détection
actuelle reste en place, **marquée « non étalonnée »** : les mesures de rythme du §6 ne seront pas publiées comme
des chiffres fiables tant que ce point n'est pas tranché.

## Échantillon et comptage manuel

Une vidéo de durée médiane par compte, fenêtre 0–20 s, planche à 4 images/s (80 images). Un changement = une
nouvelle image ; les changements de sous-titre seuls, les zooms et les animations d'une même image ne comptent pas.

| Compte | Vidéo | Particularité | Manuel (20 s) |
|---|---|---|---|
| loeil.du.hibou4 | 7688609797343612193 | images fixes, légers zooms | 12 |
| cacestle | 7687188233620426017 | images fixes, quelques animations | 13 |
| tincelle.mentale | 7669476992525339937 | **fond fixe** (même wagon), seule la pose change, **zooms lents** | 6 |
| poorclean | 7691983418027937056 | **fondus enchaînés** entre les images | 16 |
| monsieur_pourquoi | 7685087901914238241 | montage dynamique (flous de transition, entrées successives) | 19 (± 2) |

## Résultats

| Méthode | hibou | cacestle | tincelle | poorclean | monsieur | Pire écart |
|---|---|---|---|---|---|---|
| Actuelle (scène > 0,20, cadence native) | 11 | 11 | 1 | 1 | 12 | 94 % |
| 4 images/s, seuil 0,02 (meilleur seuil unique) | 13 | 14 | 7 | 12 | 12 | 37 % |
| 4 images/s, seuil 0,11–0,16 | 12 | 13 | 13–15 | 2–6 | 15–17 | > 100 % |
| 4 images/s, « pics » (seuil 0,01, k = 3) | 12 | 13 | 4 | 12 | 13 | 33 % |

## Lecture

- La détection actuelle est juste sur les images franches (hibou, cacestle : −8 % et −15 %) mais **aveugle aux
  fondus** (poorclean : 1 sur 16) et aux **fonds fixes** (tincelle : 1 sur 6). C'est ce qui donnait 0,02 changement/s
  pour poorclean à l'Arrêt 1.
- Aucun seuil unique ne convient : tincelle (zooms) demande un seuil haut, poorclean (fondus) et monsieur_pourquoi
  (montage dynamique) un seuil bas.
- Pistes, à décider : (a) un réglage par type de montage (détecté par compte), au risque de sur-ajuster sur 5 vidéos ;
  (b) faire compter les changements par un modèle sur une planche à 4 images/s (le comptage manuel a montré que c'est
  lisible), environ 0,01 $ par vidéo, à valider sur ces 5 vidéos ; (c) publier le rythme comme une fourchette avec cette
  marge d'erreur.

---

# 2e étalonnage (04/10/2026, décision de Romain après l'Arrêt 1)

Script : `projets/images-ia/etalonnage-rythme-vision.mjs` (résultat brut : `donnees/rythme/etalonnage.json`).
Même règle (< 20 % d'écart sur les 5 vidéos), mêmes comptages manuels, plafond du point : 1 $.

## 1. Hash perceptuel (un seul essai, réglages fixés avant de lancer)

Recadrage central 70 %, 4 images/s, pHash 64 bits (`moteur/lib/rythme.mjs`). Plateau = images successives à ≤ 8 bits
d'écart (zooms lents, sous-titres qui changent) ; une image isolée entre deux plateaux = transition (fondu) ;
changement = deux plateaux successifs à > 12 bits.

| hibou | cacestle | tincelle | poorclean | monsieur_pourquoi | Pire écart |
|---|---|---|---|---|---|
| 12/12 (0 %) | 14/13 (+8 %) | 7/6 (+17 %) | 15/16 (−6 %) | **9/19 (−53 %)** | 53 % → échoue |

Le pHash règle les fondus (poorclean) et le fond fixe (tincelle), mais le montage dynamique de monsieur_pourquoi
(flous de transition, entrées successives) ne forme pas de plateaux : la moitié des images manque.

## 2. Méthode hybride : planches numérotées + modèle vision

ffmpeg à 4 images/s, planches de 24 images numérotées (la 1re reprend la dernière de la planche précédente), le
modèle marque chaque image « nouvelle » ou « même » (même zoomée, recadrée ou en plein fondu). Modèles essayés du
moins cher au plus cher, arrêt au premier qui passe.

| Modèle (entrée / sortie, $/M) | hibou (12) | cacestle (13) | tincelle (6) | poorclean (16) | monsieur (19) | Pire | Coût |
|---|---|---|---|---|---|---|---|
| gemma-4-26b (0,07 / 0,23) | 30 | 17 | 14 | 35 | 26 | 150 % | 0,002 $ |
| gemma-4-31b (0,09 / 0,34) | 17 | 13 | 27 | 15 | 23 | 350 % | 0,004 $ |
| gemini-2.5-flash-lite (0,10 / 0,40) | 28 | 13 | 18 | 25 | 22 | 200 % | 0,007 $ |
| qwen3-vl-32b (0,10 / 0,42) | 13 | 13 | 1 | 15 | 12 | 83 % | 0,006 $ |
| Luna (0,20 / 1,20) | 12 | 13 | 7 | 16 | **24** | **26 %** | 0,014 $ |
| gemini-3.7-flash (0,75 / 3,75) | 12 | 13 | 22 | 17 | 15 | 267 % | 0,094 $ |

**Aucun modèle ne passe.** Le plus proche, Luna, est juste sur 4 vidéos (0 %, 0 %, +17 %, 0 %) et compte 24 changements
sur monsieur_pourquoi pour 19 à la main (+26 %). Le comptage manuel y était lui-même incertain (19 ± 2) : contre 21, l'écart
serait de +14 %. Le fond fixe de tincelle (seule la pose change) piège la plupart des modèles, qui y voient de
nouvelles images.

## Verdict

**Rien ne passe le test → règle de Romain : comptages manuels comme référence, mesure automatique marquée « non
fiable ».** La méthode hybride n'est donc pas appliquée aux 36 vidéos. Le rapport final publie :
- la **référence manuelle** (5 vidéos, une par type de montage) ;
- le **pHash sur toutes les vidéos** (gratuit), colonne marquée « non fiable » : à ±20 % sur les montages à images
  franches, à fondus ou à fond fixe ; il sous-compte de moitié un montage dynamique.

Coût de ce point : **0,13 $** (plafond 1 $). À trancher si besoin : accepter Luna en tenant compte de l'incertitude du
comptage manuel de monsieur_pourquoi (0,014 $ pour 100 s de vidéo à l'étalonnage, soit environ 0,01 $ par vidéo de 65 s et 0,35 $ pour les 36 vidéos).
