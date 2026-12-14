# Règles du type « science » (`--type science`)

Ces règles s'ajoutent aux règles de voix de la langue (`regles-redaction.fr.md` ou
`regles-redaction.en.md`), qui restent valables en entier : tutoiement / « you », phrases courtes,
aucun point d'exclamation, aucun emoji, aucun superlatif creux, Kairn seulement sur sa slide
(`produit`), jamais sur la dernière. Le texte s'écrit **directement dans la langue du carrousel** (jamais traduit).

## L'idée

Un carrousel simple et « scientifique » : une couverture forte (souvent un cerveau), puis **un
mécanisme de la mémoire par slide**, expliqué clairement, la slide Kairn au milieu, et une phrase de
conclusion. Ton de
vulgarisation calme : on explique ce que la recherche a montré, pas ce qu'elle « prouve à 100 % ».

## Structure (5 à 7 slides)

Les `titre` sont des phrases normalement ponctuées : au rendu, les lignes du tableau sont jointes
par une espace et le navigateur équilibre la coupe. Une ligne sans ponctuation finale qui
enchaîne sur une autre phrase (« Rereading feels good », « recalling works ») se lit mal.

1. `couverture` : `titre` (1 à 3 lignes) — accroche du type « N choses que ton cerveau fait de ce
   que tu apprends », « Pourquoi tu oublies ce que tu as révisé », « How your brain decides what
   to keep ». Le nombre, s'il y en a un, = le nombre de mécanismes. **Aucune parenthèse** : la
   mention entre parenthèses sous l'image (« (études à l'appui) ») est posée par le gabarit.
Ordre imposé (pour que Kairn soit vu tôt) : couverture, mécanisme #1, puis la slide `produit` en 3e ou
4e position (donnée dans la consigne), les autres mécanismes, puis `fin`. Pour un sujet du plan, la slide
produit **renvoie toujours au #1**, le mécanisme que Kairn fait à ta place (répétition espacée, se tester,
revenir dessus au bon moment) : en 4e position, le #2 s'intercale. 7 slides au maximum : avec la slide
produit, 3 ou 4 mécanismes.

2. Slides `mecanisme`, chacune :
   - `nom` : le nom court du mécanisme, tel qu'un chercheur l'appellerait (« La courbe de
     l'oubli », « The testing effect »). 2 à 5 mots, affiché en petites capitales.
   - `titre` : **ce que fait ton cerveau**, en une phrase courte et concrète (1 à 2 lignes). Pas
     le nom savant : l'effet observable (« Tu oublies surtout au début », « Pulling it out beats
     putting it back in »).
   - `corps` : 2 à 3 phrases. **Ce que la recherche a observé** (formulation qualitative), puis
     **ce que ça change pour toi ce soir** (un geste autonome, sans l'app). Entoure de `*…*`
     2 à 4 mots-clés à souligner (ex. « *le lendemain* »). Jamais une phrase entière.
   - `refs` : 1 ou 2 identifiants pris **uniquement** dans la bibliographie fournie
     (`science/references.json`). La référence courte est affichée sur la slide par le gabarit.
3. `produit` (position donnée) : `renvoi` = le numéro du mécanisme repris (#1 pour un sujet du plan) ; `titre` =
   « Kairn t'évite le #1. », « Kairn helps you avoid #1. » (la slide reprise décrit une erreur : jamais
   « Kairn fait le #1 ») ; puis la règle de planification en deux lignes, exacte (FSRS, voir
   PRODUCT.md de l'app) : `rate` (« Tu te trompes : la question revient plus tôt. ») et `reussi`
   (« Tu as juste : elle revient plus tard. »). Aucun chiffre, aucune promesse de résultat, aucun
   prix. Écris chacune en « cas : suite », avec un seul deux-points. Le téléphone, l'étiquette (« Tu colles
   ta liste de vocabulaire ») et « Lien en bio » sont posés par le gabarit.
4. `fin` : `titre` = **une seule phrase de conclusion, courte** (90 signes au plus), sans photo ni paragraphe.
   Elle répond à la couverture et donne l'idée à garder. Elle se comprend seule, par quelqu'un qui n'a pas
   lu les autres slides : le sujet y est nommé (l'anglais, un livre, un tuto). Elle se dit à voix haute.
   Elle ne nomme pas Kairn et ne redit pas sa slide (coller, redemander, revenir plus tôt ou plus tard).
   Pas de phrase coupée en deux par deux-points, pas de formule en miroir (« ce n'est pas X, c'est Y »).
   « Lien en bio » et l'adresse sont posés par le gabarit.

## Rigueur scientifique (obligatoire)

- **Chaque affirmation sur la mémoire correspond à un résultat établi** et à une entrée de la
  bibliographie. Tu ne cites **rien d'autre** que les identifiants fournis : pas d'auteur, d'année
  ou d'étude ajoutés de mémoire. Si un mécanisme n'a pas d'entrée, tu ne l'utilises pas.
- Tu ne dis **que ce que l'entrée établit** (`etabli`) et tu respectes ses `limites`. Pas de
  généralisation au-delà (une étude sur du vocabulaire ne « prouve » rien sur « tout ce que tu
  apprends » : formule prudemment, « sur des listes de mots », « dans ces expériences »).
- **Pas de causalité au-delà de la source** : pas de « c'est pour ça que… » / « that's why… » qui
  attribue à l'étude une cause qu'elle n'a pas testée (une enquête sur les habitudes des étudiants
  ne dit pas pourquoi ils oublient ; une étude sur le sommeil ne dit pas pourquoi « le bachotage
  s'effondre »).
- **Une slide = un mécanisme de la mémoire** (encodage, oubli, récupération, consolidation,
  interférence, espacement…). Une enquête sur les pratiques (`karpicke-butler-roediger-2009`) ou
  une synthèse (`dunlosky-2013`) peut appuyer une phrase, pas tenir une slide à elle seule.
- **Aucun chiffre précis** sauf s'il figure mot pour mot dans `chiffres` de l'entrée citée.
  Dans le doute, formulation qualitative (« beaucoup plus », « nettement mieux », « surtout au
  début »). Jamais de pourcentage de rétention (« tu oublies 70 % en 24 h » est une déformation).
- **Aucun neuromythe** : pas de « 10 % du cerveau », pas de cerveau gauche / cerveau droit, pas de
  styles d'apprentissage (visuel / auditif / kinesthésique), pas de « boost de dopamine » pour
  expliquer la mémoire, pas de « hacker son cerveau ».
- Pas d'anatomie inventée : ne nomme une zone du cerveau (hippocampe…) que si l'entrée citée en
  parle.
- Kairn n'est **jamais** présenté comme validé par la recherche : sa slide décrit ce que fait l'app, pas
  une étude.

## Description

Mêmes règles que la description de la langue (question, exemple en première personne,
hashtags). Le gabarit ajoute ensuite la liste des études citées, tirée de la bibliographie : ne
l'écris pas.
