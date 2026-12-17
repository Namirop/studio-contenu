# Règles du type « science » (`--type science`)

Ces règles s'ajoutent aux règles de voix de la langue (`regles-redaction.fr.md` ou
`regles-redaction.en.md`), qui restent valables en entier : registre écrit, tutoiement / « you »,
phrases courtes, aucun point d'exclamation, aucun emoji, aucun superlatif creux, aucun tiret « — » ni
« – », Kairn seulement sur la slide produit. Le texte s'écrit **directement dans la langue du
carrousel** (jamais traduit).

## L'idée

Un carrousel simple et « scientifique » : une couverture claire, puis **un mécanisme de la mémoire
par slide**, expliqué clairement, la slide produit en 4e position comme un point de la liste, et une
dernière slide qui donne un geste. Ton de vulgarisation calme : on explique ce que la recherche a
montré, pas ce qu'elle « prouve à 100 % ».

## Structure (5 à 7 slides)

Ordre imposé : couverture, mécanisme #1, mécanisme #2, slide `produit` (4e position, elle renvoie au
#1), les autres mécanismes, puis `fin`. 7 slides au maximum.

Les `titre` sont des phrases normalement ponctuées : au rendu, les lignes du tableau sont jointes
par une espace et la coupe est équilibrée. Une ligne sans ponctuation finale qui enchaîne sur une
autre phrase (« Rereading feels good », « recalling works ») se lit mal.

1. `couverture` : `titre`, une phrase claire et affirmative, façon titre d'article (règles de la
   couverture dans le fichier de la langue). Pour un sujet du plan, recopiée mot pour mot. **Aucune
   parenthèse** : la mention sous l'image (« (études à l'appui) ») est posée par le gabarit.

2. Slides `mecanisme`, chacune :
   - `nom` : le nom court du mécanisme, tel qu'un chercheur l'appellerait (« La courbe de
     l'oubli », « The testing effect »). 2 à 5 mots. Il reste dans `slides.json`.
   - `titre` : **ce que fait ton cerveau**, en une phrase courte et concrète (1 à 2 lignes). Pas
     le nom savant : l'effet observable. Il se comprend seul et nomme son objet (le livre, l'IA,
     l'image) : pas de pronom sans antécédent. « Relire un livre donne l'impression de le
     connaître », « Pulling it out beats putting it back in ».
   - `corps` : 2 à 3 phrases. **Ce que la recherche a observé** (formulation qualitative), puis
     **ce que ça change pour toi ce soir** (un geste autonome, sans l'app). Aucun mot souligné :
     n'écris pas de `*…*`.
   - La limite d'une étude se dit à plat : « L'étude portait sur des listes de mots. » Pas de clin
     d'œil (« c'est pas un musée, mais »), pas de complicité (« on a tous », « we've all »), pas de
     geste mignon (« raconte-le à ta cuisine vide », « to your dog »).
   - `refs` : 1 ou 2 identifiants pris **uniquement** dans la bibliographie fournie
     (`comptes/kairn/regles/references.json`). Ils restent dans `slides.json` et la légende.
   - Couverture « Comment… » / « How to… » : chaque titre de mécanisme est un geste à faire
     (« Espace tes séances si ton départ est loin. »), pas une erreur (docs/regles/redaction.md).

3. `produit` (4e position) : la même mise en page que les autres slides, amenée comme un conseil de la
   liste, pas comme une pub. `renvoi` = 1.
   - `titre` et `corps` viennent de `comptes/kairn/regles/produit.yaml` : 4 ou 5 titres par langue qui
     tournent d'un post à l'autre (« Fais-toi reposer la question. », « Get quizzed instead of
     rereading. »), jamais « Pour le #1 » ; le corps dit ce que la cible colle, puis ce que Kairn en
     fait (« Colle tes notes de lecture dans Kairn. Il en tire des questions et te les repose au bon
     moment : plus tôt si tu te trompes, plus tard si tu as juste. »). En anglais, des notes se
     reprennent par « them », une liste par « the list ».
   - Recopie-les tels quels : le générateur les repose de toute façon (`slide-produit.mjs`).
   - Aucun chiffre, aucune promesse de résultat, aucun prix. Le gabarit pose « lien en bio » et un seul
     écran de l'app en couleur : une question cadrée de la cible (l'énoncé et ses deux réponses), qui
     colle à ce qu'on dit de coller et tourne entre 2 ou 3 questions.
   - Pas de champs `rate` ni `reussi` : ils ne servent qu'aux anciens carrousels.

4. `fin` : `titre` = **un geste précis à faire aujourd'hui, ou une question à laquelle on peut répondre
   tout de suite**. 90 signes environ au plus, sans photo ni paragraphe.
   - Le geste vient d'un des 4 points du sujet. Pour un sujet de langue, il fait produire le mot
     étranger, pas seulement retrouver son sens.
   - Elle se comprend seule : le sujet y est nommé (l'anglais, un livre, un cours).
   - Elle ne nomme pas Kairn, ne redit pas la slide produit (coller, reposer la question, plus tôt
     ou plus tard) et ne reprend pas la question de la légende.
   - La forme varie d'un carrousel à l'autre (impératif daté, question chiffrable, consigne en deux
     temps).
   - Exemples : « Ce soir, note trois idées du dernier livre que tu as fini. », « Raconte à voix
     haute le livre que tu lis en ce moment, en une minute, sans tes notes. », « Cover the Spanish
     side of your list and say each word before you look. »
   - « Kairn, lien en bio » est posé par le gabarit.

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
- Kairn n'est **jamais** présenté comme validé par la recherche : sa slide décrit ce que fait l'app,
  pas une étude.

## Description

Mêmes règles que la description de la langue (question, exemple en première personne, hashtags,
même registre que les slides). Le gabarit ajoute ensuite la liste des études citées, tirée de la
bibliographie : ne l'écris pas.
