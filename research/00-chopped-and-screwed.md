# Chopped & screwed — the research brief

*Compiled 2026-08-28 for the SYRUP design. Internal research; comparative reference to real people,
labels and gear is fine and necessary here and **is never a shipped string** (CHARTER.md §3.8).
Confidence markers: **[V]** verified in a named source below; **[U]** unverified, single-source, or
contested. Where a number is our arithmetic on verified inputs it says so.*

---

## 1. History, briefly

Robert Earl Davis Jr. — **DJ Screw** (1971–2000) — began DJing at 12 in Houston, started making
slowed mixes around 1990 and made them his main focus by late 1991–92 **[V]**. The origin story is
domestic: he slowed his mother's B.B. King and Johnnie Taylor records on her turntable and let them
speed back up **[V]**. He and Trey Adkins built an early rig by hooking two turntables to a jam box
and "made a fader out of the radio tuner" **[V]**. Precedent: DJ Darryl Scott was playing 45s at 33
in Houston in the late '70s/'80s **[V]**. Screw released 350+ tapes in his lifetime, sold from his
house and then Screwed Up Records and Tapes (opened Feb 1998) at $10 **[V]**. His crew, the Screwed
Up Click, included Lil' Keke, Fat Pat, Big Hawk, Big Moe, Big Pokey, E.S.G., later Z-Ro and Lil'
Flip **[V]**. Sonically adjacent: **UGK** (Pimp C & Bun B, Port Arthur) supplied a huge share of the
source records and the word "trill" (true + real) **[V]**.

The second lineage is **Swishahouse**, founded 1997 in North Houston by Michael "5000" Watts and OG
Ron C as a North Side answer **[V]**. Described as *crisper* than a Screw tape, with Watts chopping a
specific word or phrase and bringing it back — the reason Mike Jones's raps are built out of
self-repetition **[V]**. "Still Tippin'" broke nationally in 2004 **[V]**. Revival: A$AP Rocky's
*Live.Love.A$AP* (2011) built pitched-down hooks directly off Screw **[V]**; the digital-native
"slowed + reverb" genre is credited to Houston's Jarylun Moore / "slater!", whose 2017 edit of Lil
Uzi Vert's "20 Min" broke a million views — the new name chosen deliberately *not* to claim the
chopped-and-screwed mantle **[V]**.

---

## 2. The technique, precisely

### 2a. "Screwed" — the slowdown

The best evidence says it was a **multi-stage, multi-generation analog process**, not one fader move:

1. **Turntable stage.** Two copies of the same record on Technics SL-1200s, pitch fader pulled toward
   the bottom of its **±8%** range **[V]**. Some material was 45 rpm records run at 33⅓ **[V]**.
2. **Tape stage.** The live two-turntable mix was recorded to tape, then **run back through a
   4-track's pitch control to slow it further, taking the tape down another generation** **[V, Red
   Bull Music Academy]**.

**Design around this:** −8% alone does *not* reach the widely-quoted "60–70 BPM" **[V, Wikipedia]**:

| Speed factor | % change | Semitones | 92 BPM source → |
|---|---|---|---|
| 0.92 | −8% (SL-1200 fader floor) | −1.44 st | 84.6 BPM |
| 0.85 | −15% (modern "slowed") | −2.81 st | 78.2 BPM |
| 0.80 | −20% | −3.86 st | 73.6 BPM |
| 0.7407 | 45→33⅓ | −5.20 st | 68.1 BPM |
| 0.75 | −25% | −4.98 st | 69.0 BPM |
| 0.70 | −30% | −6.17 st | 64.4 BPM |

So the canonical feel is roughly a **0.70–0.78 total speed factor (≈ −4 to −6 semitones)**,
reachable only by stacking turntable + tape stages, or by the 45→33 trick. Treat "−8" as *the
gesture people remember*, not the total. Pitch and tempo are rigidly coupled at every stage — this is
varispeed, not time-stretching. **[V for each component; the arithmetic is ours.]**

Later CDJ-era practitioners (OG Ron C) are reported to have used a Pioneer CDJ-100S at up to −24%
**[U — secondhand via Sottovoce DSP citing a Reverb interview we could not read]**. A persistent
forum claim that "screw" came from loosening a screw that set cassette-deck speed is folklore we
found no source for **[U]** — though "the deck was part of the slowing" is well supported.

### 2b. "Chopped" — the gestures

From RBMA and Triple R, the documented moves:

