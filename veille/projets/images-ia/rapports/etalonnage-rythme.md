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
