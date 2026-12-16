"""Planche de contrôle d'un rendu : chaque ligne vue avec les bandes couvertes par YouTube, TikTok et Instagram.

Usage : python montage/planche-controle.py <video.mp4> <montage.json> <plateformes.json> <sortie.jpg> [--polices dossier]
Une colonne par ligne de la vidéo, à 70 % de sa durée ; une rangée par plateforme. En rouge, ce que l'interface peut
cacher (valeurs les plus sévères, plateformes.json) : aucun texte ne doit y entrer.
"""
import argparse
import json
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 270, 480
E = W / 1080


def image(video, n):
    brut = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0, n - 0.3) / 30:.4f}", "-i", video, "-frames:v", "1", "-vf", f"scale={W}:{H}",
                           "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return Image.fromarray(np.frombuffer(brut, np.uint8).reshape(H, W, 3))


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video")
    a.add_argument("montage")
    a.add_argument("plateformes")
    a.add_argument("sortie")
    a.add_argument("--police")
    o = a.parse_args()
    montage = json.load(open(o.montage, encoding="utf8"))
    plateformes = [p for p in json.load(open(o.plateformes, encoding="utf8")).values() if isinstance(p, dict)]
    police = ImageFont.truetype(o.police, 15) if o.police else ImageFont.load_default()
    lignes = montage["lignes"]
    planche = Image.new("RGB", (len(lignes) * (W + 8) + 8, len(plateformes) * (H + 34) + 8), (18, 18, 18))
    d = ImageDraw.Draw(planche)
    for i, l in enumerate(lignes):
        n = l["image"] + round(l["images"] * 0.7)
        vue = image(o.video, n)
        for j, p in enumerate(plateformes):
            x, y = 8 + i * (W + 8), 30 + j * (H + 34)
            voile = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            v = ImageDraw.Draw(voile)
            h, b, g, r = (p[c] * E for c in ("haut", "bas", "gauche", "droite"))
            # Les boutons de droite commencent sous le milieu de l'image ; au-dessus, la bande est libre
            for boite in [(0, 0, W, h), (0, H - b, W, H), (0, h, g, H - b), (W - r, H * 0.42, W, H - b)]:
                v.rectangle(boite, fill=(255, 40, 40, 80))
            planche.paste(Image.alpha_composite(vue.convert("RGBA"), voile).convert("RGB"), (x, y))
            d.text((x, y - 22), f"{p['nom'].split()[0]} · ligne {l['ligne']}", font=police, fill=(225, 225, 225))
    planche.save(o.sortie, quality=88)
    print(o.sortie)


if __name__ == "__main__":
    main()
