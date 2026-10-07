# Test des modèles d'image (moins chers que Nano Banana 2) + test Real-ESRGAN

À placer dans `projets/images-ia/tests-modeles/fiche.md`. Script Node indépendant du moteur de veille, mais avec les mêmes garde-fous (dry-run, plafond, journal des coûts). Il n'y a ni commit de clés, ni impact sur Kairn.

## 1. But

Savoir si un modèle moins cher que Nano Banana 2 (NB2) tient **la pie détective** (cohérence avec les références), **sans texte parasite**, dans le style cartoon, **en 2K minimum** (cible 1152×2048 ou plus, 9:16). Romain juge à l'œil sur une planche comparative. Aucun modèle n'est retenu sans validation visuelle.

## 2. Entrées (fournies par Romain)

Dans `projets/images-ia/tests-modeles/refs/` :
- `pie-ref-face.png` : la pie de face, en pied, 2K ;
- `pie-ref-loupe.png` : la pie à la loupe penchée sur le document vierge (facultative : si absente, envoyer seulement les deux autres) ;
- `pie-ref-livret.png` : la pie qui souffle la poussière du livret (scène 5). **Pas la scène du coffre** : c'est une des scènes testées (S2), le modèle la recopierait ;
- `style-ref-porte.png` : la porte de banque (scène sans pie, référence de style) ;
- `gemini-572.png` : l'image sortie de l'app Gemini en 572×1024 (pour le test Real-ESRGAN) ;
- `temoins/` : les images NB2 **des 5 scènes testées** (S1 à S5), nommées `S1.png` … `S5.png`, pour comparaison. Ce ne sont pas des entrées des modèles. Une scène sans témoin : colonne témoin vide, pas d'erreur.

## 3. Les 5 scènes testées (tirées du script de la vidéo 1)

Préfixe commun pour les scènes **avec** la pie (identique au fichier `video-1-pie-ciclade.md`) :

```
Create ONE single illustration: one magpie, one scene, full frame. The reference images are only for the character's appearance. Do NOT make a character sheet: no multiple poses, no expression panels, no turnaround, no grid.

Character (keep exactly identical to the reference images): a clever magpie detective, black head and body, dark grey-black beak, white magpie patches on the shoulders and belly, iridescent teal-blue folded wings visible on the back, long black-and-white tail, yellow eyes with a sharp knowing look, black fedora with a beige band and a small grey feather, beige double-breasted trench coat with belt, teal-blue gloved hands. 2D cartoon, clean thick black outlines, flat colors with soft shading.

Use a NEW pose, angle and framing that fit the scene. Do not copy the pose of the reference image; only keep the character's design. No hand on hip, not standing in the reference pose.
```

Suffixe commun pour toutes les scènes :

```
Simple composition, few objects. Deep night-blue background with subtle gold accents. Vertical 9:16. No text, no letters, no numbers anywhere in the image: documents, screens, signs and cards are blank or show plain shapes only. No border, no frame.
```

| # | Type | Scène |
|---|---|---|
| S1 | Pie, gros plan, expression | close-up on the magpie's head and shoulders, leaning toward the viewer, one teal-blue gloved hand cupped beside her beak as if whispering a secret, eyes glancing sideways with a mischievous look. |
| S2 | Pie en action avec un décor | the magpie turning the dial of a dusty old safe covered in cobwebs, focused, in a dark corner. |
| S3 | Pie + humain (deux personnages) | the magpie pointing a stern finger at a faceless-style banker in a grey suit, who steps back nervously and lets go of a dusty piggy bank. |
| S4 | Sans pie, décor complexe | **sans le préfixe pie** ; préfixe : « Create ONE single illustration, full frame. No character in this image: do NOT draw the magpie or any animal mascot. Same art style as the reference: 2D cartoon, clean thick black outlines, flat colors with soft shading. » Scène : an immense hall filled with tall shelves of waiting piggy banks, dim light. |
| S5 | Piège à texte | the magpie sitting in front of a large glowing computer screen (blank glowing screen, no interface details), a blank identity card on the desk next to the keyboard. |