- **Doubles offset by a beat.** Two copies of the same record, one slightly behind; crossfade
  between them to repeat a beat/word/phrase **without breaking the tempo** **[V]**.
- **Crossfader stabs, "hamster style."** Screw ran his fader **reversed** for quicker stabs **[V]**.
  Cuts happen on the *inward* motion.
- **Phrase/word repeats** — the double-hit on a word is the signature **[V]**; Watts refined it to
  word-level **[V]**.
- **Scratching and reversing** records to emphasise phrases and double beats **[V]**.
- **Finger drag on the platter** to create warble **[V, RBMA]** — the "wow by hand" gesture; the
  single most instrument-able move in the vocabulary.
- **Skipping beats / stop-time** **[V]**.
- Overlaying multiple instrumentals in sync; "about six beats playing together" via multiple double
  decks **[V as a quote, U as literal practice]**. Four turntables on a couple of recordings **[V]**.

Everything improvised by ear: "There was no machine that was showin' him how to do it… he was just
actually listening to the song through his headphones" — Lil' Randy **[V]**.

### 2c. Sound signature

- Mono, sludgy; huge snares/claps; vocals as a "sweaty, mournful refrain" **[V, Crack]**.
- The NYT's description: *"rap records played underwater on an old cassette deck that's running out
  of batteries and needs its tape heads cleaned"* **[V]** — **speed instability + HF loss + dirty
  heads**: three separate DSP behaviours, not just slowness.
- Multi-generation cassette dubbing → cumulative hiss, HF rolloff, compression, drifting speed. A
  Dolby-B encode/decode mismatch under varispeed would mistrack and pump **[U — inference]**.
- The modern "slowed + reverb" variant adds a **large hall reverb that was never part of Screw's
  sound** **[V]** → an explicit toggle, off by default.

### 2d. Structure of a Screw tape

- **Live, in one take, to cassette**, at night, rappers freestyling over slowed instrumentals, the
  mic passed around the room **[V]**. Nothing written **[V]**.
- Personal shout-outs and intros; tapes commissioned for birthdays/events to a requested song list
  **[V]**.
- **~100-minute Maxell XLII grey cassettes** bought in bulk — hence "grey tapes" **[V]**. One
  recording per side ⇒ **≈50 minutes per side** is the structural unit.
- Duplication via banks of double tape decks **[V]**.

---

## 3. The gear

| Item | Status |
|---|---|
| 2× Technics SL-1200 (occasionally 4) | **[V]** — primary instrument |
| Crossfader in hamster (reversed) config | **[V]** |
| Mixer model | **[U]** — unresolved. Early days "a Radioshack mixer" via Equipboard summaries. The "Gemini or Numark" claim did not survive checking. A UH Libraries photo ("DJ Screw on the mixer and turntables") would settle it. |
| 4-track with pitch control | **[V]** — the second slowing stage; make/model unknown |
| Cassette recorder in a rack; banks of double decks | **[V]** |
| Maxell XLII 100 grey cassettes | **[V]** |
| A microphone passed around for freestyles | **[V]**, model unknown |
| E-mu SP-1200, Roland TR-808, Alesis ADAT | **[U for the screw tapes]** — attributed on Wikipedia/Equipboard; no source shows a drum machine or sampler used to make a screw tape. **Do not design around these.** |
| Swishahouse / Watts | Uses MK5s; says club turntables can't go "really slowed down the way we do it" **[V]**. The claim that Watts used a computer/Pro Tools method is **[U]**. |

---

## 4. Modern emulation, and what controls the tools expose

**Hand methods.** Audacity `Change Speed` with a negative % (couples pitch and tempo — correct;
`Change Tempo` decouples — wrong), then a reverb; tutorial consensus **−15% for 0.85×, −25% for
0.75×** **[V]**. Ableton: **turn Warp off** — the clip becomes varispeed **[V]**. PaulStretch is the
non-varispeed extreme (the 800%-slower "U Smile") **[V]**.

| Tool | User-facing controls |
|---|---|
| Screw Engine VST (Wrecks Audio) | SCREW (0–12 st down), DRANK (flanger), SMOKE (phaser), TAPE (wow, flutter, drift), CHOP (skip/deck-switch stutter), Auto-Chop (beat-synced), per-effect auto-mod, Mix **[V]** |
| Kilohearts Tape Stop | **Play** (motor on/off), **Stop Time**, **Start Time**, **Curve** **[V]** — the cleanest minimal model available |
| Roland SP-404MKII | VinylSim: COMP, NOISE, WOW FLUT. Cassette Sim: saturation + wow/flutter. DJFX Looper: loop length, direction, speed — "a turntable-type effect" **[V]** |
| Koala Sampler | pads, slicing, pitch, time-stretch to BPM, resample-through-FX **[V]**; no tape-stop found **[U]** |
| Others | WOK TAPEBRAKE, Waves Vinyl, Unfiltered Audio Needle Point, Arturia Tape Mello-Fi, Cableguys TimeShaper, Sottovoce SpeedShift **[V by listing]** |

