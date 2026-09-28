#!/usr/bin/env python3
"""Mesures d'une vidéo publicitaire, sans LLM.

S'appuie sur frames.py et whisper.py de claude-video (vendor/, licence MIT) :
  1. le hook : les N premières secondes à densité fixe, en haute résolution, pour lire le
     texte incrusté ;
  2. la vidéo entière en mode changement de plan, en basse résolution ;
  3. durée, nombre de plans, coupes par seconde ;
  4. transcription Whisper via Groq (si GROQ_API_KEY est défini) ;
  5. présence de musique, par une mesure du son hors des passages parlés.

Usage : python analyser_video.py <video.mp4> <dossier_de_travail> [options]
Écrit un JSON sur stdout. Les journaux vont sur stderr.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "vendor" / "claude-video"))

import frames  # noqa: E402
import whisper  # noqa: E402

SILENCE_RE = re.compile(r"silence_(start|end): (-?[0-9.]+)")


def intervalles_sonores(video: str, duree: float) -> list[tuple[float, float]]:
    """Passages où le son dépasse -45 dB (silencedetect, puis complément)."""
    resultat = subprocess.run(
        [
            "ffmpeg", "-hide_banner", "-nostats", "-i", video, "-vn",
            "-af", "silencedetect=noise=-45dB:d=0.4", "-f", "null", "-",
        ],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    silences: list[tuple[float, float]] = []
    debut = None
    for genre, valeur in SILENCE_RE.findall(resultat.stderr):
        if genre == "start":
            debut = max(0.0, float(valeur))
        elif debut is not None:
            silences.append((debut, float(valeur)))
            debut = None
    if debut is not None:
        silences.append((debut, duree))

    sonores, curseur = [], 0.0
    for d, f in silences:
        if d > curseur:
            sonores.append((curseur, d))
        curseur = max(curseur, f)
    if curseur < duree:
        sonores.append((curseur, duree))
    return sonores


def recouvrement(a: list[tuple[float, float]], b: list[tuple[float, float]]) -> float:
    return sum(max(0.0, min(f1, f2) - max(d1, d2)) for d1, f1 in a for d2, f2 in b)


def _collapser(instants: list[float], gap: float = 0.3) -> list[float]:
    """Fusionne les instants trop proches (< gap) : ffmpeg émet parfois plusieurs images au même
    timestamp, et une rafale sub-0,3 s (écran qui change vite) n'est pas plusieurs coupes distinctes."""
    gardes: list[float] = []
    for t in sorted(instants):
        if not gardes or t - gardes[-1] >= gap:
            gardes.append(t)
    return gardes


def compter_plans_fenetre(video: str, fenetre: float, seuil: float, gap: float = 0.3) -> int:
    """Nombre de plans sur [0, fenetre] : coupes détectées avant `fenetre`, plus le plan initial.

    La détection se fait sur TOUTE la vidéo, sans seek : un `-ss` avant `-i` (seek rapide) casse la
    détection de scène (elle ne renvoie plus que la première image). On lit les instants des coupes,
    on fusionne les doublons/rafales (`_collapser`), et on compte celles qui tombent dans la fenêtre.
    `seuil` = sensibilité (plus bas = plus de coupes). Note : le détecteur voit le changement visuel,
    pas la coupe de montage — un screen-recording qui change d'écran gonfle le compte."""
    resultat = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", video, "-an",
         "-vf", f"select='gt(scene,{seuil})',showinfo", "-vsync", "vfr", "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    coupes = _collapser([float(m.group(1)) for m in re.finditer(r"pts_time:([0-9.]+)", resultat.stderr)], gap)
    return 1 + sum(1 for t in coupes if 0.0 < t <= fenetre)


def complement(intervalles: list[tuple[float, float]], duree: float) -> list[tuple[float, float]]:
    trous, curseur = [], 0.0
    for d, f in sorted(intervalles):
        if d > curseur:
            trous.append((curseur, d))
        curseur = max(curseur, f)
    if curseur < duree:
        trous.append((curseur, duree))
    return trous


def empreinte_premiere_image(chemins: list[str]) -> str | None:
    """Empreinte moyenne 16×16 en niveaux de gris (256 bits, en hexadécimal) de la première image :
    deux créations identiques sous des textes différents l'ont égale, à quelques bits près.
    _thumb_frames lit toute la séquence du dossier : on lui passe donc toutes les images."""
    vignettes = frames._thumb_frames([Path(c) for c in chemins])
    if not vignettes:
        return None
    octets = vignettes[0]
    moyenne = sum(octets) / len(octets)
    bits = "".join("1" if o > moyenne else "0" for o in octets)
    return f"{int(bits, 2):064x}"


