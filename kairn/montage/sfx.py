"""Effets sonores synthétisés (numpy seul, aucune banque externe) et piste d'effets d'une vidéo.

Usage : python montage/sfx.py <reperes.json> <sortie.wav> --duree <s>
  <reperes.json> : {"reperes": [{"t": 5.17, "son": "souffle-descente", "gain": 1.0}, ...]} (temps montés, s)
  Écrit une piste mono 48 kHz de la durée demandée, à mixer sous la voix (voir montage/mixer.py).

Sons : impact, impact-fort (titre), souffle-descente / souffle-montee (écran coupé, insert), souffle-doux,
pop, pop-grave (apparitions), clic (appui à l'écran), tic (chronomètre), tintement, tintement-doux.
Tout est court (≤ 0,9 s), sans musique ; les niveaux restent sous la voix (crête ≈ -12 dBFS avant gain).
"""
import argparse
import json
import wave

import numpy as np

SR = 48000
rng = np.random.default_rng(7)


def t(d):
    return np.arange(int(d * SR)) / SR


def passe_bas(x, fc):
    """Passe-bas un pôle ; fc peut varier dans le temps (tableau de même longueur)."""
    fc = np.broadcast_to(np.asarray(fc, float), x.shape)
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for k in range(len(x)):
        acc = a[k] * acc + (1 - a[k]) * x[k]
        y[k] = acc
    return y


def passe_haut(x, fc):
    return x - passe_bas(x, fc)


def crete(x, db):
    m = np.max(np.abs(x)) or 1
    return x / m * 10 ** (db / 20)


def sinus_glisse(f0, f1, d, courbe=4.0):
    tt = t(d)
    f = f1 + (f0 - f1) * np.exp(-courbe * tt / d)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def impact(fort=False):
    d = 0.55 if fort else 0.38
    tt = t(d)
    corps = sinus_glisse(95, 42, d, 6) * np.exp(-tt / (0.16 if fort else 0.1))
    medium = sinus_glisse(240, 150, d, 9) * np.exp(-tt / 0.035) * 0.45
    attaque = passe_haut(rng.standard_normal(len(tt)), 1800) * np.exp(-tt / 0.006) * 0.5
    return crete(corps + medium + attaque, -8 if fort else -10)


def souffle(d=0.42, montee=False, doux=False):
    tt = t(d)
    x = rng.standard_normal(len(tt))
    p = tt / d
    fc = (300 + 3200 * p) if montee else (3500 - 3000 * p)
    y = passe_bas(x, fc)
    y = passe_haut(y, 180)
    pic = 0.55 if montee else 0.35
    env = np.where(p < pic, (p / pic) ** 2, ((1 - p) / (1 - pic)) ** 1.6)
    return crete(y * env, -20 if doux else -15)


def pop(grave=False):
    d = 0.09
    tt = t(d)
    f0, f1 = (620, 330) if grave else (950, 520)
    y = sinus_glisse(f0, f1, d, 5) * np.exp(-tt / 0.025)
    y += passe_haut(rng.standard_normal(len(tt)), 3000) * np.exp(-tt / 0.004) * 0.15
    return crete(y, -17)


def clic():
    d = 0.03
    tt = t(d)
    y = passe_haut(rng.standard_normal(len(tt)), 2500) * np.exp(-tt / 0.003)
    y += np.sin(2 * np.pi * 2100 * tt) * np.exp(-tt / 0.008) * 0.5
    return crete(y, -18)


def tic():
    d = 0.02
    tt = t(d)
    y = np.sin(2 * np.pi * 3200 * tt) * np.exp(-tt / 0.003) + passe_haut(rng.standard_normal(len(tt)), 4000) * np.exp(-tt / 0.0015) * 0.4
    return crete(y, -24)


def tintement(doux=False):
    d = 0.9
    tt = t(d)
    y = sum(a * np.sin(2 * np.pi * f * tt) * np.exp(-tt / dec) for f, a, dec in [(1318.5, 1, 0.35), (1975.5, 0.45, 0.22), (2637, 0.2, 0.12)])
    y *= np.minimum(1, tt / 0.004)
    return crete(y, -24 if doux else -19)


SONS = {
    "impact": lambda: impact(),
    "impact-fort": lambda: impact(True),
    "souffle-descente": lambda: souffle(),
    "souffle-montee": lambda: souffle(montee=True),
    "souffle-doux": lambda: souffle(0.35, doux=True),
    "pop": lambda: pop(),
    "pop-grave": lambda: pop(True),
    "clic": clic,
    "tic": tic,
    "tintement": lambda: tintement(),
    "tintement-doux": lambda: tintement(True),
}


def main():
    a = argparse.ArgumentParser()
    a.add_argument("reperes")
    a.add_argument("sortie")
    a.add_argument("--duree", type=float, required=True)
    o = a.parse_args()
    reperes = json.load(open(o.reperes, encoding="utf8"))["reperes"]
    piste = np.zeros(int(o.duree * SR) + SR)
    cache = {}
    for r in reperes:
        if r["son"] not in cache:
            cache[r["son"]] = SONS[r["son"]]()
        s = cache[r["son"]] * r.get("gain", 1.0)
        k = int(r["t"] * SR)
        piste[k:k + len(s)] += s[: len(piste) - k]
    piste = np.clip(piste[: int(o.duree * SR)], -1, 1)
    with wave.open(o.sortie, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((piste * 32767).astype(np.int16).tobytes())
    print(f"{len(reperes)} effets -> {o.sortie}")


if __name__ == "__main__":
    main()
