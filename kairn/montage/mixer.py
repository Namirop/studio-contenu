"""Mixe la voix (déjà traitée, -14 LUFS) et la piste d'effets, puis remplace le son d'une vidéo rendue.

Usage : python montage/mixer.py <voix> <effets.wav> <video_muette_ou_non.mp4> <sortie.mp4> [--effets-db -3]
Les effets passent sous la voix (gain réglable), un limiteur garde les crêtes sous -1,5 dBTP. La vidéo est copiée
telle quelle (pas de ré-encodage de l'image).
"""
import argparse
import subprocess


def main():
    a = argparse.ArgumentParser()
    a.add_argument("voix")
    a.add_argument("effets")
    a.add_argument("video")
    a.add_argument("sortie")
    a.add_argument("--effets-db", type=float, default=-3.0)
    o = a.parse_args()
    filtre = (
        f"[1:a]aresample=48000,volume={o.effets_db}dB[e];"
        "[0:a]aresample=48000[v];"
        "[v][e]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84:attack=3:release=60:level=false[m]"
    )
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", o.voix, "-i", o.effets, "-i", o.video, "-filter_complex", filtre,
                    "-map", "2:v", "-map", "[m]", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest",
                    "-movflags", "+faststart", o.sortie], check=True)
    print(o.sortie)


if __name__ == "__main__":
    main()
