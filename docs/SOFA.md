# SOFA — the person, the plate, the sofa, the house

*Design document, written 2026-09-05 from the owner's riff of that morning — **BLESSED by
the owner the same day** (the sign-off was the spoken word: "bless the sofa"). Decided
slots (D1–D6) are canon; open questions (Q1–Q11) stay open and are answered by new
blessings named by slot, never silent rewrites. Design first, code later; the charter still
governs what ships. Every line
marked **(owner)** is the owner's word, with the date; every line marked **(proposed)** is
the collaborator's reading, offered for the blessing and open to correction. Slots (D1…,
Q1…) are anchors for amendment — a new blessing, never a silent rewrite, as CAMPAIGN.md
set the custom.*

*This document supersedes the "A side / B side" face and the room-level rack policies of the
2026-09-04 plan where they conflict; UX-006 (the rack in the room) stands as built and is
re-read here as the sofa's rack. Prior art: `VISION.md` (spools, grades, the satchel),
`docs/ADVENTURE.md` (the trust model IS the game), `docs/CAMPAIGN.md` (the house),
CHARTER §1–3 (the signal path, one crossfader, no mixer), §36 (the cassette is yours),
§54 (grades chosen out loud), §70 (the room is the rack).*

---

## 0. What this is

The first time anyone builds a brand-new application on spools, and the words for its parts
were being invented as we went. The owner's riff put them in order, from the domain down to
the person's ears. This file writes the ladder down so the code can follow it, one ticket at a
time, and so the brand's root word — OSFA, SOFAKIT, the **sofa** — lands in the product where
it belongs: as the unit of collaboration.

The thesis in one line **(owner, 2026-09-05)**: *we have to think of this as a shared
peer-to-peer thing — if I show up at your house, maybe I'm just riding my sofa.*

## 1. The building (D1 — the vocabulary)

| word | what it is | in the code today |
|---|---|---|
| **the house** *(owner leaned house; label was the first pick — Q1)* | the domain; serves the client; puts its name on the front | `prometheizz.vercel.app` (static files + `/api/blob`) |
| **the front** | the storefront homepage, no fragment: marketing, the brand, one door in | not built — a bare visit mints a room today (the newborn boot) |
| **the desk** | the client, the operating system you download; everything it holds lives on your machine | `src/main.ts` and the decks, IndexedDB/OPFS/localStorage |
| **a door** | a link, sealed or keyed; the fragment the machine reads and the server never sees | `#spool=…&relay=…&k=…` |
| **the green room** | where a door opens: who's here, the terminal, the takes, the plates left to hear, which sofas are out | the session card + the stape + presence (basic mode's whole surface) |
| **the floor** | the instruments the house provides: decks, crossfader, metronome | deck A, deck B, `#xfade`, `#metronome` |
| **the console** | the person (§2) | the cassette card + its sources row + the listener |
| **the crate** | the person's shelf of plates and albums; the satchel is the crate's private drawer (spells, keys, presets) | `#crate`, the satchel spool |
| **a sofa** | one to three consoles patched together, one sofa track (§4) | not built; UX-006's rack becomes the sofa's |
| **the hall** | the world: doors to other rooms | `#worldview`, the tapestry |
| **the tour** *(proposed, Q2)* | the teaching campaign — the house showing you around, one room and one key at a time | `docs/CAMPAIGN.md` ("the house") |

Facts the words rest on: everything after `#` never leaves the browser; the relay is a dumb
byte relay that holds nothing readable; the pocket keeps sealed copies as a courtesy; there is
no server-side directory of rooms, ever — the world is exactly the doors you were handed.

The chat is renamed **the terminal** in code and on the settings page **(proposed)**, because
the owner gave "console" to the person. The docs already use terminal for it.

## 2. A person is a console (D2)

**(owner, 2026-09-05)**: *a person is basically a console. console has a cassette deck, a
microphone input, two inputs, two outputs* — and, corrected the same hour: *we want the send.*

```
CONSOLE  (this is you)
  cassette        four mono tracks, readable and writable — working memory
  mic             an input of its own: its permission ceremony, its feedback caveat
  in 1            the floor (the crossfader's mix)     (owner: "in 1 is the floor only" — default; re-patchable later, maybe)
  in 2            other people: a sofa-mate's send, a station on the air, tab audio when alone
  out L, out R    your ears
  send L, send R  your hands: what you hand out  (owner: "send is always on")
```

