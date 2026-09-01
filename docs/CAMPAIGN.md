# CAMPAIGN — the teaching game (skeleton)

*Skeleton for the writing session, 2026-09-01. This is the flagship cartridge of
`docs/ADVENTURE.md` §11 — the game that teaches the app through play — with every secret
word, every line of prose, and a handful of owner calls left as blanks. The structure is
decided enough to build against; the voice is the owner's to write. Blanks are numbered
(`W1`, `P1`, `C1`…) so the session can point at them.*

*Spoiler warning to future us: once filled in, this file is the answer key to the whole
game. It stays true to HANDOFF §7's rule — plain while the repo is private, scrubbed
before it ever flips public, and no word in here ever appears in a shipped string.*

---

## 0. The player's arc (the spine, restated)

Born a god with amnesia → touch wakes the terminal → words wake the world → the game
teaches every power by making a room that needs it → the summit is the instrument. The
principle throughout: **the app never explains itself; the rooms do.** Nothing in the
campaign is a tutorial popup wearing a costume — every lesson is a place.

Two front doors, both honored:

- **The handed link** (the main door): someone gives you the antechamber. You are born
  *inside the game*.
- **The cold open** (no link): you are born into your own empty room. The campaign can't
  reach you until someone hands you a door — which is itself the lesson. The cold open
  needs one line of prose (P1) somewhere gentle acknowledging the void. *(Owner call
  C1: does the cold open stay a void on purpose, or does the app whisper one hint that
  doors come from people?)*

## 1. The unlock ladder (what is earned, where, in order)

| act | room | player learns (by doing) | granted there | mechanism |
|---|---|---|---|---|
| 0 | (no room — birth) | touch, the mic question, first words | the terminal, the world | shipped awake ladder |
| I | the antechamber | `look`, chips, `go`, a locked door, `take`, the ring | first key (the vault) | scene + existing `opensesame` trigger |
| II | the vault | secret words are real; spells exist | **/world** (first spell) | say-trigger W2 |
| III-a | room three (new) | reading the world screen; door grades | **/key** | say-trigger W3 |
| III-b | room four (new) | leaving keys for others; giving | **/hide** | say-trigger W4 |
| III-c | the voice room (new) | hold-to-talk; being heard | **/branch** | say-trigger W5 (see §4 honesty note) |
| IV | the summit (new) | you can make places; the family tree | **/mount**, **/disc** | say-trigger W6 |
| — | (everywhere, forever) | the speedrun | everything above at once | `xyzzy`, built-in (owner call C2) |

Display loot rides the same grants (ADVENTURE §8): /world brings the world screen and
the Tapestry toggle; /mount and /disc bring the deck-facing surfaces. Full mode remains
the settings-page door it already is — the summit's scene *points* at it (P7) rather
than gating it. *(Owner call C3: should the summit grant a spell that IS the full-mode
door, making the instrument literally a game reward, or stay a pointer?)*

Owner call **C2, the xyzzy question** (ADVENTURE §11): keep the built-in as the
all-at-once cheat code, or retune it. The campaign above works under either answer.

## 2. Act I — the antechamber (`cobalt-cabin-385`, exists — grow, never regenerate)

What exists already: `opensesame` → drops the key to the vault; `moonlight` → whisper
("the walls remember everything said in this house"). Both stay; the writing wraps
around them.

- **Scene** (P2): the room's prose. Must accomplish, in the owner's voice: make `look`
  worth doing; put the vault's locked door in the fiction; hint the *shape* of W1
  without saying it (a person in the room can hint the rest — hinting is multiplayer
  content).
- **W1** — the vault word. **Decided-unless-rewritten: `opensesame`** (live in the
  fixture). The writing session either blesses it or replaces it (replacement = new
  trigger wound, old one crossed out once trigger-retirement ships).
- **Chips** (C4, choose 1–3): candidates — `look at the shelves` (answered by a
  sub-whisper, P3), `go: the vault` (bounces off the lock with words, teaching that
  locked doors talk), `go: the way you came`.
- **`moonlight`** stays as-is: the first proof that some words are only flavor — not
  every secret is a lock.

## 3. Act II — the vault (exists as a locked target; scene unfurnished)

The first spell. The moment the toy shows its hand.

- **Scene** (P4): the payoff for the first key — and the hint for W2. Tone question for
  the session: the vault should feel *earned*, the first room that talks to you like
  you're in on something.
- **W2** — speaks the first spell into being: grants **/world**. The scene's last line
  should make speaking it feel like an incantation, because it is one.
- **A sealed door onward** to room three — visible from the moment you arrive (locked
  doors are hooks). The grade ceremony: sealed, key found later.
