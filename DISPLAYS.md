# DISPLAYS — the vocabulary of surfaces

*Formalized 2026-09-01 at the owner's ask. This is a catalog, not a refactor
plan: every variant we build is KEPT. The app's design is that it looks like
a dumb chat box on the front and the instrument is earned — old and simple
displays are starter gear, upgrades are payoffs. Nothing here gets deleted
for being superseded; it gets tiered.*

## Tapes (things that roll)

| display | file | nature |
|---|---|---|
| **Tickler** | `src/ui/tickler.ts` | the looping ticker: feeds own slices of tape, constant crawl, seamless wrap, grab/fling, double-tap links. Instances: `#gtickler` (clock, decks, link), `#ttickler` (cassette/tempo/listener), `#etickler` (trouble), `#ticker` (presence), `#tapeticker` (the timeline's context), `#finetickler` (the fine print). |
| **NoticeTape** | `src/ui/noticetape.ts` | the console marquee: a message splices in behind the old at the standard gap, the whole tape fast-forwards aimed at mid-tape, then eases to the crawl; replaced words never return. Instances: `#noticetape` (private console), `#bustape` (the public bus, self-clearing). Double-tap opens the history. |
| **Spindle** | `src/ui/spindle.ts` | the non-looping tape, clamped at both ends. Two natures: GAUGE (a ruler bound to a value under a fixed playhead — the crossfader) and LIST (drag to the far end — links, panels). Spindles are also seatable cards on the desk grid (`tape-*`). |

## Lists (things that stack)

- **the chat feed** (`renderFeed`, `src/main.ts`): one-line rows whose
  content loops in a masked window like a ticker (`feedLine`/
  `loopOverflowing`, frame-driven, grab-to-scrub); rows wake on tap to show
  their trash; tunnels, keys, takes ride as chips.
- **the links window** (`renderLinksDesk`): bordered scroll window, live
  presence on the current row.
- **the doorlist** (`renderWorld`): the world's TUI tree (box-drawing).
- **the noticelog**: the console's double-tap history.
- **hint chips** (`#sayhints`): completions, share grades, branch ceremonies.
- **choice chips** (`#choices`, `paintChoices`): a scene's offered utterances — tapping
  one says its words (ADVENTURE §3). The playable floor's starter tier; narration's own
  starter tier is the notice tape + noticelog (`narrate`).

## Timelines (things that span time)

- **the stape** (`src/spool/stape.ts` + `#stape`): the session's reference
  tape — voice takes end to end, play/reverse/solo, pinch zoom, arrivals
  grow in from the right.
- **the cassette strip** (`src/cassette/strip.ts`): beat grid, snap, brackets.
- **the rstrip** (`src/platter/rstrip.ts`): the record as a flat strip.
- **the lanes** (`src/world/lanes.ts`): git-flow threads through time; spurs
  peel at their timestamps; wheel/pinch zoom anchored at the cursor.
- **the groove** (`src/world/record.ts`): time wound as a spiral — see Discs.

## Panels (things you patch)

- **the board** (the console card's `.row.sources.board`, UX-007): a grid — rows mic, in 1,
  in 2, cassette, send; columns rec, hear, send, level — seven switches, welded cells drawn
  solid, a meter per row. Switches, never faders (CHARTER §3); trims wait for the sofa. The
  starter tier beneath it is the old sources row (mic · tab audio · hear), kept as the
  defaults.

## Frames (things that hold things)

- **the dock** (`#dock`, D7): the console as its own layer — always at hand, over the desk, a
  column on a wide screen and a sheet above the tickers on a phone; the CONSOLE word, the
  board, then the welded cards (mic, cassette, listener, crate). Folds to a strip: mic, ●,
  play, stop, the send's level. The starter tier beneath it is the console rack frame on the
  desk (kept below).

- **the rack frame** (`.rack[data-rack]`, `render` in `src/ui/layout.ts`, D7): a named rack
  inside the rack — a dashed frame with its name over its guts. The console is the first:
  mic, cassette, listener, crate. Racks nest; the desk is the root.

## Lines (things that say where you are)

- **the rack line** (`#rackline`, footer, `paintRackLine`): where the room's rack stands —
  its policy, who minted it, who moved it last, whom you follow. The starter tier of the rack
  as a shared thing (UX-006); a hand on a card shows on that card's header as `✋ who`.

## Pulses (things that beat)

- **the metronome** (`src/tempo/metronome.ts` + `src/tempo/pane.ts`, card
  `#metronome`): the page's one tempo as a row of lamps (the downbeat purple,
  the lit one dying through its beat) over a bar of light that sweeps once a
  bar, and a tone — a "doo" printed at 90 bpm and played back at the beat's
  tape speed, so slower is lower. With the tape while the cassette moves
  (spin-up and brake included), on its own through a motor of its own when
  it stands; the tone goes to the speakers only, never onto a take. Tempo
  controls are the cassette's (one store); `bar 1 now` restarts the phase.

## Discs (things that turn)

The disc is a formal object (`src/world/disc.ts`): **platter edge, playable
band, label, hole**. Formats: a 45 wears a big hole and a proud label; a 33
a slender spindle (`/disc`). The groove merges into its circles at both
ends — off the rim at birth, onto the label (the event horizon) at now.

- **the instrument platter** (`src/platter/platter.ts`): the playable deck —
  grooves, the cut, hands, stylus, marks. Two styluses (CHARTER §23): `stylus
  rides` (the flywheel's view) and the `arm` — since 2026-09-04 a real tonearm
  (`src/platter/arm.ts`): a pivot off the disc you can drag, an arc the head
  slides along, one physics (the groove under the head decides the record's
  angle, a hard spring takes every jump) and a **camera** slider from still
  (platter turns under the arm) to riding the platter (platter still, head
  and arm go round). The head ring drags in both views and, set down, seeks
  the record to that groove.
- **the record view** (`src/world/record.ts`): a spool as a disc; static
  tonearm satellites, drag-your-own constellation, zoom-inside, spool
  relativity (any spool can be the frame).
- **plates** (`src/plates/*`): cut audio as records in the crate; dub
  plates travel the link.

## Tiers (the progression principle)

Displays are game content. The ladder starts at almost nothing (a single
ticker) and every richer surface is earned — by words spoken, keys held,
doors walked. When a display gets an upgrade, the old version is not
removed: it becomes the starter tier, and the upgrade is the payoff.
