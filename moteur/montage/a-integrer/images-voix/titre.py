"""Titre fixe du hook v2 : image PNG transparente 1080x1920 à superposer à la vidéo (ffmpeg overlay).

Usage : python titre.py '<json>'
Entrée (JSON) : { sortie, largeur, hauteur, texte, largeurMax (px), police (fichier .ttf), cap (hauteur des capitales en px),
                  interligne (écart entre deux lignes, en fraction de la hauteur des capitales), couleur "#RRGGBB",
                  contour (px, 0 = aucun), couleurContour, margeV (haut du bloc, bandeau compris),
                  bandeau: null | { couleur "#RRGGBB", alpha 0-1, padX, padY, rayon } }
Le texte tient sur UNE ligne s'il y rentre (largeurMax) ; sinon il est coupé en DEUX lignes les plus égales possible
(la 1re ligne ne finit jamais sur ? ! :), chaque ligne centrée sur l'autre.
Sortie (stdout, JSON) : { lignes, x, y, largeur, hauteur, bases } du bloc dessiné.
Dessin sur-échantillonné x3 puis réduit : bords lisses, coins arrondis nets.
"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

S = 3


def rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def decouper(texte, font, largeur_max):
    """Une ligne si possible, sinon deux lignes équilibrées (en largeur réelle). Rend (lignes, largeur max d'une ligne)."""
    texte = " ".join(texte.upper().split())
    if font.getlength(texte) <= largeur_max:
        return [texte], font.getlength(texte)
    mots = texte.split(" ")
    meilleur = None
    for i in range(1, len(mots)):
        if mots[i - 1][-1] in "?!:":
            continue
        a, b = " ".join(mots[:i]), " ".join(mots[i:])
        pire = max(font.getlength(a), font.getlength(b))
        if meilleur is None or pire < meilleur[0]:
            meilleur = (pire, [a, b])
    if meilleur is None:  # un seul mot trop long ou ponctuation partout : coupe au milieu des mots
        i = len(mots) // 2 or 1
        a, b = " ".join(mots[:i]), " ".join(mots[i:])
        meilleur = (max(font.getlength(a), font.getlength(b)), [a, b])
    return meilleur[1], meilleur[0]


def main(p):
    W, H = p["largeur"], p["hauteur"]
    cap = p["cap"]
    # Taille de police telle que la hauteur des capitales (H) vaut `cap` px
    ref = ImageFont.truetype(p["police"], 1000)
    bb = ref.getbbox("H", anchor="ls")
    cap_ratio = (-bb[1]) / 1000
    taille = cap * S / cap_ratio
    font = ImageFont.truetype(p["police"], round(taille))
    contour = p.get("contour", 0) * S
    b = p.get("bandeau")
    padx = (b["padX"] * S if b else 0) + contour
    pady = (b["padY"] * S if b else 0) + contour
    lignes, bloc_l = decouper(p["texte"], font, (p["largeurMax"] - 2 * padx / S) * S)
    gap = p["interligne"] * cap * S
    capS = cap * S
    largeurs = [font.getlength(l) for l in lignes]
    bloc_h = len(lignes) * capS + (len(lignes) - 1) * gap
    box_w, box_h = bloc_l + 2 * padx, bloc_h + 2 * pady
    x0 = (W * S - box_w) / 2
    y0 = p["margeV"] * S
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if b:
        d.rounded_rectangle([x0, y0, x0 + box_w, y0 + box_h], radius=b["rayon"] * S, fill=rgb(b["couleur"]) + (round(255 * b["alpha"]),))
    bases = []
    for i, ligne in enumerate(lignes):
        base = y0 + pady + capS * (i + 1) + gap * i
        x = (W * S - largeurs[i]) / 2
        d.text((x, base), ligne, font=font, fill=rgb(p["couleur"]) + (255,), anchor="ls",
               stroke_width=round(contour), stroke_fill=rgb(p.get("couleurContour", "#000000")) + (255,))
        bases.append(round(base / S))
    img = img.resize((W, H), Image.LANCZOS)
    img.save(p["sortie"])
    print(json.dumps({"lignes": lignes, "x": round(x0 / S), "y": round(y0 / S), "largeur": round(box_w / S), "hauteur": round(box_h / S), "bases": bases}))


if __name__ == "__main__":
    main(json.loads(sys.argv[1]))
