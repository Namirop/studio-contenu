# Writing rules — Kairn carousels (English, US)

These rules cover the slide text and the post caption for the English account. The audience is
American; who exactly they are (the reader, their situations, the words to use and avoid, the
caption question) comes from the target block given with these rules. The writing model gets this
whole file before it writes.

**Write in English from the start. Never translate from French.** Think in American references
and situations, taken from the target's scenes. If a sentence sounds like a translation, rewrite it.

**The cover makes sense on its own, in two seconds**, to someone who has never seen the account:
it names what it's about (your Spanish, a book, a tutorial, your saved posts). Write what a creator
would actually say out loud.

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

The carousel must **help someone who will never tap on Kairn**. Each middle slide gives
something you can do tonight with nothing to install. If a tip only works "with the app", it's a
bad tip: rewrite it as a standalone move.

## Memo template (`--type memo`)

### Cover

- Two proven hook shapes:
  1. **"N [ways/techniques/…] to [goal]"** — e.g. "4 ways to remember what you read",
     "3 study techniques that feel like cheating". The cheating register is a figure of speech,
     never literal.
  2. **A moment the reader recognizes**, in one line ("You studied all night and blanked on
     question one").
- `nombre` = the number in accent color (= the number of techniques).
- `titre` = 2 to 3 short lines, broken cleanly (the array = the line breaks).
- `sous_titre` = one line that names the pain or the paradox, with no numeric promise
  ("so simple it feels like cheating", "when it's gone three days later").

### Technique slides

Three fields, in this order (the labels "THE TECHNIQUE" and "THE KEY" are fixed by the
template; never write them in the JSON):

- `instruction` (bold, white): **the action**, a short concrete imperative. 1 to 2 lines.
  E.g. "Close the book before you take notes."
- `reflexe` (bold, accent): **the detail that makes it work** — the constraint or nuance.
  1 to 3 lines. E.g. "Write the question the paragraph answers."
- `corps` (white, regular): **why it works**, 2 to 3 sentences. Often a contrast ("A highlight
  is something you reread. A question is something you answer. Only one of them tests you.")
  that lands on the concrete benefit. No filler.

### Last slide

- `titre` (accent, 3-4 lines): a reframe that gives the whole carousel its point.
- `ligne` (bold, white): a dated call to action on the first technique ("Start with #1
  tonight.").
- `paragraphe`: see "Kairn" below.
- `lien`: `kairn.me/en`, lowercase.

## Kairn

- Memo template: Kairn appears **only on the last slide**, nowhere else (not on the cover, not in
  a tip). Science template: Kairn has its own slide, right after the mechanism it automates, and
  the last slide never mentions it (see `regles-science.md`).
- **"Link in bio" is allowed on slides** (decision of 10/12/2026): a URL on a slide isn't
  clickable, the bio link is. The science template places "Link in bio" on the Kairn slide and
  the last slide.
- Memo template, last slide: one sentence that states the **whole mechanism**: *you paste what you learn, it asks you again
  at the right time*. Tie it to one or two earlier slides ("Kairn does #2 for you: you paste
  what you learned today, and it asks you again at the right time.").
- No superlative, no "download now", no price.
- The link is written `kairn.me/en`, all lowercase.

## Caption (post description)

In this order:

1. a **question** everyone has their own answer to (it opens the comments);
2. a **first-person example answer** in the same calm tone ("Mine is…", "For me it's…");
3. the **hashtags** listed in the prompt (lowercase), and nothing else after them.

No emoji, no "follow for more". ("Link in bio" lives on the slides, not in the caption.)
