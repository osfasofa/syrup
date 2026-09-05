# The SYRUP charter

**Status:** in force from S0. **Authority:** the platform's ADR-0002 §2b — every instrument ships a
charter: its declared constraint set, enforced within the instrument as hard errors. This document
is the human-readable half; `charter.json` beside it is the data half that
`tests/node/charter.test.mjs` reads and enforces. `SYRUP` is a working codename under the platform's
naming rules: a collision search and a trademark pass before anything public.

SYRUP is built on one of the platform's two pillars — **the deck** — and refuses the other. Every
platform invariant binds it unchanged: the audio-thread rules, the tape block format, the file
identity system, the legal boundary, "every DSP algorithm is ours".

## 1. What SYRUP is

Two turntables and a cassette deck in a browser, for the Houston idiom of slowing records down and
chopping them up. It is finished when it is a great chop-and-screw toy — never when it is a small
workstation.

## 2. Surface grammar

1. **Two platters** — the hero interaction. Grab one and the record follows your hand: the platter
   produces a *speed* into the deck's capstan, never a bare position. A still finger drags it toward
   stop with the motor fighting back; let go and the motor recovers over the turntable's ~0.7 s
   curve; a fling is a backspin or a scratch. Each platter **spins at 33 or 45**, each record was
   **cut at 33 or 45** (a dub plate is cut at 45), and the rate is the ratio — a 45 on a platter at
   33 is 0.7407×, the screw — with a **trim** of a few percent on top, pitch rigidly following
   speed; and a **motor** (start/stop with a time and a curve). Records are read-only: a plate is
   cut once and played, never edited on the deck. **Pitch follows speed, always. There is no time-stretch anywhere in this
   product.**
2. **One crossfader**, which can be run reversed ("hamster"), with **chop** (a momentary loop of the
   last ½, 1 or 2 beats on the active deck) and **cut** stabs.
3. **One cassette, four tracks.** One tape, one transport — the platform's deck is a four-track by
   construction. A track button says where ● records; all four play, at unity until the platform
   grows per-track level (its T-037); a solo is a cut with a track mask. `in` and `out` mark a take
   by hand at the head. Record captures the *mix* — both decks through the fader, plus whatever is on
   the input — to tape at 1×, with the cassette's stock printed on the way in: hiss, wear and wobble
   are baked, never applied on playback. The cassette is the third transport and can itself be
   slowed, which is the second generation of the historical chain. The one record button is the only
   way sound enters a take. A refusal to record is never silent — the product names the reason.
4. **Marks and plates.** A *take* (on the cassette) or a *keep* (on the listener) is a mark: two
   frames on a tape, free, undoable, still whatever the tape holds. A **plate** is a cut: the mark
   rendered through the limiter, hashed, stored, immutable, with the speed it was cut at. Cutting
   is the one transition. Marks live on their tape's card (play · cut · forget); plates live in
   **the crate** — the one shelf: records, plates cut here, plates from the link — and only plates
   go on a deck or to the link. A plate on its way from the link sits on the shelf as a ghost that
   fills in: preview, then plate.
5. **Sources:** the microphone (raw — voice processing requested off and the granted settings read
   back), browser-tab audio where the platform offers it, and a dropped file onto a platter.
6. **Reverb**, off by default, labelled as the modern variant, applied to the monitor and the export
   only — never printed.

## 3. Refusals

Within SYRUP these are law, not guidance; the registry test fails the build on any of them:

1. **No graph.** Nothing from the graph pillar — no compiler, no voices, no modules beyond the deck's
   fixed chain and the limiter on the export path.
2. **No cables, no nodes,** and no affordance suggesting one exists.
3. **No synthesis, no patches, no sequencing, no modulation, no mixer beyond the crossfader** — not
   as features, and not as *words* anywhere a user can see.
4. **No time-stretch.** Slower is lower. That is the idiom.
5. **No track grid, no timeline editing.** The deck below is multitrack by construction; the product
   never shows it.
6. **No accounts.** A session is a link; the link is the key.
7. **No sibling-product reveal.** Nothing in SYRUP mentions or exposes the platform or its other
   instruments. SYRUP opens its own databases (`syrup-a`, `syrup-b`, …).
8. **The legal boundary.** No TE marks; and no real person's or label's name in any shipped
   string — the genre is ours to play in, the people who made it are not ours to trade on.

## 4. Enforcement

`tests/node/charter.test.mjs` runs in `npm test` and CI, and fails hard, parameterised by
`charter.json`:

1. **Import jurisdiction:** the entry points are bundled and every transitive input must fall under
   `allowedImports` and never in `forbiddenImports`. A graph import is a failing build, by name.
2. **Shipped strings:** every string literal in the minified bundles, plus the page and the
   manifest, is scanned for `forbiddenShippedTerms`. A violation names the term and the file.
3. **Surface grammar:** at most two platters, at most one crossfader, exactly one record button.

## 5. Honesty commitments

- Tab audio capture exists only on desktop Chromium. The product says so where a user reaches for
  it, and nowhere else.
- The web shell cannot capture with the screen locked. Said in the one place a user hits it.
- A shared plate lives in a private blob store; the session link is the only key, and the route stamps short-lived doors. Said where a user shares.
- The relay that carries a session sees sizes and timing, never content. A take that never uploaded
  is marked as such, never silently missing.
- Storage is the user's own device; `persist()` is requested inside the first record gesture.
- Exports go through the platform's limiter — we never ship a clipped export.
- Anything the platform has not yet given us (VENDOR.md, "asks") is shown as pending, not faked.

## 6. Judgment calls (spec-silence records)

1. **Loading a record is a print, not an import** (S0). The platform has no PCM import op; a dropped
   file is played into the deck at 1× and recorded, raw (no stock). Replaced when the import op
   lands; the user sees a progress bar, not a fake instant load.
2. **Recording happens at 1×.** Historically the record was slowed on playback and the slowed mix
   was recorded to cassette in real time — which is exactly what the deck does. Varispeed *record* is
   not a goal.
3. **Two decks are two databases.** See `src/decks/profiles.ts`.
4. **One tab at a time** (S1). The decks' OPFS handles are exclusive, so a second tab would wait
   for ever; instead the page claims a web lock (`claimPage`) and a second tab is told, in words,
   that SYRUP is open elsewhere. The platform's multi-tab policy is an open question upstream
   (its spec/03 Q4); this is SYRUP's answer for itself.
5. **A print ticks the deck from its own timer** (S1). The deck's take tracking rides on `tick()`,
   which the page drives from rAF — and rAF stops in a background tab, so a print that outlived
   the user's attention never committed its take. `print.ts` ticks on a 50 ms timer for its whole
   duration. The same exposure exists for any recording (S3 inherits the fix).

