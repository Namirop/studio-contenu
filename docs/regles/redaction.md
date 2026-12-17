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
| une tournure qu'aucun Français n'écrirait | « pèse sur le long terme » | « c'est ce qui fait que ça reste » |
| une phrase coupée en deux par deux-points | « Le mot ne sort pas à l'oral : 4 erreurs » | « Pourquoi le mot d'anglais ne vient pas quand tu parles » |

## Une couverture se comprend seule

- En deux secondes, quelqu'un qui ne connaît pas le compte sait de quoi elle parle : l'anglais, un
  livre, un tuto, des vidéos enregistrées. Le sujet est nommé dans la phrase.
- Pour une cible qui apprend une langue, la langue est nommée.
- C'est une phrase ou une promesse claire, sobre, affirmative, comme un titre d'article. Pas un
  intertitre (« L'illusion de… »), pas un fragment suivi de « : 4 erreurs ».
- Environ 10 mots au plus. Elle ne promet rien que les 4 points ne tiennent.
- La clarté passe avant la brièveté : une couverture trop courte devient une énigme.
- Sur un même compte, le même moule (« Pourquoi… », « 4 … », « Comment… ») ne revient pas deux fois
  le même jour. C'est la seule contrainte de variété.
- Avant de la montrer, la relire comme si elle arrivait dans un fil sans rien connaître du compte.
  Si on ne sait pas de quoi elle parle, on la réécrit.

Repères : nos deux meilleurs posts français, « Quoi faire après un cours pour ne pas l'oublier » et
« Pourquoi tu oublies ce que tu as révisé, et ce qui reste vraiment ».

| Se comprend seule | Ne se comprend pas seule, ou hors registre |
|---|---|
| « Pourquoi tu oublies un livre en quelques semaines » | « 4 erreurs qui effacent les livres que tu adores » |
| « Surligner un livre ne t'aide presque pas à le retenir » | « L'illusion du surligneur » |
| « 4 façons d'utiliser l'IA sans rien apprendre » | « L'IA et ta mémoire : 4 erreurs » |
| « Pourquoi tu oublies les mots d'anglais que tu viens d'apprendre » | « 4 erreurs qui te font reperdre tes mots » |
| « Your high school Spanish isn't gone » | « The Spanish paradox » |
| « Why tutorials feel like learning » | « Tutorials: 4 mistakes » |

Un titre de slide suit le même principe : il se comprend seul et nomme son objet (le livre, l'IA,
l'image). Pas de pronom sans antécédent.

Une couverture « Comment… » ou « How to… » promet une méthode : les titres de ses slides sont des
gestes à faire, pas des erreurs. « Espace tes séances si ton départ est loin. », pas « Tu t'y mets
tous les jours jusqu'au départ. » ; « Retell it from memory, book closed. », pas « You never try to
retell it from memory. ». Les autres couvertures (« 4 erreurs… », « Pourquoi… ») gardent des titres
qui disent l'erreur.

Une même tournure d'amorce (« Dans une étude sur du vocabulaire », « In a study on vocab ») ne
revient ni deux fois dans un carrousel, ni d'un post au suivant sur un compte : on dit plutôt ce que
l'étude a fait apprendre (des mots de swahili, des cartes de vocabulaire, des paires de mots).

## Registre

Il vaut pour la couverture, les slides et la légende.

- Un français écrit, simple et direct, comme un bon article grand public. Le registre parlé n'est
  admis nulle part.
- On s'adresse au lecteur, avec « tu » quand c'est naturel. « Tu » ne s'élide jamais : ni « t'as »,
  ni « t'es », ni « t'hésites », ni « t'en » pour « tu en » (« tu en retrouves combien »). « T' »
  pour « te » reste normal (« il t'en reste », « ça t'apprend »).
- La négation garde son « ne ». Pas de « truc », pas d'oral appuyé.
- Pas de complicité forcée (« on a tous », « we've all », « of course you get it ») ni de geste
  mignon (« raconte-le à ta cuisine vide », « to your dog »).
- La limite d'une étude se dit à plat (« L'étude portait sur… »), sans clin d'œil.
- Aucun tiret cadratin « — » ni demi-cadratin « – » : une virgule, un point ou deux-points à la place.
- Le reste de la voix (ni point d'exclamation ni emoji, aucun chiffre hors bibliographie, mots à
  employer et à éviter par cible) est dans les fichiers de voix du compte.

## Où la règle est portée

- `comptes/kairn/voix/regles-redaction.fr.md` et `comptes/kairn/voix/regles-redaction.en.md` : le
  modèle de rédaction les reçoit en entier (`moteur/carrousels/redaction.mjs`).
- `comptes/kairn/voix/regles-science.md` : structure du type science, slide produit, dernière slide.
- `comptes/kairn/compte.yaml` : la voix de chaque cible (lecteur, scènes, mots à employer et à éviter).
- `moteur/carrousels/references.mjs` (`tournuresInterdites`) refuse, sur les slides science et la
  légende, un tiret « — » ou « – », « t'as », « t'es », « t'hésites » et les autres « tu » élidés
  courants, « t'en » pour « tu en » et « truc ».
- Aucun contrôle automatique ne repère un calque ni le reste du registre. La garde reste la relecture
  de Romain avant publication.
