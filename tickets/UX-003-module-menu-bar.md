# UX-003 — the module menu bar: one shape for every card

**Owner, 2026-09-04**: "we need to have drop-down menus at the top instead of these expandable
views… the main controls should still be visible on the deck. let's not modify the faces of
the decks yet… this isn't just a deck. this is any module. the module should have a file menu,
an edit menu, or a settings menu, whatever makes sense."

**Shape**
- One component, `src/ui/menu.ts`: a menu bar in a card's header (after the title), each menu a
  drop-down list of items — action, toggle (checked), radio group, submenu, separator, a slider
  row (slinky / camera / trim), a disabled state, a shortcut hint. Opens on click, walks with
  the arrow keys, closes on outside pointer / Esc; one open at a time; iOS-safe hit sizes.
- A module registers its menus as DATA: `menus: MenuSpec[]` built from the card's existing
  controls, so the faces stay: the deck's `look`, `layout`, `tune`, `chopsrc`, `slinky`, `camera`,
  `origin`… rows get menu items that drive the same handlers (the rows themselves stay for
  now; UX-005 decides what hides). Cassette: stock, rate, tracks, sources. Listener: sides,
  keeps. Metronome: level, accent. Every card: a **module** menu (lock, minimise, hide, move
  left/right/up/down, reset layout) — the same items the context menu offers (UX-004).
- Naming: `file` where a module owns files (crate, cassette takes, listener sides), `edit` where
  it edits (loops, marks, cuts), `settings` for looks and preferences. The charter's word rules
  apply to every label.

**Done (2026-09-04)**: `src/ui/menu.ts` — `MenuBar` (words in the header after the title,
small, same line; one list open at a time; Esc / outside press close; arrow keys walk),
items as data (action with `checked`, slider mirroring a range, select as choices, inline
submenu, separator). Every card wears `module` (lock, minimised, hide, move before/after,
stack above/below, reset the desk). `settings` is read off the face by `rowsMenu`: each
`.row[data-role]` is a submenu (chops and loops skipped — they are hands); buttons become
items that click the button and show its `.on`; ranges become sliders; selects, choices. So
the deck's tune rows (modes, rate, origin, trim, chop beats, turn, aggro, slinky, camera, look,
layout), the cassette's (tempo, tracks, rate, sources), the crate's filter, the listener's
(listen, keeps) and the metronome's (tone, tempo) are all in menus, faces untouched. Probe:
`__syrup.menus.get(id).show('settings')`. Suite: `tests/browser/menus.mjs`.
Still open here: per-module `file` / `edit` menus with their own verbs (takes, plates, loops)
— the data shape is there; the verbs need wiring one module at a time.

**Questions for the owner (answered: bar in every header, small, same line)**: menu labels lower-case like the rest of the page? Is the bar
always visible, or only on hover / when the card is focused (phones have no hover)?

**Test**: a node test for the menu model (open/close, keyboard walk, radio/toggle state) and a
Playwright walk that sets the deck's stylus to `arm` from the settings menu and finds the
platter switched.
