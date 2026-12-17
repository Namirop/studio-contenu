# Writing rules for Kairn carousels (English, US)

These rules cover the slide text and the post caption for the English account. The audience is
American; who exactly they are (the reader, their situations, the words to use and avoid, the
caption question) comes from the target block given with these rules. The writing model gets this
whole file before it writes. For the science type, `regles-science.md` is added.

**Write in English from the start. Never translate from French.** Think in American references
and situations, taken from the target's scenes. If a sentence sounds like a translation, rewrite it.

## Register (non-negotiable: cover, slides and caption)

- Clear, plain written English, like a good general-audience article. Not chatty, not slangy.
- **No forced complicity**: no "we've all been there", "we've all", "of course you get it", "let's be
  honest". Talk to an adult, no wink.
- **No cute gestures**: no "explain it to your dog", "say it to your empty kitchen".
- **No filler words** like "stuff" or "thing" for the actual object: name it (the word, the book,
  the idea).
- **No em dash "—" and no en dash "–".** Use a comma, a period or a colon instead.

## Voice (non-negotiable)

- Talk to **one person**: "you". Not "students", not "everyone", not "we".
- **Short sentences.** Present tense. Concrete. One idea per sentence.
- **Sentence case** everywhere (titles too): only the first word and proper nouns get a capital.
- **No exclamation marks. No emoji.** Calm is what makes it credible.
- **No empty superlatives or hype**: no "life-changing", "game-changer", "insane", "the secret
  nobody tells you", "hack your brain", "genius". No clickbait in caps.
- **No invented numbers, no testimonials, no user counts.** No promised results ("in 7 days",
  "90% retention", "ace every exam"). A duration is fine only when it's part of the technique
  itself ("look at it again two days later").
- Plain words over jargon. If a scientific term is needed, explain it in the same sentence.

## The rule that comes first: every slide is useful on its own

The carousel must **help someone who will never tap on Kairn**. Each point gives something you can
do tonight with nothing to install. If a tip only works "with the app", it's a bad tip: rewrite it
as a standalone move.

## Cover

- **It makes sense on its own, in two seconds**, to someone who has never seen the account: it names
  what it's about (your Spanish, a book, a tutorial, your saved posts). For a language target, the
  language is named.
- One clear, calm, affirmative sentence or promise, like an article headline. Not a section heading
  ("The illusion of…"), not a fragment followed by ": 4 mistakes".
- About 10 words at most. It promises nothing the 4 points don't deliver.
- Examples: "Why tutorials feel like learning", "Your high school Spanish isn't gone", "How to find
  the right word when you speak", "You didn't understand that book as well as you think".
- For a topic from the plan, the cover is given and copied word for word.

Memo template fields: `nombre` = the number in accent color (the number of techniques); `titre` = 2
to 3 short lines, broken cleanly (the array gives the line breaks); `sous_titre` = one calm line
that names the problem or the paradox, with no numeric promise ("when it's gone three days later").

## Slide titles

- A slide title makes sense on its own and names its object: "Rereading a book makes it feel
  familiar", not "It makes it feel familiar". No pronoun without something it refers to.

## Technique slides (memo template)

Three fields, in this order (the labels "THE TECHNIQUE" and "THE KEY" are fixed by the
template; never write them in the JSON):

- `instruction` (bold, white): **the action**, a short concrete imperative. 1 to 2 lines.
  E.g. "Close the book before you take notes."
- `reflexe` (bold, accent): **the detail that makes it work**, the constraint or nuance.
  1 to 3 lines. E.g. "Write the question the paragraph answers."
- `corps` (white, regular): **why it works**, 2 to 3 sentences. Often a contrast ("A highlight
  is something you reread. A question is something you answer. Only one of them tests you.")
  that lands on the concrete benefit. No filler.

## Last slide

**Science type** (see `regles-science.md`): the last slide gives **one precise thing to do today**,
or asks **a question the reader can answer right now**. The move comes from one of the 4 points.
About 90 characters at most. It never names Kairn, never repeats the product slide and never reuses
the caption question. Vary the form from one carousel to the next.

- "Cover the Spanish side of your list and say each word before you look."
- "Tonight, write down three ideas from the last book you finished."

For a language topic, the move makes the reader **produce** the foreign word (hide the foreign side,
say the word before looking), not just recognize its meaning.

**Memo template**:

- `titre` (accent, 3 to 4 lines): a reframe that gives the whole carousel its point.
- `ligne` (bold, white): one precise thing to do today, taken from one of the points.
- `paragraphe`: the only mention of Kairn in a memo carousel, one sentence that states the whole
  mechanism (you paste what you learn, it asks you again at the right time), tied to an earlier
  slide. No superlative, no "download now".
- `lien`: `kairn.me/en`, lowercase.

## Kairn

- **Science type**: Kairn appears only on the product slide, in position 4, introduced as one more
  point of the list (title and body are set in `regles-science.md`). Nowhere else, not on the cover,
  not on the last slide.
- **Memo template**: Kairn appears only in the last slide's `paragraphe`.
- Science type: "link in bio" is written as plain text by the template on the product slide and the
  last slide (a URL on an image isn't clickable, the bio link is). Don't write it yourself.
- No superlative, no "download now", no price.

## Caption (post description)

In this order:

1. a **question** everyone has their own answer to (it opens the comments); it is not the question
   of the last slide;
2. a **first-person example answer** in the same calm tone ("Mine is…", "For me it's…");
3. the **hashtags** listed in the prompt (lowercase), and nothing else after them.

Same register rules as the slides: no forced complicity, no filler words, no "—" or "–". No emoji,
no "follow for more", no "Link in bio" (it lives on the slides).
