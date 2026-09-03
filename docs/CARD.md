# CARD — the ceremony

*Design document, 2026-09-03. This is ADVENTURE §12's "smallest cartridge" given its
working parts: the compose ceremony, the standard tail, the receiving moment. It
concretizes ask #12 (which said: design pending, do not build ahead) — with this doc,
the pending is over. Nothing here adds an entry kind, a spec sentence, or an SDK ask:
the card is sugar over the shipped model, end to end.*

## 0. One sentence, then the trick

A card is a room made for one person in minutes — a message, maybe a sound, maybe a
picture, maybe a word hidden in it — sent as a link, opened like a mailbox.

The trick that makes it all cheap: **the card plays itself, using machinery that
already shipped.** The envelope is the scene (narrated on arrival — phase A). The
contents are the feed (a take *grows in and plays* on arrival — shipped autoplay; an
image renders as an entry — ask #11). The secret is a trigger (shipped). The chain is
a chip (phase A). Opening a card link IS the card happening. Zero new rendering,
anywhere.

## 1. The ceremony — `/card`, an interview in the console

`/card` is a spell (untabbable until held; spread by the colophon, §2; seeded by the
campaign's mailbox, CAMPAIGN P9). Speaking it starts a short interview — prompts on
the notice tape, answers typed or chipped, every answer compiling to a standard wind:

```
  you>  /card
        · a blank card. what's it about?
  you>  for dana's birthday
        · say your piece. every line goes on the card. seal it when you're done.
  you>  happy birthday you absolute menace
  you>  we made you a loop. it's mostly cowbell
        [ record a sound ]  [ use a plate ]  [ skip ]
        (hold-to-talk, or a plate dragged from the crate)
        · the sound is on the card.
        [ put a picture on it ]  [ skip ]
        · the picture is on the card.
        [ hide a word in it ]  [ skip ]
  you>  [ hide a word in it ]
        · what word?
  you>  menace
        · and the gift when they say it? (a whisper · a key you hold · a spell you hold)
  you>  whisper: look under your doormat. no reason.
        · sealed. the flag is up.  ✉ for dana's birthday
        [ copy the link ]  [ walk in ]
```

Step by step, what each answer winds:

| step | answer | the wind |
|---|---|---|
| about | a name | `newSpool()`; the name becomes the stash label and the door petname wherever it's later shared |
| message | 1..n lines | the scene (`kind:'scene'`): a standard mailbox opening beat + the lines as the card's narration |
| sound | memo or plate | the shipped take-sharing path — the exact pipeline a voice memo rides today |
| picture | paste/drop | an entry carrying URL + sha256 through the blob pipeline (ask #11; the ceremony ships without this step until it lands) |
| secret | word + gift | `kind:'trigger'`, hash + sealed gift — `/hide`'s machinery verbatim |
| seal | — | the colophon (§2), then the link handed back |

Rules of the interview: every step after the message is skippable; nothing is timed;
`[ walk in ]` at the end drops the maker into the card to fuss with it — a card is a
room you hold, so it is never done until you stop (add a take tomorrow, `/scene` a
better line; the entry idiom does the versioning).

**Provenance: none by default.** A card is a gift, not a branch — it carries no `home`
reference to where it was made unless the maker asks (`[ tie it home ]`, an optional
chip at seal time, winds the sealed `home` exactly as `/branch` does). Cards are for
handing across trust boundaries; silence about origin is the safe default.

**Grade: full, always.** A card's link carries the key — a sealed card is "I made you
a thing you can't open," which is a bit, not a default. (Someone will make that card
on purpose someday. Fine. They'll have to seal the link by hand.)

## 2. The colophon — the standard tail

Printing kept a word for the note at the end of a book that says how it was made.
Every card ends with one: a chip, a trigger, and the gift of `/card` itself.

```
        [ how was this made? ]
        · somebody spooled this for you. now you know how it feels.
        · you learn /card — spool something for somebody.
```

This is the mailbox loop's whole engine (ADVENTURE §12): receiving teaches making,
making spreads only by being given, and the chain letter stays one that respects you.
Mechanism: a trigger on the chip's phrase, gift = spell `/card` + the whisper — shipped
machinery, nothing new.

The colophon is **on by default and the maker can strike it** (`[ no colophon ]` at
seal time — it's their card). Default-on because the loop is the point; strikable
because a card with a magician's "no, I won't say how" is also a legitimate art form.

**Blessed, and the origin on the record (owner, 2026-09-03).** The colophon has a name
older than the printing jargon: **Nana.** The owner's grandmother printed cards — and
then taught the owner to make them too. That is the whole mechanism, one generation
up: culture travels by someone who loves you showing you how. Every card's last chip
is her move, generalized. The words above are blessed as drafted; the sentence was
hers before it was ours.

## 3. Receiving — the mailbox moment

The opener clicks a link. What happens next is phase A plus things already live:

1. The scene narrates: the mailbox beat, then the maker's lines.
2. The take grows in from the right **and plays** — the shipped arrival-autoplay is
   the card's magic moment; the card is heard before it is fully read.
3. The chips stand ready: the secret (if hinted), the colophon.
4. If the maker is standing in the room when it opens — presence is shipped — the card
   becomes a place you go through *with* them. A card knows when you're standing in it.

And the lifespan is the physics, restated once: visited, it stays warm; forgotten, it
fades from the pocket's courtesy window while every device keeps what it held. Cards
are allowed to be mayflies. That was always the point.

## 4. Under the hood — the complete inventory

A sealed card contains, at most: one spool · one scene · one trigger per hidden word ·
one colophon trigger · the takes and pictures it carries as ordinary entries. Every
one is a shipped kind or a phase-A kind. A client that knows none of this opens a
card and sees a small chat room with a voice message in it — which is the
ignore-and-preserve contract working, and honestly not a bad card either.

## 5. What this changes in the asks (ADVENTURE §15)

- **Ask #12 is now designed** — this document is its spec. Build order inside it:
  the interview (message + sound + secret + colophon) ships first; the picture step
  waits on ask #11 and slots in without touching the rest.
- **Ask #8 grows by one**: `/card` joins GRANTABLE (the colophon gifts it; the
  campaign mailbox gifts it; it must be giftable like the rest).
- **CAMPAIGN P9's dependency resolves here**: the antechamber mailbox arms the day
  the ceremony ships.

## 6. Open questions

1. ~~The colophon's exact words~~ — blessed 2026-09-03, origin recorded in §2. Nana's
   move; changed only by a new blessing.
2. **Card dress in the lists** — does a card wear ✉ in the stash/links desk, or stay
   indistinguishable from any room? Lean: the label is enough; dress is the client's
   taste later. Decider: seeing one in the list.
3. **Multi-line scenes vs. the one-line console** — the interview accepts lines until
   sealed; is there a max? Lean: no stated max, the notice tape's patience is the
   natural limit. Decider: making a long one.