def detecter_musique(video: str, duree: float, a_audio: bool, segments: list[dict] | None) -> dict:
    """oui / non / inconnu. Ne cherche jamais à dire quelle musique."""
    if not a_audio:
        return {"musique": "non", "raison": "pas de piste audio"}
    sonores = intervalles_sonores(video, duree)
    part_sonore = sum(f - d for d, f in sonores) / duree if duree else 0
    if part_sonore < 0.05:
        return {"musique": "non", "raison": "piste audio quasi muette"}
    if segments is None:
        return {"musique": "inconnu", "raison": "pas de transcription pour isoler la voix"}

    parole = [(s["start"], s["end"]) for s in segments if s["end"] > s["start"]]
    hors_parole = [(d, f) for d, f in complement(parole, duree) if f - d >= 0.5]
    total = sum(f - d for d, f in hors_parole)
    if total < 2.0:
        return {"musique": "inconnu", "raison": "voix quasi continue, rien à mesurer entre les phrases"}
    part = recouvrement(hors_parole, sonores) / total
    if part >= 0.6:
        return {"musique": "oui", "raison": f"son présent sur {part:.0%} des passages sans voix"}
    if part <= 0.15:
        return {"musique": "non", "raison": f"silence sur {1 - part:.0%} des passages sans voix"}
    return {"musique": "inconnu", "raison": f"son sur {part:.0%} des passages sans voix"}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("video")
    p.add_argument("travail")
    p.add_argument("--hook-secondes", type=float, default=3.0)
    p.add_argument("--hook-fps", type=float, default=2.0)
    p.add_argument("--hook-resolution", type=int, default=1024)
    p.add_argument("--plan-resolution", type=int, default=512)
    p.add_argument("--plan-images-max", type=int, default=20)
    # Passe 3, facultative : une image par seconde sur toute la vidéo, pour une chronologie fine.
    p.add_argument("--chronologie-images-max", type=int, default=0)
    p.add_argument("--chronologie-resolution", type=int, default=384)
    # Fenêtre (secondes) sur laquelle compter les plans du hook, pour le banc. Défaut = hook.
    p.add_argument("--plans-hook-secondes", type=float, default=None)
    # Seuil de détection de plan (sensibilité). À caler sur la grille or avant l'émission.
    p.add_argument("--scene-threshold", type=float, default=frames.SCENE_THRESHOLD)
    args = p.parse_args()

    travail = Path(args.travail)
    meta = frames.get_metadata(args.video)
    duree = meta["duration_seconds"]

    # Les scripts d'origine écrivent leur progression sur stdout ou stderr : on garde stdout
    # pour le seul JSON de sortie.
    with contextlib.redirect_stdout(sys.stderr):
        # Passe 1 : le hook, densité fixe, haute résolution.
        fin_hook = min(args.hook_secondes, duree) if duree else args.hook_secondes
        hook = frames.extract(
            args.video, travail / "hook", fps=args.hook_fps, resolution=args.hook_resolution,
            max_frames=max(1, round(fin_hook * args.hook_fps)), end_seconds=fin_hook,
        )

        # Passe 2 : la vidéo entière, un cliché par changement de plan.
        fps, cible = frames.auto_fps(duree, args.plan_images_max)
        plans, info = frames.extract_scene_or_uniform(
            args.video, travail / "plans", fps=fps, target_frames=cible,
            resolution=args.plan_resolution, max_frames=args.plan_images_max,
        )

        chrono = []
        if args.chronologie_images_max > 0 and duree:
            fps_chrono = min(1.0, args.chronologie_images_max / duree)
            chrono = frames.extract(
                args.video, travail / "chrono", fps=fps_chrono, resolution=args.chronologie_resolution,
                max_frames=args.chronologie_images_max,
            )

        # Plans sur la fenêtre du hook : le banc s'en sert pour « nombre de plans sur 0–3 s », jamais
        # demandé aux modèles (la grille or le vérifie). Détection sans seek (voir compter_plans_fenetre).
        fenetre_hook = args.plans_hook_secondes if args.plans_hook_secondes is not None else args.hook_secondes
        nb_plans_hook = compter_plans_fenetre(args.video, min(fenetre_hook, duree), args.scene_threshold) if duree else None

        segments, erreur_transcription = None, None
        cle = os.environ.get("GROQ_API_KEY", "").strip()
        if not meta["has_audio"]:
            erreur_transcription = "pas de piste audio"
        elif not cle:
            erreur_transcription = "GROQ_API_KEY absent"
        else:
            try:
                segments, _ = whisper.transcribe_video(
                    args.video, travail / "audio.mp3", backend="groq", api_key=cle,
                )
            except SystemExit as e:
                erreur_transcription = str(e)

        musique = detecter_musique(args.video, duree, meta["has_audio"], segments)

    # extract_scene_or_uniform compte le premier cliché parmi les candidats : coupes = plans - 1.
    nb_plans = max(1, info["candidate_count"])
    coupes = nb_plans - 1
    print(json.dumps({
        "duree_s": round(duree, 2),
        "largeur": meta["width"],
        "hauteur": meta["height"],
        "a_audio": meta["has_audio"],
        "hook_images": [{"t": f["timestamp_seconds"], "chemin": f["path"]} for f in hook],
        "plan_images": [{"t": f["timestamp_seconds"], "chemin": f["path"]} for f in plans],
        "chrono_images": [{"t": f["timestamp_seconds"], "chemin": f["path"]} for f in chrono],
        "nb_plans": nb_plans,
        "coupes": coupes,
        "coupes_par_s": round(coupes / duree, 3) if duree else None,
        "coupes_par_min": round(coupes / duree * 60, 2) if duree else None,
        "nb_plans_hook": nb_plans_hook,
        "coupes_hook": (nb_plans_hook - 1) if nb_plans_hook else None,
        "empreinte": empreinte_premiere_image([f["path"] for f in hook]) if hook else None,
        "transcription": segments,
        "transcription_erreur": erreur_transcription,
        **musique,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
