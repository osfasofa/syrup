# VISION — the spool-world

*Owner, 2026-08-31. The vision shifted, and this writes it down. Nothing here
is built yet; the charter still governs what ships. This document decides
direction, not design.*

## The shift

Prometheizz is becoming an **unlockable audio/chat/game app**. The session
chat is the front door and stays the front door. Behind it: spools that
**splice together, branch off each other, and rejoin** — friends sharing
spools and building their own space out of them. Rooms linked to rooms form
mazes, worlds. An **adventure mode** boots from the terminal (the console)
once unlocked.

## What already exists (the prior art is real)

The loom already explored this space — `../spools/docs/spools-of-spools.md`
(August 2026) priced nearly all of it, and the physics is measured, not
guessed:

- **A link inside a spool is a capability, and there are three grades**:
  the full link (the gift — read/write forever), the sealed reference
  (know it exists and where it rendezvous, cannot open it — "there's a door
  here; ask a person for the key"), and the bare mention. The grades are the
  trust system, and they already parse today.
- **`kind: 'spool'` is the whole convention**: a spool wound onto a spool,
  with a petname body, `parent` for structure, and a small `data.role`
  vocabulary (`home`, `next`, `prev`, `offshoot`). Shelves, chains, trees
  and webs fall out of one entry kind. Clients that don't understand it
  already ignore-and-preserve it.
- **Splice was spiked and the seam doesn't show**: fork = new spool + whole
  corpus crossing with lineage intact (a fork can rewind to before it was
  born); reunion is one exchange of updates performed by a human trusted
  with both keys. Subsetting is the other operator — a *retelling* — and
  the two are complementary, not variants.
- **The trust physics is stated**: transitive closure is the blast radius
  (handing a collection of full links hands the whole reachable subgraph);
  sealed references keep the friction social; revocation is rotation and it
  cascades up the graph — so hubs stay tiny and intimate, breadth lives at
  the leaves. The desk repo's framing binds here too: **a shelf is a
  permission manifest — reach is exactly the links held.**
- **There is no global graph, structurally.** Every edge lives sealed inside
  some spool. A world is exactly what was handed to you, person to person.
  That is the game's substrate, not a limitation of it.

## What this app makes of it

- **Tunnels are doors, and doors have grades.** Today's tunnel chip shares
  the full key silently. It must become a ceremony: share the way in, or
  only the fact of the place. A sealed tunnel *is* a locked door — the maze
  mechanic is the trust mechanic, one and the same.
- **The world map is a traversal, not an index**: the tree/graph of rooms
  reachable from here, drawn lazily from links held, never by opening every
  child (sockets and cellular are the cost; the loom priced it).
- **Branching and rejoining are verbs in the console** (`/branch`,
  someday `/splice`), with provenance wound both ways (`home` sealed by
  default; `offshoot` at the origin) — family trees of rooms by convention.
- **Adventure mode is mostly already built**: rooms are nodes, tunnels are
  edges, sealed references are locked doors, and a full link wound inside a
  room is a found key. The game loop is the existing machinery plus taste.
- **Syrup stays a vessel.** SDK wants go upstream as evidence (standing
  asks: `stash.remember`; someday `splice()`); conventions travel as prose,
  and nothing here forks the SDK.

## The satchel and the world (proposed data structure)

*Appended same day, after the owner's answers: unlocks are secret commands —
Easter eggs, undocumented and untabbable until learned, learned by USE or by
GIFT; the map is its own screen ("world"); spells and consumables form an
inventory; eventually users script their own hidden games.*

Everything is entries in two spools, and every mechanic is a wind:

**The satchel** — your personal spool (the shelf pattern: private, synced
across your devices, rewindable). It is at once your spellbook, your
inventory and your permission manifest — and the manifest is best said
plainly: **it is your key ring** (owner, 2026-08-31). Your reach is exactly
the keys you carry; a sealed reference is a door you have seen but cannot
open, riding the same ring. Two ways it bends from a metal one: a key given
is a key copied (capability physics — you cannot hand a key back), and
changing the locks (rotation) is how a key is ever taken away:

- `kind: 'spell'` — a command you know. `body` is the word (`/world`),
  `data` may carry where it came from. The console's vocabulary = the base
  commands + your satchel's spells; completion and the hints only ever show
  what you hold. Learning by use: speak the secret and it winds itself in.
  Learning by gift: someone winds the spell into a room; taking it copies
  the wind into your satchel.
- `kind: 'item'` — a consumable. Spending is the entry idiom: soft-delete
  plus a `used` child — the satchel's history is your adventure's record,
  and rewind is archaeology. Honesty note: an item whose power is a link
  can be copied (capability physics; no protocol change can prevent it) —
  single-holder is a convention, and provenance in the history is how a
  double-spend shows. Items that truly transfer are given away: wound into
  the receiver's room, soft-deleted from yours — spending IS giving.

**The world** — a shared spool of spools (the campfire pattern), one per
built space. Rooms wound with petnames and roles; the world screen renders
its lazy traversal:

- doors are `kind:'spool'` entries and their GRADE is the lock: a full link
  is an open door, a sealed reference is a locked one you can see.
- a key is an `item` whose data carries the full link — found lying in a
  room, taken into a satchel, spent on a door. "A full link wound inside a
  room is a found key," now literally.

**Secrets that stay secret in a readable spool** — the trick that makes
user-authored Easter eggs possible with zero trust machinery:

- `kind: 'trigger'` — `data: { match: sha256(secret word), gift: … }`.
  The room's spool is readable by everyone in it, but the trigger stores
  only the HASH of the word; the client hashes what is said and compares.
  Speak "xyzzy" in the right room and the gift winds — and nobody learns
  the word by reading the spool. (Low-entropy words are guessable; for a
  game, that is a feature.)
- Scripts are DECLARATIVE, never code: triggers are data the client
  interprets (on-say, match, gift). No eval, ever — a user's hidden game
  is entries, not programs, and that is the trust answer.

All of it is convention on the shipped SDK — ignore-and-preserve keeps every
other client sane, and nothing above adds a spec sentence.

## The Tapestry (proposed: the world drawn as threads)

*Appended 2026-08-31, owner asking for "a visual graph of everything that
happens on a spool and what spools come off of what… like a git flow with
the threads coming out and coming back in."*

Not boxes and arrows — THREADS OF TAPE, on a canvas, scrolled through time
with the same grab-and-fling physics as every tape here:

- every spool is a horizontal thread; the room you stand in runs bright
  through the centre;
- entries are beads: notes as ticks, voice takes as segments with real
  duration, doors as diamonds, keys as glints, crossings-out as gaps —
  the rhythm of a room visible at a glance;
- a branch PEELS OFF at the door's timestamp, a smooth curve into its own
  lane; a sealed reference is a dim dashed stub that fades after a
  centimetre — the trust grades draw themselves;
- a splice divides one thread into two parallel lanes (sharing bead
  history left of the split); a rejoin curves them back into one — the
  merge, drawn as tape. The Tapestry is the standing argument for /splice.

V1 SHIPPED as two projections of one model — the RECORD (play-order
groove, edge → label event horizon, satellite discs for doors, spinning
and scrubbable) and the LANES — toggled on the world page.

Lazy and honest, per the loom's pricing: v1 beads only the current room's
thread plus the spurs it knows (all local, zero network); v2 unrolls a held
thread on request; v3 draws splices when /splice lands. It is the world
screen's grown-up form — the list was v1 of the map.

## The time-splice head (first body shipped)

The owner's riff, 2026-08-31: every spool has an in and an out; a looping
spool oscillates forever and modulates on the point where it was broken; a
splice point is a HEAD — record-player style, read-only — that goes onto
the deck. First body: /mount lays a held spool's whole life onto a real
deck as a scratchable, looping record with the splice baked audibly at the
seam. In/out = birth → now (zero new grammar). Later bodies, still open:
marked in/out points, the head drawn on the Tapestry riding the other
disc, write-heads.

## The newborn ladder (first rungs shipped)

You are born as a god with amnesia: a name the app gave you, one ticker,
and nothing else. Touch → the terminal (and the mic question, once). Words
→ the world. From there the words of power, the doors, the keys, the deck.
Next rungs, not yet built: earning the ROOM itself (before it, you speak
into a void?), invitations as earned power, being NAMED by another (the
only way names change hands), and ability-compatibility when you stand in
spools out of your league — with a way to exit gracefully. The principle
that governs displays governs everything: starter gear is never deleted;
upgrades are payoffs.

## Open questions for the planning table

1. ~~The unlock~~ — answered: secret commands, learned by use or by gift;
   undocumented and untabbable until held (the satchel).
2. ~~Sealed tunnels~~ — answered by the playable layer (`docs/ADVENTURE.md` §5,
   2026-09-03): *name it in the story and let it stand there, locked, in the
   list of ways on.* A locked door in prose is a hook, not a bug report.
3. ~~The shelf~~ — answered by the satchel: the personal spool is
   satchel/shelf in one; a WORLD is a shared spool-of-spools, distinct.
4. ~~`/map`~~ — answered: its own screen, called "world".
5. Rotation as eviction: what does "changing the locks" look like in a
   world your friends hold pieces of?
6. ~~The first secret~~ — fully answered by the blessed campaign
   (`docs/CAMPAIGN.md`, 2026-09-03): the first key lies in the antechamber
   (the vault key, dropped by its oldest word), and the house teaches every
   spell one room at a time. xyzzy was retired by the owner the same day —
   sequenced behind the house going live.
