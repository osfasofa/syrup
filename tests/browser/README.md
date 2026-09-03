# Browser suites — rescued from the long session's scratchpad (2026-09-01)

Hand-rolled Playwright scripts, not `node --test`: each launches headless
Chrome, prints `  ok` / `FAIL` lines, and exits nonzero on failure.

    node tests/browser/newborn.mjs                                  # dev (http://[::1]:5180/)
    node tests/browser/newborn.mjs https://prometheizz-tapestry.vercel.app/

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
| **builders, moved to `scripts/furnish-*.mjs`** (sandbox, solar, moons, house) | not tests: each furnished a demo room once; running one again doubles a living fixture |
| retired (tested the dead gate; not rescued) | namegate, presence |

Live-suite debris: suites that join rooms leave tiny orphan spools on the
public relay — known and harmless, but don't furnish the demo rooms
(antechamber / solar / sandbox) from here; those are living fixtures.
