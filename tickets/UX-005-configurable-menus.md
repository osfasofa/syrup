# UX-005 — menus are configurable, per module, and remembered

**Owner, 2026-09-04**: "this should all be configurable."

**Shape**
- Each menu item carries an id; a per-module preference (`syrup.menus.v1`) keeps which items
  are shown, their order, and which menus are collapsed into an overflow. A `customise…` item
  at the foot of every menu opens a checklist; `reset` restores the module's default.
- Later: which rows on a module's FACE hide once their menu item exists (the owner said not
  to touch the faces yet — this is the door to it, opened per module by choice).
- The configuration travels nowhere: it is a look, per browser, like the slinky.

**Test**: hide an item from a deck's settings menu, reload, find it hidden; reset, find it back.
