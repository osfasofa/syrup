# S-001 — a reload can hang the whole boot (intermittent)

**Seen** 2026-09-01, staging (`bc64702` build), headless Chrome 390×844.
Walk the newborn flow (load → touch → words → /name denial), then
`page.reload()`: in 2 of 5 runs `window.__syrup` never appears — the page
is dead until a second reload. Three diagnostic variants of the same walk
passed 5 of 5, so the trigger is timing, not a step.

**Why it CAN hang at all**: `src/main.ts:103` is a top-level
`const ctx = await makeContext(DECK_A)` — the entire module, chat included,
waits on deck A's audio boot. Anything that stalls the deck (the prime
suspect: the previous page's OPFS sync handle not yet released when the new
page boots — the T-036 release-on-pagehide race, lost occasionally) stalls
*everything*, with no error and no paint.

**Repro**: `node tests/browser/newborn.mjs https://prometheizz-tapestry.vercel.app/`
until the line-48 wait times out (~40 % on this machine).

**Directions** (pick one, they compose):
1. **Watchdog** (cheap, honest): race `makeContext` with a timer; on
   timeout paint "the deck did not release — reload" instead of a silent
   dead page. Ships in an afternoon.
2. **Lazy deck** (right shape for basic mode): the chat must not wait on
   the instrument. Boot decks on first need; `__syrup` and the session
   land immediately. A restructure — `ctx` threads through many consts.
3. **Upstream**: instrument the tape worker's release/acquire to log who
   held the handle; if the race is real, it is sofakit's bug (T-036
   follow-up) — file with the trace, not the guess.
