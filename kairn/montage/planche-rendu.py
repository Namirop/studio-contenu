"""Planche du rendu final : une vignette par ligne du plan, tirée des vraies images rendues par Remotion.

Usage : python montage/planche-rendu.py <dossier_video> <dossier_images> [instants]
  <dossier_video>  : videos/<n> (lit plan.json pour les lignes, layouts et textes) ;
  <dossier_images> : séquence rendue (element-NNN.jpeg, 30 i/s, temps monté) ;
  instants         : temps montés séparés par des virgules (un par ligne) ; par défaut, 70 % de chaque ligne.
Écrit <dossier_video>/planche-rendu.jpg (5 colonnes).
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RACINE = Path(__file__).resolve().parent.parent
W, H = 432, 768


def main():
    dossier = RACINE / sys.argv[1]
    images = Path(sys.argv[2])
    plan = json.loads((dossier / "plan.json").read_text(encoding="utf8"))
    lignes = plan["lignes"]
    instants = [float(x) for x in sys.argv[3].split(",")] if len(sys.argv) > 3 else [l["debut"] + 0.7 * (l["fin"] - l["debut"]) for l in lignes]
    fichiers = sorted(images.glob("element-*.jpeg"))
    mono = RACINE / "polices" / "GeistMono.ttf"
    f = ImageFont.truetype(str(mono), 17) if mono.exists() else ImageFont.load_default()
    vignettes = []
    for l, t in zip(lignes, instants):
        k = min(len(fichiers) - 1, round(t * 30))
        v = Image.open(fichiers[k]).convert("RGB").resize((W, H), Image.LANCZOS)
        cadre = Image.new("RGB", (W, H + 92), (24, 24, 24))
        cadre.paste(v, (0, 0))
        d = ImageDraw.Draw(cadre)
        d.text((10, H + 10), f"{l['ligne']} · {t:.2f} s · {l['layout']} · {l['cadrage']}", font=f, fill=(225, 225, 225))
        texte = l["texte"]
        d.text((10, H + 36), texte[:42], font=f, fill=(150, 150, 150))
        if len(texte) > 42:
            d.text((10, H + 60), texte[42:84] + ("…" if len(texte) > 84 else ""), font=f, fill=(150, 150, 150))
        vignettes.append(cadre)
    col = 5
    rangs = (len(vignettes) + col - 1) // col
    planche = Image.new("RGB", (col * (W + 12) + 12, rangs * (H + 104) + 12), (12, 12, 12))
    for k, v in enumerate(vignettes):
        planche.paste(v, (12 + (k % col) * (W + 12), 12 + (k // col) * (H + 104)))
    sortie = dossier / "planche-rendu.jpg"
    planche.save(sortie, quality=90)
    print(sortie)


if __name__ == "__main__":
    main()
