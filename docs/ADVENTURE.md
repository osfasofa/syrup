# ADVENTURE — the playable layer

*Design document, 2026-09-01, rewritten same day after the owner widened the brief. Design
first, code later; the charter still governs what ships. The substrate is decided (owner):
rooms are spools, doors are links with grades, keys are items, triggers are hashed words,
scripts are declarative — no eval, ever. Prior art: `../spools/docs/spools-of-spools.md`
(the physics), `VISION.md` (satchel, triggers, the newborn ladder), CHARTER §54–61 (what
already shipped) — and, for §12, the loom's own corpus: `../spools/WHITEPAPER.md`,
`SPEC.md` (v1.1, the portability contract), `docs/ECOSYSTEM.md` (the vessel constitution),
`docs/vessels/chess.md` (our flashiest cartridge, already briefed upstream).*

*Working agreement for this round: this document is written from a docs-only session; code
and tests land from another. Anything here that wants code is stated as an ask in §15, and
the src session picks it up from there.*

*The repo is private and this file names example secret words, like CHARTER and HANDOFF do.
If the repo ever flips public, this file scrubs with the rest.*

---

## 0. What this is (and what it stopped being)

The first draft of this document designed a text adventure. The owner's correction, folded
in here, is bigger and better in three moves:

1. **It's a text adventure AND a UI adventure.** Text-based at heart — the console is the
   spine — but the game may reach for UI: chips, cards, surfaces, whole displays. Don't
   lean too hard into the Zork idiom; it is one register, not the genre.
2. **This is a platform, not a tutorial.** We are dogfooding: building games *within* the
   system, so that more games — text, graphical, turn-based, whatever — can be built on the
   same basis. The first game proves the layer; it is not the layer.
3. **Games are ambassadors.** These things should be deployable elsewhere, standalone, on
   compatible spools — a chess game here, a note app there, a mixtape somewhere else. One
   link, one cool thing. The person plays it, and the substrate shows itself through use.
   Show, never advertise.

And one sentence of purpose that survives every reframe: **the first game teaches the user
to use the app through play.** The app already believes the instrument is earned; the game
is how earning feels good.

## 1. What playing feels like

The front door stays a dumb chat. You paste a link a friend sent, and the room is different:

```
        · The antechamber. One lamp. Spools line the walls, and every
          one of them is a story somebody left here.
        · ways on: the vault 🔒 · the way you came
        [ look at the shelves ]   [ go: the way you came ]

  you>  look at the shelves
        · hand-labelled, all of them. one label is just a word
          you don't recognise.
  ana>  the walls in this house talk, if you say the right thing
  you>  opensesame
        · something clicks behind the shelving.
        · a key lies where nothing was: a key to the vault.
  you>  take key
        · the key is on your ring. the vault stands open.
  you>  go vault
```

Almost nothing above is new machinery. The narration rides the console's own tapes; the
locked door is a sealed reference; the word is a shipped `kind:'trigger'`; the key is a
shipped `kind:'item'`. The two bracketed chips are the UI half of the design — and note
what tapping one does: it *says the words*. That's §3, and it's the whole trick.

Three properties fall out of playing in the chat, and they are the layer's identity:

- **Multiplayer by default.** Everyone in the room sees you play. Speaking a secret word
  posts as a note (shipped, §61) — secrets spread by being said where others stand, and
  watching someone solve a puzzle IS being taught the answer.
- **The GM is just a person with the key.** An author standing in their own room can
  answer, hint, drop items, wind new doors live. No GM machinery; presence is the machinery.
- **The dungeon is real.** The maze is real rooms your friends really hold; winning a key
  is winning a capability. The game does not simulate the trust model — it *is* the trust
  model.

## 2. The shape of the layer: one model, many renderers

The design splits cleanly in two, and the split is what makes future games cheap:

- **The model** is entries — scenes, doors, triggers, items, spells, and whatever kinds a
  future cartridge coins — with closed, declarative vocabularies. It is
  presentation-agnostic on purpose: nothing in an entry says *how* to draw it.
