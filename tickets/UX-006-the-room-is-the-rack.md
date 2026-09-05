# UX-006 — the room is the rack

**Owner, 2026-09-04**: "the state of the room is the workspace… when it's minted, the room is
minted and it hasn't been moved — that's almost like the preset. share the preset, sync with
somebody on the same preset if you trust them, ship the preset out and have people fork it.
anybody can edit, honor system." Policy for how a visitor's desk meets the room's rack is chosen
at mint and never changes — to change it, fork.

**Shape** (plan of record: the approved plan, 2026-09-04)
- `mint` entry (written once, first by spool order wins, never crossed out): `{rack: 'shared'|'seed'|'offer', preset}`.
  Rooms from before this ships are unminted = `offer` until someone with the key mints them.
- `rack` entry: the live arrangement, the `windScene` idiom (wind new, cross out every live prior).
- `item:'preset'`: a kept/offered preset (satchel or room).
- `RackPreset {v:1, tree, hidden, minimised}` — locks are not room state.
- Policies: `shared` (everyone follows live), `seed` (adopt on first visit, then yours in that room
  unless you follow the room or a person), `offer` (never adopted; apply by hand).
- Per-room memory `syrup.rack.v1.<code>`; the personal desk `syrup.layout.v1` is untouched by a
  minted room.

**Phases**: 006a pure module + node test · 006b kinds in session.ts · 006c ceremonies (/rack mint,
new-link chips, branch step 2) · 006d policies live (commitLayout, watchRack, rackline, submenu) ·
006e hands on the rack (lifting presence) · 006f presets as things · 006g the record.

**State**: 006a–e + g shipped locally 2026-09-05 (`src/ui/rack.ts`, session kinds, `/rack mint`, new-link chips, branch step 2, `commitLayout`/`watchRack`/`applyRoom`, rack submenu, rack line, lifting hands, CHARTER §70). 006f shipped 2026-09-05: `/rack keep|offer|apply|presets` (+ completions), the feed's 🗄 row with `apply` (or `make it the room's rack` in a shared room) and `keep`, the rack submenu's `keep this rack as…` / `offer this rack to the room…` / `your presets` (apply, a fresh room from it). Whole ticket shipped; staged.
