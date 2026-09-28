# Grille or — à remplir par Romain avant de voir la moindre sortie de modèle

Consigne (fiche §7) : remplis les colonnes vides **en regardant les vidéos**, sans avoir vu aucune
sortie des modèles. C'est la vérité terrain : le score automatique compare les sorties à ce que tu
écris ici, et compte à part les **inventions** (texte / visage / événement absent du contenu).

Environ 30 min. Les fichiers vidéo sont dans `donnees/moteur/videos/<id>.mp4` (ou ouvre le lien).

---

## A. 12 contenus — champs vérifiables

Pour chaque contenu, en regardant **les 3 premières secondes** :

- **premiers_mots** : les tout premiers mots prononcés (verbatim), ou « — » si aucun.
- **texte_incruste_0_3s** : le texte à l'écran sur 0–3 s, **verbatim** (respecte la casse), ou « — ».
- **visage_1re_image** : y a-t-il un visage humain réel sur la toute première image ? oui / non.
- **nb_plans_0_3s** : nombre de plans (coupes + 1) sur 0–3 s. Sert à caler le détecteur (« N/A » pour un carrousel).
- **promesse** : la promesse de la vidéo en une phrase (ce que le spectateur va gagner).
- **dans_niche** : le contenu est-il dans la niche décrite dans `moteur/config.json` (mémorisation / révision / répétition espacée / langues) ? oui / non / partiel.
- **sous_niche** : langues / révision / autre.

Carrousels (lignes 11–12) : pas de son → premiers_mots = « — » ; images dans `donnees/moteur/images/<id>/`.

| # | id | créateur | rôle | lien | premiers_mots | texte_incruste_0_3s | visage_1re_image | nb_plans_0_3s | promesse | dans_niche | sous_niche |
|---|----|----------|------|------|---------------|---------------------|------------------|---------------|----------|------------|------------|
| 1 | 7642009435614842145 | @robin.stud | réussite | https://www.tiktok.com/@robin.stud/video/7642009435614842145 | | | | | | | |
| 2 | 7645186818308115745 | @robin.stud | réussite | https://www.tiktok.com/@robin.stud/video/7645186818308115745 | | | | | | | |
| 3 | 7653062748493925665 | @robin.stud | réussite | https://www.tiktok.com/@robin.stud/video/7653062748493925665 | | | | | | | |
| 4 | 7657530666363440416 | @robin.stud | réussite | https://www.tiktok.com/@robin.stud/video/7657530666363440416 | | | | | | | |
| 5 | 7681344742050860320 | @robin.stud | flop | https://www.tiktok.com/@robin.stud/video/7681344742050860320 | | | | | | | |
| 6 | 7683858420713262368 | @robin.stud | flop | https://www.tiktok.com/@robin.stud/video/7683858420713262368 | | | | | | | |
| 7 | 7680961170139827489 | @robin.stud | flop | https://www.tiktok.com/@robin.stud/video/7680961170139827489 | | | | | | | |
| 8 | 7679085942291877153 | @robin.stud | flop | https://www.tiktok.com/@robin.stud/video/7679085942291877153 | | | | | | | |
| 9 | 7683183272003669281 | @studyw.tok | contrôle | https://www.tiktok.com/@studyw.tok/video/7683183272003669281 | | | | | | | |
| 10 | 7682107678453157153 | @laurevread_ | contrôle | https://www.tiktok.com/@laurevread_/video/7682107678453157153 | | | | | | | |
| 11 | 7661813193253063968 | @appinglish | réussite (carrousel) | https://www.tiktok.com/@appinglish/photo/7661813193253063968 | — | | | N/A | | | |
| 12 | 7661908531863358752 | @appinglish | flop (carrousel) | https://www.tiktok.com/@appinglish/photo/7661908531863358752 | — | | | N/A | | | |

> Contenus : les 4 réussites + 4 flops de @robin.stud (le plus fort contraste du jeu, même créateur,
> même formule « N techniques illégales… »), 2 vidéos de contrôle fournies par toi, et 2 carrousels
> @appinglish (1 réussite ×5,5, 1 flop ×0,2).
>
> **Détecteur de plans** : le bug est corrigé (il renvoyait 1 partout à cause d'un seek qui cassait la
> détection). Réparé, il renvoie **1 pour les 12 vidéos au seuil 0,2** — c.-à-d. aucune coupe franche
> dans les 3 premières secondes à ce seuil. Il est maintenant sensible au seuil (ex. laurevread_ : 1 à
> 0,2 → 4 à 0,05). **Tes valeurs `nb_plans_0_3s` fixeront le seuil** avant l'émission.

---

## B. 60 commentaires — à étiqueter

Coche **une** case par commentaire (fiche §4 / T4) :

- **question_app** : demande ce qu'est l'app, où la trouver, si c'est payant.
- **intention_niche** : veut apprendre / mémoriser, pose une question sur la méthode, partage sa situation d'élève.
- **reaction** : émotion, blague, avis sur la vidéo (musique, montage…), sans intention d'apprendre.
- **hors_sujet** : sans rapport, spam, copypasta.

