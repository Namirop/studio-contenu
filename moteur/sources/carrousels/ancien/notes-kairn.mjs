// Annotations « pour Kairn » des planches (rédigées à la main après lecture des slides, stats et
// commentaires) → notes-kairn.json, lu par livrables.mjs.
// interet : 5 = à adapter en priorité … 1 = peu transposable. pertinent : ajouté hors critère « gagnant ».
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { lireJson, ICI } from "./commun.mjs";

const stats = lireJson(join(ICI, "stats.json"));

// Note par défaut de chaque compte (appliquée aux gagnants sans note propre).
const parDefaut = {
  slowinternetclub: {
    interet: 4,
    resume: "Liste « 5 niche ways… (neuroscience backed) » : page blanche, une technique par slide, une étude citée en une phrase, l'app Memo glissée comme une technique parmi les autres.",
    tirer: "Le format le plus proche du type « science » de Kairn, en plus court : titre en minuscules, 2 phrases par slide, une photo.\nLa slide app est écrite comme un conseil (« unrot your brain ») et pas comme une pub : c'est le modèle de la slide 4 Kairn.",
  },
  amayareading: {
    interet: 4,
    resume: "Liste « 10/10 habits… (neuroscience approved) » sur l'attention et la lecture ; l'app ReadUp est citée en première personne dans un des conseils.",
    tirer: "Le « je » dans la slide app (« i used to be the same until i found… ») passe mieux qu'une slide publicitaire : à reprendre pour la slide 4 Kairn (« moi je colle mes notes du jour dans Kairn »).\nSujets attention / écrans / lecture : les commentaires y sont surtout des témoignages (« je me reconnais »).",
  },
  uselockedinapp: {
    interet: 4,
    resume: "« 10/10 skills you can learn in one day » : un savoir-faire par slide, une capture de la vidéo YouTube qui l'apprend et le temps nécessaire.",
    tirer: "Taux de sauvegarde le plus haut de l'échantillon : la promesse est une liste à garder pour plus tard.\nLe commentaire le plus liké du compte dit qu'on oubliera tout le lendemain : c'est exactement le problème que Kairn règle, à mettre en slide 4.",
  },
  mentalapp: {
    interet: 3,
    resume: "Tier list ou grille d'icônes « mentalmaxxing » sur une ou deux images ; l'app est glissée dans la liste avec « (check bio) ».",
    tirer: "La tier list avec « prove me wrong » et une case « your option » fait commenter : les gens contestent le classement.\nPlacement de l'app : un item de la liste, pas une slide à part.",
  },
  "dorian.frog": {
    interet: 3,
    resume: "Liste « N niche … » sur fond blanc avec une mascotte grenouille et une note de difficulté par item ; l'app Wondering en dernière slide avec une blague (« difficulty downloading: 0/20 »).",
    tirer: "La note chiffrée par item (difficulté /50) donne une prise au désaccord, donc aux commentaires.\nLe CTA final reprend la mécanique du carrousel au lieu de casser le ton.",
  },
  "veydra.cs": {
    interet: 2,
    resume: "Guide long « How to … » sur page blanche, mots-clés en rouge, illustration en noir et blanc, avertissement en slide 2 et « module » en bio à la fin.",
    tirer: "Sujet (séduction, influence) hors de Kairn, mais la mise en page éditoriale et la structure (erreur courante → mécanisme → comment faire → ce que tu vas remarquer) se transposent à un mécanisme de mémoire.\nTrès sauvegardé ; les commentaires sont surtout des compliments et des « je fais ça ».",
  },
  "bdnf.milly": {
    interet: 2,
    resume: "Quatre slides sur fond uni, titre en serif, une image scientifique en encart et un paragraphe dense par slide ; sujets QI, cerveau, nootropiques.",
    tirer: "Le registre « explication scientifique » plaît (sauvegardes élevées), mais les nootropiques et le QI sont hors de la ligne Kairn (pas de neuromythe, pas de substance).\nÀ retenir : les posts qui classent ou opposent (types de personnalité, formes d'intelligence) font beaucoup plus commenter.",
  },
  polytay: {
    interet: 3,
    resume: "Liste de ressources (podcasts, chaînes YouTube, livres, hobbies) « that are basically a free university », photos douces, une ressource par slide.",
    tirer: "Sauvegardes et partages parmi les plus hauts : une liste de ressources se garde et s'envoie.\nUne app d'apprentissage (Mochivia) est glissée comme une ressource parmi d'autres : même logique que la slide 4 Kairn.",
  },
};

