# UX-004 — context menus at the pointer

**Owner, 2026-09-04**: "we also want to have right-click contextual menus for editing stuff,
like context around where your pointer is."

**Shape**
- The same menu component (UX-003) opened at the pointer on `contextmenu` (right-click,
  two-finger tap) and on long-press (touch, ~450 ms, cancelled by movement).
- Context comes from what is under the pointer, resolved by the module:
  - platter: seek here (the groove under the pointer, `nearestOnSpiral`), loop in / out here,
    cut at here, drop the head here (arm), stylus / hand / camera quick toggles;
  - record strip / cassette strip: mark in / out at this frame, cut the loop, bar 1 here;
  - crate item / take: play, put on A / B, cut, send to the link, forget;
  - card header: the module menu (lock, minimise, hide, move);
  - feed row: the row's verbs (wake, trash, tunnel).
- Default browser context menu is suppressed only where a menu is offered.

**Done (2026-09-04)**: `openAt(x, y, items)` and `onContext(el, itemsAt)` in `src/ui/menu.ts` —
right-click / trackpad press, and on touch a 450 ms still hold (sends the element a
`pointercancel` so a platter grab lets go, swallows the click after). Bound on: every card
header (the module menu); the platter (`Platter.grooveAt` — the nearest groove under the
pointer in the record's frame as drawn: seek here, loop in / out here, cut the loop, forget
the lit loop, settings…); the record strip (`frameAtClient`); the cassette strip (seek, loop in
/ out, bar 1 here, cut the loop, settings…) via new `Cassette.markInAt / markOutAt / seekTo`;
every picker (crate, takes, kept: the chosen item's verbs, previous / next). An empty
answer leaves the browser its own menu. Feed rows are not bound (the session app is tiered).
Suite: `tests/browser/context.mjs`.

**Test**: Playwright right-clicks the platter at a known groove point, picks "seek here", and
finds the head there; long-press on a phone viewport opens the same menu.
