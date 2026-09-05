# UX-007 — the console (a person)

**Design of record**: `docs/SOFA.md` §2 and §7 (blessed 2026-09-05). Supersedes the earlier
UX-007 ("the A side"), whose plate grades move to UX-008 and whose face is gone.

**Owner, 2026-09-05**: a person is a console — a cassette (4 mono r/w tracks), a mic input, in 1
(the floor, by default), in 2 (other people), out L/R (ears), and a send (always on).

**Shape**
- `Sources` grows the **send**: a stereo bus fed by the mic, in 1 and the cassette's playback,
  never in 2, with a `MediaStreamAudioDestinationNode` tap for the wire; in 2 becomes the
  receiver bus (a sofa-mate's send, a station, tab audio).
- Per input, three switches: `record` (to the cassette), `hear` (to the ears), `send`.
  Switches, never faders (CHARTER §3).
- The cassette card becomes the **CONSOLE** card: the cassette face unchanged above, the patch
  panel below (mic · in 1 · in 2, each with its switches, the send's meter). The listener is the
  ears' tape and joins the console's side.
- The chat is renamed the **terminal** in comments and settings-page strings.

**Test**: node test for the patch rules (the send never carries in 2; record/hear/send are
independent); Playwright: in 2 fed by a bank record through the link source records onto the
cassette; the send's tap carries the floor and not in 2.

**State**: shipped 2026-09-05 — the send bus + tap + meter, seven pins, the CONSOLE card's patch panel, the cassette's playback on the send, chat → terminal in comments; the listener stays its own card for now (the ears' tape joining the console is a follow-up). Same day, after D7 ("bless the things"): the console is a **rack frame** in the layout tree (`rack: {id:'console'}`) holding the **mic card** (first-class, `#microphone`), the cassette, the listener and the crate; racks nest and survive every tree op. Then the **dock**: the console became its own layer (a fixed column / a phone sheet, folding to a strip), its four cards welded, the board under the CONSOLE word — the owner's "always available, some things can't leave, its own z-index"; the rack frame stays as the starter tier. The pins row became **the board** — a grid with a meter per row (no faders; trims are a sofa-time amendment). Suite `tests/browser/console.mjs`, node `patch.test.mjs`. CHARTER §71.
