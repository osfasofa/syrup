# Browser suites — rescued from the long session's scratchpad (2026-09-01)

Hand-rolled Playwright scripts, not `node --test`: each launches headless
Chrome, prints `  ok` / `FAIL` lines, and exits nonzero on failure.

    node tests/browser/newborn.mjs                                  # dev (http://[::1]:5180/)
    node tests/browser/newborn.mjs https://prometheizz-tapestry.vercel.app/

Since 2026-09-04 the page opens as the full instrument (CHARTER §69): suites that test the session
app seed `syrup.mode.v1 = 'basic'` beside the awake seed, or say `?mode=basic` on the URL.

Rules that bite (CLAUDE.md has the full list): pass `permissions:
['microphone']` where a suite talks; suites SEED state via `addInitScript`
(`syrup.awake.v1`, `syrup.name`) — there is deliberately no product backdoor;
a sender must linger ~10 s or the relay misses the wind; hidden tabs throttle
rAF — drive `__syrup.frame(now)` by hand. Screenshots land in the CWD — run
from a scratch dir if that bothers you.

## Status at rescue

| state | suites |
|---|---|
| **green** (seeded for the newborn boot) | tapestry, worldsecret, tunnels, feedticker(-live), settingspage(-live/-stage), consoleglobal(-live), basicmode(-live/-stage), looppages(-live), basiccenter(-live), bus, newborn, adventure (the playable floor: scene, chips, verbs, trigger retirement, fired memory), house (the campaign walk — takes an antechamber link; see `scripts/furnish-house.mjs`) |
| **green** (re-seeded 2026-09-03, xyzzy-free — spells come from the seed) | hidden, branch; mount and hearsplice (staging only: memos need `/api/blob`; hearsplice is a diagnostic that exports the antechamber's mount) |
| **green** (2026-09-05) | console (the dock: mic, cassette, listener and crate welded in it with the board under its name; seven pins at their defaults; the floor rides the send and a pin takes it off; the fake mic reaches the record head only with its pin on; welded pins; the patch as a settings submenu); presets (a rack kept in the satchel and offered to the room; a visitor keeps and applies it from the chat; applied back by name prefix; `/rack` completions); rackroom (two contexts on the real relay: a room minted shared follows every move and says who moved it, a seed branch seats a visitor once and follows a person by choice, an offer is applied by hand; a lifted card shows `✋ who`); mintroom (the new-link chips mint a fresh room from this desk); branch (now asks the rack policy as its second step and finds the child minted) |
| **green** (2026-09-04) | context (right-click a header, the cassette strip — loop in/out/bar 1 at the frame — the platter — seek to the groove under the pointer, twice to the same groove — and the crate picker's verbs; takes a wav path as the second arg); rack (the desk always arrangeable: drag deck B beside the cassette, lock deck A, reload, reset); menus (the module bar: settings read off the deck's rows switch the stylus and drive the camera slider; the module menu locks; Esc and outside close); tonearm (deck A on the arm view with a generated six-second record, printed at 1×: the pivot painted whole, the head set down seeks, the camera slider, the pivot drags and is kept — pass a wav path as the second arg); metronome (the metronome card on the full desk: quiet by default, tones at the page's tempo, follows the cassette slower-is-lower, one tempo with the cassette, its own page when paged; wraps `createBufferSource` to read each tone's rate) |
| **builders, moved to `scripts/furnish-*.mjs`** (sandbox, solar, moons, house) | not tests: each furnished a demo room once; running one again doubles a living fixture |
| retired (tested the dead gate; not rescued) | namegate, presence |

Live-suite debris: suites that join rooms leave tiny orphan spools on the
public relay — known and harmless, but don't furnish the demo rooms
(antechamber / solar / sandbox) from here; those are living fixtures.
