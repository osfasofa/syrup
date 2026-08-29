# SYRUP — a chopped-and-screwed tape toy on the SOFAKIT deck

Working codename **SYRUP** (owner's pick, 2026-08-28). Same naming rules as SOFAKIT/REEL: collision search
and the ADR-0003 §5 trademark pass before anything public; no TE marks; no real person's or label's name
(no "Screw", "Swishahouse", "UGK") in any shipped string.

## Context

The engine is in good shape (M6b built). The owner wants to fork a **small, focused, shippable toy** off it
— the REEL move again, but for the chopped-and-screwed idiom (DJ Screw, Houston, ~1991→): slowed
varispeed playback, phrase/beat chops, scratches, platter drag, brake/backspin, cassette grime — built on
the deck's tape physics, recording from mic and browser-tab audio, **local-first** with **async cloud
sharing** so a friend can open a link and hear takes fill in (ghost → preview → full).

Hard constraint from the owner: **do not slow SOFAKIT down.** The fork is its own product in its own repo,
with its own name, charter, CI, deploys, and tag namespace. Only two things flow back to sofakit: bug
tickets, and the handful of tiny additive engine ops the fork genuinely cannot do from TS (each its own
PR with golden tests unchanged at defaults).

Decisions taken this session (owner-answered):

| Decision | Choice |
|---|---|
| Repo shape | **Own repo `osfasofa/syrup`; sofakit as a git submodule pinned to a SHA** (`vendor/sofakit`). |
| Blob store | **Vercel Blob** (one serverless token route). |
| Turntables | **Two decks from day one**, each its own transport, plus a crossfader. |
| Name | **SYRUP**. |

## What the research established (kept short; full brief goes into `research/00-chopped-and-screwed.md` in the new repo)

- **"Screwed" is a stacked slowdown, not one fader.** SL-1200 pitch floor is −8% (0.92×), which alone
  does *not* reach the canonical ~65–72 BPM feel; Screw stacked turntable + a 4-track's pitch control (+
  the 45→33 trick = 0.74×). Canonical total ≈ **0.70–0.78×, ≈ −4…−6 semitones**, pitch rigidly coupled to
  tempo — **varispeed, never time-stretch** (the deck already forbids stretch). Design mark points at
  −8%, 45→33 (0.7407), −25%.
- **"Chopped" gestures, documented:** two copies of the same record offset by a beat, crossfader stabs
  (Screw ran the fader *hamster*/reversed), word/phrase doubles, scratch, reverse, **finger drag on the
  platter for warble**, skip/stop-time. All improvised by ear, live to cassette in one take, mic passed
  around the room.
- **Sound signature = three separate DSP behaviours:** speed instability (wow/flutter, multi-generation
  dub drift), HF loss/dirty heads, hiss + saturation. The big hall reverb is the *modern* "slowed +
  reverb" variant, never part of Screw's sound → an explicit toggle, off by default.
- **Structural unit:** ~50 min per side of a grey Maxell XLII; one continuous slowed loop with people
  talking over it ("June 27th").
- **Physics numbers:** SL-1200 reaches 33⅓ in **0.7 s**; electronic brake; modern decks expose startup
  and brake speed as user settings (precedent for making both knobs); turntable W&F ~0.025% WRMS —
  negligible; cassette ≤0.1% spec, 0.1–0.3% realistic for a cheap multi-generation chain → wow/flutter
  comes from the **tape stage**, not the platter.
- **Minimal control set** that recurs across every modern emulation (Screw Engine VST, Kilohearts Tape
  Stop, SP-404 VinylSim/DJFX Looper): rate (coupled), chop (retrigger last ½/1/2 beats), motor stop/start
  with time + curve, platter drag, one tape-character macro, reverb-as-modern-toggle.

## What the substrate already gives us (verified in the tree at 90a07c7)

- Deck (`crates/sk-modules/src/deck.rs`, TS `src/audio/deck.ts`): continuous varispeed **±2×** with
  pitch (Hermite + anti-alias), reverse, **frame-accurate loop with a 3 ms seam crossfade**
  (`setLoop`), overdub-sums, punch in/out, undo/redo journal, three baked-at-record stocks
  (quartz/bronze/shell — real wow/flutter/hiss/saturation in `stock.rs`), peak pyramid on disk, int24 WAV
  export through CEILING (`exportWav`), raw mic capture with read-back (`src/audio/capture.ts`).
- `src/reel/wheel.ts`: a hand-driven inertial reel producing **speed, not position** — already a
  scratch control on a phone. `src/motion/physics.ts`: dependency-free flywheel.
