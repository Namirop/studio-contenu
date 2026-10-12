"""Détection de musique de fond sous la voix, par séparation voix / accompagnement (demucs htdemucs, CPU).

Usage : python separer-musique.py <sortie.jsonl> <duree_max_s> <id=fichier> [<id=fichier> ...]
Écrit une ligne JSON par fichier (reprenable : les ids déjà présents dans la sortie sont ignorés).

Mesures (dBFS, fenêtres de 0,5 s) :
  voix_db      niveau de la voix (médiane des fenêtres où la voix est active)
  acc_db       niveau de l'accompagnement (batterie + basse + autres) sur ces mêmes fenêtres
  rel_db       acc_db - voix_db  (0 = musique aussi forte que la voix ; -30 = quasi inaudible)
  acc_actif    part des fenêtres où l'accompagnement dépasse -45 dBFS
  rel_hook_db  idem sur les 3 premières secondes
"""
import json, subprocess, sys, os, warnings
warnings.filterwarnings("ignore")
import numpy as np, torch
from demucs.pretrained import get_model
from demucs.apply import apply_model

SR = 44100

def charger(chemin, duree):
    cmd = ["ffmpeg", "-v", "error", "-i", chemin, "-t", str(duree), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"]
    brut = subprocess.run(cmd, capture_output=True, check=True).stdout
    a = np.frombuffer(brut, dtype=np.float32).reshape(-1, 2).T.copy()
    return a

def db(x):
    return 20 * np.log10(max(float(x), 1e-6))

def fenetres(sig, pas=SR // 2):
    mono = sig.mean(axis=0) if sig.ndim == 2 else sig
    n = len(mono) // pas
    return np.array([np.sqrt(np.mean(mono[i * pas:(i + 1) * pas] ** 2)) for i in range(n)])

def mesurer(model, chemin, duree):
    mix = charger(chemin, duree)
    if mix.shape[1] < SR:
        return {"erreur": "audio trop court"}
    ref = mix.mean(axis=0)
    t = torch.from_numpy(mix)
    m, s = t.mean(0).mean(), t.mean(0).std() + 1e-8
    with torch.no_grad():
        src = apply_model(model, ((t - m) / s)[None], device="cpu", split=True, overlap=0.1, progress=False)[0] * s + m
    noms = model.sources
    voc = src[noms.index("vocals")].numpy()
    acc = sum(src[i].numpy() for i, nom in enumerate(noms) if nom != "vocals")
    fv, fa = fenetres(voc), fenetres(acc)
    actif = fv > fv.max() * 0.1 if len(fv) and fv.max() > 0 else np.zeros(len(fv), bool)
    if actif.sum() < 2:
        actif = np.ones(len(fv), bool)
    voix_db = db(np.median(fv[actif]))
    acc_db = db(np.median(fa[actif]))
    k = min(6, len(fv))
    av = actif[:k] if actif[:k].any() else np.ones(k, bool)
    return {
        "duree_analysee_s": round(mix.shape[1] / SR, 1),
        "voix_db": round(voix_db, 1), "acc_db": round(acc_db, 1), "rel_db": round(acc_db - voix_db, 1),
        "acc_actif": round(float(np.mean([db(x) > -45 for x in fa])), 2),
        "rel_hook_db": round(db(np.median(fa[:k][av])) - db(np.median(fv[:k][av])), 1),
        "acc_hook_db": round(db(np.median(fa[:k])), 1),
    }

if __name__ == "__main__":
    sortie, duree, paires = sys.argv[1], float(sys.argv[2]), sys.argv[3:]
    deja = set()
    if os.path.exists(sortie):
        deja = {json.loads(l)["id"] for l in open(sortie, encoding="utf8") if l.strip()}
    torch.set_num_threads(max(1, (os.cpu_count() or 4) - 2))
    model = get_model("htdemucs"); model.eval()
    with open(sortie, "a", encoding="utf8") as f:
        for p in paires:
            id_, chemin = p.split("=", 1)
            if id_ in deja:
                continue
            try:
                r = mesurer(model, chemin, duree)
            except Exception as e:
                r = {"erreur": str(e)[:200]}
            f.write(json.dumps({"id": id_, **r}, ensure_ascii=False) + "\n"); f.flush()
