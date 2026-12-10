# Arbitrage T4 — vérification post-émission des catégories

Méthode (décidée à l'Arrêt A) : les 3 candidats étiquettent, Romain confirme les accords en bloc et
arbitre les désaccords. Source des désaccords : `verif-t4.md` (lignes ⚠).

## Résultat

- **237 commentaires** classés par les 3 candidats.
- **139 accords complets** des 3 (59 %) — confirmés en bloc.
- **98 désaccords** arbitrés.

## Exactitude par candidat (sur la vérité terrain arbitrée)

| Candidat | Exactitude | Faux « question_app » | Coût réel (8 contenus) |
|---|---|---|---|
| **gemini-flash** (Flex) | **93 %** | **0** | 0,04 $ |
| luna | 90 % | — | ~0,00 $ |
| haiku (réf.) | 65 % | **24** | 0,03 $ |

## Verdict — **gemini-flash (Flex)**

- **haiku** (la référence) surclasse mal : 65 % d'exactitude et surtout **24 faux « question_app »** — il prend
  pour des questions sur l'app des commentaires qui n'en sont pas. Or `question_app` est le **signal de niche
  le plus précieux** (les gens qui cherchent l'app) : le polluer le rend inutilisable. Éliminé de fait.
- **gemini-flash** : le plus exact (93 %) et **0 faux « question_app »** — signal propre.
- luna (90 %) est très proche et moins cher, mais l'écart de coût sur la grosse passe est **< 2 $** →
  règle §8 « le plus fiable » → **gemini-flash**.

Retenu pour T4 : **`google/gemini-3.7-flash`** (palier Flex), secours possible luna (robuste, 7 fournisseurs).