- Storage seam: per-instrument IndexedDB via `DbProfile`; OPFS tape dirs keyed by project/tape id
  (`tape.worker.ts:472-479`) — parameterised, two decks can each own a tape.
- Mobile: REEL is a shipping PWA — context pinned to tape rate (iOS flips rates: CHARTER §6.7), wake
  lock, haptics, safe-area CSS. Tab audio (`getDisplayMedia`) is spec'd (`spec/06` §4.18) and unbuilt;
  desktop Chrome only.
- Sharing: `spools@0.1.0` (sibling repo) — local-first, E2E-encrypted shared doc, relay pocket for
  async handoff (8 MiB doc ceiling, ~60-day expiry), link-is-the-key, **no assets in the document — URL +
  hash only**. `docs/ECOSYSTEM.md`: apps are own-repo vessels consuming the SDK from npm; a backend puts
  you "out of the lane — allowed, elsewhere" → SYRUP is a *fork of purpose*, own name, not spool-branded.

## Gaps (what SYRUP must build or ask sofakit for)

| Gap | Where it's built |
|---|---|
| Speed follower τ ≈ 133 ms in ROLLING (`deck.rs:298`) — too slow for a scratch; transport feel hardcoded to quartz | **sofakit, additive op** (see "Engine asks") |
| SPEED_MAX = 2; spec's optical scratch clamps ±4 | sofakit, if SPAN_CAP allows (planner checking) |
| Two independent decks in one page | SYRUP (two `DeckController`s) + whatever singleton must be parameterised (planner checking) |
| Platter model: motor torque/spin-up 0.7 s, brake curve, finger drag with elastic recovery, backspin | SYRUP TS (`src/platter/`), driving `deck.speed()` — no engine change |
| Chop: momentary loop of last ½/1/2 beats; hamster crossfader stabs | SYRUP TS over `setLoop` + crossfader gain |
| Tab audio capture | SYRUP TS (`getDisplayMedia`), mixes with mic into the deck input |
| Screwed-recording (record at 1×, *play* slow) | none — matches history; varispeed *record* stays a stated non-goal for v1 |
| Reverb (modern toggle) | SYRUP — a small TS/WebAudio ConvolverNode/feedback on the monitor/export bus, *not* printed to tape (charter: tape prints only the tape) |
| WAV import into a deck (receiving a friend's take) | planner checking for an existing ingest path |
| Preview encode (Opus) + Vercel Blob upload + spool pointers | SYRUP `src/share/` + `api/blob-token.ts` |

## Charter (draft — becomes `CHARTER.md` + `charter.json` in the new repo)

**SYRUP is two turntables and a cassette deck in a browser.** It is finished when it is a great
chop-and-screw toy, never when it is a small workstation.

Pillars: `deck: true, graph: false`. Every platform invariant binds unchanged (audio-thread rules, tape
block format, file identity, legal boundary, every DSP algorithm ours).

Surface grammar:
1. **Two platters** (hero). Grab = tape follows the hand (speed, never position); still finger = drag
   toward stop with motor fighting back; release = motor recovers with the SL-1200-style ~0.7 s curve;
   fling = backspin/scratch. Each platter has **rate** (0.60–1.20×, detents at 0.7407, 0.92, 1.00) and
   **motor** (start/stop with time + curve).
2. **One crossfader**, hamster-able, with **chop** buttons (½, 1, 2 beats → momentary loop on the active
   deck) and **cut** stabs.
3. **One cassette**: the recorded product. Record captures the *mix* (both decks through the fader +
   mic/tab input) to tape at 1×; the tape's stock (grime macro: hiss · wear · wobble) is printed. Playback
   of the cassette is the third transport and can itself be slowed — the second "generation" of the
   historical chain.
4. **A takes list** — each take is a cassette region; rows: play, share, export, delete. Share state is
   visible per row: local · uploading · ghost · preview · full.
5. **Sources:** mic (raw, read back), tab audio (desktop Chrome; stated honestly elsewhere), file drop /
   WAV import onto a platter.
6. **Reverb** toggle, off by default, labelled as the modern variant, monitor/export only.

Refusals (registry test, hard failure): no graph, no cables, no synthesis, no patches, no sequencer, no
mixer beyond the crossfader, no timeline editing, no track grid, no time-stretch, no accounts, no
sibling-product reveal (`sofakit`, `reel` never shipped), no real person or label name in shipped strings.

Honesty commitments: tab capture is desktop-only; the web shell cannot capture with the screen locked;
uploads are public-by-unguessable-URL on Vercel Blob (say so where a user shares); the relay sees sizes
and timing, never content; a take that never uploaded is marked, never silently missing.

Sharing model:
- One **spool per session** ("a tape you and Bob are making"). Entries: `take` (data: `{deck,
  frames, rate, loopIn, loopOut, speedAtCapture, preview:{url,sha256,bytes}, full:{url,sha256,bytes}}`),
  `state` (rate/fader/stock snapshot, small, for "sync up"), `note` (body text, shout-outs).
- **Level of detail:** on take end → encode a ~32 kbps Opus preview via `MediaRecorder` over an
  `AudioBufferSourceNode` (fast, small) → upload → wind the entry with `preview` only → then upload the
  int24 WAV in the background → update via a child entry `take:full` (entries' `data` is write-once;
  use a child rather than mutate). Receiver: ghost row → preview streams from URL → full lands → deck
  imports WAV → row goes solid. Retry queue in IndexedDB; the pointer is never wound before the bytes
  are confirmed at the URL (so a link never points at nothing).
- No live multi-cursor. Async: publish and copy — same posture as SOFAKIT §6 refusal 7.

## Repo skeleton (`osfasofa/syrup`)

```
syrup/
  README.md  CHARTER.md  charter.json  LICENSE (AGPL-3.0-or-later, per ADR-0003)
  research/00-chopped-and-screwed.md      # the brief, with sources
  vendor/sofakit/                          # git submodule, pinned; VENDOR.md records the SHA + why
  Justfile        # build-wasm (cargo --manifest-path vendor/sofakit/Cargo.toml), dev, build, site, deploy, check-all
  vite.config.ts  # COI headers + the ?audioworklet and @sk-dsp-wasm?url plugins (copied from sofakit, attributed)
  api/blob-token.ts                        # Vercel serverless: mints client-upload tokens for Vercel Blob
  src/
    main.ts          # boots ctx pinned to tape rate (REEL's makeContext), two decks, the cassette
    decks/           # DeckController×2 + cassette deck; DbProfile { name: 'syrup' }
    platter/         # motor/brake/drag/backspin physics over motion/physics.ts → deck.speed()
    fader/           # crossfader, hamster, chop (momentary setLoop), cut
    grime/           # stock choice + the one macro; reverb toggle (WebAudio, monitor/export only)
    input/           # mic (capture.ts) + tab (getDisplayMedia) → summed into the cassette input
    share/           # preview encode, blob upload queue, ghost/preview/full state machine
    spool/           # openSpool/newSpool, entry kinds, session link
    ui/              # DOM + canvas, phone-first; no React, no sofakit control kit (charter jurisdiction)
  tests/node/charter.test.mjs   # adapted from sofakit tests/node/reel-charter.test.mjs
  tests/node/platter.test.mjs   # physics: 0.7 s spin-up, brake monotone, drag recovers, backspin through zero
  tests/browser/accept.mjs      # playwright-core, as sofakit's reel-accept
  TESTING.md                    # the spools-style torture checklist: two phones, offline/reunion, midnight pocket
```

## Two decks — verified, zero sofakit change

- `registerProcessor('sk-deck')` once; `addModule` of an already-loaded URL is a no-op → two
  `AudioWorkletNode`s on one context. Each processor creates its own `WebAssembly.Memory` + `Instance`
  (`engine.worklet.ts:44-45`), so the `static DECK` slot in `sk-dsp-wasm/src/lib.rs:75` is per node.
- Each `DeckController.boot` owns its SAB, cmd ring, heartbeat and `tape.worker` — no singletons.
- **The one collision:** two controllers on one `DbProfile` open the same `store.pcm` (exclusive
  sync-access handle → second boot throws). Fix fork-side: `{name:'syrup-a'}`, `{name:'syrup-b'}` —
  two DBs, two OPFS trees. "Same record on both decks" = import the same WAV into both tapes.
- `bootEngine` does `node.connect(ctx.destination)` unconditionally (`host.ts:146`) → after boot,
  `disconnect()` and connect into the crossfader gain. `Engine.node` is public.
- Both decks share one context pinned from `peekTapeRate(profileA)` (REEL's `makeContext`); if B's
  stored tape rate differs, `newTape()` on B — never a tape it cannot record.
- Memory: two worklet instances + two worker limiter instances reserve 4 × 64 MiB initial; check on iOS.

## Submodule consumption — the rules

- Vendored set: `src/audio/{deck,host,capture,spsc,wav,tape-layout,abi,tape-fmt.gen,engine.worklet}.ts`,
  `src/workers/{tape.worker,tape-protocol,peaks}.ts`, `src/storage/db.ts`, `src/motion/physics.ts`,
  plus ambient types `src/audio/imports.d.ts`, `src/audio/worklet-globals.d.ts`, `src/workers/opfs.d.ts`.
  Verified: nothing in the set imports outside it. Drop `telemetry.ts` (graph-only).
- tsconfig: copy sofakit's strictness; `paths {"@sk/*": ["vendor/sofakit/src/*"]}`; `include` lists the
  three `.d.ts` files by name — never `vendor/sofakit/src` wholesale (pulls React/graph).
- vite: **copy** `dspWasmPath()` + `audioWorklet()` (~60 lines) into `vite/sofakit-plugins.ts` with the
  pinned SHA in the header; keep the `worker.plugins` entry (else `tape.worker`'s `@sk-dsp-wasm?url`
  fails in prod), COI headers on `server` and `preview`, `assetsInlineLimit: 0`, es2022.
- **Build the wasm with `cd vendor/sofakit && cargo build -p sk-dsp-wasm …`.** `--manifest-path` from
  the syrup root silently drops `.cargo/config.toml` (`--import-memory`, memory limits, SIMD flags) and
  `rust-toolchain.toml` → the worklet LinkErrors. Only `sk-dsp-wasm`; never `sk-graph`.
- eslint: ignore `vendor/`; lint only syrup's `src/` + `tests/`.
- Deps: `spools@0.1.0` + peers `yjs`, `y-protocols`; `@vercel/blob`; dev `vite ^8.2`, `esbuild ^0.28`,
  `typescript ^5.9`, `typescript-eslint`, `playwright-core`.
- `just bump-sofakit <sha>`: the only way the pin moves; VENDOR.md records SHA + reason.

## Tab audio + input bus (fork-side)

One `GainNode` input bus → connected to both deck nodes (Web Audio sums connections; the worklet copies
`inputs[0]`). Mic: vendored `enableInput`, then re-route `cap.source` to the bus. Tab:
`getDisplayMedia({video:true, audio:true, systemAudio:'include', selfBrowserSurface:'exclude'})` — Chrome
rejects audio without video; stop the video track immediately; refuse honestly if no audio track
(user didn't tick "share tab audio"). Desktop Chromium only; Safari/Firefox return no audio; Android has
no `getDisplayMedia`. Internal resample (deck A → bus → deck B) with a feedback guard.

## Share pipeline (fork-side, `src/share/`)

- Take-end: no callback; poll `status()` in the rAF loop — `recording` fell to false + head bump → new
  take → `listTakes()` newest → `exportWav(start, end, mask)` (int24 through CEILING).
- Preview (v1): mono-sum + 4:1 decimate → int16 WAV at rate/4 (~24 KB/s). MediaRecorder/Opus rejected
  (real-time only; Safari container differs); WebCodecs needs a muxer. Revisit in S5 if size bites.
- Upload: `crypto.subtle.digest('SHA-256')` → `@vercel/blob/client` `upload(..., {access:'public',
  handleUploadUrl:'/api/blob'})`; preview first, WAV after. `api/blob.ts`: `handleUpload`, `audio/wav`
  only, caps (preview ≤ 4 MB, wav ≤ 200 MB), `addRandomSuffix`. Retry queue in IndexedDB.
- Spool: `data` is write-once → **two entries**: `take` (preview + metadata) then `take:wav` with
  `parent: take.id`. Receiver resolves via `entry.children`. Reserved kinds documented in README.
- Receiver: ghost row → preview fetched, sha verified, `decodeAudioData` → `AudioBufferSourceNode` into
  the crossfader bus → `take:wav` lands → verify → import into the chosen deck.
- **WAV import into a deck does not exist** (`tape-protocol.ts` has no import; `db.ts:79` reserves
  `'import'`). Interim fork-only "print": decode → input bus → arm → `record()` at 1× (real-time,
  honest). Replaced by sofakit PR B.
- Deploy: `api/` needs a function → `vercel build` + `vercel deploy --prebuilt` (not sofakit's
  hand-assembled Build Output tree). COEP `credentialless` (Blob URLs are cross-origin); verify a
  cors-mode fetch of a public blob under isolation — fallback is a same-origin proxy route.

## Engine asks (sofakit-side; two additive PRs, each with a ticket; goldens bit-identical at defaults)

**PR A — `OP.XPORT_PARAM` (opcode 17; selector w1, f32 w2).** `deck.rs`: fields `spinup_s=0.400`,
`brake_s=0.550`, `follow_tau_s=0 (→ spinup_g)`, `speed_lim=SPEED_MAX`; `derive_rates` (lines 295-306)
reads the fields instead of literals — same literals, same f32s; ROLLING follower (line 624) uses
`follow_g`; clamp (line 388) uses `speed_lim`. `SPEED_CAP = 4.0` hard ceiling; `SPEED_MAX` stays 2.0
(REEL's wheel untouched). `SPAN_CAP = MAX_QUANTUM*4+16` (tape_in 525 KB → 1.05 MB per instance;
`read_track` indexes relative to `SPAN_CAP`, the worklet's `serveSpan` reads `spanCap` from
processorOptions). `gen_tape_fmt.rs` emits the op, `SPEED_CAP`, and an `XP` object → `just gen-fmt`.
Tests: existing `unity_playback_is_bit_exact` / `overdub_sums_exactly` are the regression guard; add
`FOLLOW_TAU_MS=10` reaches target within 60 ms, and `speed_lim > SPEED_CAP` clamps.

**PR B — `{t:'import', track, at, pcm: Float32Array, sampleRate}`** worker request (~90 lines): walk
blocks, `readBlockF32` for partial edges (mirror `drainRings` 250-263/290-300), `writeBlockCow`,
`flushAll`, `editDone`; `DeckController.importPcm(track, at, pcm)`: `insertClip`, `putTake`,
`commit('import')`, bump `C_GENERATION` (pattern: `drop()` 810-833). Fork resamples to tape rate with
an `OfflineAudioContext` first. Peaks come free via `writeBlockCow`.

Nothing else flows back. Bugs found in the deck → tickets in sofakit's `tickets/`, not fixes from the fork.

## Milestones (each ends green, committed, observed working)

- **S0 — the skeleton boots.** `osfasofa/syrup` created; submodule pinned at sofakit `main` at fork
  time; tsconfig/vite/eslint/Justfile; `just build-wasm` (cd rule); one deck on profile `syrup-a`
  plays a dropped WAV (interim "print" import) slowed on desktop and a phone. Charter test green.
  Vercel project `syrup`, tag namespace `syrup/v*`. Research brief committed under `research/`.
- **S1 — two decks + crossfader.** Second controller on `syrup-b`, output rewiring, equal-power fader,
  hamster toggle, cut stabs. Same WAV on both, offset a beat: the doubles gesture works.
- **S2 — the platter.** `ReelWheel` port + `physics.ts` → motor (0.7 s spin-up, brake time+curve),
  finger drag with recovery, backspin through zero, rate detents (0.7407 / 0.92 / 1.00), chop ½/1/2 as
  momentary `setLoop`. Scratch feel is capped by the 133 ms follower until PR A lands — **do not fake
  it**; note it in the UI as "pending".
- **S3 — the cassette.** Mic + tab via the input bus; record the mix at 1× with the stock printed
  (grime macro over stock choice); takes list; cassette plays slowed as the second generation; export
  through CEILING; reverb toggle (monitor/export only, labelled modern).
- **S4 — the link.** Spool per session, Vercel Blob route, preview→full LOD, ghost/preview/full rows,
  retry queue; two phones, one link, Bob hears the take fill in. TESTING.md torture pass (offline /
  reunion / midnight pocket / relay killed mid-upload).
- **PR A / PR B in sofakit** (in parallel with S2–S4, on their own tickets): bump the submodule after
  each; S2's follower cap and S4's "print" import are replaced, not patched around.
- **S5 — ship.** PWA manifest/icons, name diligence (collision + trademark pass), honesty strings,
  `syrup/v1.0.0`.

## Verification

- `just check-all` in syrup: typecheck, lint (worklet rules carried over), `node --test` incl. the
  charter test (jurisdiction + shipped-string scan), physics tests.
- Browser acceptance (playwright-core, as `tests/browser/reel-accept.mjs`): load → drop WAV → rate
  0.7407 audibly slower and lower; scratch 30 s no dropout; chop 1 beat produces a repeat with no click;
  record 20 s → take row → export bit-clean (`reduced === false`).
- Phone: iOS Safari + Android Chrome — context pinned to tape rate; kill tab, reopen, everything back.
- Share: two browsers, one link; take winds with preview, ghost row on the other side turns solid; kill
  the relay mid-upload and confirm the retry queue completes; open the link at "midnight" (pocket only).
- sofakit: every engine PR passes `just ci`; golden files untouched at defaults.