// Notes propres à un post (complètent ou remplacent le défaut).
const notes = {
  // --- slowinternetclub
  "7693553109938752799": { interet: 5, titre: "10/10 pointless skills that make you instantly cooler", resume: "1,2 M de vues : 5 savoir-faire avec la vidéo YouTube qui les apprend et le temps de pratique ; l'app Memo en slide 4, au milieu des skills.", tirer: "Preuve qu'une app placée en slide 4, habillée comme un item de la liste (« beat a chimp at memory, 2 minutes a day »), ne bloque pas la diffusion.\nPour Kairn : un item « retenir ce que tu as appris aujourd'hui, 2 minutes par jour » au même rang que les autres." },
  "7691510210778762526": { interet: 5, titre: "5 niche ways to get smarter without studying", resume: "285 k vues : cinq gestes appuyés sur une étude chacun ; la slide 4 « unrot your brain » présente Memo comme un conseil.", tirer: "Gabarit idéal pour Kairn : promesse « sans réviser plus », une étude par slide, l'app en slide 4.\nVersion Kairn : « 5 façons de retenir plus sans réviser plus », slide 4 = le rappel espacé fait par Kairn." },
  "7690203174862425375": { interet: 5, titre: "5 niche things to do before an exam that actually help", resume: "262 k vues : cinq gestes pour la veille et le matin d'un examen ; finit par « When's your next exam? ».", tirer: "Le moment de l'examen est le sujet qui parle le plus à la cible lycée/étudiants.\nLa question finale a reçu des réponses datées (« j'ai un examen ce soir ») : une question concrète et personnelle, pas « qu'en pensez-vous ».\nLe commentaire le plus liké râle contre le mot « niche » : éviter le tic de langage répété." },
  "7690060477006679326": { interet: 5, titre: "5 niche ways to study less and remember more", resume: "255 k vues : deviner avant d'apprendre, mélanger les matières, page blanche, 10 minutes de repos, réviser avant de dormir.", tirer: "C'est le contenu même de Kairn (récupération, espacement, sommeil), en promesse « moins d'effort ».\nÀ refaire en FR et EN dans la DA science Kairn, avec la référence affichée là où ils disent seulement « in one study »." },
  "7689839549794635022": { interet: 5, titre: "5 niche ways to learn anything faster", resume: "228 k vues : enseigner à un élève imaginaire, dessiner, inventer un exemple, page blanche, ne rien faire 10 minutes.", tirer: "Légende qui met en avant une seule technique (« most people skip the blank page method ») : elle désigne la slide à essayer en premier.\nSujet directement reprenable ; la slide 4 Kairn remplacerait l'une des cinq." },
  "7692671755575364895": { interet: 4, titre: "10/10 brain skills you can learn in a day", resume: "224 k vues : palais de mémoire, calcul mental, Morse, lecture rapide ; Memo en slide 4 avec capture d'écran de l'app.", tirer: "Format « skills + vidéo YouTube + temps d'apprentissage » appliqué à la mémoire : 9 % de sauvegardes.\nKairn peut faire « ce que tu peux retenir en 10 minutes par jour » avec la capture de l'app en slide 4." },
  "7691382490161925407": { interet: 5, titre: "5 niche things to do the morning of an exam", resume: "153 k vues : se lever tôt, lumière, petit déjeuner, 5 questions faciles, respiration.", tirer: "Série « exam » (veille, matin) : le moment précis rend le carrousel utile tout de suite.\nPour Kairn : une version « la semaine avant », où la slide 4 (rappel espacé) a toute sa place." },
  "7691509670560697630": { interet: 4, titre: "5 niche ways to memorize anything", resume: "53 k vues : image, bizarre, chunks, dessin, lien avec soi.", tirer: "Sujet mémoire pur : marche moins que « get smarter » ou « exam » sur ce compte (voir rapport), mais reste au-dessus de la médiane.\nBonnes techniques à reprendre telles quelles dans un carrousel science Kairn." },
  "7691510960426716447": { interet: 4, titre: "5 ways to remember everything you study for finals", resume: "Sous la médiane en vues mais dans le top du compte en commentaires et sauvegardes par vue.", tirer: "Les finals (US) sont un déclencheur fort pour le compte EN : le carrousel est gardé pour la période d'examens.\nÀ republier côté Kairn juste avant les sessions (décembre, mai)." },
  "7694366408460750110": { interet: 3, titre: "How Rory Gilmore actually read 339 books", resume: "Format personnage de série : « HOW [PERSONNAGE] ACTUALLY … », trois conseils sourcés, « send this to someone who… » en fin.", tirer: "Le personnage attire des commentaires (fans) mais pas de vues sur ce compte : les 6 posts « personnage » sont sous la médiane.\nLe « send this to someone who hasn't finished a book this year » est un appel au partage à tester." },
  "7694368051323620638": { interet: 4, titre: "10/10 brain skills nobody teaches you", resume: "Doomsday, Feynman, sténo, binaire ; Memo en slide 4 (« unlock TikTok with your brain »).", tirer: "8,4 % de sauvegardes : la promesse « ce que l'école n'apprend pas » se garde.\nKairn : « ce que personne ne t'apprend sur la façon de retenir »." },
  "7691906861896830239": { interet: 4, titre: "5 ways to learn faster than everyone in your class", resume: "Deviner avant le cours, apprendre pour l'enseigner, Memo en slide 4, demander pourquoi, espacer.", tirer: "Zéro commentaire mais 6,3 % de sauvegardes : utile, gardé, pas discuté. Il manque une question ou un enjeu de débat." },
  "7694366829891849503": { interet: 3, titre: "10/10 party tricks that make people ask how", resume: "Format skills + vidéo, appliqué aux tours de soirée.", tirer: "Montre que le gabarit marche hors études ; peu de commentaires (3)." },
  "7693252382909566239": { interet: 3, titre: "10/10 skills you can learn in a day", resume: "Copie du format uselockedinapp ; Memo en slide 4.", tirer: "Même mécanique, moins de vues que l'original : le format se copie, le premier arrivé garde l'avantage." },
  "7694367540146916638": { interet: 2, titre: "How Ayanokoji actually stays calm", resume: "Format personnage (anime).", tirer: "Gagnant seulement sur le taux de commentaires, avec très peu de vues." },
  "7692863607683484959": { interet: 3, titre: "5 niche ways to get more done in 2 hours than most people do in 8", resume: "Productivité appuyée sur des études ; gagnant sur le taux de commentaires.", tirer: "Sujet voisin (concentration), utile pour varier." },
  "7694372722171809054": { interet: 2, titre: "10/10 hobbies to make you dangerously disciplined", resume: "Reprise du titre d'amayareading, sans le succès de l'original.", tirer: "Copier un titre gagnant d'un autre compte ne suffit pas." },
  "7691904676039494942": { interet: 3, titre: "How Mike Ross actually reads that fast", resume: "Format personnage ; « speed reading is a myth ».", tirer: "L'angle « mythe démonté » est intéressant pour Kairn (lecture rapide vs retenir)." },
  "7694372291194506527": { interet: 2, titre: "5 video essays that will rewire how you think", resume: "Liste de ressources vidéo.", tirer: "Gagnant sur le taux de commentaires seulement, peu de vues." },
  // pertinents non gagnants
  "7691150147559968030": { pertinent: true, interet: 4, titre: "5 ways to actually remember what you read", resume: "Sujet Kairn exact ; app en slide 4 écrite à la première personne (« I use Memo ») ; question finale « What's the last book you actually remember? ».", tirer: "Sujet au cœur de Kairn, autour de la médiane du compte : le sujet mémoire seul ne suffit pas à sortir du lot.\nMais la structure (je l'utilise + question finale personnelle) est exactement celle à tester." },
  "7691903736641228063": { pertinent: true, interet: 3, titre: "5 ways to remember everything you read in a textbook", resume: "Survol, lire-réciter-relire, papier, relire une semaine après ; Memo en slide 4.", tirer: "Contenu proche des références Kairn (read-recite-review). Sous la médiane : un manuel scolaire est moins désirable qu'un examen ou « devenir plus intelligent »." },
  "7692439026350968094": { pertinent: true, interet: 3, titre: "5 niche study hacks that feel illegal to know", resume: "Page blanche, écrire l'examen soi-même, deux lieux, quiz au petit déjeuner, se tromper exprès.", tirer: "Le registre « illégal » est déjà validé chez Kairn FR (« 4 techniques illégales… ») : même promesse ici, résultat moyen sur ce compte." },
  "7694394074429705502": { pertinent: true, interet: 5, titre: "Tier list of study methods (prove me wrong)", resume: "Tier list des méthodes de révision, publiée il y a moins de 48 h : déjà 17 commentaires, plus de 10 fois le taux du compte.", tirer: "Le format qui fait le plus commenter chez mentalapp, appliqué aux méthodes de révision : les gens défendent leur méthode (« summarising is good », « pomodoro is the basics »).\nPour Kairn : tier list des méthodes de révision où relire et surligner sont en bas, rappel actif et espacement en haut ; question « classe ta méthode »." },
  "7691147821633785118": { pertinent: true, interet: 2, titre: "How Beth Harmon actually sees the whole board", resume: "Personnage + chunking + entraînement mental ; chiffres d'études.", tirer: "Bon contenu mémoire (chunking), format personnage peu porteur sur ce compte." },
  // --- amayareading
  "7691007701127564576": { interet: 5, titre: "10/10 hobbies to make you dangerously disciplined", resume: "958 k vues, 8 % de sauvegardes ; ReadUp cité en slide 4 à la première personne.", tirer: "Le modèle de placement d'app à copier : « i used to be the same until i found readup which blocks my apps until i read for 20 minutes », en slide 4, au milieu de conseils utiles seuls.\nPour Kairn : « je colle ce que j'ai appris dans la journée, Kairn me le redemande au bon moment »." },
  "7695416366886604064": { interet: 5, titre: "10/10 things destroying your attention span", resume: "507 k vues en moins de 48 h, 341 commentaires : liste de comportements à arrêter.", tirer: "L'inversion (« ce qui détruit… ») attire des témoignages anxieux sur la mémoire : le commentaire le plus liké parle de la capacité à retenir qui baisse.\nKairn : « 5 choses qui t'empêchent de retenir ce que tu révises »." },
  "7685071416466607382": { interet: 4, titre: "10/10 things rapidly destroying your ability to focus", resume: "498 k vues ; ReadUp en slide 5 (« i use a thing that blocks tiktok… »).", tirer: "Même mécanique que le précédent ; commentaires : beaucoup de « je me reconnais »." },
  "7688807102764092705": { interet: 4, titre: "Top 5 ways to ruin your 20s (harsh truth)", resume: "488 k vues, top du compte en commentaires/vue : liste ironique (« never think for yourself », « never travel »).", tirer: "L'ironie fait réagir (désaccords : « never travel, dude i'm poor »).\nKairn : « 5 façons de tout oublier avant l'examen » (relire, surligner, tout la veille…), ton calme mais retourné." },
  "7684726544442346774": { interet: 4, titre: "6 habits to become disgustingly productive", resume: "313 k vues, 8,2 % de sauvegardes et 1 % de partages.", tirer: "Le chiffre étude par slide (« one study of nearly 800 people ») porte la crédibilité. Kairn le fait déjà avec ses références." },
  "7685340052989398275": { interet: 4, titre: "10/10 habits to become smart again (niche edition #2)", resume: "229 k vues, 8,1 % de sauvegardes : arrêter de chercher sur Google tout de suite, expliquer à voix haute, écrire à la main.", tirer: "« Become smart again » = la peur de perdre ses capacités à cause des écrans ; Kairn peut y répondre avec le rappel actif.\nSérie numérotée (#2) : les suites s'enchaînent." },
  "7689918962905124129": { interet: 4, titre: "10/10 habits to become smart again", resume: "215 k vues : silence, penser avant l'IA, lire, conversations, difficulté volontaire.", tirer: "« Penser avant de demander à l'IA » rejoint l'usage Kairn (coller une réponse d'IA pour la retenir, pas pour la consommer)." },
  "7686189452963712288": { interet: 3, titre: "10/10 hobbies to make you dangerously intelligent", resume: "142 k vues, 8,7 % de sauvegardes.", tirer: "Même gabarit, sauvegarde élevée." },
  "7683541501007252758": { interet: 4, titre: "10/10 habits to become smart again (science-backed sources)", resume: "Top du compte en commentaires/vue ; ReadUp recommandé dans la slide 5.", tirer: "« Science-backed sources » en sous-titre de couverture : la promesse de sources attire, Kairn les a vraiment." },
  "7683630825610513686": { interet: 2, titre: "The anti-rot routine that brought my life back", resume: "Récit de routine ; gagnant sur le taux de commentaires, peu de vues.", tirer: "Le récit personnel marche moins que la liste sur ce compte." },
  "7685736268617059616": { pertinent: true, interet: 4, titre: "5 signs that you've harmed your brain from scrolling", resume: "124 k vues, 42 commentaires ; dernière slide = les sources (méta-analyse avec DOI).", tirer: "Seul post de l'échantillon avec une slide de sources complète : c'est ce que fait déjà la DA science Kairn, ça n'a pas freiné la diffusion.\nFormat « signes que… » : chacun se teste, donc témoigne en commentaire." },
  // --- uselockedinapp
  "7689222080155438369": { interet: 5, titre: "0/10 skills you can learn in one day", resume: "1,9 M de vues, 10 % de sauvegardes : calcul mental, compter jusqu'à 1 000 sur ses doigts, trouver le nord, lire les nuages.", tirer: "Le commentaire le plus liké (18 538 j'aime) dit en substance « le problème, c'est que je l'aurai oublié demain ». Un autre dit « je sauvegarde en sachant très bien que je ne regarderai jamais ».\nC'est l'ouverture parfaite pour Kairn : même liste, slide 4 = « tu vas oublier la moitié d'ici demain, sauf si… »." },
  "7688499187855461664": { interet: 5, titre: "0/10 skills you can learn in one day (2)", resume: "1,5 M de vues : retenir un long nombre, Morse, ouvertures d'échecs, jongler, taper sans regarder.", tirer: "Une demande de suite très likée (langue des signes) : la liste appelle sa partie 2.\nLes skills « mémoire » (nombre, Morse) sont exactement le terrain de Kairn." },
  "7690557430454947104": { interet: 4, titre: "10/10 ways to be unrecognizable in 6 months", resume: "580 k vues ; dernière slide = liste d'attente de l'app LockedIn.", tirer: "La slide app en dernière position, très publicitaire : très peu de commentaires (18 pour 580 k vues)." },
  "7691456427205987617": { interet: 4, titre: "0/10 skills nobody teaches", resume: "451 k vues, 9 % de sauvegardes ; légende « Which one are you learning first? ».", tirer: "La question en légende n'a presque pas fait commenter (16 commentaires) : une question générique ne suffit pas." },
  "7695548434505370913": { interet: 5, titre: "10/10 skills that make you look like a genius", resume: "294 k vues ; la dernière slide dit « Try 43 times 11 ».", tirer: "Le seul CTA de l'échantillon qui fait répondre en masse : un mini-exercice à faire de tête (réponses « 43×11=473 », « 78²=6084 »).\nPour Kairn : finir par une question de rappel (« sans remonter : quelle est la 2e technique ? ») = effet test + commentaire." },
  "7689218471984500000": { interet: 4, titre: "0/10 social skills you can learn", resume: "161 k vues, 11,3 % de sauvegardes (record de l'échantillon) et 1,6 % de partages.", tirer: "« Remember names » y figure : les compétences de mémoire du quotidien intéressent hors études." },
  "7692810404845587744": { interet: 4, titre: "0/10 skills you can learn (app en slide 4)", resume: "119 k vues ; slide 4 = « HOW TO ACTUALLY LEARN THEM : LockedIn, the app that makes you actually do what you saved ».", tirer: "Placement slide 4 qui reprend le titre des autres slides (« HOW TO … ») : l'app devient la réponse à la liste elle-même. Exactement le cas Kairn : « comment les retenir vraiment »." },
  "7688880587372891424": { interet: 3, titre: "10/10 skills school never taught you", resume: "113 k vues : RCP, crise de panique, contrôle de police, dire non.", tirer: "La promesse « ce que l'école n'apprend pas » est reprise par trois comptes." },
  "7688881041418767649": { interet: 4, titre: "0/10 skills you can learn in a month", resume: "103 k vues, top du compte en commentaires/vue ; « Which one are you learning this month? ».", tirer: "Ici la question a mieux marché : les réponses sont des choix d'un item (« remind me i wanna do a backflip »)." },
  "7691084024973905185": { interet: 3, titre: "0/10 social skills you can learn (2)", resume: "Gagnant sur le taux de commentaires.", tirer: "La suite d'un succès fait moins de vues." },
  "7688498399196319009": { interet: 3, titre: "10/10 videos for people who say « I'll do it tomorrow »", resume: "Gagnant sur le taux de commentaires.", tirer: "Angle procrastination, peu de vues." },
  "7691134099691425056": { interet: 1, titre: "Vidéo « Winners lose more than losers ever will »", resume: "Vidéo (pas un carrousel), gagnante sur le taux de commentaires.", tirer: "Hors format carrousel." },
  "7691455378730765601": { pertinent: true, interet: 4, titre: "10/10 skills rich people learn early (CTA « Saved it? You won't watch it. »)", resume: "Dernière slide : « SAVED IT? YOU WON'T WATCH IT. Not your fault. Your phone is built to win. »", tirer: "La phrase qui nomme le comportement du lecteur (il vient de sauvegarder) est le meilleur pont vers l'app vu dans l'échantillon.\nKairn : « Tu l'as sauvegardé. Dans trois jours, tu ne t'en souviendras plus. » en slide 4." },
  // --- mentalapp
  "7688365608508919047": { interet: 5, titre: "Tier list of dopamine sources pt2 (prove me wrong)", resume: "965 k vues, 492 commentaires : une seule image de tier list, case « your option » et « prove me wrong ».", tirer: "Le format qui fait le plus commenter en volume : les désaccords dominent (« sleep is S++ »), plus des réponses à la case vide.\nKairn : tier list des méthodes de révision (surligner, relire, fiches, rappel actif, espacement), sources dans la légende." },
  "7682573437985901832": { interet: 4, titre: "Tier list of mentalmaxxing things pt2", resume: "418 k vues ; l'app est une case de la tier list (« state tracking (check bio) »).", tirer: "L'app placée dans le classement, au rang S+, sans slide dédiée." },
  "7687225533431565586": { interet: 4, titre: "Tier list of dopamine sources", resume: "283 k vues ; première de la série.", tirer: "Série en 3 parties : chaque partie relance les désaccords." },
  "7688926567183027474": { interet: 4, titre: "Tier list of dopamine sources pt3 (final)", resume: "205 k vues, top du compte en commentaires/vue ; « your option (comment) ».", tirer: "La case laissée vide pour le lecteur fait répondre." },
  "7690401294120389889": { interet: 4, titre: "Problem / solution", resume: "Deux images : symptômes puis solutions ; top 15 % en commentaires et sauvegardes.", tirer: "« i feel tired / zero attention span » → solutions : le lecteur se reconnaît sur la première image.\nKairn : « j'ai tout révisé / j'ai tout oublié » → ce qui marche." },
  "7685931101587623186": { interet: 3, titre: "Brainwashed health vs actually healthy", resume: "Opposition en deux colonnes.", tirer: "Kairn : « révision qui donne l'impression de marcher » vs « révision qui marche » (relire vs se tester)." },
  "7685189292548705554": { interet: 3, titre: "Iceberg of mentalmaxxing things pt2", resume: "Iceberg : du connu en haut au plus « niche » en bas.", tirer: "Kairn : iceberg des techniques de mémoire (relire en haut, effet de test et espacement au fond)." },
  "7691710452002327826": { interet: 2, titre: "How to stop overeating", resume: "Pourquoi / quoi faire en trois slides.", tirer: "Structure pourquoi → quoi faire, transposable ; sujet hors Kairn." },
  "7693499744651414836": { interet: 3, titre: "Tier list of brainmaxxing things, with explaining", resume: "Tier list + slide qui explique le rang S+ ; l'app Journey y figure.", tirer: "Variante utile : la tier list puis une slide qui justifie le haut du classement (là où Kairn mettrait ses sources)." },
  // --- dorian.frog
  "7694034602935012628": { interet: 4, titre: "8 coding projects that are genuinely f*cking difficult", resume: "884 k vues (626 fois la médiane), 777 commentaires : un projet par slide avec « difficulty: 27/50 ».", tirer: "La note de difficulté croissante fait débattre (« créer une puce est impossible ») et blaguer (« hey claude »).\nKairn : « 7 techniques de mémorisation classées de la plus facile à la plus dure » avec une note par slide." },
  "7695174046127852821": { interet: 4, titre: "7 niche habits of superintelligent people", resume: "353 k vues : conscience de ses limites, pensée transversale, mémoire précise, premiers principes…", tirer: "« Copy them » en sous-titre ; les commentaires se comparent (« ma mémoire à court terme est nulle »)." },
  "7693311352689118485": { interet: 4, titre: "5 niche habits of superintelligent people", resume: "239 k vues, top en commentaires/vue : se contredire soi-même, liste de « questions bêtes », creuser le pourquoi.", tirer: "Habitudes d'apprentissage profond proches de Kairn (questions, mécanismes) ; promesse identitaire forte." },
  "7693273755929398548": { interet: 3, titre: "5 niche projects that will make you disgustingly good at coding", resume: "156 k vues, 9,4 % de sauvegardes ; Wondering en dernière slide.", tirer: "Liste de projets à faire plus tard : très sauvegardée." },
  "7694420862384016660": { interet: 3, titre: "5 niche skills that'll boost your superiority complex", resume: "140 k vues : lecture rapide (« on oublie aussi vite »), calcul mental, échecs.", tirer: "Le ton auto-ironique attire les blagues en commentaire." },
  "7693684060786347284": { interet: 4, titre: "5 niche ways to get smarter without studying", resume: "Comparer des choses sans rapport, prédire avant de chercher, liste de questions bêtes.", tirer: "« Prédire avant de chercher » = effet de génération, reprenable dans un carrousel science Kairn." },
  "7692417963252583700": { interet: 4, titre: "5 niche ways to get annoyingly good at learning", resume: "Wondering en slide 4 comme un conseil (« make your learning goal-based »).", tirer: "Encore la slide 4 déguisée en conseil, avec capture de l'app." },
  "7692086210554121492": { interet: 3, titre: "5 niche apps that will make you disgustingly smart", resume: "Liste d'apps (dont Anki présenté comme la répétition espacée) ; top en commentaires et sauvegardes par vue.", tirer: "Les listes d'apps attirent les questions de prix (« they ain't free, right ») : Kairn peut s'y glisser comme alternative à Anki qui n'oblige pas à écrire ses cartes." },
  "7692925607012748564": { interet: 3, titre: "5 niche free apps that will make you smart", resume: "Liste d'apps gratuites dont Anki.", tirer: "Même logique ; « free » dans le titre." },
  "7692449796543565076": { interet: 3, titre: "5 niche ways to get disgustingly smart", resume: "Simplifier, une page Wikipédia par jour, Wondering en slide 4.", tirer: "Slide 4 app, comme les autres comptes." },
  "7694718790709447956": { interet: 3, titre: "7 things you can do right now instead of scrolling", resume: "Liste anti-scroll, Wondering en slide 4.", tirer: "Kairn : « 5 choses à faire de tes 5 minutes avant de scroller » (dont la session Kairn)." },
  "7691725246138977556": { pertinent: true, interet: 3, titre: "5 niche ways to learn anything disgustingly fast", resume: "Rappel actif, interleaving, interrogation élaborative : le même contenu que Kairn.", tirer: "Publié avant le changement de format du compte (3 k vues) : le même contenu ne décolle qu'avec le nouveau format (grenouille, note de difficulté)." },
  "7694779937584205076": { interet: 2, titre: "5 niche web-dev projects that are genuinely hard", resume: "Même mécanique que le post à 884 k vues.", tirer: "La suite fait 15 fois moins : l'effet nouveauté s'use." },
  "7695530391448472853": { interet: 2, titre: "5 non-niche AI projects", resume: "Variante IA du format projets.", tirer: "Hors cible." },
  // --- veydra.cs
  "7694326000842181910": { interet: 4, titre: "You know what you should be doing. You're not doing it.", resume: "393 k vues, 8 % de sauvegardes, 149 commentaires : long texte en 10 slides sur l'inaction, couverture « animée » (voir rapport).", tirer: "Le sujet (savoir quoi faire et ne pas le faire) est voisin de « savoir comment réviser et ne pas le faire ».\nLa couverture page blanche + illustration est celle que Romain a remarquée ; le texte long passe quand il est écrit à la deuxième personne." },
  "7693506113702038806": { interet: 3, titre: "How to make someone feel understood", resume: "610 k vues, 6,3 % de sauvegardes ; structure avertissement → différence → quoi écouter → comment le dire → défense.", tirer: "Sujet hors Kairn ; structure en étapes transposable à un mécanisme de mémoire (« ce que tout le monde fait / ce qui marche / comment / ce que tu vas remarquer »)." },
  "7691035630893157654": { interet: 3, titre: "How to make anyone trust you in under 5 minutes", resume: "190 k vues ; découpage minute par minute.", tirer: "Le découpage temporel (« minute 1-2… ») se transpose : « ta révision de 10 minutes, minute par minute »." },
  "7692550477677907222": { interet: 3, titre: "How to make someone open up", resume: "152 k vues ; même gabarit éditorial.", tirer: "Couverture page blanche + gravure : la DA science Kairn en est proche." },
  "7660596477428829462": { interet: 4, titre: "How to study like a peak human", resume: "62 k vues (26 fois la médiane de l'époque) : rappel actif, interleaving, sommeil.", tirer: "Le seul post d'étude du compte, avec des chiffres non sourcés (« 4x as effective ») : Kairn ferait la même chose, sourcé.\nPeu de sauvegardes (0,7 %) : l'ancienne DA sombre de veydra gardait moins que la page blanche actuelle." },
  "7687253341872622870": { interet: 2, titre: "How to conquer emotional addiction", resume: "Top en commentaires/vue ; sommaire des slides en couverture.", tirer: "Le sommaire en couverture (« slide 1 : what it is… ») annonce la valeur : à tester." },
  // --- bdnf.milly
  "7681333188714646814": { interet: 4, titre: "The secret to memorizing anything", resume: "338 k vues, 7,5 % de sauvegardes : rappel actif, nootropique, encodage profond.", tirer: "Sujet Kairn exact sur un compte « cerveau » : la mémoire attire. Kairn garderait les slides rappel actif et encodage, jamais la slide nootropique." },
  "7673909968159919390": { interet: 3, titre: "Personality types and their IQ ranges", resume: "320 k vues, 670 commentaires (0,21 % des vues, parmi les plus hauts taux de l'échantillon) : classement contestable.", tirer: "Un classement de personnes fait débattre en masse, mais les estimations ne sont pas sourcées : à ne pas copier tel quel.\nLe mécanisme (classer, chacun cherche sa case) se transpose à « quel type de réviseur es-tu »." },
  "7676523516900019486": { interet: 3, titre: "Every form of intelligence", resume: "351 k vues, 364 commentaires (0,10 %) : QI, QM, QE, QA.", tirer: "Chacun se situe et commente. Kairn : « les 4 façons d'oublier » (ne pas encoder, ne pas récupérer, interférence, pas d'espacement)." },
  "7674290558549953823": { interet: 1, titre: "The nootropic iceberg", resume: "Iceberg de nootropiques, 228 commentaires (0,21 %).", tirer: "Fait commenter (débat sur les substances) mais sujet exclu pour Kairn." },
  "7684514161577053471": { interet: 3, titre: "How to study for 10+ hours", resume: "234 k vues ; les commentaires contestent l'idée d'étudier 10 heures.", tirer: "Le désaccord est venu d'une promesse excessive : Kairn peut répondre « pourquoi 10 heures ne servent à rien sans rappel »." },
  "7674650911158930718": { interet: 2, titre: "Games that can literally grow your brain", resume: "122 k vues, top en sauvegardes.", tirer: "Promesse « grow your brain » : registre à éviter (neuromythe proche)." },
  "7684509344636931358": { interet: 2, titre: "How to think under extreme pressure", resume: "689 k vues, 7,1 % de sauvegardes.", tirer: "Le gabarit 4 slides texte dense + image scientifique sur fond uni tient de très bonnes sauvegardes." },
  "7685617202707385631": { interet: 3, titre: "How to make your brain learn faster", resume: "Neuroplasticité, fatigue cognitive, consolidation pendant le sommeil.", tirer: "Contenu proche de Kairn, ton plus jargonnant." },
};

