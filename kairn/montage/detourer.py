"""Détourage de la personne sur un extrait de la prise montée (Robust Video Matting, ONNX, CPU).

Usage : python montage/detourer.py <video> <debut_s> <duree_s> <dossier_sortie> [--modele mobilenetv3|resnet50]
                                   [--ratio 0.25] [--apercu]
Écrit <dossier_sortie>/NNNN.png : masque de la personne (blanc, transparence = matte), à la taille de la vidéo (ou réduit par --echelle), une image
par image de la vidéo à partir de <debut_s>. RVM est récurrent (il garde un état d'une image à l'autre) : le contour ne
scintille pas, contrairement à un détourage image par image. --apercu écrit aussi apercu.mp4 (la personne sur fond
magenta) pour juger les bords.
Les modèles (rvm_*.onnx, releases du dépôt PeterL1n/RobustVideoMatting) vivent dans montage/modeles/, hors git.
"""
import argparse
import subprocess
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

MODELES = Path(__file__).resolve().parent / "modeles"


def session(modele="resnet50", dossier=None):
    """Session ONNX du modèle ; les modèles sont hors git, `dossier` désigne ceux du dossier principal."""
    options = ort.SessionOptions()
    options.enable_cpu_mem_arena = False  # rend la mémoire entre deux images : la machine n'en a pas de reste
    return ort.InferenceSession(str(Path(dossier or MODELES) / f"rvm_{modele}_fp32.onnx"), options, providers=["CPUExecutionProvider"])


def taille(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                        "-of", "csv=p=0", str(video)], capture_output=True, text=True, check=True).stdout
    w, h = r.strip().split(",")[:2]
    return int(w), int(h)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("video")
    a.add_argument("debut", type=float)
    a.add_argument("duree", type=float)
    a.add_argument("sortie")
    a.add_argument("--modele", default="resnet50")
    a.add_argument("--ratio", type=float, default=0.25)
    a.add_argument("--modeles", help="dossier des modèles (défaut : modeles/ à côté du script)")
    a.add_argument("--echelle", type=float, default=1.0, help="taille de calcul et des masques (0.5 : quatre fois moins de mémoire)")
    a.add_argument("--apercu", action="store_true")
    o = a.parse_args()

    w, h = (round(v * o.echelle / 2) * 2 for v in taille(o.video))
    sortie = Path(o.sortie)
    sortie.mkdir(parents=True, exist_ok=True)
    sess = session(o.modele, o.modeles)
    rec = [np.zeros([1, 1, 1, 1], np.float32)] * 4
    ratio = np.array([min(1, o.ratio / o.echelle)], np.float32)

    lecteur = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{o.debut:.3f}", "-i", o.video, "-t", f"{o.duree:.3f}",
                                "-vf", f"scale={w}:{h}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    apercu = None
    if o.apercu:
        apercu = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}",
                                   "-r", "30", "-i", "-", "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
                                   str(sortie / "apercu.mp4")], stdin=subprocess.PIPE)
    n, t0 = 0, time.time()
    while True:
        brut = lecteur.stdout.read(w * h * 3)
        if len(brut) < w * h * 3:
            break
        img = np.frombuffer(brut, np.uint8).reshape(h, w, 3)
        src = (img.astype(np.float32) / 255).transpose(2, 0, 1)[None]
        fgr, pha, *rec = sess.run(None, {"src": src, "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3],
                                         "downsample_ratio": ratio})
        alpha = (pha[0, 0] * 255).clip(0, 255).astype(np.uint8)
        masque = np.dstack([np.full((h, w, 3), 255, np.uint8), alpha])
        Image.fromarray(masque, "RGBA").save(sortie / f"{n:04d}.png", optimize=False, compress_level=3)
        if apercu:
            a_ = alpha[..., None].astype(np.float32) / 255
            fond = np.array([255, 0, 255], np.float32)
            apercu.stdin.write((img * a_ + fond * (1 - a_)).astype(np.uint8).tobytes())
        n += 1
    if apercu:
        apercu.stdin.close()
        apercu.wait()
    print(f"{n} images détourées en {time.time() - t0:.1f} s ({o.modele}, ratio {o.ratio}) -> {sortie}")


if __name__ == "__main__":
    main()