6. **Two physics stack until T-034** (S2). The platter's motor and brake (`src/platter/motor.ts`)
   drive `deck.speed()`, and the deck applies its own quartz spin-up, brake and ~133 ms follower on
   top. The platter's numbers are the turntable's (0.7 s to speed); the deck's lag is visible as the
   audio trailing the disc by about a tenth of a second on a hard scratch. Pending, not faked — the
   status line says "hand" while a hand is on the record so nobody mistakes the lag for the design.
7. **A dropped file is assumed to be 90 BPM** for chop lengths (S2); a crate record carries its
   own tempo. A per-deck tempo control, or tap-tempo, is an open question below.

8. **What is recorded and what is heard can differ, on purpose** (S3; revised 2026-08-29). The
   fixed path is decks → crossfader → speakers and the same mix → cassette; the input bus (mic,
   tab) → cassette always, and → speakers only through a `hear` gain that is **off by default** —
   an open mic over speakers feeds back, and a mic picks up the room you did not mean to hear. The
   cassette's own pass-through is off. A take still prints the mix plus the inputs.
9. **Punch-out keeps the cassette rolling** (S3) — the recorder's rule: only Stop halts a tape, so
   you hear what you just laid down in context. The next record press from rolling punches in and
   sums; from stopped it starts a new take after the last one.
10. **Mic and tab capture are built on the platform's raw capture path and were not exercised by
    the build's own harness** (permission prompts). The product reads back what the device
    granted and says so; a device that will not turn voice processing off is reported, not hidden.

11. **A record is a spool: it loops** (owner, 2026-08-29). The whole clip is the deck's loop by
    default, seam and all; a held chop narrows it and letting go widens it back. **Bounce** is the
    other end-of-record behaviour: the motor is turned round and the platter does the rest,
    decelerating through zero and returning — slow on purpose, because it is the motor's reversal
    and not a cut. Both are per deck, a button, `loop` the default.
