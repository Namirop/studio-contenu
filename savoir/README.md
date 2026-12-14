Base de savoir partagée entre comptes : fiches de contenus gagnants et leurs index, écrites par `moteur/savoir/`,
jamais à la main. Contrôle : `npm run savoir:check` à la racine du studio.

## Fiches série

Une recette = même créateur, même cible, même étiquette de hook et même étiquette de structure (étiquettes fines de la
grille, pas leurs familles ; « autre » n'est pas une recette). Ses deux premiers gagnants ont chacun leur fiche. À partir
du suivant, le gagnant ajoute un relevé (chiffres, accroche, lien) à `serie-<créateur>-….md`, sans déroulé. Une fiche
déjà écrite n'est jamais fondue dans une série. Code : `moteur/savoir/serie.mjs`.

## Réécrire une fiche

La matière de chaque fiche de la veille (transcription, commentaires, jugement) est gardée dans
`donnees/brut/tiktok/matieres/`, ses images dans `donnees/brut/tiktok/fiches-images/` ; celle de la grosse passe est dans
`donnees/banc/`. Quand une consigne ou un modèle change, les fiches se réécrivent sans rien repayer :

```bash
npm run savoir:refaire -- --ids <id,id>          # ces fiches
npm run savoir:refaire -- --depuis 2026-12-13    # les fiches vues ce jour-là ou après
npm run savoir:refaire -- --tout --dry-run       # liste sans rien écrire
```

Les relevés, la cible et le jugement ne bougent pas. Une fiche sans matière est laissée telle quelle et signalée.
