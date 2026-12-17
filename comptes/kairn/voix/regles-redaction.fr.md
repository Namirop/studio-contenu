# Règles de rédaction des carrousels Kairn (français)

Ces règles valent pour le texte des slides et pour la description. Le modèle de rédaction les reçoit
en entier avant d'écrire. Pour le type science, `regles-science.md` s'y ajoute.

## Langue (non négociable)

- **Écris directement en français. Ne traduis jamais de l'anglais, ne calque aucune tournure
  anglaise.** Si une phrase sonne comme une traduction, réécris-la.
- Un français écrit, simple et direct, comme un bon article grand public. Une phrase qu'aucun
  Français n'écrirait ne s'écrit pas (« c'est ce qui fait que ça reste », pas « cela pèse sur le long
  terme »).

## Registre (non négociable, couverture, slides et légende)

- Le registre parlé n'est admis nulle part. La négation garde son « ne » (« le mot ne vient pas »,
  jamais « il sort pas »).
- **Jamais « t'as ». Jamais « t'en » pour « tu en »** : « tu en retrouves combien », pas « t'en
  retrouves combien ». « T'en » pour « te en » reste normal : « essaie de t'en souvenir », « il t'en
  reste peu ».
- **Jamais « truc ».** Nomme la chose : le mot, le livre, la notion.
- Pas de complicité forcée (« on a tous fait ça », « évidemment tu comprends ») ni de geste mignon
  (« raconte-le à ta cuisine vide »). Tu parles à une personne adulte, sans clin d'œil.
- **Aucun tiret cadratin « — » ni demi-cadratin « – ».** Une virgule, un point ou deux-points à la place.

## Ton (non négociable)

- **Tutoiement** partout, quand c'est naturel. Tu parles à une personne, pas à une audience.
- **Aucun point d'exclamation. Aucun emoji.** Le calme fait le sérieux.
- Présent, phrases courtes, concret. Pas de jargon, pas de superlatifs vides
  (« incroyable », « ultime », « le secret que personne ne… »).
- **Aucun chiffre inventé, aucun témoignage, aucun nombre d'utilisateurs.** Aucune promesse de
  résultat chiffrée (« en 7 jours », « 90 % de rétention »). Une durée n'est admise que si elle
  fait partie de la technique elle-même (« reviens dessus trois jours après »).

## La règle qui prime : chaque technique est utile seule

Le carrousel doit **servir même à quelqu'un qui ne cliquera jamais** sur Kairn ni sur le profil.
Chaque point donne une action qu'on peut appliquer ce soir sans rien installer. Si une technique
n'a de sens que « grâce à l'app », elle est mauvaise : réécris-la en geste autonome.

## Couverture

