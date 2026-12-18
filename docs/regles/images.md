---
role: Comment le générateur choisit seul les images d'un carrousel science en DA b, sans relecture.
---

# Images des carrousels (DA b)

Le choix doit être bon sans que personne ne le relise. Il est porté par `moteur/carrousels/choix-b.mjs`
(`node moteur/carrousel.mjs images <dossier>` ou `refaire <dossier>`), réglé dans
`moteur/carrousels/config.json` (section `images.b`) et `moteur/modeles.json`.

## Les étapes

| Étape | Modèle (`modeles.json`) | Code |
|---|---|---|
| Trois idées par slide, puis la plus évidente | `carrousel-idees` : Opus | `moteur/carrousels/idees.mjs` |
| Premier tri des photos d'une recherche | `carrousel-classement` : Haiku | `moteur/carrousels/classement.mjs` |
| Choix final, toutes les slides, contre le titre | `carrousel-choix` : Opus | `moteur/carrousels/classement.mjs` |
| Test à l'aveugle | `carrousel-aveugle` : Sonnet | `moteur/carrousels/aveugle.mjs` |
| Contrôle de la slide rendue | `carrousel-controle` : Opus | `moteur/carrousels/controle-rendu.mjs` |

1. **Idées.** Le modèle lit tout le carrousel et propose trois idées par slide, de natures
   différentes : une photo d'un objet ou d'un geste précis, une image construite, une archive ou un
   cerveau quand le sujet s'y prête (sinon une deuxième photo). Il retient la plus évidente pour
   quelqu'un qui n'a pas lu le corps. Une idée qui demande une explication est refusée.
2. **Recherche.** Pexafy pour toutes les slides (`moteur/carrousels/pexafy.mjs`) : neuf banques
   libres, cherchées par le sens de la phrase anglaise que l'idée donne (`phrase`). Unsplash en plus
   pour les slides 1 et 2, trois requêtes au plus par idée (50 requêtes par heure en mode démo :
   attente quand le quota est épuisé). Commons en complément ; Wellcome et Commons pour une archive ou
   un cerveau. Cache des recherches dans `donnees/cache-images/`. Images générées et comptes de
   marques écartés (`moteur/carrousels/images.mjs`).
3. **Choix.** Haiku trie quand une recherche rend plus de six photos ; Opus note les finalistes contre
   le **titre** de la slide, l'idée n'étant qu'une piste. Note minimale : `images.noteMin`.
4. **Test à l'aveugle.** Un appel séparé voit l'image seule, telle qu'elle sera sur la slide (cadrée,
   en noir et blanc), et des titres dans le désordre : les mécanismes du carrousel pour une slide de
   mécanisme ; pour la couverture, son titre et des couvertures d'autres cibles (le témoin
   « étudiants » n'y sert de leurre qu'à un carrousel étudiants). Il ne voit ni l'idée, ni la
   consigne, ni la note. Il passe si la réponse est juste, le lien direct et sans hésitation entre
   deux titres. Chaque image retenue l'a passé.
5. **Repli.** Deux idées essayées sans succès : l'image construite de la slide. Puis trois nouvelles
   idées, qui connaissent les refus et leurs raisons, et un nouvel essai. Toujours rien : la meilleure
   photo reste, marquée « à revoir », et la planche l'affiche en tête.
6. **Contrôle du rendu.** Opus regarde chaque slide finie : sujet ou texte coupé, image confuse en
   petit, zone vide, deux images trop proches. Il recadre (`cadrage`, deux pourcentages) ou fait
   remplacer, l'idée refusée ne revenant pas ; puis il regarde à nouveau. Ce qui reste mauvais est
   « à revoir ».

Sous chaque slide, `planche.html` donne l'idée retenue et le résultat du test à l'aveugle.

La légende ne crédite que les images sous licence CC BY (Commons, Wellcome), que leur licence oblige à
citer ; les photos des banques ne sont pas créditées : `moteur/carrousels/credits.mjs`.

## Photo ou image construite

- **Image construite** quand le sujet est un écran ou un objet numérique que les banques montrent
  mal (une conversation avec une IA, des vidéos enregistrées, des captures d'écran, un historique de
  tutos), ou quand le geste de la slide est invisible en photo (cacher une colonne de mots pour se
  tester, espacer ses séances).
- **Photo** quand un objet ou un geste concret se voit tout de suite : un livre ouvert la nuit, un
  réveil, un agenda.
- Deux ou trois images construites par carrousel au plus (`images.b.construitesMax`), repli compris,
  et jamais deux du même type (`images.b.memeTypeMax`) : deux pages de notes se ressemblent trop.
- Jamais deux images construites de suite : une image construite, puis une vraie photo, surtout au
  début du carrousel.
- Types (`moteur/carrousels/construites.mjs`) : conversation, liste (« ███ » cache un mot), onglets,
  carte de vocabulaire (photo de l'objet, mot étranger caché), page de notes, agenda, et un type libre
  (petit HTML écrit par le modèle avec les jetons de la DA, nettoyé). Une image construite remplit
  toujours son cadre : pas de bas vide, pas de carré gris.
- Les exemples retenus à la main sont dans la consigne des idées (`SYSTEME_IDEES`).

## Ce qui marche, ce qui ne marche pas

Exemples jugés par Romain, gardés comme cas de test
(`moteur/carrousels/scripts/calibrage-images.json`, passés par `calibrer-images.mjs`) :

| Bons | Mauvais |
|---|---|
| le livre à côté d'un réveil à 02:05 | le chat qui dort, le canapé |
| la fille cachée derrière son livre | les hommes dans la rue, le MacBook fermé |
| la conversation avec l'IA | les fleurs séchées, le café avec un carnet |
| la liste d'anglais masquée | la vieille lettre, le panneau coupé, les cerveaux coupés |

Une ambiance (café, canapé, fleurs, animal, rue) n'illustre jamais un titre. Un cerveau ne sert que
quand le sujet s'y prête, entier et bien cadré ; il n'y a pas de quota.