- Naming note: the door petnames ARE the directions the prose uses. Whatever P4 calls
  the way onward, the door entry's body matches it exactly.

## 4. Act III — three new rooms (to be branched; codes assigned at furnishing)

Each room exists to *need* its power. Skeleton per room — name (N), scene (P), word (W),
and the proof-of-learning, which is always fictional pressure, never enforcement
(stage-play locks, per the two-lock doctrine):

- **Room three** (N1, P5, W3 → **/key**): the world-screen room. Its prose should only
  fully make sense to someone who has opened /world and looked — the room *describes
  itself in map terms* and the fiction asks you to find something only the world screen
  shows. W3 grants /key; the scene seeds why leaving keys for others matters (act III-b
  needs it).
- **Room four** (N2, P6, W4 → **/hide**): the giving room. The fiction: this room wants
  a secret of *yours*. You learn /hide here, and the room's ask is that you hide a word
  of your own before moving on — unenforceable, stated as ritual. *(Design note: the key
  onward can be dropped by the author via /key in plain sight; the ritual is the toll,
  the key is not actually gated on it.)*
- **The voice room** (N3, P8, W5 → **/branch**): asks to *hear* you. **Honesty note the
  prose must respect: triggers hear typed words only — the mic is raw audio, nothing is
  transcribed, and we never fake otherwise** (charter: never fake pending features). So
  the voice is invited by the fiction, not detected by the machine: the scene asks you
  to speak aloud *and then* type the word you spoke (W5). The room hears you twice —
  once as sound for whoever is present, once as text for the trigger. Corny, honest,
  and it teaches hold-to-talk exactly where it belongs.
- **Door topology** (C5): three-in-a-chain (each key found in the previous room), or a
  hub-and-spokes off the vault (any order)? Lean: chain for the first campaign —
  ordering is pacing, and pacing is what a first campaign is for.

## 5. Act IV — the summit (new room)

- **Scene** (P7): the instrument revealed. W6 grants **/mount** and **/disc**; the
  prose points at the deck, the crate, the whole studio — and at the full-mode door on
  the settings page (or grants it outright, per C3).
- The summit's last gift, per ADVENTURE §10's thesis, is builderhood: the scene should
  end by telling the player, in so many words, that everything they just walked through
  was wound by someone like them — and that `/scene` exists (C6: is /scene granted
  here, at the summit, or gifted only person-to-person? Lean: granted here — the
  campaign's final word is "now make one").

## 6. The words table (the writing session fills this)

Guidance: lowercase, one word or a tight phrase; guessable-on-purpose is a *feature*
(low entropy is lore, not a bug); nothing that collides with real commands; nothing a
person would type by accident mid-sentence... unless that's the joke.

| slot | room | grants | word |
|---|---|---|---|
| W1 | antechamber | key: vault | `opensesame` (bless or replace) |
| W2 | vault | /world | ____ |
| W3 | room three | /key | ____ |
| W4 | room four | /hide | ____ |
| W5 | voice room | /branch | ____ |
| W6 | summit | /mount, /disc | ____ |

Prose slots: P1 (cold-open line) · P2 (antechamber) · P3 (shelf whisper) · P4 (vault) ·
P5 (room three) · P6 (room four) · P7 (summit) · P8 (voice room). Names: N1–N3 (the
three act-III rooms — their door petnames and their spool labels).

Owner calls: C1 (cold-open hint) · C2 (xyzzy) · C3 (full mode as reward vs pointer) ·
C4 (antechamber chips) · C5 (chain vs spokes) · C6 (where /scene is earned).

## 7. Furnishing plan (when the words exist and phase A ships)

Order of operations, honoring the landmines (HANDOFF §5):

1. Antechamber first (it exists): wind the scene (P2/P3 + chips), bless-or-replace W1.
   Fresh browser context, linger ~10 s, `leave()` before closing.
2. Vault: scene P4, trigger W2, the sealed door onward (target must exist first — so
   actually branch rooms three/four/voice/summit *before* furnishing the doors that
   point at them; build the map back-to-front).
3. Each new room: **one fresh context per room**, one visit; never revisit to add winds
   from the same profile (the pocket-deposit failure). Scripted furnishing beats manual.
4. Keys placed per C5's topology, via /key from the author's context.
5. Walk the whole campaign end-to-end as a newborn in a fresh private window before
   telling a soul. The walk IS the test; the suite (`adventure.mjs`, src lane) covers
   the mechanics, not the poetry.

Dependencies: phase A of ADVENTURE §15 (scenes, chips, verbs) for acts to narrate;
nothing here needs trigger v2 — the whole campaign runs on say-triggers, deliberately.

---

*Next step: the writing session. Bring the voice; the blanks are numbered.*
