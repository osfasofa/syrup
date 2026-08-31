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

## Open questions for the planning table

1. The unlock: what earns adventure mode — a command found, a key held, a
   room reached?
2. Sealed tunnels need the SDK's link grammar only (drop `k`) — but how does
   a client *show* a door it cannot open, honestly and enticingly?
3. The shelf: does the spools list become a spool itself (multi-device,
   shareable), and is that the same object as a "world"?
4. `/map`: tree view on the notice log's pattern, or a page of its own?
5. Rotation as eviction: what does "changing the locks" look like in a
   world your friends hold pieces of?