**The minimal control set** — the union of what recurs: **(1)** rate (coupled pitch+tempo, 0 to
−35%, marked at −8% and 45→33), **(2)** chop (momentary retrigger of the last ½/1/2 beats),
**(3)** motor stop/start with time + curve, **(4)** platter drag (momentary slowdown with elastic
recovery), **(5)** one tape-character macro over hiss + HF rolloff + wow/flutter, **(6)** reverb as an
explicitly *modern* toggle. Everything else in the plugins above is decoration.

---

## 5. Canonical listening

- **"June 27th" freestyle (1996)** — ~35 unbroken minutes over a slowed loop of Kriss Kross's "Da
  Streets Ain't Right"; his best-selling tape. **Demonstrates:** the tape as *one continuous slowed
  loop* + live mic passing + shout-outs. The most important structural reference for a toy. **[V]**
- **3 'n the Mornin' (Part Two)** (1996) — his best-known above-ground release. **Demonstrates:**
  song-form screwing with scratches and decelerated vocals; Mack 10's "Foe Life" reduced to "a
  118-second slow pour". **[V]**
- **UGK, "Pocket Full of Stones (Port Arthur Remix)"** (1993) — Screw built at least three tracks on
  it. **Demonstrates:** the source-record → screwed-derivative relationship. **[V, WhoSampled]**
- **Swishahouse, "Still Tippin'" chopped & screwed** — **Demonstrates:** Watts's crisper word-level
  chop against Screw's phrase-level one. **[V]**
- **slater!, "20 Min" slowed+reverb (2017)** — **Demonstrates:** the digital variant: uniform ~−15%,
  big hall reverb, no chopping at all. **[V]**

---

## 6. Physics for the simulator

**Turntable (SL-1200):**
- Pitch ±8% on MK2-class decks; MK5G (2002) added ±16% and digital pitch **[V]**. The MK2 fader is a
  continuous analog slider; centre detent = quartz-lock zero.
- **Starting torque 1.5 kg·cm; reaches 33⅓ rpm in 0.7 s** **[V, SL-1200MK2 manual]** — about a
  quarter-turn.
- Electronic brake on stop. Modern SL-1200GR/MK7 expose **adjustable startup and brake speed** as
  user settings — precedent for making both a control **[V]**.
- Wow & flutter ~0.025% WRMS **[V for GME; U per model]** — an order of magnitude more stable than
  the cassette. **Wow/flutter comes from the tape stage, not the platter.**
- Platter drag: a finger loads a high-torque direct-drive motor that fights back — pitch sags then
  recovers without overshoot. Backspin = negative rate through zero with the same torque curve. Both
  documented gestures **[V]**; no measured drag curves found **[U]**.

**Cassette:**
- 1⅞ ips = 4.76 cm/s **[V]**.
- Wow & flutter spec ≤0.1% WRMS at nominal **[V]**; 0.1–0.3% for a cheap multi-generation chain is
  plausible but **[U]** — bias to the high end.
- Dolby B: >69 dB S/N on a TASCAM 302 **[V]**; the "~10 dB HF NR" figure **[U]**. Varispeeding a
  Dolby-encoded tape mistracks — a real, characterful artefact **[U, inference]**.
- **Generation loss:** each dub adds hiss, loses top end, adds its own speed error. Screw's chain
  was explicitly multi-generation **[V]** — a "generations" control (0–3) is historically justified
  and probably the highest-value single control beyond speed.

---

## Sources

- Chopped and screwed — Wikipedia: https://en.wikipedia.org/wiki/Chopped_and_screwed
- DJ Screw — Wikipedia: https://en.wikipedia.org/wiki/DJ_Screw
- DJ Screw: A Fast Life In Slow Motion — Red Bull Music Academy Daily (best single technical
  source): https://daily.redbullmusicacademy.com/2015/05/dj-screw-feature/
- Deeper Read: How DJ Screw Changed the Sound of Hip Hop — Triple R:
  https://www.rrr.org.au/explore/news-articles/deeper-read-how-dj-screw-changed-the-sound-of-hip-hop
