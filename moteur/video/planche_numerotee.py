#!/usr/bin/env python3
"""Planche numérotée : aligne des images en grille, chacune marquée d'un GRAND numéro (lisible par un
modèle vision). Sert au comptage des changements d'image (projets « format », rythme §6).

Usage :
  python planche_numerotee.py <sortie.jpg> --debut N --colonnes 6 --largeur 160 <image1> <image2> ...

Le numéro de la 1re image vaut --debut, puis +1 par image. Pillow requis.
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def police(taille: int):
    for chemin in ("C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        if Path(chemin).exists():
            return ImageFont.truetype(chemin, taille)
    return ImageFont.load_default()


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("sortie")
    p.add_argument("images", nargs="+")
    p.add_argument("--debut", type=int, default=1)
    p.add_argument("--colonnes", type=int, default=6)
    p.add_argument("--largeur", type=int, default=160)
    a = p.parse_args()
    vignettes = [Image.open(i).convert("RGB") for i in a.images]
    l = a.largeur
    h = round(vignettes[0].height * l / vignettes[0].width)
    marge, bandeau = 6, 30
    col = min(a.colonnes, len(vignettes))
    lig = math.ceil(len(vignettes) / col)
    planche = Image.new("RGB", (col * (l + marge) + marge, lig * (h + bandeau + marge) + marge), "white")
    d = ImageDraw.Draw(planche)
    f = police(24)
    for k, v in enumerate(vignettes):
        x = marge + (k % col) * (l + marge)
        y = marge + (k // col) * (h + bandeau + marge)
        d.rectangle([x, y, x + l, y + bandeau - 2], fill="black")
        d.text((x + 6, y + 2), str(a.debut + k), fill="yellow", font=f)
        planche.paste(v.resize((l, h)), (x, y + bandeau))
    planche.save(a.sortie, quality=85)


if __name__ == "__main__":
    main()