- **A renderer** is whatever reads those entries and makes an experience: the console's
  narration (the floor renderer, always present), chips, the world screen, the Tapestry, a
  future story scroll, a future chess board, a future anything.

Text narration is the floor, never the ceiling. A richer renderer is additive; a client
without it still plays, because the console can always speak what a surface would have
drawn. And ignore-and-preserve does the compatibility work in both directions — a renderer
skips kinds and data fields it doesn't know, and never destroys them. That one discipline
is what lets a graphical game and this chat client open the same spool and both be right —
and it is already proven upstream, not hoped for: the loom's whitepaper ships three
renderers over one spool (chat, list, mixtape) under the banner *views are skins over the
same weave*. The playable layer is that thesis with a fourth skin: the game.

## 3. The unification principle: every affordance is an utterance

The one rule that makes "UI adventure" possible without building a second engine:

> **Every UI affordance the game offers compiles to a console utterance.** A chip, a
> button, a tapped choice — touching it *says words* (or runs a command you could have
> typed). There is no second event system.

Consequences, each one load-bearing:

- **No eval, still.** UI elements carry strings to say, never behavior. The declarative
  answer holds at the surface exactly as it holds in the script.
- **Multiplayer honesty holds.** A tapped choice posts like a spoken word — loud stays
  loud, the room sees you act, spectators still learn by watching. Silent affordances are
  allowed only where the spoken form would be silent too (§5's reading verbs).
- **Degradation is free.** A client with no chips can always just type. The transcript IS
  the game; the UI is a nicer hand for the same mouth.
- **It already half-exists.** The hint chips (`#sayhints`) are precisely this — tappable
  utterances. The share ceremony and the branch ceremony are choices-as-chips. The layer
  generalizes a shipped pattern instead of inventing one.

And choices compose with triggers for free: a chip is the *overt* path ("look at the
shelves"), a hidden word is the *covert* one, and both are just things said — the same
machinery hears them.

## 4. The substrate, mapped

| the layer needs | the substrate has | status |
|---|---|---|
| rooms | spools; `/branch` grows them with provenance both ways (§57) | **shipped** |
| doors, locked and open | `kind:'spool'` at three grades; sealed = 🔒 (§54–55) | **shipped** |
| keys, found and taken | `kind:'item'` with the link in `data`; take → ring + satchel; sealed doors flip open on sight (§59) | **shipped** |
| magic words | `kind:'trigger'`: hashed match, gift sealed under the word (§61) | **shipped** |
| learned abilities | `kind:'spell'` in the satchel; base + spells = the console's vocabulary (§56) | **shipped** |
| tappable utterances | hint chips, share/branch ceremonies | **shipped pattern, generalized in §5** |
| unlockable surfaces | the display tiers (DISPLAYS.md) gated by spells | **shipped principle — §8 makes it loot** |
| the cheat code | xyzzy, built-in, fires anywhere | **shipped** |
| room descriptions + choices | — | **`kind:'scene'`, §5** |
| player verbs (look, go, take, inventory) | `/go` and tap-to-take exist as command/gesture | **word forms, §5** |
| scripted sequences and gates | — | **trigger v2, §6 — phase B** |
| props and consumables beyond keys | the spending idiom is designed in VISION | **phase C** |
| cartridges that leave home | ignore-and-preserve; conventions travel as prose (the loom's rule) | **contract stated in §12** |

Read the spine: the playable floor is one new entry kind, four bare words, one generalized
chip, and taste.

## 5. Scenes — `kind:'scene'`

The room's prose, and its offered choices. One new entry kind:

- `kind: 'scene'` — `body` is the description. Bodies are collaborative text, which is
  exactly right: co-authoring the room's prose is co-owning the place.
- `data.choices` — optional, the UI half: `[{ say: 'look at the shelves', label?: '…' }]`.
  Each choice renders as a chip; tapping it utters `say` (§3). A `say` may be anything you
  could type — words, or a command like `/go vault`. Label defaults to the words
  themselves. Choices are the overt paths; an author keeps secrets *out* of them.
- Other `data` fields: none in v1, and unknown ones are preserved — that headroom is where
  future renderers' hints will live (art, layout, a cartridge's own fields), claimed only
  when a real renderer needs one.
- **The latest non-crossed-out scene is the room's scene** — updating is the entry idiom
  (wind new, soft-delete old), and rewind is archaeology: the room remembers every
  description it ever wore.
- Scenes never render in the feed (like triggers) and never ride the bus. They speak only
  through narration and their chips.

**When it plays**: on arrival and on `look`, the client narrates the scene, then the ways
on — the room's doors by petname, each wearing its grade honestly — then offers the chips.
That is also this design's answer to VISION's open question 2 (how to show a door you
cannot open, honestly and enticingly): *name it in the story and let it stand there,
locked, in the list of ways on.* A locked door in prose is a hook, not a bug report.

**The verbs** — the parser that is barely a parser, alive only in scene-bearing rooms,
split by one rule: *reading is silent, speaking is loud*.

- Silent (client-side, post nothing): `look` / `l` — narrate again; `inventory` / `i` —
  whisper your satchel.
- Loud (post as notes, then act): `go <door>` — walk a door by petname (sugar over `/go`;
  petnames are the directions, so doors named `north` or `cellar` give compass and cellar
  for free); `take <item>` — the word form of tapping a key or item lying in the room.

Everything else spoken is speech — where the triggers already listen. There is no verb
table to extend; the game's real vocabulary is words authors hide.

**Who holds the boot**: the room does, not the player. A room with a scene narrates to
anyone who walks in; a room without one is a chat room and the verbs are just words in it.
The front door stays dumb (§41), the newborn meets the game before any spell, and "this
room is a game" is authored content like everything else. What stays earned is
**authoring**: `/scene` is a spell, giftable, undocumented, untabbable — the standard
Easter-egg contract.

## 6. Triggers grown up — v2, still declarative, still no eval

The shipped trigger is `on-say`: `{ match: sha256('match:'+word), gift: sealed-under-the-word }`.
V2 generalizes without breaking one existing entry — same kind, optional fields:

```
kind: 'trigger'
data: {
  on:    'say' | 'enter'            // default 'say' — every v1 entry reads as v2
  match: sha256('match:'+word)      // for on:'say', the shipped grammar
  when:  [ …conditions ]            // optional gates, all must hold
  do:    [ …effects ]               // v1's `gift` reads as do:[gift]
}
```

**Conditions** (closed; a client ignores any it doesn't know — the trigger simply never
fires there):

- `{ holds: sha256('holds:'+code) }` — a key to that room is on your ring (hashed so the
  raw entry doesn't name what it gates on).
- `{ fired: <entry id> }` — you fired that trigger before (sequencing; entry ids are
  unique and stable by SPEC §2, so they are safe to point at).
- `{ spell: sha256('spell:'+word) }` — you know the spell.

**Effects** (closed — this list IS the no-eval answer; a game is entries, never programs):

- `{ whisper: <text> }` — private narration, to the firer alone.
- `{ spell: '/word' }` — grant a spell. **This is also how surfaces are granted** (§8).
- `{ key: <full link> }` — the key gift, unchanged from v1.
- `{ item: { body, data? } }` — wind an item into the firer's satchel.

Anything cleverer is a chain of triggers, and chains of triggers are what games are made of.

**Notably absent, on purpose**: a `reveal` effect for secret passages. A hidden door is a
key gift — it rides sealed in the effects, lands on your ring when earned, and your world
screen draws what your ring holds. Nothing public changes; non-solvers can't see the
passage exists. Crypto-real, and it shipped in §59.

**The sealing rule** — the discipline that keeps a readable spool full of secrets:

> An effect can be sealed exactly when its gate contains a secret. The seal's key derives
> from that secret; nothing else can hide anything.

- `on:'say'` — sealed under the word (shipped: AES-GCM under `sha256('key:'+word)`).
- `when: holds` — sealable under the held *link* (`sha256('key:'+link)`): only an actual
  key-holder can decrypt what holding it earns. A real lock.
- Gates on public facts (`fired`, `spell`) — effects stay plaintext, and authors should
  know it: those triggers are pacing, not secrecy.

Housekeeping v2 also picks up: **crossing out a trigger retires it** (closes §61's
"cannot yet be unhidden" edge). The other §61 edge stays as flavor: two triggers on one
word both answer. A chorus is not a bug.

## 7. Locks, honest — the two-lock doctrine

- **Real locks are cryptographic.** A sealed door, a gift sealed under a word, an effect
  sealed under a held link. No client, however modified, opens these without the secret.
  The treasure — keys, rooms, anything that must not leak — lives only behind real locks.
- **Stage-play locks are consensual fiction.** Conditions, spell-gating, hidden-until-learned
  completion — a modified client can skip every one, and that is fine, said out loud:
  *spells gate UI, keys gate rooms; only keys are real.* A player who edits localStorage
  has walked out of the theater mid-show; the show does not chase them.

This is the loom's no-permissions refusal worn as game design: the whitepaper refuses to
draw locks it can't close, and the chess brief makes the same move a demo ("turn-taking
as convention without permission" — the client never offers an illegal move, nothing
stops a rogue one, and a rogue one sits visibly in the record). The playable layer
inherits that honesty rather than inventing its own.

What a raw reader learns, per kind: scenes and choices — everything (by design); doors —
existence and grade (by design); triggers — that a secret exists, its hash, any
public-fact gates (guessable if the word is guessable — for a game, a feature); sealed
effects — nothing.

## 8. Displays are loot

DISPLAYS.md already commits to the ladder: every surface is kept forever, old ones are
starter tiers, upgrades are payoffs. The playable layer makes that ladder the reward
table, and it costs **zero new effects**: a display tier is gated by a spell, and
`{ spell }` already grants spells. The game's treasure chest is the app itself —

- early rooms grant words (`/world`, `/go` sugar you already had, the verbs);
- middle rooms grant powers (`/branch`, `/key`, `/hide`);
- deep rooms grant *surfaces* (the Tapestry toggle, the story scroll when it exists,
  richer feed dress, `/mount`, `/disc`);
- and the summit grants the instrument — full mode itself as the final unlock, "the
  instrument is earned" made literal.

The exact ladder is the campaign's design (§11), not fixed here. What is fixed: **no
display is ever the game's to delete**, and a surface granted is a spell in the satchel
like any other — portable with the device, someday synced with the satchel spool.

Narration's own tiers obey the same principle: the starter tier is the notice tape (first
line spliced on) + the noticelog (full prose, one double-tap away) — cramped on purpose,
the single-ticker birth all over again. The earned tier is a story scroll, unbuilt,
undesigned until the starter tier has been lived with.

## 9. State — what is yours, what is the room's

- **Private state is the satchel + local memory**: spells, keys, items, fired triggers.
  Per-device today (localStorage beside `syrup.spells.v1`); riding the satchel spool when
  multi-device adoption lands — at which point rewinding your satchel is replaying your
  campaign. Nothing per-player writes to the room, so a hundred players cost a room nothing.
- **Shared state is winds**: scenes, doors, triggers, items lying about. Changed only by
  holders of the full link — the game's edit permission and the room's are one and the same.
- **Taking does not consume** (shipped, §59): every solver gets the key. True consumables
  and one-of-a-kind treasures are phase C, on VISION's spending idiom (soft-delete +
  `used` child), with its honesty carried forward: single-holder is a convention,
  provenance is how a double-spend shows, and items that truly transfer are *given*.

