"""Retrouve chaque capture de référence dans sa vidéo source et en extrait les cibles.

Usage : python montage/references.py [nom-de-capture ...]
Les captures vivent dans montage/inspirations/references/ et commencent par le numéro de la vidéo (v1-…, v4-…).
Pour chacune : recherche grossière à 10 i/s (image réduite en niveaux de gris, écart quadratique moyen), puis fine à
30 i/s autour du meilleur instant. Sorties dans montage/inspirations/references/cibles/<nom>/ :
  - image.png : l'image source en pleine résolution au moment exact ;
  - entree/NN.png : 1 s à 30 i/s autour (0,8 s avant, 0,2 s après) pour voir l'animation d'entrée ;
  - entree.jpg : planche de ces 30 images ;
  - instant.json : { video, t, ecart }.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

RACINE = Path(__file__).resolve().parent
INSP = RACINE / "inspirations"
REFS = INSP / "references"
PW, PH = 54, 96  # taille de comparaison


def images(video, debut=None, duree=None, fps=10, taille=(PW, PH)):
    """Images réduites en niveaux de gris, décodées par ffmpeg (tableau N×H×W)."""
    w, h = taille
    cmd = ["ffmpeg", "-v", "error"]
    if debut is not None:
        cmd += ["-ss", f"{max(0.0, debut):.3f}"]
    cmd += ["-i", str(video)]
    if duree is not None:
        cmd += ["-t", f"{duree:.3f}"]
    cmd += ["-vf", f"fps={fps},scale={w}:{h},format=gray", "-f", "rawvideo", "-"]
    brut = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(brut, np.uint8).reshape(-1, h, w).astype(np.float32)


def taille_de(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                        "-of", "csv=p=0", str(video)], capture_output=True, text=True, check=True).stdout
    w, h = r.strip().split(",")[:2]
    return int(w), int(h)


def trouver(capture):
    video = INSP / f"video{capture.name[1]}.mp4"
    vw, vh = taille_de(video)
    taille = (PW, PH) if vh > vw else (PH, PW)
    # Capture recadrée (moins haute que l'image) : on la compare au haut de chaque image, sur la même proportion
    img = Image.open(capture).convert("L")
    part = min(1.0, (img.height / img.width) / (vh / vw))
    lignes = max(1, round(taille[1] * part))
    ref = np.asarray(img.resize((taille[0], lignes), Image.BILINEAR), np.float32)
    grossier = images(video, fps=10, taille=taille)[:, :lignes]
    e = ((grossier - ref) ** 2).mean(axis=(1, 2))
    t0 = int(e.argmin()) / 10
    fin = images(video, debut=t0 - 0.2, duree=0.4, fps=30, taille=taille)[:, :lignes]
    e2 = ((fin - ref) ** 2).mean(axis=(1, 2))
    k = int(e2.argmin())
    t = max(0.0, t0 - 0.2) + k / 30
    return video, round(t, 3), float(e2[k])


def extraire(capture, video, t):
    dossier = REFS / "cibles" / capture.stem
    (dossier / "entree").mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", str(video), "-frames:v", "1",
                    str(dossier / "image.png")], check=True)
    debut = max(0.0, t - 0.8)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{debut:.3f}", "-i", str(video), "-t", "1", "-vf", "fps=30",
                    "-start_number", "0", str(dossier / "entree" / "%02d.png")], check=True)
    fichiers = sorted((dossier / "entree").glob("*.png"))
    vignettes = [Image.open(f).convert("RGB") for f in fichiers]
    portrait = vignettes[0].height > vignettes[0].width
    cols, lv = (10, 180) if portrait else (6, 320)
    vignettes = [v.resize((lv, round(v.height * lv / v.width))) for v in vignettes]
    hv = vignettes[0].height
    planche = Image.new("RGB", (cols * (lv + 4), ((len(vignettes) + cols - 1) // cols) * (hv + 4)), "black")
    from PIL import ImageDraw
    d = ImageDraw.Draw(planche)
    for k, v in enumerate(vignettes):
        x, y = (k % cols) * (lv + 4), (k // cols) * (hv + 4)
        planche.paste(v, (x, y))
        d.rectangle([x, y, x + 46, y + 18], fill="black")
        d.text((x + 4, y + 3), f"{debut + k / 30:.2f}", fill="white")
    planche.save(dossier / "entree.jpg", quality=90)
    return dossier, debut


def main():
    noms = sys.argv[1:]
    captures = [c for c in sorted(REFS.glob("v*.png")) if not noms or c.stem in noms]
    for c in captures:
        video, t, ecart = trouver(c)
        dossier, debut = extraire(c, video, t)
        (dossier / "instant.json").write_text(json.dumps(
            {"video": video.name, "t": t, "ecart": round(ecart, 1), "entreeDebut": round(debut, 3)}, indent=1), encoding="utf8")
        print(f"{c.stem:22} {video.name}  t={t:6.2f} s  écart={ecart:7.1f}")


if __name__ == "__main__":
    main()
