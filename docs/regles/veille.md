---
role: Ce que la veille automatique ne voit pas et que Romain regarde lui-même, dans le Creative Center de TikTok.
---

# Veille : le regard manuel

La veille automatique suit les pubs Meta et les vidéos TikTok organiques. Elle ne voit ni les **pubs TikTok**, ni ce
qui monte sur TikTok en dehors de nos mots-clés. Le Creative Center les montre gratuitement, mais ne se collecte pas :
c'est un coup d'œil de dix minutes, pas une source de la commande quotidienne.

## Quand

Un lundi sur deux, le jour du rapport des pubs Meta (`quotidien.pubs_meta` dans `comptes/kairn/veille.yaml`). Les deux
se lisent ensemble : Meta dit quelles pubs durent, TikTok dit sur lesquelles on clique.

Il faut se connecter avec un compte TikTok, gratuit. Sans connexion, chaque page s'arrête à trois ou quatre lignes.

## Quoi, en dix minutes

| Durée | Page | Réglages | Ce qu'on cherche |
|--:|---|---|---|
| 3 min | [Top Ads France][fr] | secteurs Education et Apps, 30 jours, tri CTR | une accroche qu'on n'a pas encore vue |
| 3 min | [Top Ads États-Unis][us] | les mêmes | la même chose, pour le compte anglais |
| 2 min | [Hashtags France][hfr], puis [États-Unis][hus] | secteur Education, 30 jours | un hashtag à sonder |
| 2 min | noter | | trois trouvailles au plus |

Sur une pub, ouvrir « See analytics » : la courbe de CTR montre à quelle seconde les gens cliquent. Regarder ce qui se
passe à l'écran à ce moment-là, c'est l'information que Meta ne donne pas.

[fr]: https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en?period=30&region=FR
[us]: https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en?period=30&region=US
[hfr]: https://ads.tiktok.com/creative/creativeCenter/trends/hashtag?region=FR&period=30
[hus]: https://ads.tiktok.com/creative/creativeCenter/trends/hashtag?region=US&period=30

## Ce qu'on laisse de côté

- **Vidéos tendance** : classement tous sujets confondus, dominé par de très gros comptes, et sans la France (la page
  revient d'elle-même sur les États-Unis).
- **Créateurs** : affichés « Coming soon ».
- **Sons et mots-clés** : leurs pages renvoient à l'accueil ou aux hashtags.
- **Une pub qui plaît mais dont le CTR est dans le bas du classement** de son secteur : elle est là parce que
  l'annonceur a donné son accord, pas parce qu'elle marche.

## Où le noter

Une ligne par trouvaille dans `comptes/kairn/regards.md` : date, pays, lien, ce qui accroche, ce qu'on en ferait.
Romain peut aussi coller ses liens dans une session et laisser Claude écrire les lignes. Une séance sans trouvaille ne
s'écrit pas.

Ensuite, selon la trouvaille :

- un hashtag ou un mot-clé : Romain décide de le faire sonder par la découverte (`comptes/kairn/mots-cles.yaml`) ;
- une accroche : elle sert de départ à une couverture ou à un script, réécrite dans la langue du compte
  (`docs/regles/redaction.md`) ;
- une pub ne devient jamais une fiche de `savoir/` : on n'a ni ses vues, ni de quoi la comparer à son créateur.