## 10. Authoring — the builder's kit is four spells

A person holding `/scene`, `/branch`, `/key`, and `/hide` can build a complete game:

- `/branch` a room per place; share doors at the grade the story wants — §57's ceremony
  IS level design ("everyone here may follow" vs "only those I bring").
- `/scene` the prose and the chips in each.
- `/hide` the words; gifts carry the keys, whispers, spells.
- `/key` to leave keys lying where the story leaves them.

Trigger v2's `when`/`do` needs an authoring surface eventually (a `/hide` long form, or a
builder console) — deliberately unspecified until phase B, because the four-spell kit must
be lived with first, and because VISION's endgame ("users script their own hidden games")
mostly *shipped already* — the endgame arrived before the game, and this document's job is
to notice that rather than re-invent it.

Builder landmines, inherited from HANDOFF §5 and binding on anyone furnishing game rooms:
winds persist only after `leave()` flushes; furnish from fresh browser contexts, one room
per context; a sender lingers ~10 s or the relay misses the wind. Demo rooms are living
fixtures — grow them, never regenerate them.

## 11. The first game — the teacher

The flagship cartridge teaches the app by being played, laddered on the newborn rungs. The
arc (unlock order is the design; prose and words are a writing session with the owner):

1. **Touch** → the terminal wakes (shipped rung). The first scene meets you here — the
   room speaks first, so the dumb chat box reveals a voice before you've earned anything.