The three signals **(proposed, not objected to)**:

- **The record head** — what the cassette takes: the inputs switched on. Switches, never
  faders; the engine sums, it does not mix (CHARTER §3).
- **The ears** — the floor's mix, the cassette playing back, and whichever inputs you have
  switched to *hear* (today's `hear` button, one per input from now on).
- **The send** — the mic, in 1, and the cassette playing back. **Never in 2.** That is the one
  rule that keeps two people from echoing across a sofa or a station, and it is what makes the
  send yours: it carries what you did, not what you received. The send goes nowhere until
  something is patched to it, like a physical send.

What already runs: the cassette is four tracks (`TRACKS = 4`); the mic is `enableInput` behind
the one-time permission; in 1 is `fader.out` into the cassette deck; in 2 is tab audio; the ears
are `ctx.destination`; the listener is the ears' tape. The send is new: a stereo bus in
`Sources` with a media-stream tap for the wire.

## 3. Plates and albums (D3)

**(owner, 2026-09-05)**:
- *cassette is 4 mono tracks (working memory for console).*
- *a plate is 1 sided, mono or stereo. read only after cut.*
- *an album is 2 sided, each side either mono or stereo.* Bound from **any two plates**.

So: a cut takes a region of the cassette through a track mask and presses one plate — one
file, hashed, read-only (`cutPlate`, unchanged). An **album** is two plates bound under one
name as side A and side B. A compilation is an album; a split with a friend's plate is an
album; a cassette cut twice is the fastest way to press one. Plates stay plates: nothing about
cutting, printing or sharing changes. A deck plays a side; **flip** plays the other.

Data **(proposed)**: a `kind:'album'` entry `{device, who, name, a: sha256, b: sha256}` in a
room (an album offered) and in the satchel (an album kept); the crate lists albums beside
plates; the two plates travel as they do today.

## 4. The sofa (D4)

**(owner, 2026-09-05)**: *a sofa is for 1–3 people. this is the root of a collab. it can be one
person chillin. two people vibin. or three people gettin weird. 4 is too much, and deserves
another sofa.* And: *each sofa gets eight mono tracks. that's the max. each sofa gets three
cushions (seats). seats claim tracks. each seat is guaranteed two tracks (left and right
ears). a full sofa of three people has three stereo people and one sofa track.*

In the console's terms **(proposed)**:

- **Sitting down** patches your send to the others' in 2 and theirs to yours. Your ears hear
  the sofa through in 2; your cassette records it the same way. Nobody is pulled onto a sofa:
  you are offered a seat or you ask — the trust step, chosen out loud (§54).
- **The seating chart**: cushion one is tracks 1–2, two is 3–4, three is 5–6; tracks 7–8 are
  the **sofa track**. Get up and your pair is free; the next to sit claims it. Nobody is ever
  on someone else's tracks. Three seats of two tracks is why three is the limit and four needs
  another sofa: the tape runs out.
- **Where the eight tracks live**: peer to peer there is no one tape. Each seat's cassette is
  four tracks — its own send on 1–2, the sofa as heard on 3–4. Three cassettes, one sofa. A
  **sofa cut** gathers the seats' takes off the link (as `/mount` gathers a room) and the
  eight tracks fall out: three hand pairs at full fidelity from their own machines, the sofa
  track from whoever had it. Honest: each seat's copy of the sofa is off by network time; a
  cut made from the hands has no such smear. Tape physics.
- **The sofa's rack**: inside a sofa the rack is `shared` (UX-006's policy, scoped to the
  sofa); between sofas it is an `offer` (you may copy another sofa's rack, never move it);
  `seed` is what riding your own sofa already means. The `mint` becomes the sofa's, not the
  room's — **Q4**.
- **A seat's album**: a seat's cassette cuts into two plates, *hands* and *heard*; binding
  them is the album a seat carries home. The heard side is the presentation; the hands side
  is the parts — this is where the old "A side / B side" idea lands.

Open (§9): what the sofa track is (Q3), whether a cushion follows you between rooms (Q5),
who owns a sofa cut (Q6), whether three is enforced or honored (Q7).

## 5. Trading: grades on plates and albums (D5)

Plates and albums are shared and traded **(owner)**. The grade is on the thing, chosen out loud:

- **listen only** — the preview travels, the plate never uploads; they hear it, cannot print
  or cut it. On an album: side A travels, side B is held. *(The old "A side" send.)*
- **playable** — the plate arrives in full; put it on a deck, cut it, tape it.

"Through the cassette" is **not** a grade **(owner, 2026-09-04)**: it is the receiver's own
patch — in 2 records whatever the link plays — because nothing a sender says can stop a
receiver taping what their speakers play, and the cassette is nobody's hand but yours (§36).
The grade withholds the file, never the sound.

## 6. On the air (D6)

Radio is the send with a wider patch: **on the air** connects your send to every in 2 in the
room that **tunes in**; a station is presence, not an entry; what anyone keeps of it they
record. Signaling rides the room's sealed presence channel; media is peer to peer, STUN only,
and the card says so when two people cannot reach each other. (The transport study of
2026-09-04 stands; the module folds into the console's patch panel rather than a card of its
own — **Q8**.)

## 7. What changes in the shipped app

- The **cassette card becomes the CONSOLE card**: the cassette, then a patch panel — mic, in 1,
  in 2 — each with `record`, `hear` and `send` switches; the send's own meter; out L/R implied.
  The listener stays the ears' tape and joins the console (the ears' side).
