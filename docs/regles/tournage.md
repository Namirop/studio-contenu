---
role: Comment se filmer pour que le montage automatique marche du premier coup ; une page, à relire avant de tourner.
---

# Tourner une vidéo face caméra

Les repères viennent du rush de la vidéo 1, qui se monte bien. Ce qui est à changer par rapport à lui est en gras.

## Cadrage

- Téléphone **à la verticale**, objectif à hauteur des yeux, à bout de bras ou presque (60 à 80 cm), posé, jamais tenu.
- Tête au milieu, large comme un tiers de l'image. Haut du crâne à un cinquième du haut : c'est là que passe
  « kairn.me » derrière la tête.
- Yeux un peu au-dessus du milieu, épaules visibles des deux côtés.
- Rien d'important dans le tiers du bas ni au bord droit : YouTube, TikTok et Instagram y posent titre et boutons.
- Les sous-titres tombent sur la poitrine. Un haut uni et foncé les rend lisibles ; **pas de logo ni de texte dessus**.
- **Rien qui brille derrière** : la lampe du plafond de la vidéo 1 attire l'œil plus que le visage.

## Lumière

- De face et douce : une fenêtre devant soi, ou une lampe derrière le téléphone. Jamais de fenêtre dans le dos.
- Les deux joues également claires, comme sur la vidéo 1. Un mur clair et sans motif aide le détourage de la tête.
- Tourner toute la vidéo d'affilée : la lumière du jour change en un quart d'heure, et les coupes le montrent.

## Son

- Micro DJI à 15 ou 20 cm de la bouche, bonnette en place, **accroché au col plutôt que tenu** pour libérer la main.
- Le niveau de la vidéo 1 est le bon : voix nette, fond presque muet. Couper musique, ventilateur et notifications.

## Téléphone

| Réglage | Valeur |
|---|---|
| Résolution | 1080p ou 4K, 30 images par seconde |
| HDR (ou Dolby Vision) | **coupé** |
| Mode « cinéma », flou d'arrière-plan, filtres | coupés |
| Effet miroir de la caméra avant | **coupé** : le logo du sweat est à l'envers sur la vidéo 1 |
| Exposition et mise au point | verrouillées d'un appui long sur le visage |

## Lire le script

- Script **juste sous l'objectif** ou collé à côté. Sur la vidéo 1, le regard part vers l'écran entre deux lignes.
- Une ligne, une respiration, la suivante. Attendre une seconde entre deux lignes, le regard dans l'objectif.
- Une erreur ? Reprendre **la ligne entière depuis son premier mot**. La dernière prise complète est gardée, les autres
  partent seules.
- Pas de pause de plus d'une seconde au milieu d'une ligne : elle compte comme une hésitation.
- Garder l'ordre du script. Une ligne oubliée se redit à la fin. Plusieurs fichiers sont acceptés.

## Déposer et monter

1. `npm run monter -- 2` crée `kairn/videos/<n>/`, avec un `script.md` à remplir. Avant de tourner,
   `npm run monter -- 2 --avant-tournage` montre ce qu'on verra sur chaque ligne.
2. Déposer le fichier **d'origine du téléphone** dans `kairn/videos/<n>/rush/`, par câble ou par un partage sans
   perte. Pas d'export depuis CapCut ou TikTok, pas de messagerie : le rush de la vidéo 1 avait déjà été recompressé.
3. Relancer `npm run monter -- 2`. La suite est dans `docs/regles/montage.md`.

**Avant de tout tourner**, filmer dix secondes et les regarder sur l'ordinateur : netteté, son, reflets.