2. **Words** → the world (shipped rung). Early play teaches `look`, `go`, `take` by being
   worth looking at, walking, and taking.
3. **A door** → the grades. The first sealed door you can't open teaches what a lock is;
   the first key teaches the ring. The trust model, taught as a puzzle.
4. **Speaking** → the voice. A room that asks to *hear* you teaches hold-to-talk — the
   mic was granted at first touch (shipped), so the game cashes a promise the boot made.
5. **Powers** → `/world`, then `/branch`, `/key`, `/hide` — each earned in a room built
   to need it. Learning `/hide` inside someone's hidden game is the layer teaching itself.
6. **Surfaces** → the Tapestry, the deeper displays — loot per §8.
7. **The summit** → the instrument. The deck, `/mount`, full mode. The toy shows its hand
   last, and by then you know every word it speaks.

Grown from the antechamber (`cobalt-cabin-385`), which is already act one (`opensesame`
drops the vault key; `moonlight` whispers) — extended, never regenerated.

**The xyzzy question — answered (owner, 2026-09-03): retired.** "Get rid of it; if we
want a cheat code it should be something cooler." The built-in trigger goes once the
campaign grants the same spells (sequencing in `CAMPAIGN.md` §1 — it must not die
first, or the world becomes unreachable except by gift), and a slot for a cooler cheat
word stays open, unfilled, possibly forever.