- The **chat becomes the terminal** in words; it moves to the **green room** as its own layer
  (with the stape, presence, sofas out) rather than a card on the rack — fixes the page jump.
- **Basic / full** stop being modes: basic is "the green room only", full is "the floor is
  open". The `?mode=` door stays as the switch between them for now.
- **UX-006** stays: the `mint` and `rack` entries become the sofa's when sofas exist; until
  then a room's rack is one sofa's rack, which is what it already is.
- **Every tier is kept** (DISPLAYS.md): the cassette's face, the sources row, basic mode, the
  session card are starter gear; the console, the sofa and the green room are payoffs.

## 8. Phases and tickets (build order)

| ticket | what | depends on |
|---|---|---|
| **UX-007 the console** | the send bus + media tap in `Sources`; per-input record/hear/send switches; the CONSOLE card (cassette face unchanged, patch panel added); the listener as the ears; chat → terminal in strings and comments; the never-in-2 rule tested | — |
| **UX-008 albums and grades** | `kind:'album'` + binding any two plates in the crate; flip on a deck; grades on plates and albums (listen only / playable) as a two-chip ceremony from the crate and `/send`; the pipeline reuses stored pointers and stops after the preview for listen-only; the receiver's crate tells the truth; `/mount` skips listen-only | UX-007 (plates route through the console) |
| **UX-009 the sofa** | a `sofa` entry (seats, tracks, the sofa track); sit / stand as a ceremony; the send ↔ in 2 patch over WebRTC (the radio transport); the seating chart in the green room; the sofa's rack = UX-006 scoped to the sofa; a seat's album; the sofa cut | UX-007, UX-008 |
| **UX-010 on the air** | the send to every in 2 that tunes in; stations in the green room; record it if you want it | UX-009's transport |
| **UX-011 the green room and the front** | the terminal as its own layer; the front page; basic/full as layers | can start any time; the owner's two open calls (Q9, Q10) first |

Each ticket: a node test for the pure parts, a Playwright suite (two contexts on the real
relay where people meet), a CHARTER entry in the owner's voice, HANDOFF §4/§5, DISPLAYS.md
tiers, the README kinds table, `just check-all` green, staged when it lands.

## 9. Open questions

- **Q1** house or label for the domain (owner leaned house, 2026-09-05).
- **Q2** if house: the campaign is retitled "the tour of the house" by a new blessing.
- **Q3** the sofa track: the floor's record (proposed) or the sum of the room.
- **Q4** the `mint` moves from the room to the sofa: a room can then hold several minted sofas.
- **Q5** does a cushion follow you between rooms, or does every sofa start fresh seating.
- **Q6** who owns a sofa cut: the one who pressed cut, or all three carry the album home.
- **Q7** three seats: enforced by the tape (a fourth cannot claim tracks) or honored.
- **Q8** radio as a card, or as the console's patch panel with a wider patch.
- **Q9** a keyed link lands in the green room, or the maker straight on the floor.
- **Q10** on a wide screen the green room and the floor side by side, or one at a time.
- **Q11** can in 1 ever be something other than the floor (owner: "not sure").

## 10. Asks (for src/)

This file is the ask. Blessed 2026-09-05: the first cut of code is UX-007 the console.
