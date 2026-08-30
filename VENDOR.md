# The platform pin — `vendor/sofakit`

SYRUP is built on the deck pillar of the SOFAKIT platform (its ADR-0002: a two-pillar core, the
**deck** and the **graph**, with instruments composing either). The platform is not published as a
package, so it is consumed as a git submodule pinned to one commit. The pin only moves through
`just bump-sofakit <sha>`, and every move is logged here with its reason.

What SYRUP imports from the submodule — and the registry test (`tests/node/charter.test.mjs`)
fails the build on anything outside this set:

| Path | What |
|---|---|
| `src/audio/deck.ts` | `DeckController` — the tape transport, record, edit and journal API |
| `src/audio/host.ts`, `abi.ts`, `spsc.ts`, `tape-layout.ts`, `tape-fmt.gen.ts` | the worklet host, the command ring, the shared-memory layout, the generated tape-format constants |
| `src/audio/engine.worklet.ts` | the deck-only AudioWorklet processor (zero imports; bundled standalone) |
| `src/audio/capture.ts`, `wav.ts` | raw mic capture with read-back; the int24 WAV encoder |
| `src/workers/tape.worker.ts`, `tape-protocol.ts`, `peaks.ts` | the OPFS worker, its protocol, the peak pyramid |
| `src/storage/db.ts` | the per-instrument IndexedDB profile and schema |
| `src/motion/physics.ts` | the dependency-free flywheel |

Never imported, by charter: anything under `src/audio/graph*`, `src/workers/graph.worker.ts`,
`src/audio/telemetry.ts`, `src/storage/db-studio.ts`, `src/surface/`, `src/ui/`, `src/screen/`,
`src/app/`, `src/reel/`.

The wasm (`sk_dsp.wasm`) is built **from inside the submodule directory** — cargo reads
`.cargo/config.toml` and `rust-toolchain.toml` from the current directory, not from
`--manifest-path`, and without them the worklet links without imported memory and dies on boot.

## Asks — what SYRUP needs from the platform and cannot do from TypeScript

Each is a tiny additive change, filed as a ticket upstream with a PR that keeps every golden test
bit-identical at defaults. Until each lands, SYRUP does the honest thing and says so.

1. **A transport-feel op** — upstream **T-034** / [#64](https://github.com/osfasofa/sofakit/issues/64) (`OP.XPORT_PARAM`: spin-up, brake, follow-τ, speed limit). The deck's
   speed follower has a ~133 ms time constant tuned for a tape spinning up; a hand on a platter
   needs ~10 ms. Until then the scratch is smoothed and the UI says "pending".
2. **A PCM import op** — upstream **T-035** / [#65](https://github.com/osfasofa/sofakit/issues/65) — into a tape. Today the only write path is the record ring, so a dropped
   file is *printed* — played into the deck at 1× and recorded (`src/decks/print.ts`).
3. **A `shutdown` that releases immediately** — upstream **T-036** / [#66](https://github.com/osfasofa/sofakit/issues/66) — **DELIVERED** at `e5d7f30`:
   `shutdown({ now: true })` terminates the worker and releases the OPFS handles and web lock
   synchronously. `releaseDeck` now calls it; the reach past the private worker field is gone,
   and main.ts reloads on a bfcache restore (`pageshow` with `persisted`), as the platform's
   own hosts do.

4. **Per-track level and mute** — upstream **T-037** / [#67](https://github.com/osfasofa/sofakit/issues/67).
   The deck's four tracks sum with no gain, pan or mute and no op to set one. Until it lands the
   four-track plays all four at unity and says so; a solo is a cut with a track mask.

Filed together as sofakit PR #62.

## Log

- **2026-08-30 — pinned at `e5d7f30`** (`origin/main`: "T-036 — shutdown() can release the tape
  NOW, and pagehide uses it (#68)"), after the owner pushed a new main. Takes ask 3: `releaseDeck`
  uses the platform's `shutdown({ now: true })` instead of reaching past the private worker, and
  main.ts reloads on a bfcache restore. Also on this span: the T-034…T-036 ticket files (#62) and
  LOOM's L0 (#63, a third product's plumbing — nothing SYRUP imports). T-034, T-035 and T-037
  remain tickets; the beat bounce's measured follower lead and the real-time print stay.

- **2026-08-29 — pinned at `7c5eea4`** (`origin/main`: "M6b — the tape is editable (#59)"), on the
  owner's call. Brings `deck.peaks()` (the on-disk pyramid, readable), `newTape/switchTape/
  listTapes` (sides for the listener), `DeckStatus.generation` (the refresh key for takes and the
  crate). Behaviour changes folded in: recording with the loop engaged now yields one take per lap
  (the engine wraps and re-punches at the seam) — the cassette no longer clears its loop on ● and
  the takes card groups the laps as layers; `status().loop*` reflects `tape.loop` immediately.
  `takesState()` is a worker probe, not a takes query — `listTakes()` stays. None of the four asks
  (T-034…T-037) are on this SHA; sofakit is taking T-036 next as its own bug, the rest when they
  fit its roadmap. The rule from the owner: tickets and tiny additive ops with defaults
  bit-identical; a breaking need means pinning older or doing it in SYRUP — never waiting.

- **2026-08-28 — pinned at `90a07c7`** (`origin/main`: "M6a — the sound is choosable (#58)"). The
  merged state at fork time. The deck API used here (`boot`, `play/stop/seek/speed`, `setLoop`,
  `arm/record/recordStop`, `erase`, `exportWav`, `listTakes`, `status`) has been stable since the
  platform's M3/MR milestones.
