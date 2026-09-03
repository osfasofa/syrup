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

## Discs (things that turn)

The disc is a formal object (`src/world/disc.ts`): **platter edge, playable
band, label, hole**. Formats: a 45 wears a big hole and a proud label; a 33
a slender spindle (`/disc`). The groove merges into its circles at both
ends — off the rim at birth, onto the label (the event horizon) at now.

- **the instrument platter** (`src/platter/platter.ts`): the playable deck —
  grooves, the cut, hands, stylus, marks.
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