const exclus = /nootrop|ADHD|Autism|TDAH|autisme|stack/i;
const sortie = {};
for (const p of stats.posts) {
  const n = notes[p.id];
  if (!p.gagnant && !n?.pertinent) continue;
  const d = parDefaut[p.compte];
  const v = lireJson(join(ICI, "vision", "lecture", `${p.id}.json`), null);
  let base = { ...d };
  if (p.compte === "bdnf.milly" && exclus.test((v?.sujet ?? "") + (v?.slides?.[0]?.texte ?? ""))) {
    base = { interet: 1, resume: "Nootropiques ou pathologie traitée par des substances.", tirer: "Sujet exclu pour Kairn (pas de substance, pas de promesse médicale). Seul le gabarit visuel est à regarder." };
  }
  if (p.compte === "veydra.cs" && !n) {
    base.interet = /procrastin|study|discipline|doing/i.test(v?.sujet ?? "") ? 3 : 2;
  }
  if (p.compte === "mentalapp" && !n && v?.format === "liste_conseils" && p.nSlides <= 1) base.interet = 2;
  sortie[p.id] = { ...base, ...n, titre: n?.titre ?? ((v?.slides?.[0]?.texte ?? "").replace(/ \/ /g, " ").replace(/@\S+/g, "").trim().slice(0, 90) || undefined) };
}
writeFileSync(join(ICI, "notes-kairn.json"), JSON.stringify(sortie, null, 1));
console.log(Object.keys(sortie).length, "notes");