- DJ Screw — Equipboard (403 to automated fetch): https://equipboard.com/pros/dj-screw
- DJ Screw on the mixer and turntables — UH Libraries (unexamined photo):
  https://exhibits.lib.uh.edu/s/exhibits/item/18121
- DJ Screw Collection — UH Libraries finding aid: https://findingaids.lib.uh.edu/repositories/2/resources/14
- Retrospective: 3 'N the Mornin' Part Two — Crack Magazine:
  https://crackmagazine.net/article/long-reads/retrosective-3-n-the-mornin-part-two/
- 3 'n the Mornin' (Part Two) — Wikipedia: https://en.wikipedia.org/wiki/3_%27n_the_Mornin%27_(Part_Two)
- DJ Screw lays down the June 27th Freestyle — Texas Standard:
  https://texasstandard.org/stories/dj-screw-june-27-freestyle-mixtape-houston-texas-music-history/
- DJ Screw's 'June 27th' — Texas Monthly: https://www.texasmonthly.com/culture/dj-screw-june-27-anniversary/
- Swishahouse — Wikipedia: https://en.wikipedia.org/wiki/Swishahouse
- Remembering Michael '5000' Watts — Texas Standard:
  https://texasstandard.org/stories/michael-5000-watts-dead-houston-hip-hop-dj-screw-swishahouse-chopped-screwed/
- The legacy of Swishahouse — Chron: https://www.chron.com/culture/music/article/swishahouse-legacy-impact-houston-21347118.php
- An InterSCREW with Michael 5000 Watts — Vice (no technical content):
  https://www.vice.com/en/article/an-interview-with-michael-5000-watts/
- OG Ron C on the Evolution of Slowed and Chopped Music — Reverb (403; cited indirectly):
  https://reverb.com/news/og-ron-c-on-the-evolution-of-slowed-down-music
- WhoSampled: DJ Screw × UGK "Pocket Full of Stones":
  https://www.whosampled.com/sample/226810/DJ-Screw-SouthSide-UGK-Pocket-Full-of-Stones-(Port-Arthur-Remix)/
- Bun B on the origin of "trill" — Texas Highways: https://texashighways.com/culture/bun-b-wants-you-to-stay-trill/
- A$AP Rocky's Live.Love.A$AP — The Ringer:
  https://www.theringer.com/2021/10/29/music/asap-rocky-live-love-asap-mixtape-anniversary-streaming-spotify
- The History of Slowed + Reverb Music — Sottovoce DSP: https://sottovocedsp.com/blogs/blog/the-history-of-slowed-reverb-music
- How to Make Slowed and Reverb Songs — SonicLab: https://soniclab.io/blog/how-to-make-slowed-reverb
- Screw Engine VST — Wrecks Audio: https://wrecks-audio.itch.io/screw-engine-vst
- Kilohearts Tape Stop: https://kilohearts.com/products/tape_stop
- SP-404MK2 Reference Manual — VinylSim: https://static.roland.com/manuals/sp-404mk2_reference_v4/en-US/7984833178562443.html
- Koala Sampler: https://koalasampler.com/
- Technics SL-1200 — Wikipedia: https://en.wikipedia.org/wiki/Technics_SL-1200
- Technics SL-1200MK2 Operating Instructions: https://www.manualslib.com/manual/387774/Technics-Sl-1200mk2.html
- Technics SL-1200GR: Adjusting Startup/Brake Speed: https://www.manualslib.com/manual/1257916/Technics-Sl-1200gr.html?page=21
- Technics SL-1200GME Specifications — Stereophile:
  https://www.stereophile.com/content/technics-sl-1200gmesl-1210gme-turntable-specifications
- Audio tape specifications — Wikipedia: https://en.wikipedia.org/wiki/Audio_tape_specifications
- TASCAM 302 Technical Documentation: http://pdf.textfiles.com/manuals/ELECTRONICS/AV/BROCHURES/302_TECHDOC.pdf
- WOK TAPEBRAKE: http://wokwave.com/old-plugins/html/wok_tapebrake_tapestop_effect_.html

## Open items

1. **The mixer** — the UH Libraries photograph needs a human eye.
2. **The 4-track's make/model and pitch range** — determines whether stage 2 realistically reaches 0.75×.
3. **Watts's digital method** — widely repeated, nowhere sourced in what we could reach.
4. **The Reverb OG Ron C interview** — probably the best remaining source for CDJ-era numbers.
