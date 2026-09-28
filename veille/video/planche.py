#!/usr/bin/env python3
"""Planche contact : une seule image qui aligne les moments d'une vidéo ou les images d'un
carrousel, chacun marqué de son horodatage ou de son numéro.

Usage :
  python planche.py video  <video.mp4> <sortie.jpg> [--images 10] [--police chemin.ttf]
  python planche.py images <sortie.jpg> <image1> <image2> ... [--police chemin.ttf]

Options communes : --colonnes N (images par ligne), --largeur / --hauteur (taille d'une vignette).
Par défaut, les vignettes font 360×640 (format vertical), 5 par ligne. Le moteur s'en sert pour la
mosaïque 3×3 (--colonnes 3) avec une cellule plus petite (moins de tokens image).

Bibliothèque standard + ffmpeg.
"""
from __future__ import annotations

import argparse
import math
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

LARGEUR, HAUTEUR, PAR_LIGNE = 360, 640, 5


def echapper_filtre(texte: str) -> str:
    """Échappement des valeurs d'option dans un filtre ffmpeg (deux-points, antislash, apostrophe)."""
    return texte.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")


def filtre_vignette(etiquette: str, police: str | None) -> str:
    # force_divisible_by=2 : arrondit les dimensions réduites vers le bas (≤ cible), sinon un
    # dépassement d'1 px après « decrease » fait échouer pad (« Padded dimensions cannot be
    # smaller than input dimensions »).
    cadre = (
        f"scale={LARGEUR}:{HAUTEUR}:force_original_aspect_ratio=decrease:force_divisible_by=2,"
        f"pad={LARGEUR}:{HAUTEUR}:(ow-iw)/2:(oh-ih)/2:color=black"
    )
    if not police or not Path(police).exists():
        return cadre
    return (
        f"{cadre},drawtext=fontfile='{echapper_filtre(police)}':text='{echapper_filtre(etiquette)}':"
        "x=12:y=12:fontsize=30:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6"
    )


def executer(cmd: list[str]) -> None:
    resultat = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if resultat.returncode != 0:
        raise SystemExit(f"ffmpeg a échoué : {resultat.stderr.strip()[-400:]}")


def duree(video: str) -> float:
    sortie = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video],
        capture_output=True, text=True,
    )
    return float(sortie.stdout.strip() or 0)


def assembler(vignettes: list[Path], sortie: str) -> None:
    colonnes = min(PAR_LIGNE, len(vignettes))
    lignes = math.ceil(len(vignettes) / colonnes)
    motif = vignettes[0].parent / "v_%03d.jpg"
    executer([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(motif),
        "-vf", f"tile={colonnes}x{lignes}:padding=4:color=white", "-frames:v", "1", "-q:v", "3", sortie,
    ])


def planche_video(video: str, sortie: str, nombre: int, police: str | None, travail: Path) -> None:
    d = duree(video)
    if d <= 0:
        raise SystemExit("durée de la vidéo illisible")
    # Instants répartis sur toute la vidéo, sans la toute dernière image (souvent un fondu).
    instants = [round(d * (i + 0.5) / nombre, 2) for i in range(nombre)]
    vignettes = []
    for i, t in enumerate(instants):
        chemin = travail / f"v_{i:03d}.jpg"
        etiquette = f"{int(t // 60)}:{int(t % 60):02d}"
        executer([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{t:.2f}", "-i", video,
            "-frames:v", "1", "-vf", filtre_vignette(etiquette, police), "-q:v", "3", str(chemin),
        ])
        vignettes.append(chemin)
    assembler(vignettes, sortie)


def planche_images(images: list[str], sortie: str, police: str | None, travail: Path) -> None:
    vignettes = []
    for i, image in enumerate(images):
        chemin = travail / f"v_{i:03d}.jpg"
        executer([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", image,
            "-frames:v", "1", "-vf", filtre_vignette(str(i + 1), police), "-q:v", "3", str(chemin),
        ])
        vignettes.append(chemin)
    assembler(vignettes, sortie)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("mode", choices=["video", "images"])
    p.add_argument("args", nargs="+")
    p.add_argument("--images", type=int, default=10)
    p.add_argument("--police", default=None)
    p.add_argument("--colonnes", type=int, default=None, help="images par ligne (défaut 5)")
    p.add_argument("--largeur", type=int, default=None, help="largeur d'une vignette (défaut 360)")
    p.add_argument("--hauteur", type=int, default=None, help="hauteur d'une vignette (défaut 640)")
    a = p.parse_args()

    # Réglages de grille surchargés par la ligne de commande (mosaïque 3×3 du moteur, p.ex.).
    global LARGEUR, HAUTEUR, PAR_LIGNE
    if a.colonnes:
        PAR_LIGNE = a.colonnes
    if a.largeur:
        LARGEUR = a.largeur
    if a.hauteur:
        HAUTEUR = a.hauteur

    travail = Path(tempfile.mkdtemp(prefix="planche-"))
    try:
        if a.mode == "video":
            if len(a.args) != 2:
                raise SystemExit("usage : planche.py video <video> <sortie.jpg>")
            planche_video(a.args[0], a.args[1], max(1, a.images), a.police, travail)
        else:
            if len(a.args) < 2:
                raise SystemExit("usage : planche.py images <sortie.jpg> <image1> ...")
            planche_images(a.args[1:], a.args[0], a.police, travail)
    finally:
        shutil.rmtree(travail, ignore_errors=True)
    print(a.args[1] if a.mode == "video" else a.args[0])


if __name__ == "__main__":
    sys.exit(main())
