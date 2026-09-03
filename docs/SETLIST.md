# SETLIST — the vessel brief

*Brief, 2026-09-03. The cartridge teed up for the word-of-mouth world (working name
**setlist**; the vessel repo owns its final name — candidates in §7). Written
chess-brief-shaped (`../spools/docs/vessels/chess.md` is the model) so it can carry
straight into the loom's portfolio if the owner routes it there, or wear Prometheizz's
colors instead — ADVENTURE §14's open question 5 decides, not this file. Everything
below runs on SPEC v1.1 as-is, plus nothing.*

## 1. The claim

Before every show, every devoted crew plays the same ritual games: guess the opener,
call the bustout, setlist bingo, the prediction pool that's been running since the '90s.
Today those games live in group texts and forum threads owned by nobody in the crew —
the picks scattered, the bragging rights unprovable, the run's record gone by Monday.

**setlist** is the ritual given a home the crew actually holds: one league, one spool,
one run of shows. Everyone winds their picks before doors; somebody at the show marks
what actually happened; the room argues about scoring the way it was always going to.
The finished run exports as a file — the tour keepsake, held forever, on nobody's
platform.

## 2. Band-agnostic by construction (and by charter)

The vessel names no act, ever — SYRUP's charter rule (no real person's or label's name
in a shipped string) is adopted here as the vessel's own law, and it's product-right
anyway: the ritual is universal to any live act with a devoted crowd. The first natural
audience is the jam world — the most word-of-mouth-native community on the internet,
whose founding institutions are volunteer-run and anti-commercial — but the league that
gets handed to a metal crew or an opera box works identically. The act's name lives
where names live here: in the petnames, written by the crew.

## 3. Why spools fits — mechanism by mechanism

- **A pick is a write-once fact with a postmark.** `kind:'pick'`, the slot and the
  song in `data`, stamped at wind time. `createdAt` is the honesty mechanism: a pick
  wound after the lights went down *shows* — deterministic order plus the annotated
  wall clock means a late postmark is visible to the whole room, and the client renders
  it honestly instead of policing it. Trust, not proof — the same demo chess runs on
  turn-taking.
- **Scoring is convention without a referee.** The league's scoring lives in a
  `game:*` settings entry (newest-wins); the client tallies by it; disputes are
  conversation, which is half the fun and the whole tradition. Nothing enforces —
  nothing here ever pretends it could.
- **The pocket is the couch tour.** Picks wound from the lot at 6, collected by the
  couch crew at 8, results marked at midnight, argued over at breakfast. Asynchronous
  by nature; the pocket was built for exactly this rhythm.
- **Rewind is the run as it unfolded.** The scrubber replays the whole league —
  who called it, who was sure, who flipped their pick at 6:59.
- **Export is the tour keepsake.** A run *ends*, on purpose — finish, export, keep,
  start the next one. Natural-lifespan spools at their most joyful.
- **The growth budget can't be touched**: a run is dozens of entries, four orders of
  magnitude under the ceiling.

## 4. The shape (conventions; the vessel repo owns the final word)

| kind | what it is |
|---|---|
| `pick` | one prediction: slot + song (+ optional stake-of-pride note) in write-once `data`. The postmark is the point. |
| `mark` | what actually happened — entered by whoever's at the show; corrections are new marks (entry idiom), disagreements are messages. |
| `game:*` | reserved settings, newest-wins: the night, the scoring convention, the deadline ("doors" — an expectation, never an enforced clock). |
| `message` | the kibitz — room-compatible on purpose, so the room client can already spectate a league legibly today. |

**The playable layer composes in from day one**: a league is a room, so a scene can
dress it, a hidden word can live in it, and the invite travels as a card — the mailbox
moment opening onto the lot. First vessel whose room is also a place.

## 5. What it must refuse

- **No money, no odds, no house.** It's bragging rights or it's gambling, and gambling
  is out of the lane twice — ethically (the mark becomes a person) and legally
  (wagering law is real). A stake is a joke written in a pick's note, never a number.
- **No scraping, no unofficial integrations.** The fan world's databases are
  volunteer-built with their own norms; the vessel ships with an empty song list the
  crew fills (or pastes), and any deeper integration happens only by that community's
  blessing, through their own front door. The gift protocol goes *through* a trusted
  person, never around one.
- **No stats-mining, no leaderboards-of-strangers, no all-time anything.** One crew,
  one run, one room. History belongs to the export, not to a ranking.
- No implication of officialness, ever — see §2.

## 6. What it proves for the constellation

- The all-`data` vessel #2, with a new twist chess doesn't have: **`createdAt` as the
  load-bearing honesty mechanism** (the postmark), not just the sort key.
- The first vessel designed to compose with the playable layer — cards as invites,
  scenes as dressing — proving the cartridge contract from the other side.
- The gift-protocol go-to-market in its purest form: the first league is handed to one
  trusted crew before one real run, and the word does or doesn't spread on its own
  merit. No launch, no post, no ask.

## 7. Open riff threads (parked here, decided at build)

- **The name.** Working name **setlist**; riffed: **opener** (the classic bet, and a
  double meaning this ecosystem can't resist), **doors** (when picks lock — also very
  much this ecosystem), **rail** (where the devoted stand). Owner picks at build time.
- **Scoring presets** — exact-slot vs anywhere-in-show vs weighted rarity: ship one
  house convention plus freeform, or presets? Lean: one simple default, everything
  else is a `game:*` the crew writes.
- **Where it lives** — the loom's vessel portfolio under its naming, or Prometheizz's
  colors (ADVENTURE §14 q5). Owner's call; the constitution binds either way.
- **When** — after phase A lands, per the one-lane rule; a real tour run on the
  calendar is the natural forcing function, and the brief exists now so that date can
  be said yes to on short notice.