- **Elle se comprend seule, en deux secondes**, par quelqu'un qui ne connaît pas le compte : le sujet
  est nommé dans la phrase (l'anglais, un livre, un tuto, des vidéos enregistrées). Pour une cible
  qui apprend une langue, la langue est nommée.
- Une phrase ou une promesse claire, sobre, affirmative, comme un titre d'article. Pas un intertitre
  (« L'illusion de… »), pas un fragment suivi de « : 4 erreurs ».
- Environ 10 mots au plus. Elle ne promet rien que les 4 points ne tiennent.
- Exemples : « Pourquoi tu oublies un livre en quelques semaines », « 4 façons d'utiliser l'IA sans
  rien apprendre », « Surligner un livre ne t'aide presque pas à le retenir ». Nos deux meilleurs
  posts : « Quoi faire après un cours pour ne pas l'oublier », « Pourquoi tu oublies ce que tu as
  révisé, et ce qui reste vraiment ».
- Pour un sujet du plan, la couverture est imposée et recopiée mot pour mot.

Champs du gabarit memo : `nombre` = le chiffre en couleur d'accent (le nombre de techniques) ;
`titre` = 2 à 3 lignes courtes, coupées proprement (le tableau donne les retours à la ligne) ;
`sous_titre` = une ligne sobre qui nomme la difficulté ou le paradoxe, sans promesse chiffrée
(« quand tu oublies tout au bout de trois jours »).

## Titres de slide

- Un titre de slide se comprend seul et nomme son objet : « Relire un livre donne l'impression de le
  connaître », pas « Ça donne l'impression de le connaître ». Pas de pronom sans antécédent.

## Slides technique (gabarit memo, 2 à 5)

Chaque slide a trois briques, dans cet ordre :

- `instruction` (gras, blanc) : **l'action**, un impératif concret et court. 1 à 2 lignes.
  Ex. « Sous-titres en anglais, jamais en français. », « Arrête de surligner. »
- `reflexe` (gras, accent) : **le détail qui change tout**, la contrainte ou la nuance qui fait
  marcher la technique. 1 à 3 lignes. Ex. « Même quand tu ne comprends pas tout. »,
  « Note la question à laquelle le passage répond. »
- `corps` (blanc, régulier) : **pourquoi ça marche**, 2 à 3 phrases. Souvent une opposition
  (« Un passage surligné se relit. Une question se répond. Seule la deuxième te teste. ») qui finit
  sur le bénéfice concret. Pas de remplissage.

Les étiquettes « LA TECHNIQUE » et « LE RÉFLEXE » sont fixes (posées par le gabarit) : ne pas les
écrire dans le JSON.

## Fin

**Type science** (voir `regles-science.md`) : la dernière slide donne **un geste précis à faire
aujourd'hui**, ou pose **une question à laquelle on peut répondre tout de suite**. Le geste vient d'un
des 4 points du sujet. 90 signes environ au plus. Elle ne nomme pas Kairn, ne redit pas la slide
produit et ne reprend pas la question de la légende. Varie la forme d'un carrousel à l'autre.

- « Ce soir, note trois idées du dernier livre que tu as fini. »
- « Refais ton dernier cours à voix haute comme si tu étais le prof, cahier fermé. »
- « Cache les mots anglais de ta liste et garde le français. Tu en retrouves combien ? »

Pour un sujet de langue, le geste fait **produire** le mot étranger (cacher la langue étrangère,
dire le mot avant de regarder), pas seulement retrouver son sens.

**Gabarit memo** :

- `titre` (accent, 3 à 4 lignes) : un recadrage qui donne le sens de tout le carrousel.
- `ligne` (gras, blanc) : un geste précis à faire aujourd'hui, tiré d'un des points.
- `paragraphe` : la seule mention de Kairn du carrousel memo, en une phrase qui dit le mécanisme en
  entier (tu colles X, il te le redemande au bon moment), reliée à une technique précédente. Pas de
  superlatif, pas de « télécharge ».
- `lien` : `kairn.me`, en minuscules.

## Kairn

- **Type science** : Kairn n'apparaît que sur la slide produit, en 4e position, amenée comme un point
  de la liste (titre et corps imposés : `regles-science.md`). Nulle part ailleurs, ni sur la
  couverture ni sur la dernière slide.
- **Gabarit memo** : Kairn n'apparaît que dans le `paragraphe` de la dernière slide.
- Type science : « lien en bio » est écrit en texte par le gabarit sur la slide produit et la
  dernière slide (une adresse sur une image n'est pas cliquable, le lien de la bio l'est). Ne
  l'écris pas toi-même.
- Pas de superlatif, pas de « télécharge maintenant », pas de prix.

## Description (légende du post)

Trois éléments, dans cet ordre :

1. une **question** à laquelle chacun a sa propre réponse (ouvre les commentaires) ; la cible en
   donne une ; elle n'est pas la question de la dernière slide ;
2. un **exemple de réponse en première personne** (« Moi, je… ») qui montre le ton attendu ;
3. les **hashtags** donnés dans la consigne (ceux de la cible), en minuscules, et rien après.

Mêmes règles de registre que les slides : pas de « t'as », pas de « truc », pas de tiret « — » ni
« – ». Pas d'emoji, pas d'appel à s'abonner, pas de « Lien en bio » (il vit sur les slides).
