# UX-002 — the rack is always arrangeable; a lock per module

**Owner, 2026-09-04**: "you should always be able to arrange your desk or your whole setup…
it would be a rack… everything should really be movable. maybe we could put a lock in place
so you could lock your deck or whatever module you're moving around."

**Shape**
- Arranging is on by default: card headers are always grips (drag to a zone, drop to split or
  swap — `src/ui/layout.ts` already does the tree; the footer's `arrange` switch becomes
  redundant and goes, or turns into "lock all").
- Each card header gets a **lock**: a locked module cannot be lifted, and is not a drop target
  that would move it (others may still land beside it). Locks are per browser
  (`syrup.locks.v1`). A locked card still minimises / hides from its menu (UX-003).
- Header drags must not steal the instrument: the platter, sliders and buttons keep their
  hands; only the header bar lifts (as today under `arranging`).
- Phone (paged): a page order is the tree's order; a lock keeps a page in place. Drag on a
  phone is a long-press on the header.
- Full vs basic: the rack is full mode's; basic keeps its two pages.

**Done (2026-09-04)**: on the desk in full mode every header is a grip, always (`arranging` is
set by `paintStage`, the footer's switch is gone; `reset layout` stays). Each header's controls
grew a lock (🔓/🔒; `layout.locked` in `syrup.layout.v1`): a locked card does not lift and
nothing lands ON it (a swap would move it); it still minimises and hides. Owner's word: lock =
movement only. Phones keep their page swipe; nothing lifts there (page reorder by long-press
is not built). Suite: `tests/browser/rack.mjs`.

**Questions for the owner (answered where marked)**: does "lock" also freeze the card's size/minimise? Should the
default lock state be "all unlocked"? Does a lock show a glyph in the header or dim the grip?

**Test**: a Playwright suite that drags deck B onto the cassette's left zone, verifies the
tree, locks deck A and verifies it cannot be lifted, reloads and finds both kept.
