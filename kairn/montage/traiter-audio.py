"""Traitement de la voix d'une prise montée, en trois réglages comparables (test A/B/C puis réglage par défaut).

Usage : python montage/traiter-audio.py <entree> <sortie> --reglage A|B|C [--debut s] [--duree s]
  A : brut, seulement normalisé à -14 LUFS (deux passes loudnorm) ;
  B : passe-haut 80 Hz, légère présence (+2 dB à 3,5 kHz), de-esser doux, compression douce (2:1), puis -14 LUFS ;
  C : B précédé d'un débruitage neuronal léger (RNNoise, ffmpeg arnndn, mélangé à 50 %), modèle dans montage/modeles/.
Pas de double débruitage agressif : C n'applique qu'un débruitage, à mi-dose. Sortie AAC 48 kHz (ou WAV si .wav).
"""
import argparse
import json
import re
import subprocess
from pathlib import Path

MODELE_RNN = Path(__file__).resolve().parent / "modeles" / "rnnoise-sh.rnnn"
CIBLE = "I=-14:TP=-1.5:LRA=11"


def chaine(reglage):
    b = "highpass=f=80,equalizer=f=3500:t=q:w=1.2:g=2,deesser=i=0.35:m=0.5:f=0.5,acompressor=threshold=0.125:ratio=2:attack=15:release=180:makeup=1"
    if reglage == "A":
        return ""
    if reglage == "B":
        return b
    # ffmpeg tourne dans le dossier du modèle (voir main) : un nom simple évite d'échapper un chemin Windows
    return f"arnndn=m={MODELE_RNN.name}:mix=0.5,{b}"


def main():
    a = argparse.ArgumentParser()
    a.add_argument("entree")
    a.add_argument("sortie")
    a.add_argument("--reglage", required=True, choices=["A", "B", "C"])
    a.add_argument("--debut", type=float)
    a.add_argument("--duree", type=float)
    o = a.parse_args()
    o.entree, o.sortie = str(Path(o.entree).resolve()), str(Path(o.sortie).resolve())
    ici = MODELE_RNN.parent if o.reglage == "C" else None

    coupe = (["-ss", str(o.debut)] if o.debut is not None else []) + ["-i", o.entree] + (["-t", str(o.duree)] if o.duree is not None else [])
    pre = chaine(o.reglage)
    filtre1 = (pre + "," if pre else "") + f"loudnorm={CIBLE}:print_format=json"
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *coupe, "-vn", "-af", filtre1, "-f", "null", "-"], capture_output=True, text=True, cwd=ici)
    mesure = json.loads(re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", r.stderr, re.S)[-1])
    filtre2 = (pre + "," if pre else "") + (
        f"loudnorm={CIBLE}:measured_I={mesure['input_i']}:measured_TP={mesure['input_tp']}:measured_LRA={mesure['input_lra']}"
        f":measured_thresh={mesure['input_thresh']}:offset={mesure['target_offset']}:linear=true"
    )
    codec = ["-c:a", "pcm_s16le"] if o.sortie.endswith(".wav") else ["-c:a", "aac", "-b:a", "256k"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", *coupe, "-vn", "-af", filtre2, "-ar", "48000", *codec, o.sortie], check=True, cwd=ici)
    print(f"{o.reglage} -> {o.sortie} (mesure avant : {mesure['input_i']} LUFS)")


if __name__ == "__main__":
    main()
