# SYRUP — Prometheizz

Internally this is **SYRUP**; the shipped surface says **Prometheizz**, nothing else. It began as a
chopped-and-screwed tape toy (two turntables and a cassette on the SOFAKIT deck engine) and pivoted
on 2026-08-31 into an **unlockable audio/chat/game app**: spools splice, branch and rejoin into
shareable worlds. Since 2026-09-04 (CHARTER §69) the page **opens as the full instrument**; the
session chat / rooms / playable floor are kept whole behind `just the session` / `?mode=basic`. The trust model is the game mechanic — a sealed link is a locked door, a full link wound
into a room is a found key.

## Where things are decided (read in this order)

1. **`CHARTER.md`** + `charter.json` — the law. Enforced by `tests/node/charter.test.mjs`, not taste.
2. **`VISION.md`** — direction since the pivot (spool-world, satchel, keys, triggers). Much of it is
   now built; the charter still governs what ships.
3. **`DISPLAYS.md`** — the catalog of surfaces (ticklers, notice tapes, spindles, timelines, discs).
4. **`docs/ADVENTURE.md`** + **`docs/CAMPAIGN.md`** + **`docs/CARD.md`** — the playable
   layer: the game platform (with the asks channel for code, §15), the blessed teaching
   campaign (the house), and the card ceremony. Design of record for all game work.
4b. **`docs/SOFA.md`** — the building and its parts (house/front/door/green room/floor/console/
   crate/sofa/hall), the person as a console, plates and albums, the sofa, grades, on the air.
   Blessed 2026-09-05 ("bless the sofa"); design of record for UX-007…011.
5. **`VENDOR.md`** — the platform pin and the rules for it.
6. **`HANDOFF.md`** — session context that lives nowhere else: open threads, dead ends, the map of
   `main.ts`, the landmine list, secrets. **Read §5 (landmines) before touching `src/main.ts`.**
7. `docs/PLAN.md` — historical, pre-pivot (S0…S5). Useful for the research and engine facts; do not
   treat its milestones as the roadmap.

## Standing rules (owner-set; do not relitigate)

- **Never slow SOFAKIT down.** Upstream needs go as tickets plus tiny additive ops with defaults
  bit-identical. Breaking need → pin an older SHA or do it in SYRUP. Never touch `vendor/sofakit`'s
  working tree from here; `just bump-sofakit <sha>` is a decision, recorded in `VENDOR.md`.
- **Never fake pending engine features** — show "pending".
- **Every display variant is kept forever.** Old/simple displays become starter tiers in the game;
  upgrades are payoffs. Nothing is deleted for being superseded (see `DISPLAYS.md`).
- **The vocabulary confusion is intentional flavor** — disc / plate / record / platter / dub plate
  coexist. Don't unify the words.
- **The repo is private because the docs spoil the game** (secret words appear in CHARTER/VISION/
  tests/`HANDOFF.md` §7). If it ever flips public, scrub those first. Never put a secret word in a
  shipped string.
- **Charter word scan** runs over shipped files *including comments*: `reel`, `stretch`, `sofakit`,
  `dj screw` are forbidden. CSS `align-*: stretch` trips it — use grid defaults instead.
- **Commit style**: poetic one-line title, explanatory body, `Co-Authored-By` for the model, plus a
  `Claude-Session:` trailer. Keep it.

## Build / test / deploy

Everything goes through `just` (see `Justfile`; wasm must build via `cd vendor/sofakit`, never
`--manifest-path` — the cargo config is directory-relative):

- `just dev` — wasm + bank, then vite with isolation headers. **Dev has no `/api/blob`** — voice-take
  upload paths only work on staging/prod; two-client relay tests work fine from dev.
- `just check-all` — typecheck, lint, node tests (incl. the charter test). Run before any commit.
- `just stage` — preview build aliased to **prometheizz-tapestry.vercel.app**. All experimental work
  ships here. Staging previews are deliberately public (owner disabled Vercel Authentication).
- `just deploy` — **production (prometheizz.vercel.app), ONLY on the owner's explicit word.**
- Verify every deploy with `vercel ls` / the "now points" line — the CLI ANSI-erases output and
  `| tail -1` masks failures; gate greps with `grep >/dev/null` (`grep -c` exits 1 on zero matches).
- Vercel dashboard settings (deployment protection etc.) are owner-only: the MCP tools 404 on this
  project and REST with the CLI token is permission-blocked. Ask; don't retry.

## The code

`src/main.ts` (~4.9k lines) is the app; `HANDOFF.md` §4 is its region map — search function names,
not line numbers. The recurring bug classes, condensed (full list: `HANDOFF.md` §5):

- `const basic` / `narrow` are declared **late** but referenced by earlier functions — safe only
  post-module-eval. Reordering or calling during eval = TDZ crash.
- **Never `el()` a hideable/detachable node inside a render path** — hold refs / `cards.get`, bind
  once. `renderWorld`'s first line must stay `if (!basic || !hasSpell('/world')) return;`.
- `DeckUI.put`/`load` **silently no-op** when the deck isn't booted or is printing — every caller
  polls `ui.deck` (mountSpool waits ≤20 s). Print is the only write path and erases the track.
- `tape.clips` is per-track (`clips[0][0]`); `d.status()` is a method; `exportWav` takes frames,
  returns int24 stereo (6 B/frame).
- Spool durability: winds persist only after `leave()` flushes. Furnish demo rooms from **fresh
  browser contexts, one room per context**; a sender lingers ~10 s or the relay misses the wind.
- iOS: inputs ≥16 px or Safari zooms; `#say` has `maxlength=500` (was 120 — truncated pasted keyed
  links); `snapStrip` stays whole-pixel.
- Playwright: pass `permissions: ['microphone']` (contexts auto-deny); never await page promises
  inside `evaluate`; hold-to-talk needs ~1.2 s after `.rec`; hidden tabs throttle rAF — drive
  `__syrup.frame(now)` by hand. Suites **seed state** via `addInitScript` (`syrup.awake.v1`,
  `syrup.name`) — there is no product backdoor for tests.

## Live places

- Prod: https://prometheizz.vercel.app · Staging: https://prometheizz-tapestry.vercel.app
- Relay: `wss://spools-relay-production.up.railway.app/yjs` (the public spools relay).
- Demo rooms (living fixtures, real relay data — don't regenerate): antechamber
  `cobalt-cabin-385`, solar sun `mellow-marble-856`, sandbox `neon-prism-848`. Links with keys:
  `HANDOFF.md` §7.
