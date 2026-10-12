"""Comparaison côte à côte : référence à gauche, notre rendu à droite, même hauteur.

Usage : python montage/comparer.py <reference.png> <rendu.png> <sortie.jpg> [hauteur=1280]
"""
import sys

from PIL import Image, ImageDraw


def main():
    ref, rendu, sortie = sys.argv[1:4]
    h = int(sys.argv[4]) if len(sys.argv) > 4 else 1280
    a, b = (Image.open(p).convert("RGB") for p in (ref, rendu))
    a = a.resize((round(a.width * h / a.height), h), Image.LANCZOS)
    b = b.resize((round(b.width * h / b.height), h), Image.LANCZOS)
    planche = Image.new("RGB", (a.width + b.width + 24, h + 40), (20, 20, 20))
    planche.paste(a, (0, 40))
    planche.paste(b, (a.width + 24, 40))
    d = ImageDraw.Draw(planche)
    d.text((10, 12), "référence", fill=(220, 220, 220))
    d.text((a.width + 34, 12), "notre rendu", fill=(220, 220, 220))
    planche.save(sortie, quality=92)
    print(sortie)


if __name__ == "__main__":
    main()
