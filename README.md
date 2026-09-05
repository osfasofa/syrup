# SYRUP

**Branded Prometheizz** on the surface (owner, 2026-08-29); the project, repo and internals are SYRUP. The naming rules (collision search, trademark pass) apply to the brand before anything public.

Two turntables and a cassette deck in your browser, for slowing records down and chopping them
up. Local-first: your tapes live on your device. Shared by link: a session is a spool you hand to a
friend, and the takes fill in — ghost, then preview, then full — as they upload.

Working codename. Built on the deck pillar of the SOFAKIT platform, pinned as a submodule
(`VENDOR.md`). Its own charter (`CHARTER.md`) is enforced by a test, not by taste.

## Run it

```sh
git clone --recurse-submodules https://github.com/osfasofa/syrup
cd syrup && npm ci
just dev          # builds the deck's wasm and renders the crate, then vite with isolation headers
just check-all    # typecheck, lint, the node tests including the charter registry test
node tests/browser/newborn.mjs   # a browser suite against dev (see tests/browser/README.md)
```

Needs the pinned Rust toolchain (the submodule's `rust-toolchain.toml` installs it on first
`cargo` run), `just`, node ≥ 20, and `binaryen` for release builds.

## Deploy

Live at https://prometheizz.vercel.app. Vercel's build image has no Rust, so the deploy is done
from a machine that has it: `just deploy` builds the release wasm, renders the crate, runs the
Vercel build locally and uploads the finished output (`just deploy-preview` for a preview URL).
One-time setup: `npx vercel login`, then `npx vercel link --project prometheizz`.

## The crate

`scripts/bank.mjs` renders seven original 4-bar loops at 90 BPM (drums, sub bass, keys, a pad, a
lead, and the whole beat) into `public/bank/` from a fixed seed — byte-identical every build,
nobody's samples, never committed. `just bank` regenerates it. 90 BPM slowed 45→33 is 66.7 BPM.

## Where things are decided

- `CHARTER.md` + `charter.json` — what SYRUP is and refuses; the registry test reads the JSON.
- `VENDOR.md` — the platform pin, what is imported, and the two asks the fork has of it.
- `research/00-chopped-and-screwed.md` — the genre, the gestures, the gear, the physics, with
  sources.
- `docs/PLAN.md` — the milestones S0…S5.

## Reserved spool kinds

When sharing lands (S4), a session spool carries these entry kinds; any other client rendering the
same spool should degrade sanely on them:

| kind | data | meaning |
|---|---|---|
| `take` | `{device, name, frames, rate, origin, sha256, preview:{url, sha256, bytes}, previewRate}` | a plate, with its low-fidelity preview; `sha256` is the plate's identity |
| `take:wav` | `{device, wav:{url, sha256, bytes}}`, `parent` = the take | the full-fidelity file, arriving later |
| `note` | body text, `{device}` | shout-outs |
| `spool` | body = petname, `{device, link, role?}` | a door: another spool wound into this one, at whatever grade the link carries (sealed = no `k`) |
| `item` | body = what it is, `{device, item:'key', link}` | a thing lying in the room — a key to another spool |
| `trigger` | `{device, match, box}` | a hidden word: `match` = sha256('match:'+word), `box` = the gift sealed AES-GCM under sha256('key:'+word) |
| `scene` | body = the room's prose, `{device, choices?:[{say,label?}]}` | the room describes itself; choices are chips that say words. Never rendered in a feed |
| `take:gone` | `{device}`, `parent` = any entry | a cross-out: the parent is retired (soft delete — the record keeps it) |
| `mint` | `{device, who, rack: 'shared'\|'seed'\|'offer', preset}` | the room's root (UX-006): its rack policy and the rack as minted; written once, the first by order wins, never crossed out |
| `rack` | `{device, who, rack: preset}` | the room's live rack; the newest not crossed out is the one |

## Honesty

A shared take is a public file at an unguessable URL. The relay that carries a session sees sizes
and timing, never content. Tab audio works on desktop Chromium only. This browser cannot record with
the screen locked.
