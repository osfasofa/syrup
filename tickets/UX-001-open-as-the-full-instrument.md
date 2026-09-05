# UX-001 — open as the full instrument

**Owner, 2026-09-04**: "i want this to open up as a full instrument session… hide the
adventure-type stuff… it should still be there and work as it is… maybe it can still be
unlocked with xyz or whatever."

**Done**
- `syrup.mode.v1` defaults to `full` (`src/main.ts`, `const basic`). `?mode=basic`, the settings
  page's `just the session` key and the `/instrument` spell still flip it.
- In full mode the room does not narrate and the parser plays no verbs (`watchScene`, `playVerb`
  return early on `!basic`); a trigger word still grants its spells anywhere, so the unlock
  words keep working.
- CHARTER §69 records the flip; CLAUDE.md's pivot line says so; the browser suites that test the
  session app seed `syrup.mode.v1 = 'basic'` (or say it on the URL).

**Not done, on purpose**: nothing of the session app is removed — every tier stays
(DISPLAYS.md's rule). The newborn ladder, the awake seeding and the demo rooms are untouched.

**Test**: `node tests/browser/basicmode.mjs` (basic still whole when asked), `metronome.mjs` /
`tonearm.mjs` (full is the ground: they no longer need `?mode=full`, but keep it).