Références envoyées : S1, S2, S3, S5 → `pie-ref-face`, `pie-ref-loupe`, `pie-ref-livret` (ou le maximum supporté par le modèle, dans cet ordre) ; S4 → `style-ref-porte` seulement.

## 4. Les modèles

| Modèle | Fournisseur | Prix indicatif | Résolution demandée |
|---|---|---|---|
| Seedream 5.0 Flash | OpenRouter (`bytedance-seed/seedream-5-0-flash`) | ~0,018 $/image | 2K 9:16 |
| Seedream 5.0 Pro | OpenRouter si dispo, sinon BytePlus | ~0,045 $ | 2K 9:16 |
| Seedream 4.5 | OpenRouter (`bytedance-seed/seedream-4.5`) | ~0,04 $ | 2K 9:16 |
| Qwen-Image-Edit-2511 | fal.ai (`fal-ai/qwen-image-edit-2511`) | ~0,03 $/MP | 1152×2048 si accepté, sinon le max, noter la taille réelle |
| FLUX.2 [klein] 4B, édition | fal.ai (`fal-ai/flux-2/klein/4b/...edit`) | ~0,009 $/MP | 1152×2048 (jusqu'à 4 MP) |
| FLUX.2 [klein] 9B, édition (API uniquement) | fal.ai | ~0,006 $/MP | 1152×2048 |
| **Témoin** : Nano Banana 2 | images de Romain dans `refs/temoins/` (AI Studio, 2K) | 0 $ | — |

Règles :
- **Vérifier les identifiants exacts** et les paramètres (taille, nombre de références) dans la doc de chaque fournisseur avant l'appel, et adapter. Si un modèle n'existe pas ou n'accepte pas d'images de référence, le marquer « indisponible » et passer au suivant.
- **Une seule génération par scène et par modèle** (pas de relance automatique : on veut voir le comportement brut). 6 modèles × 5 scènes = 30 images.
- Clés dans `../commun/.env` : `OPENROUTER_API_KEY` (existe déjà), `FAL_KEY` (Romain la crée et l'ajoute), éventuellement `BYTEPLUS_API_KEY`. Une clé manquante : le modèle est sauté, pas d'erreur bloquante.
- **Plafond dur : 3 $ au total.** Dry-run d'abord, avec l'estimation par modèle.

## 5. Test Real-ESRGAN

Sur `gemini-572.png` (572×1024) :
1. Installer `realesrgan-ncnn-vulkan` (binaire gratuit, fonctionne sans GPU dédié ; repli CPU si besoin).
2. Agrandir avec le modèle `realesr-animevideov3` ×2 **et** `realesrgan-x4plus-anime` ×4, puis redimensionner les deux à 1152×2048 (lanczos).
3. Produire aussi un simple redimensionnement lanczos de l'original à 1152×2048 (sans IA), pour comparaison.
4. Noter le temps de traitement par image.

Si l'outil ne s'installe pas sur la machine, le dire et proposer l'alternative (Replicate, environ 0,005 $/image) sans la lancer.

## 6. Contrôle automatique

- Pour chaque image : taille réelle en pixels, coût réel, temps de génération.
- **OCR** (Tesseract.js, langues `eng+fra`) : signaler toute image où du texte est détecté (≥ 3 caractères alphanumériques consécutifs). C'est une aide, pas un verdict : Romain juge.

## 7. Sortie

`projets/images-ia/tests-modeles/planche.html` : une page locale, sans dépendance externe.
- **une ligne par scène** (S1 à S5), **une colonne par modèle**, avec le témoin NB2 en première colonne ;
- sous chaque image : modèle, taille réelle, coût, temps, alerte OCR ;
- un bloc séparé pour Real-ESRGAN : original 572, lanczos, anime ×2, anime ×4, côte à côte, avec un zoom 100 % sur le visage de la pie ;
- en bas : le coût total réel par modèle, et le coût projeté pour une vidéo de 42 images et pour un mois à 2 vidéos par jour.

Toutes les images sont aussi enregistrées dans `tests-modeles/sorties/<modele>/<scene>.png`.

## 8. Arrêt

STOP après la planche. Pas de choix de modèle, pas d'intégration dans un pipeline. Retour à Romain : le chemin de la planche, le coût total, et les modèles indisponibles ou en erreur.