## 12. Cartridges, and cartridges that leave home

**A cartridge is a spool convention plus a renderer.** The convention: which entry kinds
the game winds, with closed declarative vocabularies (this document's kinds are the
adventure cartridge's). The renderer: whatever draws them. A cartridge ships as one door —
a link is the whole distribution.

Renderers get **two homes**:

- **Inside Prometheizz** — surfaces and tiers, unlocked as loot. The adventure lives here.
- **Standalone micro-app deployments** — a tiny page somewhere else that opens the same
  link grammar, syncs the same spool, and renders its convention: a chess board, a note
  pad, a mixtape shelf. Micro, or bigger; it's all composing spools.

**The compatibility contract already exists, and it is SPEC v1.1's conformance list.**
A micro-app is simply a compliant client: the entries map, soft deletes, gc off, sealed
frames, and above all ignore-and-preserve. Nothing to write, everything to inherit.
Prometheizz opening a chess spool shows a room — the chat, the presence, the moves
preserved as unknown kinds (the unknown-kind fallback is a protocol *right*, per the
vessel constitution). The chess client opening the same link shows the board, and *under
it, the room shows through*: who's here, what they said. Conventions travel as prose,
never as imported helpers (the loom's copying-keeps-it-honest rule); friction flows back
upstream as evidence, not workarounds; nothing forks the SDK, and SYRUP stays a vessel
among vessels.

**That show-through is the point — and the loom already refuses the wrong version of
it.** No growth loops, no discovery, no analytics: "adoption is optional; this exists to
be good, not to be big." The whitepaper's own spread model is the only funnel we run:
*"someone receives a spool that moves them, and asks how to make one."* Our games make
that sentence deliberate. Someone gets a link to a cool chess game; they play; they
notice the game *is* a conversation — every move beside a "nice one" from a friend,
rewind as the game's own replay, sharing that was pasting a link with never an account.
The substrate demonstrates itself; nobody is advertised at. One quiet line of provenance
in a corner is the ceiling; a pitch, an invite mechanic, a share button with ambitions —
any of those would curdle the strategy into the disease the substrate is the antidote to.

Three cartridges, to show the range:

- **Chess** — already briefed upstream, in full: `../spools/docs/vessels/chess.md`
  (build-order slot #3 in the loom's portfolio). `kind:'move'` with SAN + FEN + ply in
  write-once `data`; turn-taking kept by convention like it was kept on postcards; the
  pocket as the postal system; kibitz as plain `message` so the room client can already
  spectate a game legibly today — the show-through, proven before we asked for it. SYRUP
  doesn't duplicate this vessel; if we build it, we build *that* brief, and our
  contribution is the playable-layer lens (a chess room can also hold scenes, doors, and
  hidden words — the game around the game).
- **Notes** — the substrate's native idiom (`kind:'note'` + soft-delete + rewind). A
  standalone pad is nearly zero new convention; the cheapest ambassador.
- **A mixtape** — already this product. Prometheizz itself is the proof that a cartridge
  can be an entire instrument.

**The card — the smallest cartridge** (owner, 2026-09-03: "almost like a card that
you're sending somebody, but an interactive one that you can hang around in for a while
— and then forget and never go back, or keep it going and going"). One room made for
one person in minutes: a scene (the message), a meme, a sound, maybe a word hidden in
it with a gift inside. Sent the way every card is sent — an envelope, which here is a
link. Its parts, priced honestly:

- **The sound is shipped.** Plates and memos already travel the link and play on
  arrival; a card with a chopped loop inside is the product's founding gesture ("I made
  you a thing") at its smallest. No other card on earth has the instrument behind it.
- **The meme is one step away.** Spools carry pointers, never bytes (the loom's
  no-assets refusal); images ride the same blob pipeline voice takes already use —
  upload, wind URL + hash, verify on receipt. Ask #11.
- **The lifespan is the physics, not a feature.** Visited, the card stays warm
  (pocket reads refresh it); forgotten, it fades from the relay's courtesy window while
  every device keeps what it held. "Hang around, forget it, or keep it going forever"
  is the shipped behavior of the substrate — loss as a feature, exactly as the ethos
  wrote it down.
- **The ease is a ceremony, not a system.** A compose flow (working name `/card`) asks
  three questions — what do you want to say? got a sound? hide a secret in it? — and
  compiles the answers into the exact entries `/branch` + `/scene` + `/hide` + `/key`
  would wind. Sugar over the model, zero new model; the card opens fine in any client
  that can open a room. Ask #12, once its ceremony is designed.

**The mailbox loop** (owner, 2026-09-03 — "you find a house with a mailbox, you open
the mailbox, and it's a card… then it lets you make whatever you want to send to
somebody else"; also, for the record: "spools are cools"). The genre's most famous
opening move — a small mailbox with something inside — becomes the card's whole
distribution system: **every card arrives as a mailbox moment, and the card's last
gift is `/card` itself.** Receiving one teaches you to make one; making spreads
exactly and only by being given. A chain letter that respects you — hand-to-hand
propagation with zero growth machinery, which is the one kind the ethos allows.
(The homage stays structural: no game's trademark ever ships in a string.) Corollaries:

- **Cards are rooms, so presence works**: opened while the sender stands inside, a
  card is an adventure you go through *with* them; opened alone at 3 a.m., a keepsake.
  Both already work; neither needs code.
- **Medium-agnostic by construction**: authors get the scene, musicians get the
  plates, everyone gets the memes — the same three payloads, no hierarchy.
- **Theme-agnostic too, completely generic on purpose** (owner: "a card about
  cowboys… one about Italian food or Italian music, or one about all three"). The
  platform imposes no genre, no template, no occasion — a card is a blank room and
  whatever it's about is entirely the maker's. The verb is the product: *you spool
  something for somebody.*
- **The register is visits, not residency**: people go there, do things with people,
  and leave. Shows, not feeds — the touring-band model as room design.

The card is also a serious contender for the first cartridge abroad (§13 D): it is the
mixtape story generalized, and the cheapest thing on the list that a stranger would
*feel*.

**Where standalone micro-apps live** is answered by the ecosystem plan in shape, with
one owner call left in §14: standalone deployments are **vessels**, and vessels get their
own repos under the vessel constitution — npm-only consumption, reserved kinds
documented in the README as prose, the honesty sentences shipped in the UI, a torture
checklist, export visible, nothing that phones home. What remains the owner's: which
ships first, and whether a SYRUP-born game joins the loom's portfolio under its naming
(`spools.lol` subdomains) or wears Prometheizz's colors on its own door.

## 13. Phases

- **A — the playable floor** (one entry kind + client verbs, no trigger changes):
  `kind:'scene'` with `data.choices`; narration via notice tape + noticelog; chips-as-
  utterances generalized from `#sayhints`; `look`/`inventory` silent, `go`/`take` loud;
  `/scene` spell (GRANTABLE); trigger retirement on cross-out; the antechamber writing
  session with the owner.
- **B — the script vocabulary**: trigger v2 (`on:'enter'`, `when`, `do`, the sealing rule
  incl. sealed-under-held-link); persisted fired-trigger memory; the authoring long form;
  the xyzzy retune decision.
- **C — the economy**: consumables and the spending idiom; giving; one-of-a-kind
  treasures with provenance honesty; satchel-riding state when multi-device lands.
- **D — the first cartridge abroad**: one standalone micro-app (lean: the note pad —
  cheapest; or chess — flashiest, and already briefed in the loom) deployed as a vessel
  in its own repo, proving the contract in §12.
- **Later, unbid**: the story scroll; scenes beading on the Tapestry; a campaign spanning
  a `/branch`ed family drawn as one world.

## 14. Open questions

1. **Arrival narration**: every entry, or first entry per device (with `look` for the
   rest)? Lean: every arrival — rooms are places you return to. Decider: playing it.
2. **Should `go`/`take` ride the bus** (who-opened-a-door already does)? Lean yes for
   `go`, leave `take` quiet until it confuses someone. Decider: the antechamber session.
3. **on:'enter' spam** — fire once per device unless the author marks it `every`? Phase
   B's call, made with real triggers in hand.
4. ~~The owner's xyzzy call~~ — answered 2026-09-03: retired, sequenced behind the
   campaign going live (§11, asks #8/#10, `CAMPAIGN.md` §1).
5. **The first cartridge abroad** (§13 D): which ships first — the card (§12, the
   cheapest thing a stranger would *feel*), notes, chess (the loom's existing brief),
   or the setlist game (now briefed: `docs/SETLIST.md`, the word-of-mouth-world gift
   with a natural tour-date forcing function) — and whether it joins the loom's vessel
   portfolio and naming or wears Prometheizz's colors on its own door. Owner's call;
   the vessel constitution binds either way.
6. **The `/scene` word** — shipped as `/scene` for now; something more in-flavor is a
   one-line rename in `handleCommand` + `GRANTABLE`. The entry kind stays `scene` regardless.
7. ~~Where is card-making earned?~~ — answered by the mailbox loop (owner,
   2026-09-03): **`/card` rides inside every card** — receiving one teaches making
   one. The campaign seeds the chain: the first card lies in the antechamber's
   mailbox (CAMPAIGN §3, P9). Full builderhood (`/scene`, `/branch` raw) stays the
   summit's.

## 15. Asks (for src/)

*The collision-rule channel: docs land here, code lands from the src session. Each ask is
self-contained; landmines that bind it are named. Ordered — earlier asks unblock later ones.*

*Status, 2026-09-03: **phase A landed** (asks #1–#8; CHARTER §67; suite
`tests/browser/adventure.mjs`, seeded, 26 green). Notes from the build, where it went
beyond the letter: `/scene`'s choice grammar is bracketed phrases in the prose —
`/scene one lamp. [ look at the shelves ] [ go: the vault ]` — the chips say exactly what
the brackets held, so CAMPAIGN's chip notation is the authoring syntax; the verb parser
tolerates `go: the vault` for that reason. A scene changing under you re-narrates (a GM
editing live is heard live). `look` also names what lies about ("lying here: 🗝 …", marked
when already on your ring). Crossing out a trigger has its author form: `/hide forget
<word>`. #8 landed without `/card` — that word joins GRANTABLE with #12, when it can
answer. Open questions 1 and 2 were decided by building: narration on every arrival;
`go`/`take` post as notes and do not ride the bus separately. Same day, #9 landed as
`/instrument`, `/hide` learned quoted phrases, and the house got its builder:
`scripts/furnish-house.mjs` (CAMPAIGN §5 as a script, one fresh context per room,
refuses to grow a room twice) plus `tests/browser/house.mjs`, the newborn's walk through
all six rooms — 27 green on a rehearsal copy.*

1. ✅ **`kind:'scene'` — narrate on arrival and on `look`.** New entry kind; never rendered
   in the feed (filter like triggers); latest non-gone scene wins. Narration: first line
   spliced onto the notice tape, full body into the noticelog. Landmines: never `el()` a
   detachable node in a render path (hold refs); `renderWorld`'s first-line guard stays;
   narration obeys the awake ladder (nothing before the terminal exists).
2. ✅ **`/scene <text>`** — winds a new scene and crosses out the old; bare `/scene` reads
   the current one to the notice tape. Add to `GRANTABLE`; not in `BASE_COMMANDS`;
   untabbable until held, like the others.
3. ✅ **Choice chips.** Scenes with `data.choices` render chips (generalize the `#sayhints`
   pattern) after narration; tapping a chip puts its `say` through the console's normal
   say path — a real utterance, loud where speech is loud. No new event system.
4. ✅ **The four verbs**, alive only in scene-bearing rooms: `look`/`l` and `inventory`/`i`
   silent (no note posted); `go <petname>` resolving against the room's door petnames then
   falling through to `/go`; `take <name>` as the word form of the existing key/item take.
   Anything unmatched stays plain speech.
5. ✅ **Trigger retirement**: `speakTrigger` skips crossed-out triggers (closes CHARTER §61's
   open edge).
6. ✅ **Persist fired triggers** (localStorage next to `syrup.spells.v1`; keyed by entry id)
   — groundwork for phase B's `when: fired`, and de-dup for future `on:'enter'`.
7. ✅ **Tests** (the src session's lane, noted for completeness): seed `adventure.mjs` for
   the newborn boot (it predates the ladder — HANDOFF §1) and grow it to walk a scene +
   chip + verb loop. Suites seed state via `addInitScript`; no product backdoors.
8. ✅ (minus `/card`, see #12) **GRANTABLE grows**: add `/mount`, `/disc`, `/scene`, and `/card` to `GRANTABLE` —
   the campaign and the colophon grant them by trigger and they must be giftable like
   the rest (this also settles HANDOFF's flagged inconsistency: nothing stays
   xyzzy-only once xyzzy is gone).
9. ✅ (`/instrument`, CHARTER §68) **Full mode as a grant** (CAMPAIGN C3): a grantable unlock that makes full mode
   available as loot — the summit's W6 gift flips the same door the settings page /
   `?mode=full` opens. The existing doors stay (never delete a tier); this adds the
   earned one.
10. **Retire the built-in xyzzy trigger** — ⚠ sequenced LAST: only after the campaign
    is furnished and live on the same deployment (CAMPAIGN §1's landmine — until then
    xyzzy is the only path to its six spells). Update `worldsecret.mjs` and friends,
    which speak the word; CHARTER §56's record stands as history.
11. **Images through the blob pipeline**: a dropped/pasted image uploads like a voice
    take (presigned PUT, sha256 in the pointer, verified on receipt), winds as an entry
    carrying URL + hash, renders in the feed as a picture. Pointers, never bytes in the
    doc (the loom's no-assets rule). Honest limit carried forward: dev has no
    `/api/blob` — staging/prod only.
12. **The `/card` ceremony** — designed: `docs/CARD.md` is the spec. The interview
    (message + sound + secret + colophon) ships first; the picture step waits on #11
    and slots in later. `/card` joins GRANTABLE (amends #8). Sugar only; no new kinds.

*Charter note for all of the above: built-in narration strings mind the shipped-word scan
(no `align-*` shorthand tricks in any new CSS either); no secret word in a shipped string.*
