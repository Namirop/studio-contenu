"""Tableur du rejeu des critères gagnant v3 (PLAN-2026-12 §6.3), depuis le JSON de outils/rejouer-criteres.mjs.

    python outils/tableur-bascules.py <rejeu-criteres.json> <sortie.xlsx>

Gratuit, local. Les liens TikTok sont de vrais liens cliquables ; la colonne « Avis » est laissée vide
pour le jugement à l'œil de Romain.
"""

import json
import re
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.utils import get_column_letter

SURROGATES = re.compile("[\ud800-\udfff]")
GRAS = Font(bold=True)
ENTETE = PatternFill("solid", fgColor="E8E6E1")
LIEN = Font(color="1F5FAD", underline="single")


def feuille(classeur, titre, entetes, lignes, largeurs=None, liens=()):
    ws = classeur.create_sheet(titre)
    ws.append(entetes)
    for cellule in ws[1]:
        cellule.font = GRAS
        cellule.fill = ENTETE
        cellule.alignment = Alignment(wrap_text=True, vertical="top")
    for ligne in lignes:
        # Les légendes TikTok portent parfois des caractères de contrôle que le format xlsx refuse.
        ws.append([SURROGATES.sub("", ILLEGAL_CHARACTERS_RE.sub("", v)) if isinstance(v, str) else v for v in ligne])
    for col in liens:
        for rang in range(2, ws.max_row + 1):
            c = ws.cell(row=rang, column=col)
            if c.value:
                c.hyperlink = c.value
                c.font = LIEN
    for i, largeur in enumerate(largeurs or [], start=1):
        ws.column_dimensions[get_column_letter(i)].width = largeur
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    return ws


def pourcent(x):
    return None if x is None else round(x * 100, 2)


def arrondi(x, d=2):
    return None if x is None else round(x, d)


COLONNES_CONTENU = ["Créateur", "Lien", "Âge (j)", "Vues", "Base v3", "Voisins", "Ratio v3", "Lift ancien (10 voisins)",
                    "Enreg. ÷ vues (%)", "Partages ÷ vues (%)", "Statut banc", "Statut v3", "Hook", "Format", "Légende (début)"]
LARGEURS_CONTENU = [18, 48, 8, 11, 10, 8, 9, 11, 10, 10, 12, 18, 30, 22, 60]


def ligne_contenu(c):
    return [c["createur"], c["url"], c.get("jours"), c.get("vues"), arrondi(c.get("base"), 0), c.get("nBase"),
            arrondi(c.get("ratio")), arrondi(c.get("liftAncien")), pourcent(c.get("enreg")), pourcent(c.get("partages")),
            c.get("statutAncien"), c.get("statut"), c.get("hook"), c.get("format"), c.get("texte")]


def croise(ws_titre, classeur, croisement, libelle):
    lignes = []
    for l in croisement["lignes"]:
        cells = [croisement["cellules"][l].get(c, 0) for c in croisement["colonnes"]]
        lignes.append([l, *cells, sum(cells)])
    return feuille(classeur, ws_titre, [libelle, *croisement["colonnes"], "total"], lignes, [22] + [16] * (len(croisement["colonnes"]) + 1))


def exemples(classeur, titre, groupes):
    lignes = []
    for g in groupes:
        for c in g["exemples"]:
            lignes.append([g["sens"], g["total"], *ligne_contenu(c), None])
    return feuille(classeur, titre, ["Sens", "Contenus dans ce sens", *COLONNES_CONTENU, "Avis (à remplir)"], lignes,
                   [26, 10, *LARGEURS_CONTENU, 30], liens=(4,))


