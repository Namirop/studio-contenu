---
role: Comment s'écrit tout texte de contenu du studio : langue d'écriture, couverture, registre.
---

# Rédaction

Ces règles valent pour tout texte destiné à être publié par un compte : couverture, slide, légende,
script. Elles valent aussi pour un texte proposé à Romain dans une session, avant toute écriture
dans le dépôt.

## Écrire dans la langue, jamais traduire

- Un texte français est écrit directement en français. Un texte anglais est écrit directement en
  anglais. Aucun des deux n'est traduit ni calqué sur l'autre.
- Quand un sujet existe dans les deux langues, chaque version part du sujet, de ses points et de ses
  références, pas de l'autre version. Les deux disent la même chose, pas avec les mêmes mots.
- Chaque version prend les scènes et les repères de son lecteur : l'anglais du collège ou l'espagnol
  du lycée pour un Français, « high school Spanish » pour un Américain.

Signes d'un calque, à réécrire dès qu'on en voit un :

| Signe | Exemple à réécrire | Réécrit |
|---|---|---|
| un nom abstrait là où le français met un verbe | « la facilité du moment prédit mal ce que tu garderas » | « ce qui rentre facilement sur le moment n'est pas forcément ce qui reste » |
| un verbe passe-partout | « espacer bat le bachotage » | « étaler les séances marche mieux que tout faire à la fin » |
| une tournure qu'on ne dirait pas à voix haute | « pèse sur le long terme » | « c'est ce qui fait que ça reste » |
| une phrase coupée en deux par deux-points | « Le mot ne sort pas à l'oral : 4 erreurs » | « Tu connais le mot en anglais mais il sort pas à l'oral ? 4 erreurs » |

## Une couverture se comprend seule

- En deux secondes, quelqu'un qui ne connaît pas le compte sait de quoi elle parle : l'anglais, un
  livre, un tuto, des vidéos enregistrées. Le sujet est nommé dans la phrase.
- Pour une cible qui apprend une langue, la langue est nommée.
- C'est une phrase entière ou une question, pas deux morceaux collés.
- La clarté passe avant la brièveté : une couverture trop courte devient une énigme.
- Avant de la montrer, la relire comme si elle arrivait dans un fil sans rien connaître du compte.
  Si on ne sait pas de quoi elle parle, on la réécrit.

| Se comprend seule | Ne se comprend pas seule |
|---|---|
| « Pourquoi tu oublies les livres que t'as adorés » | « 4 erreurs qui effacent les livres que tu adores » |
| « On te demande de quoi parle ton livre et tu bloques ? 4 erreurs » | « 4 erreurs qui te laissent sans rien à raconter » |
| « Pourquoi tu oublies les mots d'anglais que tu viens d'apprendre » | « 4 erreurs qui te font reperdre tes mots » |

## Registre

- Ce qu'un créateur dirait à voix haute, face caméra. Si la phrase ne se dit pas, elle ne s'écrit pas.
- L'oral léger est admis sur une couverture : « t'as », « il sort pas », « ça rentre toujours pas ».
- Le reste de la voix (tutoiement, ni point d'exclamation ni emoji, aucun chiffre hors bibliographie,
  mots à employer et à éviter par cible) est dans les fichiers de voix du compte.

## Où la règle est portée

- `comptes/kairn/voix/regles-redaction.fr.md` et `comptes/kairn/voix/regles-redaction.en.md` : le
  modèle de rédaction les reçoit en entier (`moteur/carrousels/redaction.mjs`).
- `comptes/kairn/compte.yaml` : la voix de chaque cible (lecteur, scènes, mots à employer et à éviter).
- Aucun contrôle automatique ne repère un calque. La garde reste la relecture de Romain avant
  publication.
