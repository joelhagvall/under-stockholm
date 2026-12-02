# Recorded announcements

The game supports 164 unedited C20 announcement clips from the Utrop library (`public/audio/*.mp3`). They are **not in this repository and never ship publicly**: SL does not own the voice and declined to approve its use (September 2026), and the rights holder is unknown.

Public builds (`RECORDINGS=0`, the default for `bun run deploy`) use the browser's Swedish voice with a synthesized chime and door buzzer (`src/game/audio.ts`). `catalog.json` stays committed with clip lengths and SHA-256 checksums for timing (`src/game/clips.ts`) and `tests/announcement-recording.test.ts`.

## Local playback rules (when clips are present)

- Only clips for the active route load after sound activation.
- Each station plays `nasta.mp3` (includes chime) + station name; Solna strand lacks a clip and falls back to browser speech.
- T-Centralen chains `bytetill`, `ovrigatunnelbana`, `och`, `pendeltag`, then `avstandet.mp3` and `tcentralen.mp3`.
- Inbound Kungsträdgården appends `slutstation.mp3`.
- `avstandet.mp3` follows each complete approach announcement (audio only).
- `buzz.mp3` starts 0.4 s before doors slide and fades as they close.

Public-domain and CC0 human sounds live in [sfx/](sfx/README.md).
