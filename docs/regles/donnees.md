---
role: Classes de données du studio, ce que git suit, ce qui part en sauvegarde.
---

# Données

## Quatre classes

| Classe | Règle | Exemples |
|---|---|---|
| jetable | supprimable sans préavis | rendus intermédiaires, journaux d'essai |
| régénérable gratuitement | une commande locale la refait | `node_modules`, polices, modèles téléchargés |
| régénérable en payant | la refaire coûte des appels | collectes brutes, caches des modèles |
| irremplaçable | aucune commande ne la refait | rushs, sorties publiées, registre des posts |

L'irremplaçable léger (registres, relevés, sujets, bilans) est suivi par git. L'irremplaçable lourd et
le régénérable payant restent hors git et partent en sauvegarde.

## Ce que git ne suit pas

- les secrets : tout fichier `.env`, seuls les `.env.example` sont suivis ;
- les médias de montage restés dans `kairn/` (vidéos, audio, inspirations) et les polices ;
- les photos perso (`comptes/*/photos-perso/`, mode d'emploi excepté) ;
- les dépendances et les caches ;
- `donnees/`, sauf son `README.md`.

Le détail est dans `.gitignore`, rangé en blocs qui disent pourquoi. Aucun fichier suivi ne dépasse
5 Mo.

## Dossier `donnees/`

Données lourdes : `sorties/` (carrousels rendus, par compte), `medias/` (couvertures préparées, clips sources),
`assets/` (banque de captures de l'app), `banc/` (données du banc hors livrables), `brut/` (collectes et analyses),
`journaux/` (passages de la commande quotidienne), `a-publier/` (carrousels prêts à programmer, copiés des sorties par
`moteur/outils/livrer.mjs`), `cache-images/` (recherches d'images), `relecture/` (registre des cas jugés du tri,
`docs/regles/relecture.md`). Chaque sous-dossier porte un fichier `CLASSE` qui contient un des quatre mots : `jetable`,
`regenerable-gratuit`, `regenerable-payant`, `irremplacable`.
`npm run donnees:check` refuse un sous-dossier sans classe valide (`moteur/outils/donnees-check.mjs`).

## Sauvegarde

`npm run sauvegarde -- --vers <dossier>` copie hors du disque l'irremplaçable et le régénérable en
payant ; `--a-blanc` liste ce qui partirait sans rien copier. La liste des dossiers est
`A_SAUVEGARDER` dans `moteur/lib/chemins.mjs` ; dans `donnees/`, la classe de chaque sous-dossier
décide. La copie se fait sans purge : un fichier supprimé dans le studio reste dans la sauvegarde.
La destination est le disque dur externe de Romain.
