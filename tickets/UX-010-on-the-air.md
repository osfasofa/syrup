# UX-010 — on the air

**Design of record**: `docs/SOFA.md` §6; transport study of 2026-09-04 (awareness signaling,
peer-to-peer media, STUN only) stands. Was UX-008.

**Shape**: the send to every in 2 in the room that tunes in; stations shown in the green room;
nothing wound — a station is presence; record it if you want it. Q8: a card, or the console's
patch panel with a wider patch.

**State**: open — after UX-009's transport.

**Transport (the study of 2026-09-04, kept here so it lives in the repo)**
- Feasible inside SYRUP, no SDK change: `spool.awareness` is a y-protocols Awareness riding the
  sealed transport; every field is app-defined, enough to signal our own `RTCPeerConnection`s.
  Media is DTLS-SRTP peer to peer; the relay never sees it. The SDK's own y-webrtc provider is
  private and data-channel only — ignore it.
- 1 broadcaster → N listeners, one pc per listener (N ≤ ~6); listeners never mesh. Signaling on
  an awareness field `radio` (separate from Session's `syrup` field so `hello()` never clobbers
  it): broadcaster `{v:1, air:{since, source}|null, answers:{[listener]:{seq, sdp}}}`; listener
  `{v:1, air:null, offers:{[station]:{seq, sdp}}}`. The listener initiates (an offer is the
  tune-in), non-trickle (gather complete, 2 s cap): one awareness write per side. Retune / ICE
  failure = bump `seq`. Station gone = awareness expired or `air:null`. ~2–4 KB per SDP.
- STUN only (`stun:stun.l.google.com:19302`), no TURN: say "can't reach <who>'s station from
  here" on `iceConnectionState === 'failed'`. Peers learn each other's IP via ICE (inherent).
- Audio: transmitter = `createMediaStreamDestination()` fed by the send (mic + in 1 + cassette
  playback, never in 2), one track shared by all pcs; receiver = `createMediaStreamSource` →
  per-station gain → in 2; keep the muted `<audio srcObject>.play()` workaround; Opus at 48 k
  resamples into the pinned ctx; munge `stereo=1;sprop-stereo=1;maxaveragebitrate=256000;
  usedtx=0;useinbandfec=1`.
- Risks: gesture-gated ctx (both buttons are clicks that resume); Safari/iOS (test on a phone);
  awareness churn (two writes per tune-in); charter: no `data-role="record"` twice, no "mixer".