def principal(source, sortie):
    with open(source, encoding="utf-8") as f:
        r = json.load(f)
    wb = Workbook()
    lisez = wb.active
    lisez.title = "Lisez-moi"
    for texte in [
        "Rejeu des critères gagnant v3 — tableur des bascules",
        f"Graine du tirage : {r['graine']}. Jeu A : {r['jeuA']['classes']} contenus classés ; jeu B : {r['jeuB']['contenus']} contenus des comptes candidats.",
        "Exemples A : 20 contenus tirés au hasard pour chaque sens de bascule, statut du banc (réussite / flop / en attente) → statut v3.",
        "Exemples gagnant A et B : 20 par sens, ancien gagnant de la veille (×5 sur 10 voisins, sans plancher) → gagnant v3 (portée ou utilité).",
        "Colonne « Avis » : à remplir à l'œil (d'accord / pas d'accord). Les liens ouvrent la vidéo sur TikTok.",
        "Contenus A : les 582 classés avec leur statut ancien et v3, filtrables.",
        "Chiffres et lecture : comptes/kairn/banc/rapports/rejeu-criteres.md et rejeu-criteres-annexe.md.",
    ]:
        lisez.append([texte])
    lisez["A1"].font = Font(bold=True, size=13)
    lisez.column_dimensions["A"].width = 130

    croise("Bascules A", wb, r["basculesA"], "banc \\ v3")
    croise("Bascules gagnant A", wb, r["basculesGagnantA"], "ancien \\ v3")
    croise("Bascules B", wb, r["basculesB"], "banc \\ v3")
    croise("Bascules gagnant B", wb, r["basculesGagnantB"], "ancien \\ v3")
    exemples(wb, "Exemples A", r["exemplesA"])
    exemples(wb, "Exemples gagnant A", r["exemplesGagnantA"])
    exemples(wb, "Exemples gagnant B", r["exemplesGagnantB"])

    for nom, cle in [("Grille A", "grilleA"), ("Grille B", "grilleB")]:
        feuille(wb, nom, ["Base (voisins)", "Ratio", "Plancher", "Gagnants de portée", "Part des 2 premiers (%)", "Créateurs sans gagnant", "Créateurs"],
                [[g["taille"], g["ratio"], g["plancher"], g["gagnants"], pourcent(g["partTop2"]), g["createursSans"], g["createurs"]] for g in r[cle]],
                [12, 8, 10, 12, 14, 14, 10])

    feuille(wb, "Témoins", ["Origine", "Compte", "Lien", "Âge (j)", "Vues", "Vues ÷ abonnés", "Base v3", "Voisins", "Ratio v3", "Statut v3", "Base de la veille", "Vidéos de la base veille"],
            [[t["origine"], t["compte"], t["url"], t["jours"], t["vues"], arrondi(t["vuesParAbonne"], 1), arrondi(t["base"], 0), t["nBase"], arrondi(t["ratio"], 1), t["statut"],
              (t["baseVeille"] or {}).get("mediane"), (t["baseVeille"] or {}).get("videos")] for t in r["temoins"]],
            [22, 18, 48, 8, 11, 10, 10, 8, 9, 16, 12, 10], liens=(3,))

    feuille(wb, "Familles", ["Axe", "Famille", "Classés", "Évaluables v3", "Créateurs", "Mesurables", "Tient", "Gagnants v3", "Niveau avant", "Niveau lift v3", "Niveau statuts v3"],
            [[f["axe"], f["famille"], f["contenusClasses"], f["contenus"], f["createurs"], f["mesurables"], "oui" if f["tient"] else "non", f["gagnantsV3"], f["niveauAvant"], f["niveauLiftV3"], f["niveauStatutsV3"]]
             for f in r["familles"] + [{**v, "famille": v["famille"] + " (variante)"} for v in r["famillesVariante"] if v["famille"] == "hors-camera"]],
            [10, 22, 9, 11, 10, 11, 7, 11, 14, 14, 16])

    feuille(wb, "Patterns", ["Champ", "Valeur", "Niveau avant", "Niveau lift v3", "Niveau statuts v3", "Change"],
            [[p["champ"], p["valeur"], p["avant"], p["liftV3"], p["statutsV3"], "oui" if p["avant"] != p["liftV3"] or p["avant"] != p["statutsV3"] else ""] for p in r["patterns"]],
            [14, 50, 14, 14, 16, 8])

    feuille(wb, "Contenus A", COLONNES_CONTENU, [ligne_contenu(c) for c in r["contenusA"]], LARGEURS_CONTENU, liens=(2,))
    wb.save(sortie)
    print(f"Tableur : {sortie}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage : python outils/tableur-bascules.py <rejeu-criteres.json> <sortie.xlsx>")
    principal(sys.argv[1], sys.argv[2])
