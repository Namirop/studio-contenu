"""Repère la tête dans une prise montée, pour cadrer l'écran coupé et poser un texte derrière elle.

Usage : python montage/visage.py <video> <sortie.json> [--modeles dossier]
Détoure sept images réparties sur la prise (même modèle que detourer.py, version légère) et écrit la médiane, en px de
la prise : { "haut": sommet de la tête, "x": son milieu, "largeur": sa largeur }.
"""
import argparse
import json
import subprocess

import numpy as np

from detourer import session, taille


def tete(alpha):
    """Sommet, milieu et largeur de la tête : la première bande pleine du masque, sur la hauteur d'un front."""
    h, w = alpha.shape
    plein = alpha > 0.5
    rangs = np.where(plein.sum(axis=1) > w * 0.06)[0]
    if not len(rangs):
        return None
    haut = rangs[0]
    bande = plein[haut:haut + int(h * 0.14)]
    colonnes = np.where(bande.mean(axis=0) > 0.5)[0]
    if not len(colonnes):
        return None
    return haut, (colonnes[0] + colonnes[-1]) / 2, colonnes[-1] - colonnes[0]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video")
    a.add_argument("sortie")
    a.add_argument("--modeles")
    o = a.parse_args()
    w, h = taille(o.video)
    duree = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", o.video],
                                 capture_output=True, text=True, check=True).stdout)
    sess = session("mobilenetv3", o.modeles)
    mesures = []
    for k in range(7):
        brut = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{duree * (k + 0.5) / 7:.3f}", "-i", o.video, "-frames:v", "1",
                               "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
        if len(brut) < w * h * 3:
            continue
        src = (np.frombuffer(brut, np.uint8).reshape(h, w, 3).astype(np.float32) / 255).transpose(2, 0, 1)[None]
        vide = np.zeros([1, 1, 1, 1], np.float32)
        _, pha, *_ = sess.run(None, {"src": src, "r1i": vide, "r2i": vide, "r3i": vide, "r4i": vide,
                                     "downsample_ratio": np.array([0.25], np.float32)})
        m = tete(pha[0, 0])
        if m:
            mesures.append(m)
    if not mesures:
        raise SystemExit("aucune personne trouvée dans la prise")
    haut, x, largeur = (int(v) for v in np.median(np.array(mesures), axis=0))
    json.dump({"haut": haut, "x": x, "largeur": largeur}, open(o.sortie, "w", encoding="utf8"))
    print(f"tête : sommet à {haut} px, milieu à {x} px, {largeur} px de large")


if __name__ == "__main__":
    main()