12. **The groove is flat** (owner's call after seeing the tunnel). The depth hook stays as one
    function returning 1.

13. **The listener is its own deck** (2026-08-29). An always-recording cassette cannot share a
    transport with tracks you wind back over — overdub sums, so it would record itself onto
    itself. The listener rolls from the first gesture, never seeks while rolling, and a kept take
    is a *mark* over material already on tape (instant, then rendered on demand). Sides (pin
    7c5eea4): a full side turns itself — every keep not yet cut is cut to the crate first, a fresh
    tape opens, the listener rolls on; "new side" turns it by hand. Sides stay on this device
    (the platform has no tape deletion yet; ~50 MB a side), and the card says which side it is.

14. **One picker, everywhere** (2026-08-29). Lists of rows that each carried five buttons ate
    the page (the owner's screenshot); the crate, the takes and the keeps are each a one-line
    ◀ name ▶ with the chosen item's details and verbs beneath.

15. **The strip is the pyramid** (pin 7c5eea4). The cassette's strip reads the platform's
    on-disk peaks — four lanes, the head fixed at centre, the tape flowing under it — cached on a
    window twice the strip, keyed on the deck's generation, refreshed on a clock while recording.
    The loop's brackets are dragged on it; the tape itself is scrubbed by hand like the record
    (play is sticky, a still finger holds it, letting go returns to 1× or to stopped) and a double
    tap puts the head. `in` / `out` set the loop's points at the head; `cut loop` makes a plate of
    the region. A loop set by hand is the region until a take is chosen again.
16. **The listener does not guard the page** (2026-08-29). The platform's deck prompts "leave
    site?" while a take is open — right for a cassette take, wrong for a recorder that is always
    recording. When the only open take is the listener's, the prompt is swallowed; its material is
    on disk as it rolls and its open take is recovered at the next boot.

17. **The stage is a tiling of cards, opt-in** (2026-08-29). The cards are windows a window
    manager arranges: a tree of splits, dragged into zones (left, right, above, below, swap) that
    are shown as you go, minimised to their header, hidden and brought back from the footer, saved
    per browser, one reset back to the desk. Only with the footer's `arrange` on — off, no card
    reacts to a hand, so a platter is always a platter. Moving a card never changes what it is.
18. **A phone shows one card at a time** (owner, 2026-08-29). Below 62rem the stage is a strip of
    pages, one card each; a sticky header at the top says where you are and steps either way,
    and that is the whole chrome — the bottom bar is gone (owner, 2026-08-31: it took space and
    sat over the chat). A swipe anywhere that is not an instrument turns the page — anything interactive (a
    button, a slider, a canvas, a draggable pick) keeps its hand, and a platter under a finger is
    a platter. The tiling above is
    the desk's; a phone has no room to arrange, so `arrange` is not offered there. The footer
    (the link, the notes) is the last page, `link`, so nothing sits under the bar. On a desk the
    surface takes the whole width, the discs growing with it.
19. **The crate has a player, not a deck** (owner, 2026-08-29). The chosen plate's waveform on a
    strip, a head across it, play and stop, stereo out to the speakers. No record button, no
    speed, no loop, no scratch: it is where you audition; a deck is where you play. It decodes a
    plate once and keeps it, and it follows the picker — whatever is chosen is what would play.
20. **The tape has a beat** (owner, 2026-08-30). One tempo per page (`src/tempo/`): bpm, a meter
    (4/4 today; a field, not a constant) and an origin — bar 1 beat 1 at a tape frame, set by
    `bar 1 here`. The cassette records at 1×, so a beat is a fixed count of tape frames and the
    strip draws the grid over all four tracks with bar numbers; the header reads bar.beat. With
    `snap` on (the default) the brackets, in, out and a double-tap land on the nearest beat. A
    deck's chops count either the page's beats (the default: real time, through the platter's
    rate, so they line up with the cassette's grid whatever the platter does) or the record's own,
    editable on the deck — `page bpm` / `own bpm`.
21. **The stylus is a ring** (owner, 2026-08-30). The phosphor stays the trace of the sound; the
    head itself is a superficial ring over everything, never painted into the wake, so it can be
    found at a glance.
22. **The listener is a switch, off by default** (owner, 2026-08-30). Nothing is written to disk
    until `listen` is thrown; the choice is kept per browser. Sides are tapes in the browser's
    origin-private file system — the hard disk, about 52 MB per six-minute side, never sent
    anywhere — and the card says how many are there and what the site holds. `forget old sides`
    is the listener's own housekeeping (the platform has no tape deletion): every side but the
    open one goes, files, rows, journal and marks; keeps were cut to the crate when each side
    turned, so nothing kept is lost.
23. **Two styluses, a switch** (owner, 2026-08-30, to see what the other is like). `stylus rides`:
    the ring rides the groove round the disc, which turns by the flywheel's angle — the phosphor's
    view. `arm`: a tonearm from a pivot at the corner to a fixed angle, and the record turns so the
    groove under the head sits there — a turntable's view. The switch is drawing only: the groove,
    the phosphor and the sound are the same either way, and the choice is kept per browser.
24. **The groove has a hand, and it was the wrong one** (owner's question, 2026-08-30). A real
    record's groove winds in counter-clockwise from the outside — the platter turns clockwise
    under a fixed stylus. The phosphor view's spiral wound clockwise: a mirror, invisible while the
    stylus rode the groove, and the reason the arm turned the record backwards. The sound was
    always forward. `groove as cut` / `groove mirrored` is a per-deck switch, kept per browser,
    because the owner likes the mirror's feel; the default stays the mirror until they choose.
25. **The slinky is each deck's own, and off** (owner, 2026-08-30). How far a held loop is pulled
    out on the groove is a look, never a sound, so it is a slider on the deck — 0 by default, kept
    per browser per deck — not a page rule. The footer's test knob is gone. Fully pulled, the
    slinky CUTS (owner, 2026-08-31): the loop takes a whole number of turns, so its in and its
    out sit on the same spoke and the seam is a clean radial step — as if that loop were pressed
    as its own record — while everything outside it scrunches into the one turn left over, a thin
    band at the rim and at the label, almost as if it were not there. The waveform never changes;
    only where the groove lays it. And the spiral re-lays to the loop's musical length (owner,
    2026-08-31): one turn per bar of the cut — a one-bar cut is almost a perfect circle filling
    the plate, an eight-bar cut is eight turns — the groove's pitch widening like a camera
    pushing in. Bars come from the chop's tempo (the page's through the platter, or the record's
    own); with no tempo to ask, the old spiral's count stands. At full pull the clipped parts are
    not drawn at all (owner, 2026-08-31): the loop takes the whole spiral — no turn is reserved
    for the ends, so a one-bar cut is one true circle — and the groove's band thins with its
    turn count (K/(K+2), centred on the plate), so few turns ride a ring instead of snailing rim
    to label. Marks on the clipped parts fade with the pull, and a re-laid groove wipes the
    phosphor trail rather than leave it in the old geometry.
26. **Four loops on the record** (owner, 2026-08-30). `in` and `out` at the head make a loop that
    is on at once — a custom loop, not a chop's length — and it is kept at once, like tape on the
    record: in the first empty slot, else over the lit one, else the last. Nothing is saved by
    hand (owner, 2026-08-30). A kept slot puts its loop on or lets the record run; an empty slot
    keeps a held chop's loop; `forget` empties the lit one. Loops are
    the record's: kept per record (its crate key, or a dropped file's name and size) per browser,
    and they come back with it, though which one was on does not. The points show on the record
    as a dot (in) and a ring (out) in the slot's tint, turning with it. A slot loop and a held chop
    are one latch: the newer one wins.
27. **Beat bounce** (owner, 2026-08-30). A third end-of-record mode: the ping-pong that does not
    wait to run off the end but turns from a beat, so the beat is kept through the turn. A
    symmetric turn from +v to −v over N beats of real time brings the record back to where it
    began N beats later — on the beat, backwards — and reaches N·beat/4 past that point, so it
    begins on the last beat from which that reach stays inside the bounds. `turn` is 0 (at once,
    whatever acceleration), 1, 2 or 4 beats; beats are the chop's (page or own). The deck's speed
    follower lags ~130 ms (sofakit T-034, pending), so the turn is asked for that early, measured;
    that lead goes when T-034 lands. Plain bounce stays as the backstop for a region too short.
    The turn's far point keeps a hair inside the bounds either way (owner, 2026-08-30: it froze
    at the record's start): the deck clamps at the tape's end and brakes, and a brake is not a
    turn. So the first beat with room is the one turned from, and a record whose first beat has
    no room loses it, as the last partial beat is lost at the end. And a deck that parked itself
    at an end while the platter turns is rolled again by the deck's frame, not left stopped.
28. **Aggro** (owner, 2026-08-30). A beat bounce with `aggro` above 0 does not turn early: it
    runs past the end by up to half a beat, whips back at once faster than it went (up to 2×,
    the deck's ceiling), and catches the beat on the way — its phase running backwards faster
    than the clock runs forwards until the two meet, where the return drops to the platter's own
    rate, on the beat. The meeting is predicted from the deck's own speed and asked for a
    follower's lag early. Backwards at the record's start there is no tape to run past, so the
    gentle turn stands there. Aggro is the deck's, 0 by default.
29. **A deck's numbers live in `tune`** (owner, 2026-08-30: "they keep growing on the page"). Trim,
    chop beats, turn, aggro, slinky and the look fold into a menu behind one button; the deck
    itself shows motor, reverse, the end mode, chops, loops and the two speeds. A new number to
    play with goes in the menu, not on the deck.
30. **The record as a strip** (owner, 2026-08-30). A deck has two views, kept per browser per
    deck: the disc, and the record laid flat beside a small platter — the cassette's strip for
    one record, with the beat grid behind, the kept loops' in and out as brackets in their tints,
    the lit loop as a band and the head. Fit shows the whole record still, the head moving;
    zoomed (−/+, the wheel) the head sits at centre and the record flows. A hand on the strip is
    the platter's hand — the same physics, by way of `Platter.handOn/handRate/handOff` — so the
    small platter and the strip are one instrument; a double tap puts the head; the lit loop's
    brackets drag and the slot keeps the change. The strip draws; it decides nothing about sound.
31. **A deck has four layouts** (owner, 2026-08-30: "I like all of these — modes"). The same
    controls, arranged four ways, chosen in the tune menu and kept per browser per deck: `rows`
    (the stack), `modes` (four keys — chop, loop, speed, tune — and one context row under a fixed
    transport, the phone's), `panel` (play, chop, loop and speed as four labelled boxes two by
    two, the desk's), `rack` (the platter left and the controls right, on a desk; the stack on a
    phone). A layout never adds or removes a control; it only decides where it sits.
32. **A deck cuts plates too** (owner, 2026-08-30: "the plates we cut should be in the crate").
    `cut` on the deck makes a new plate in the crate from what is on the deck — the lit loop, or
    the whole record — at the record's own cut speed, on the deck's track. It is a copy: the deck
    keeps playing what it has, and the crate holds the plate to put on any deck later, where its
    own loops are kept under its own key. Putting a plate on a deck (`put on A/B`, a drag) never
    cuts; cutting never changes what is on the deck. Edit on the deck, cut when it is good.
33. **The blob store is private, and sharing works with that** (found 2026-08-30). The store was
    attached as a private store, so nothing in it has a public URL — the S4 design's
    "public at an unguessable address" was never true, and the legacy client-token upload flow
    was dead from a browser anyway (its bytes PUT to vercel.com, which allows no origin). Now:
    uploads are presigned by our route (`handleUploadPresigned` + `issueSignedToken`), and the
    receiving side asks the same route to stamp a short-lived presigned GET for a pathname it got
    from the session. The link stays the only key; the bytes are still verified against the
    pointer's sha256; the honesty line reads "a private store; the link is the only key".
    A reload no longer loses a share: plates without a URL re-queue when the link comes up.
34. **Names and presence** (owner, 2026-08-30). A device may name itself (the footer's box, kept
    per browser); the name rides on takes, notes and cut plates in place of the hex id, and
    presence rides the spool's awareness — ephemeral by the SDK's design (a quiet writer expires
    in ~30 s, never persisted), encrypted like the rest of the link. No accounts: a name is
    self-declared, per browser, and only as trustworthy as the person holding the link. Each
    person wears one colour (owner, 2026-08-31): the device id hashes to a hue, so every browser
    paints the same person the same colour with nothing to sync — on feed names, the presence
    line, the timeline's blocks, the crate's dots and the hands note. Colours key on the id, so
    a rename keeps its colour.
35. **The tape travels with the plate** (owner, 2026-08-30). A plate that goes out on the link
    carries its four kept loops (frames from its start), and a cut carries the marks that fit
    inside its region, re-based. An arriving plate brings the sender's tape — unless this device
    already taped that record, in which case its own marks stand. Local tape always wins.
36. **The link has a tempo, and nobody's hand but yours sets yours** (owner, 2026-08-30). A page
    announces its bpm to the link (debounced — a run of taps is one word); when someone else's
    differs, a chip by the tempo row says who and what — tap to match. Adopting is not an
    announcement, so two pages matching each other cannot chase. No auto-follow, ever: the
    cassette is this device's hardware.
37. **The session card** (owner, 2026-08-30: "listen, talk, cut that, and it goes back").
    The link's back-and-forth in one place — shout-outs and shared audio, oldest first,
    playable in line — and `hold to talk`: the mic while the finger is down (60 s at most),
    written as a plain WAV plate, cut to the crate and sent on the link like anything cut from
    tape. A memo is a message, not a take: it never touches the cassette, so the one-record-button
    rule stands. The mic closes the moment the finger lifts. The cassette itself never syncs —
    it is this device's hardware, gigabytes of local tape; what travels is what is cut.
38a. **Nothing spoken leaves on its own** (owner, 2026-08-31). Letting go of hold-to-talk makes a
    preview — play it, send it, or forget it; only `send` cuts the plate and puts it on the link.
    A new hold replaces an unsent word. In the feed a memo reads as `voice · length`, not a file
    name: it is a chat message with a record attached, and it wears a `voice` tag in the crate.
38b. **A forget is part of the record** (owner, 2026-08-31: "deletes should persist in chat").
    Forgetting a plate that rode the link winds `take:gone` — entries never unwind, so the delete
    is one more entry: the feed shows the item struck, "forgotten by <who>", on every device, and
    nobody starts downloading a forgotten take. What already arrived stays where it is: a forget
    reaches nobody's disk but your own.
38c. **The crate is a history** (owner, 2026-08-31). The newest five of what the filter shows
    (all · cut here · from friends · voice · records), each row wearing its provenance — purple
    cut here, blue from the link, grey a bank record. Plates rename in place (kept in the store,
    local — a rename does not chase a plate across the link). Dragging a crate item onto the
    session shares it: the plate goes up if it has not, and a line in the feed says so; a bank
    record becomes a plate of itself first, so a friend without the bank still gets the sound.
38d. **One record, one tape, any hands** (owner, 2026-08-31). Whatever lands on a deck is saved
    to the crate as a plate — its identity its content hash — so the deck's record is always
    "available there", and tape saved under an older name moves to the hash. While a plate is on
    a deck the crate treats it as in use: put it on, export it, cut from it, but rename and
    forget wait until it comes off. A loop edit on a `p:` record goes out on the link (debounced
    — a bracket drag is one word) and every device holding the same hash applies it, live onto a
    deck if one is playing it; which slot is LIT stays local — the tape travels, the hands do
    not. No locks yet: the last hand wins, by the owner's call.
38e. **Soft locks and travelling renames** (owner, 2026-08-31). Whose hands are on which tape
    rides awareness: while someone edits a plate's loops, a deck holding the same hash shows
    "✋ <who> is on this tape", fading seconds after the hands come off — information, never a
    refusal; the last hand still wins. A rename of a plate that rode the link winds a `rename`
    entry by hash and lands on every crate holding it. And a record that was on a deck before
    plates-by-hash existed is adopted at boot — the bank's own file when the key says which, the
    tape rendered out when not — so what is on a deck is always in the crate.
38f. **The session's timeline** (owner, 2026-08-31). Every take on the link, laid end to end in
    the order it was wound — a tape of REFERENCES, in memory, never a tape file: the clips are
    plates this device already holds (or their previews, or their declared length as silence
    while the bytes travel). Only VOICE that rode the link lives on it (owner, 2026-08-31): the
    timeline is the conversation's tape, spoken takes in order; cuts and plates stay in the feed
    and the crate. What was forgotten is off it. Derived from the same
    entries on every device, so it is synced by construction, saved with the project because the
    spool IS the project. The transport is small on purpose: play forward, play backward, stop,
    and a hand that drags the head, silent — this tape has no varispeed; the decks are for that.
    Clip boundaries cross on the frame clock: a reel, not a sampler. Your own cut never vanishes
    into the upload queue (owner, 2026-08-31: "it's not registering"): a plate of yours that has
    not wound yet rides the feed and the timeline at once as a provisional item wearing its share
    state — "sending…", or why not — and the wound entry takes over without a double. What
    queues, retries and shows as pending is scoped by INTENT (owner, 2026-08-31: a fresh link's
    chat was flooded with months of old takes, one refused outright): only a plate cut or dropped
    on THIS link rides its queue — a new link starts clean, and the crate's history stays in the
    crate. And a preview always fits its take: the decimation deepens past ~3.5 MB instead of
    letting the route refuse a long take wholesale. And the
    session wears device chrome like every other panel: a counter, a status line, the tape's
    length.
38g. **The links desk, and the match** (owner, 2026-08-31: "clean them up on my drive"). The
    session card lists every link this device knows — the spools SDK's own stash, with our
    metadata beside it: who was there, how many takes, when — to reopen one, or forget it.
    Forgetting a link removes THIS device's copy (its local database, metadata, share intents);
    peers' copies are their own, and the plates it carried stay in the crate. `new link` starts
    fresh without forgetting anything. And `burn everything here`, two taps apart, takes the
    whole bench: every tape, plate, link and setting on this device — the OPFS trees, the
    IndexedDB databases, the syrup keys — then boots clean. Nothing reaches past this device:
    a burn is housekeeping, never a recall.
38h. **The chat is the front door** (owner, 2026-08-31). On a phone the pages land on the
    session — once; after that the page is wherever you left it. A voice entry of YOURS wears a
    trash beside its play: it winds the forget (struck everywhere, as ever) and drops the local
    plate unless a deck is playing it; an unsent one just goes, intent and all. And the page
    installs to a home screen (a web manifest, standalone display, its own icons): installed,
    it takes the whole screen with no browser chrome — the nearest a web page gets to being an
    app, honestly labelled as exactly that.
38i. **The session is a column** (owner, 2026-08-31). Tape at the top with its transport (◀ play,
    play ▶, stop) and zoom; the chat taking every row between; the word lines — hold-to-talk on
    its own full line, which becomes three columns (play · send · forget) while a memo waits;
    say on its own line with a button for the mouse (Enter still says it) — and an OUTPUT BAR at
    the bottom carrying what the header used to: playing/stopped, the voice takes, the tape's
    length, the head, what is on the link. On a phone the card's own header goes (the page
    header already says SESSION) and the column fills the screen. The tape zooms in ratcheted
    steps — buttons, or a two-finger pinch that clicks a level each third-again — and a take
    arriving over the wire GROWS in from the right at 1x while the view eases to the right edge,
    the output bar announcing "◉ new voice from <who>" — the name in the sender's colour — and
    PLAYING as it grows (owner, 2026-08-31): the message heard as it lands, alone at its spot.
    Only onto an idle tape and only with audio allowed — a tape mid-listen is never hijacked,
    and a suspended context cannot roll. The tape seen growing is the knock at the door. The view clamps to the tape's edges — never past the start or the end; a tape
    shorter than the window hugs the start. The transport and zoom are small icon keys (◀ ▶ ■
    − +), the say line sits above hold-to-talk with its send inset as an arrow, trash is a
    trash glyph, and everything squashes to a phone in either orientation. And the chat's play
    IS the timeline playing (owner, 2026-08-31): a voice row plays its clip alone at its spot —
    highlighted in the feed and on the strip, the transport lit — and stops at the clip's end.
    The page header is flat — no box, no rounded nest — and the session's page wears the SPOOL'S
    name ("amber ember"), not the word "session": the front door says which room this is. (A
    given name, renameable from the chat, can layer on later — the spools stash already keeps
    labels.) And the stage's grid track is pinned minmax(0,1fr): an implicit column is
    max-content sized, so one wide child laid every page out wider than the screen — the owner's
    "headers and footers do not shrink" — with everything riding off the right edge. The ROW
    track needed the same pinning: content-sized, it let the strip ignore the stage's height and
    the talk line and output bar fell off an iPhone's bottom. The phone page is a derived
    column now — header and error line take their rows, the stage gets the rest — no guessed
    constants anywhere in its height. And the output bar is a TICKER (owner, 2026-08-31):
    everything it knows — the transport, the tape, the link count, the notices with their
    coloured names, who is here — rolling by on a seamless loop that never stops. A finger
    grabs it: drag, fling, let go, and it eases back to its constant crawl. Information as
    tape, like everything else here.
38j. **The tickler** (owner, 2026-08-31). The looping ticker is a COMPONENT (`src/ui/tickler.ts`):
    sources plug in as feeds, each a function producing coloured text, each owning a slice of
    the tape in characters — words swap in and out, the tape's length holds steady, the loop
    never stops, and a finger can always grab it. The session's bar is one tickler with one
    feed; ticklers STACK at the foot of the instrument like little bars: the global one (the
    clock, deck A, deck B, the link), the tape deck's (the cassette, the tempo, the listener),
    and the trouble ticker — the last few errors, timestamped, hidden until there is something
    to confess. Words on a tickler can carry a PLACE: underlined, and a double-tap travels
    there (a page on the phone, the card scrolled to on a desk). The page keeps clear of the
    stack by measurement, not constants — a bar appearing pushes the room, not the content off
    it. A status is a tape too.
38. **The cassette winds** (owner, 2026-08-30: "dragging is no way to rewind"). Hold `rew` or
    `ffw` and the tape runs at the deck's full 2x that way; let go and it goes back to what it
    was doing. And the strips' hands are geared up 3x — a short drag winds hard; the deck still
    caps the rate, so the gain buys reach, not speed.
39. **Two zones, never a scroll** (owner, 2026-08-31: "each panel should have a swipe
    mechanism… never scroll"). On a phone a deck page is two snap zones: the record as hero
    with transport, chops and loops beneath — then a hard swipe up to the control room, where
    the hero minimizes into the mini wheel + strip (the strip view IS the minimize) and speed,
    cut-at and the tune rows take the floor. The control room never scrolls either: tall
    content wraps into full-width columns that snap sideways, page by page. A hard swipe down
    or the ▲ by the strip climbs back, and the deck's own view preference survives the trip.
    Sideways phones put the hero beside the rows instead of above them. The transport row
    stays underhand in BOTH zones (owner, 2026-08-31: "the loop with the play and the first
    row of controls too") — only chops, loops and the room slide. The desk sees none of
    it — the wrappers dissolve to nothing there. Decks only, until the feel earns the cassette.
40. **Spindles: the bar grows non-looping tapes** (owner, 2026-08-31: the crossfader "should
    just be a non-looping [tape] that looks like a ticker and is just the playhead… default to
    the center, which is 0, and A and B" — and the desk "should be a grid that pretty much
    tries to keep itself filled"). A spindle is the tickler's non-looping cousin: a finite tape,
    clamped at both ends, no crawl. The crossfader rides one as a gauge — a ruler with A and B
    at the ends, 0 under a fixed centre playhead, double-tap to go home. The desk's links ride
    another; every panel rides the third, lit when on the desk and dim when hidden, and a
    double-tap on a dim name makes the grid seat it. Links get their own card (desk only,
    hidden on arrival; the phone keeps its footer links page). A saved layout that has never
    met a card hides it instead of voiding itself. Desk only — the phone's bar stays three
    tickers tall. The owner's word for these was "reels"; that word is REEL's, so ours is
    spindles. Amended same day: the tapes stack on a phone (the crossfader runs the whole
    screen; landscape keeps one row), and each tape is also a CARD — summon it from the panels
    spindle or the footer and drag it about the grid like anything else; its canvas leaves the
    bar, fills whatever space the column gives it, and comes home when hidden.
41. **Basic is the front door** (owner, 2026-08-31: "the default version is just going to be
    the session chat… two pages… we don't need the crossfader ticker… we do want links on the
    bottom [page] as well as the basic settings"). The app opens as the session app alone: the
    chat with hold-to-talk, then one more page holding the links desk (always open, no toggle)
    and the settings (your name, the link, new link, burn). Paged everywhere — a desktop gets a
    phone-width column. The bar keeps the clock, the link and the trouble ticker; the deck
    voices, the tape-deck ticker and the spindles stay home. The whole instrument is one press
    away — "the whole instrument" on the settings page, or ?mode=full on a link — and the
    choice sticks per browser. Decks still boot underneath: a plate cut in a session is real
    either way.
42. **No name, no voice** (owner, 2026-08-31: "the first time somebody joins, the input in
    chat should be 'what is your name?'… you have to put a name in first"). An unnamed device
    finds the chat input asking for its name and the talk key reading "stamp your name" — the
    first words typed are the name, stamped by enter, the send arrow or the key itself. Until
    then nothing talks: no notes, no mic. Once stamped the bars call you by name (41) and the
    settings page's name field agrees.
43. **The settings page earns its keep** (owner, 2026-08-31, with a screenshot). Basic's second
    page is called SETTINGS, not links. Its status — you, your colour, who is here, the spool's
    name — rides a ticker at the top, and that ticker is also the helper voice: the two big
    block keys at the bottom, copy-the-link and burn-everything, fire only on a HOLD; a tap
    just asks the ticker to explain. The links live in a bordered scroll window and never cut
    off at the edge. A spool can wear an alias — stash.label, this device's name for it, worn
    by the page header, the ticker, the list and the links tape. The mode key does not show in
    basic (this is the public demo face; ?mode=full remains the door).
44. **Two voices, two tapes** (owner, 2026-08-31: "we shouldn't mix the presence and the tape
    ticker context"). The chat page carries two tickers: the tape's context rolls ABOVE the
    timeline it describes; presence — you, your colour, who is here — keeps the bottom ticker
    to itself. And the page's bordered blocks (say, talk, the timeline, the transport row) sit
    a few px in from the edge so the stage's clip never shaves their outline; the tickers and
    their rules stay full-bleed.
45. **The console rules the spool** (owner, 2026-08-31). The second page is called SPOOL and
    grows to the bottom — the links window takes the slack, the big keys sink. Its ticker is
    the NOTICE TAPE, a real console: a notice enters from the right and loops while current;
    when the next lands, the old runs fast-forward off the left and never come back. Double-tap
    opens the configuration history beneath it. Configuration changes only by command in the
    chat box — /name (or /me) and /spool set, bare they read onto the tape — the input fields
    hide in basic. Three tapes stand in basic: the tape's context above the timeline, presence
    at the chat's foot, and the notices on the spool page.
46. **The console follows the person** (owner, 2026-08-31: "anything under and including the
    type something [input] — that's our global console"). In basic, everything from the say
    input down — hold-to-talk, the pending memo, and the presence bar beneath — docks under
    the stage and stands on EVERY page: you can talk, type and command from the spool page as
    well as the chat. Full mode keeps the console at the session card's foot.
47. **Chat rows are one-line tapes, and forgotten means forgotten** (owner, 2026-08-31). Every
    chat row is a single line; content that overflows loops inside its own masked window like
    a ticker, while the name and the chips stand still. A forgotten take or note is crossed
    out with "forgotten by <who>" and offers NO play — and text notes are trashable exactly
    like takes: your own, one tap, no ceremony. Amended same day: forgotten content does not
    linger crossed-out — three dots stand where it was ("… · forgotten by <who>").
48. **A chat row wakes when touched** (owner, 2026-08-31). The trash hides until you tap its
    row — the tap wakes the row (lit, trash showing), a tap anywhere else puts it back to
    sleep. A looping row's tape is grabbable: hold and it follows the finger (the crawl
    pauses), let go and it rolls on — so the marquee is frame-driven now, not a CSS animation,
    and its place survives re-renders.
49. **The room you are in shows who is in it** (owner, 2026-08-31, a bug and a re-stack). The
    links list's current row carries LIVE presence — "here now: you, them" in their colours —
    and repaints when presence changes; stale metadata is for the other rows. The spool page's
    keys re-stack: copy-the-link and new-link side by side, burn-everything full-width beneath.
    The fine print rolls on a ticker with words true to this release, not the instrument's.
50. **~~The pages are a loop~~ — reversed same day** (owner: "it's just too much and causes
    some weird jankiness"). The pages clamp at their ends on the paged face; the wrap and its
    strip rotation are gone. Original call, for the record: **The pages are a loop** (owner, 2026-08-31: "drag to the left [on spool], it should loop
    over to the chat… an infinite loop back and forth"). Swiping past either end wraps to the
    other, and the slide keeps the finger's direction: the strip rotates for one silent frame,
    glides a single step, and rebuilds its canonical order just as quietly.
51. **An arrival is heard, not just seen** (owner, 2026-08-31: "if you're in the app and
    active, and you get a new message come in live, it should play it live in the timeline
    automatically"). The auto-play no longer fires blind into a still-downloading take: it is
    QUEUED, and fires the moment the sound is actually here, the context runs and the app is
    visible — retrying for half a minute. A tape mid-listen is never hijacked, and typing now
    wakes the audio context the way a touch always has.
52. **Links paste in, and tunnels open out** (owner, 2026-08-31: "we need a way to paste in
    links… you don't have a URL bar"). The console reads what lands in it: a BARE spool link
    pasted into the chat box opens that room (your own link just says so); a link among words
    winds as a note but shows OBFUSCATED — a "⇒ code" tunnel chip, never the key-bearing URL —
    and a click goes through, stashing the room among your links as any open does. Amended
    same day: a bare paste does NOT carry you through — it only REMEMBERS the link among your
    spools (open it there, or share it on); the tunnel is the one door — and /go (or /open,
    /tunnel) is its command: bare it lists your spools, with a code, alias or link it carries
    you through. Your name is the
    device's and rides through every tunnel.
53. **The console completes itself** (owner, 2026-08-31: "like in a terminal"). Typing a known
    command lights the box purple; chips above it list what could come next — the commands for
    a bare slash, your spools (codes and aliases) after /go — and a tap takes one. Tab, on a
    keyboard, completes: the whole word when one fits, the longest common prefix when several
    do.
54. **Doors have grades, and the grade is chosen out loud** (VISION phase 0; the loom's riff:
    "every wind of a link is a small ceremony, never a default silently taken"). Sharing a
    keyed link in chat now asks: with the key, or just the door — the sealed grade strips `k`
    and the room stays ciphertext to whoever holds it. A sealed tunnel renders as a LOCKED
    door (dashed, dim, 🔒) that answers a tap with words, never travel; /go on a keyless link
    says so. The lock is the maze mechanic and the trust mechanic at once.
55. **Doors are entries now** (VISION phase 1). A shared link winds as the loom's kind:'spool'
    — the words around it become the petname body, the link (at its chosen grade) rides
    data.link, and `role` waits for /branch. The feed draws it as a labeled door; legacy
    URLs inside notes still render as tunnels; forgetting one is the note idiom (dots).
    Old clients that filter kinds simply do not see doors — acceptable while basic rolls.
56. **The first word of power** (VISION phase 2). The world screen exists and is an Easter
    egg: /world is not documented, not tabbable, and answers as unknown — until the word
    xyzzy is spoken in chat, which teaches it (a sha256 trigger: the code ships the hash,
    never the word; the word spreads only by being spoken where others stand). The world is
    a LAZY tree — this room, its doors at their grades, the key ring — drawn without opening
    anything. Spells live in localStorage until the satchel becomes a spool.
57. **/branch grows the family tree** (VISION phase 3, learned with /world by the same word).
    A branch is a new room wound with provenance both ways: a sealed `home` reference in the
    child (it knows where it came from; holding it opens nothing), an `offshoot` door in the
    origin at a grade chosen out loud — everyone here may follow (the key), or only those I
    bring (the door). The child is labelled with its name, joins the key ring, and is left
    after a beat — its first entries ride this device until someone walks in.
58. **Two tapes over the terminal, and the talk goes home** (owner, 2026-08-31). The global
    dock is the terminal: the BUS (public — who is here, who left, who said, who opened a
    door; clears itself after a quiet spell) above the NOTICE tape (private — the console's
    own answers), then hints, the say input, presence. Hold-to-talk and its memo preview live
    on the chat page alone, sitting just above the dock. The bus is a little bus: events in,
    words out, nothing more.
59. **The satchel is a spool, and keys lie where they are left** (VISION). The satchel is a
    real spool of your own — spells wind into it as they are learned, its link stays on this
    device (localStorage stays the fast cache), and it never shows on the shelves, the ring or
    the lists. /key <spool> (learned with the others) leaves a key lying in the room: a
    kind:'item' entry anyone may TAKE — taking remembers the link, winds the key into the
    taker's satchel, and every sealed door to that room OPENS on sight, because tunnelChip now
    checks the ring before drawing the lock. Taking does not consume: each solver gets the
    key; the dropper can cross it out like anything else.
60. **The tape splices** (owner, 2026-08-31, amending the notice tape's manners). A new word
    no longer waits at the wings: it splices in at the standard gap right behind whatever
    rides the tape, and the WHOLE tape fast-forwards — the old word rushes off, the new rushes
    in at the same speed — then eases back down to the crawl. One tape, one velocity.
    Amended same day: the boost is distance-aware, not timed — the tape accelerates all the
    way while the new word rides in, aims it at MID-TAPE with predictive braking, and only
    then do the physics ease it down.
61. **Anyone may hide a word** (VISION: user-authored triggers; /hide learned with the rest).
    /hide <word> <gift> winds a kind:'trigger' into the room — the word stored as a hash, the
    gift SEALED under a key derived from the word itself (AES-GCM), so reading the raw
    entries reveals nothing; speaking the word is the only way in. A gift is a grantable
    spell, a key to a spool on the hider's ring, or a whisper. Triggers never show in the
    feed and never ride the bus; the spoken word posts as any note, so a secret spreads by
    being said where others stand. Open edges, recorded: a hidden trigger cannot yet be
    unhidden, and two triggers on one word both answer.
62. **The Tapestry: one model, two projections** (VISION; owner chose both). The world page
    draws the room's history above its door list — as THE RECORD (an Archimedean groove wound
    in play order from the outer edge in toward the label, the event horizon; doors peel off
    tangentially to satellite discs orbiting the rim — solid and walkable when held, dashed
    silhouettes when sealed; it spins, a hand scrubs it) or as THE LANES (threads through
    time, spurs curving off at their timestamps). One shared model from the room's entries
    (createdAt is real wall-clock); a toggle above the canvas, remembered per device. And from
    this day experimental work ships to the staging alias (just stage →
    prometheizz-tapestry.vercel.app); just deploy touches production only on the owner's word.
63. **The nodes stand still, and the zoom looks inside** (owner, 2026-08-31, on the record
    view). Branch nodes are STATIC — tonearms — while their threads track the spinning groove;
    a hand can drag each node into a constellation of its own, remembered per room. A tap on a
    node ZOOMS INTO it without travelling: a held room is briefly opened memory-only (no
    registry writes), its groove beaded from what is heard, then left — the loom's
    unroll-on-request, priced and honest ("listening at the door…"; a locked node shows only
    its silhouette). Walking in is a deliberate second tap inside the zoom.
64. **Spool relativity** (owner, 2026-08-31: "each spool has its own timeline and its head is
    tracking another spool"). Every spool shares the one clock, so any can be the frame: the
    zoom's third action — ◉ make it the centre — puts the viewed spool's timeline on the main
    disc without anyone travelling: its beads, its own doors as fresh satellites, the shared
    NOW at the groove's end, an open diamond marking the moment the frames touch (where the
    door was wound), and a ⌂ pill back to your room. Frames chain — centre a door of a door.
    Travelling anywhere resets the frame to where you stand.
65. **The spool head rides the deck** (VISION: the time-splice head, first body; owner chose
    the real deck, whole-life loops, an audible seam). /mount <spool> <a|b> (learned with the
    rest) gathers a held spool's takes — local plates first, the blob store through the same
    verified eyes as the incoming pipeline — lays its whole life end to end, BAKES the splice
    at the seam (a pitch droop into a crossfade back to the first breath: every pass modulates
    on the break), and prints it onto the deck as a scratchable record that loops by default.
    Read-only by nature: the print is a copy, the spool untouched. Printing runs at 1x — the
    honest cost until upstream's import op (T-035/#65) lands.
66. **Born named, to one ticker** (owner, 2026-09-01). You cannot name yourself: the app
    names you at birth (a spool-flavoured name), and being named by another is future power —
    /name and /me left the base vocabulary and are giftable only. Birth is minimal: level 0
    shows one ticker (the clock, the connection); the first TOUCH wakes the terminal and asks
    the mic question once, right then, so hold-to-talk never interrupts later; the first WORDS
    wake the world — the full basic experience. Abilities are local to the device and travel
    with it; full mode ignores the ladder. Deeper rungs (earning the room itself, invitations)
    are the next ladder, recorded in VISION. The what-is-your-name gate (42) is retired.

67. **The playable floor** (ADVENTURE §5, phase A; 2026-09-03). A room may hold a
    `scene` — its prose plus optional `data.choices` — never in the feed, never on the bus:
    the latest one not crossed out is the room's scene, and the room SPEAKS FIRST (on
    arrival, on `look`, and again when its scene changes under you): the first sentence
    splices onto the notice tape, the whole body waits in the noticelog, then the ways on,
    each door wearing its grade honestly (🔒 for a door you cannot open), then what lies
    about. Choices are chips that SAY their words through the console's own mouth — no
    second event system; a tapped chip is as loud as speech. Four bare verbs live only
    where a scene does, split by one rule — reading is silent, speaking is loud: `look`/`l`
    and `inventory`/`i` post nothing; `go <petname>` and `take <thing>` post the words,
    then act (a locked door talks back; taking does not consume). Everything unmatched is
    speech, where the triggers already listen. Authoring is earned: `/scene <prose>
    [ a choice ] [ another ]` is a GRANTABLE spell — so are /mount and /disc now, and
    nothing stays cheat-only. Housekeeping from the same round: a crossed-out trigger is
    retired (`/hide forget <word>`; closes 61's edge), and fired triggers are remembered
    per device (`syrup.fired.v1`) so a whisper answers once. Text is the floor, never the
    ceiling — a client without chips can always just type.

68. **The instrument is loot** (CAMPAIGN C3; 2026-09-03). `/instrument` is a GRANTABLE spell:
    holding it brings the mode key back to the settings page in basic mode, and speaking it
    flips the same door (`syrup.mode.v1`, reload). The doors that already existed —
    `?mode=full`, the toggle in full mode — stay; a tier is never deleted, this adds the
    earned one. The house's summit hands it over with the deck-facing spells. Hidden words
    may now be phrases — `/hide "look at the shelves" <gift>` — so a chip's own words can
    be the key that answers it.

69. **The instrument is the front door** (owner, 2026-09-04: "i want this to open up as a full
    instrument session… that stuff should be hidden"). The page opens as the whole desk
    (`syrup.mode.v1` defaults to `full`). The session app — the chat, the rooms, the doors, the
    playable floor — is kept whole and reachable (`just the session` on the settings page,
    `?mode=basic`, the `/instrument` spell's door works both ways) but it is no longer the
    ground: in full mode the room does not narrate and the parser does not play verbs; a
    trigger word still grants its spells anywhere. Amends 41 and 68's framing, deletes nothing:
    basic becomes a tier behind the instrument rather than in front of it.

70. **The room is the rack** (owner, 2026-09-04: "the state of the room is the workspace… when
    it's minted, the room is minted and it hasn't been moved — that's almost like the preset…
    anybody can edit, honor system"). A room's rack — which modules, how tiled, which put away
    or folded — is the room's, wound into the spool: a `mint` entry (the root: the rack policy
    and the rack as minted; written once, the first by the spool's order wins, never crossed
    out) and a `rack` entry (the live arrangement, the scene's idiom — wind the new, cross out
    the prior). The policy is chosen when the room is made — from the new-link key, at a branch's
    second step, or by `/rack mint` on a room that has none — and never changes; to change it,
    fork. Three policies, said out loud: `shared` (one rack; every move by anyone moves everyone),
    `seed` (the room seats you once; then your desk in that room is yours unless you follow the
    room or a person), `offer` (never adopted; applied by hand). Rooms from before there were
    mints have no policy and behave as `offer` until someone with the key mints them. Locks are
    never room state — a lock is one hand's refusal to lift. The footer's rack line and the bus
    say who minted it and who moved it last; a hand lifting a card shows on that card for
    everyone (`✋ who`, display only — the honor system, not a lock). The browser's own desk is
    untouched by any minted room: leave the room and it is back.

71. **A person is a console** (owner, 2026-09-05; `docs/SOFA.md` §2, blessed "bless the sofa").
    A person is a console: a cassette (four mono tracks, working memory), a microphone input,
    in 1 (the floor — the crossfader's mix; default, re-patchable someday), in 2 (other people:
    a sofa-mate, a station, tab audio when alone), two outputs (the ears) and a SEND (what you
    hand out) that is always on and goes nowhere until patched. The patch is switches, never
    faders (§3): the console's BOARD — a grid of inputs by rec / hear / send with a meter a row, never a fader (owner asked "do we need a mixer?" the same day; answered: a board now, trims when the sofa lands, as a narrow amendment) — gives each input `record`, `hear` and `send` pins, except two welded ones — in 1
    is always heard (the floor is what you are playing) and in 2 is never sent (no echo across
    a sofa). The send carries the mic, in 1 and the cassette's own playback. The cassette card
    is the CONSOLE card; the chat is the terminal. The old `hear` switch and the sources row are
    the starter tier, kept in the patch's defaults bit for bit.

72. **One instrument, twice; the groove as cut** (owner, 2026-09-05: "deck a and deck b should be
    the same instrument, just two instances… each one has an on and an off, so motor toggle,
    reverse toggle. default view should be groove as cut"). A deck is one class and one face:
    deck B's markup is deck A's, stamped (`scripts/stamp-deck-b.mjs`; `tests/node/decks.test.mjs`
    fails the build if they drift) — the page keeps two sections because §2 counts two platters.
    Each deck's transport is the motor (on and off), reverse, the end-of-record mode and the
    strip view; the rest is the tune. The groove winds as a record is cut by default now; §24's
    mirror stays as the switch, kept per browser for whoever chose it.

## 7. Open questions

- Tempo of a dropped record: a control, tap-tempo, or a beat detector? Chop lengths depend on it.
- The scratch under T-034: once the follower can be set, what τ feels like vinyl (≈10 ms?) and
  does the platter want a `drag` term for the hand-on-platter warble?

- Two decks are two OPFS trees; retention is per tape and unaware of the other deck.
- Whether the cassette wants the platform's `bronze`/`shell` stocks as-is or its own grime macro over
  them.
- Preview encoding for shared takes: decimated int16 WAV first; Opus if size bites.
- A native shell for screen-off capture — the platform names one; SYRUP inherits the question.
