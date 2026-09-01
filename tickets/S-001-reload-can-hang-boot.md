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

---

**2026-09-01, direction 1 SHIPPED.** The watchdog wraps the await in
`src/main.ts` (`BOOT_PATIENCE_MS = 10000`): a starved reload re-reloads once
on its own (guarded by `syrup.bootretry.v1` in sessionStorage, per tab); a
fresh visit or a second starvation paints "the deck is stuck waking — tap to
reload"; a boot that merely finishes late removes the line and clears the
flag. All three branches verified against dev with storage patched to never
answer. Second suspect recorded while reading the code: `peekTapeRate` opens
per-profile IndexedDB, and a versioned `indexedDB.open` blocks silently while
the dying page's connection lingers — same physics as the OPFS handle, and
either fits the ~40 % flake. Directions 2 (lazy deck) and 3 (upstream
instrumentation) stay open; the watchdog makes them unhurried.