| # | commentaire | question_app | intention_niche | reaction | hors_sujet |
|---|-------------|:---:|:---:|:---:|:---:|
| 1 | avancez a 50 sec | | | | |
| 2 | Je passe en terminale D | | | | |
| 3 | je passe en première ☺️ | | | | |
| 4 | pq tu parles de la rentrée c'est les vacances la | | | | |
| 5 | Je passe en classe de terminale, deja stressée pour le bac | | | | |
| 6 | tranquille on vient de commencer l'été | | | | |
| 7 | On est en 2 août on me parle déjà la rentrée | | | | |
| 8 | Et sinon qu'est-ce qui est illégal ? | | | | |
| 9 | mais l'appli est payante | | | | |
| 10 | L'appli DIANE IA c'est payant ? | | | | |
| 11 | Je passe en 2ndC et je veux des conseils pour m'améliorer en physique-chimie svp | | | | |
| 12 | merci d'ailleur je cherchais une personne pour m'aider | | | | |
| 13 | je suis capable de faire tout cela au début mais avec le temps, je recommencerai à procrastiner 😭 | | | | |
| 14 | Terminale 😁 merci ça va m'aider | | | | |
| 15 | Je passe en 1er je veux des conseils | | | | |
| 16 | aujourd'hui c'est mon anniversaire 😔 | | | | |
| 17 | moi je vais en 3eme à 12ans | | | | |
| 18 | [copypasta « Dans la vie, il faut comprendre que chaque action… SI TU N'AS PAS TOUT LU TA MERCON »] | | | | |
| 19 | je passe en 3ème | | | | |
| 20 | T | | | | |
| 21 | insupportable cette musique | | | | |
| 22 | la musiiiiiique | | | | |
| 23 | Synthétiser, retenir, voir ce qu'on a retenu, compléter. Recommencer jusqu'à avoir tout acquis 💋 | | | | |
| 24 | Merci, mais c'est chiant la musique | | | | |
| 25 | J'te jure repost sans musique | | | | |
| 26 | le problème c'est qu'avec de grosse quantité de matière, ça prend trop de temps, non ? | | | | |
| 27 | svp pouvez vous éviter la musique en fond c'est vraiment désagréable | | | | |
| 28 | Stp sans la musique mais sinon c'est parfait. Venant d'une fille qui a eu des 18 et 20 au bac | | | | |
| 29 | Il faut aussi utiliser tes 5 sens quand tu apprends, la mémoire c'est juste 1 partie du cerveau | | | | |
| 30 | dommage le bruit de fond est fort par rapport à ta voix | | | | |
| 31 | refait la vidéo sans musique stp | | | | |
| 32 | jamais raté un seul examen : sois attentif en cours, puis relis et résume sur un carnet… | | | | |
| 33 | Le problème c'est que moi ça fonctionne sur une courte durée, la mémoire sature | | | | |
| 34 | en gros la méthode de la feuille blanche | | | | |
| 35 | J'ai liké alors que j'ai 37ans et terminé mes études depuis 10ans 😅 | | | | |
| 36 | Je te remercie 19 moyenne | | | | |
| 37 | plus fort la musique franchement on entend rien | | | | |
| 38 | musique trop forte je n'ai pas pu entendre | | | | |
| 39 | La 3eme étape c'est de baisser le son de la musique 😁 | | | | |
| 40 | vous faites trop genre la musique n'est pas si dérangeante que ça | | | | |
| 41 | Enough | | | | |
| 42 | j'ai 80 ans je révise avec vous ça me rappelle ma jeunesse à l'école merci | | | | |
| 43 | Terminez ce que vous avez commencé 😂 | | | | |
| 44 | Assez : enough 🥰 | | | | |
| 45 | Merci pour la leçon | | | | |
| 46 | "Peut-être" c'est aussi "Perhaps" ?? | | | | |
| 47 | C'est très intéressant | | | | |
| 48 | très belle leçon, j'ai vraiment aimé | | | | |
| 49 | Assez en anglais c'est enouth | | | | |
| 50 | quite | | | | |
| 51 | j'aime bien mr6 🥰 | | | | |
| 52 | Merci 💖 | | | | |
| 53 | 🥰 | | | | |
| 54 | je passe en 4e je panique | | | | |
| 55 | je passe en troisième je panique un peu 😅 | | | | |
| 56 | moi je vais en 1ere à 14 ans | | | | |
| 57 | je passe en seconde | | | | |
| 58 | Je passe en 1ère | | | | |
| 59 | je passe en terminale A | | | | |
| 60 | 5 ème | | | | |

> Source : `donnees/moteur/commentaires.json` (88 commentaires collectés sur 3 vidéos du jeu :
> @hola_en_francais, @robin.stud ×2). Les 60 ci-dessus en sont un échantillon.
