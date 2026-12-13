"""Tableau de validation du tri par cible du banc d'essai des mots-clés (outils/banc-motscles.mjs).

    python outils/tableur-banc.py ecrire <echantillon.json> <sortie.xlsx> <cible,cible,...>
    python outils/tableur-banc.py lire <rempli.xlsx> <avis.json>

« ecrire » prépare le tableau (lien cliquable, légende, colonne « Cible » à liste déroulante) ; « lire » relit
l'avis de Romain en JSON id → {cibles, incertain}, pour `banc-motscles.mjs comparer`. Une case peut porter deux
cibles séparées par « - », la première prioritaire, et « (u) » quand Romain n'est pas sûr.
"""

import json
import re
import sys
import unicodedata

from openpyxl import Workbook, load_workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

NETTOYER = lambda v: re.sub("[\ud800-\udfff]", "", ILLEGAL_CHARACTERS_RE.sub("", v)) if isinstance(v, str) else v


def ecrire(source, sortie, cibles):
    with open(source, encoding="utf-8") as f:
        lignes = json.load(f)
    wb = Workbook()
    ws = wb.active
    ws.title = "Tri à valider"
    ws.append(["id", "Lien", "Créateur", "Mot-clé", "Légende", "Cible (à remplir)", "Ce que le tri a vu", "Étape qui a décidé"])
    for c in ws[1]:
        c.font = Font(bold=True)
        c.fill = PatternFill("solid", fgColor="E8E6E1")
    for l in lignes:
        ws.append([NETTOYER(x) for x in [l["id"], l["lien"], l["createur"], l["motcle"], l["legende"], None, l.get("vu"), l.get("etape")]])
    for r in range(2, ws.max_row + 1):
        ws.cell(row=r, column=2).hyperlink = ws.cell(row=r, column=2).value
        ws.cell(row=r, column=2).font = Font(color="1F5FAD", underline="single")
        ws.cell(row=r, column=5).alignment = Alignment(wrap_text=True, vertical="top")
    dv = DataValidation(type="list", formula1='"' + ",".join(cibles) + '"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"F2:F{ws.max_row}")
    for col, w in zip("ABCDEFGH", [22, 48, 18, 26, 80, 18, 24, 18]):
        ws.column_dimensions[col].width = w
    ws.column_dimensions["A"].hidden = True
    ws.freeze_panes = "A2"
    wb.save(sortie)
    print(f"Tableau : {sortie} ({len(lignes)} lignes)")


def sans_accents(v):
    return unicodedata.normalize("NFD", v).encode("ascii", "ignore").decode()


def avis_case(v):
    """« lecteurs - étudiants (u) » → {"cibles": ["lecteurs", "etudiants"], "incertain": True}."""
    incertain = bool(re.search(r"\(u\)", v, re.I))
    texte = sans_accents(re.sub(r"\(u\)", "", v, flags=re.I)).lower()
    return {"cibles": [c.strip() for c in re.split(r"\s*-\s+|\s+-\s*|/|,", texte) if c.strip()], "incertain": incertain}


def lire(source, sortie):
    ws = load_workbook(source).active
    avis = {str(r[0]): avis_case(r[5]) for r in ws.iter_rows(min_row=2, values_only=True) if r[0] and r[5] and r[5].strip()}
    with open(sortie, "w", encoding="utf-8") as f:
        json.dump(avis, f, ensure_ascii=False, indent=1)
    print(f"Avis : {len(avis)} lignes remplies, écrit dans {sortie}")


if __name__ == "__main__":
    if len(sys.argv) >= 5 and sys.argv[1] == "ecrire":
        ecrire(sys.argv[2], sys.argv[3], sys.argv[4].split(","))
    elif len(sys.argv) == 4 and sys.argv[1] == "lire":
        lire(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
