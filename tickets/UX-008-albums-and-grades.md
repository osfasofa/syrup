# UX-008 — albums and grades (plates traded)

**Design of record**: `docs/SOFA.md` §3 and §5. Supersedes the earlier UX-008 ("radio"), which
becomes UX-010.

**Owner, 2026-09-05**: a plate is one side, mono or stereo, read-only after cut; an album is two
sides, each a plate, **bound from any two plates**; plates and albums are shared and traded;
"through the cassette" is the receiver's own patch, not a grade (2026-09-04).

**Shape**
- `kind:'album'` `{device, who, name, a, b}` in a room (offered) and the satchel (kept); the
  crate lists albums; a deck plays a side and `flip` plays the other.
- Grades chosen out loud from the crate and `/send`: **listen only** (the preview travels; the
  plate never uploads; on an album side A travels, B is held) / **playable** (the plate in full).
- The pipeline reuses stored pointers (no re-upload) and stops after the preview wind for
  listen-only; `TakeData.grade`; the receiver's crate says "listen only"; `/mount` skips them.

**Test**: node (grade reducers, album binding); Playwright on staging (uploads): A sends a memo
listen-only, B cannot put it on a deck; A binds two plates, B flips the album on deck A.

**State**: open — after UX-007.
