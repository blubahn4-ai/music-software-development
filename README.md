# Music Software Development

Original MIDI and audio programming guides plus free browser tools for MIDI files. Every tool runs locally in the browser: files are never uploaded, and there are no accounts, paid APIs or build dependencies.

## Tools

| URL | What it does |
| --- | --- |
| `/tools/midi-file-analyzer/` | Online MIDI parser (file, or pasted hex/Base64), stuck-note check, chunk layout, tracks, tempo, channels and every event with byte offsets; CSV and JSON export |
| `/tools/midi-to-musicxml/` | MIDI → MusicXML 4.0 with quantizing, voices, ties, key, time signatures, tempo and drum parts |
| `/tools/musicxml-to-midi/` | MusicXML / compressed .mxl → MIDI with repeats and endings, ties, voices, transposition, tempo and dynamics |
| `/tools/musicxml-measure-checker/` | Read-only MusicXML check: measures too long or short for their time signature, by part, measure and voice |
| `/tools/musicxml-validator/` | Validates .musicxml, .xml and .mxl files against the official MusicXML 4.0 schema in the browser: errors by line and column with fixes, .mxl container checks, score summary |
| `/tools/midi-format-converter/` | MIDI type 0 ↔ type 1 conversion, with formats 0, 1 and 2 explained |
| `/tools/midi-player/` | Flagship MIDI player and viewer: piano roll and falling-notes views with lit keys, full screen, keyboard shortcuts, touch drag/pinch, parts per track and channel with names, instruments, mute/solo/volume, sustain pedal, pitch bend and CC7/CC11, speed 25–200%, A–B loop, transpose, karaoke lyrics, WAV download, four built-in demo songs (`site/demo-songs.mjs`) and `?example=`/`&view=falling` links |
| `/tools/midi-cleanup/` | Removes drums or channels, adjusts velocities (even out, scale, set, range) and quantizes (grid, strength, swing), with before/after comparison |
| `/tools/midi-compare/` | Compares two MIDI files: added, removed, moved, length and velocity changes, tempo, programs and controllers; CSV export |
| `/tools/midi-stuck-note-fixer/` | Repairs missing Note Offs, repeated Note Ons, held sustain and zero-length notes, and rebuilds damaged or cut-off files from the events that can be read |
| `/tools/midi-lyrics/` | Lyrics of a .mid or .kar file as LRC (lines or syllables), SRT or plain text, with a choice of text encoding and, for a format 2 file, of the pattern |
| `/tools/printable-piano-roll/` | Lays a MIDI file out as piano-roll pages (bars per row, rows per page, note names, drums) to print or save as PDF, PNG, SVG or a ZIP of pages; a bar range; exports over the limits (100 printed pages, 500 in a ZIP) are refused with advice, never cut short |
| `/tools/midi-to-wav/` | Renders a .mid file to 16-bit WAV with the player's synth (OfflineAudioContext), choosing channels |
| `/tools/midi-tempo-changer/` | Scales tempo by percent, sets one BPM, or flattens tempo changes while keeping every note's time |
| `/tools/midi-track-splitter/` | One .mid per track or channel, each keeping the tempo map, or one per pattern of a format 2 file; individual downloads or a ZIP |
| `/tools/midi-merger/` | Several .mid files into one: joined one after another (each with its own tempo, meter and channel state, repeats, gaps) or layered from the first beat with clashing channels moved |
| `/tools/midi-trimmer/` | Keeps a range of bars or seconds, or cuts a file every N bars into a ZIP; tempo, meter, programs, controllers and bend in force at the cut are restored |
| `/tools/midi-instrument-changer/` | Changes Program Change messages per channel and instrument, adds missing ones, picks drum kits, and moves parts to other channels |
| `/tools/midi-transposer/` | Transposes a .mid file by semitones, skips drums, updates key signatures, downloads the result |
| `/tools/midi-chord-generator/` | Diatonic chords and progressions with correct spelling, playback and .mid export |
| `/tools/midi-cc-chart/` | Searchable chart of all 128 CCs, RPNs, message bytes and copy-as-hex, with `#cc-N` deep links |
| `/tools/bpm-delay-calculator/` | BPM to milliseconds, Hz and samples for straight, dotted and triplet notes; bar length; ms to BPM |
| `/tools/metronome/` | Look-ahead Web Audio metronome with accents, subdivisions and tap tempo |
| `/tools/midi-note/` | MIDI note number, name and frequency calculator with a full 0–127 chart |
| `/tools/pitch-bend-calculator/` | Semitones ↔ 14-bit pitch bend values, LSB/MSB bytes and RPN 0 bend-range messages |
| `/tools/sysex-checksum-calculator/` | Roland SysEx checksum, DT1 message builder and full-message checker |
| `/tools/midi-tick-calculator/` | Ticks ↔ milliseconds for any PPQ and tempo, bar:beat:tick, Set Tempo and SMF division decoding |
| `/tools/midi-message-decoder/` | Raw MIDI hex → messages, with running status, real-time bytes, SysEx and RPN/NRPN tracking |
| `/tools/chord-identifier/` | Names chords from notes, MIDI numbers or a clickable keyboard, with inversions and spelling |
| `/tools/step-sequencer/` | 16-step sequencer that exports a format 0 Standard MIDI File |
| `/midi-test-files/` | 15 small, generated MIDI test files (edge cases such as running status, SMPTE division, long deltas) |

## Guides

`/midi-tutorial/`, `/midi-messages/`, `/web-midi-api/`, `/midi-files/`, `/midi-troubleshooting/`, `/web-audio-timing/`, `/web-audio-synthesizer/`, `/music-data-structures/`, `/musicxml-basics/`, `/music-sdk/`. The hubs are `/guides/` and `/tools/`.

Code shown in the guides comes from `src/examples/` (copied in at build time from `// #region` blocks) and is covered by `test/guides.test.mjs`.

## Layout

- `build.mjs`: static build. It discovers every `site/pages/*.mjs` module, and writes the pages, `_headers` (CSP and security headers), `_redirects`, robots.txt, the sitemap and generated downloads.
- `site/pages/`: one module per page (`path`, `kind`, `title`, `description`, `card`, `related`, `scripts`, `styles`, `content`).
- `site/downloads.mjs`: generated MIDI test files, built from code so their bytes can be reviewed and tested.
- `src/lib/smf.mjs`: the shared Standard MIDI File reader and writer. `parseSmf(bytes)` is strict; `parseSmf(bytes, { recover: true })` keeps the readable part of a damaged file and lists `damage`. The player, analyzer, format converter and stuck note fixer use recover mode; the other editing tools stay strict and warn (`warnIfDamaged` in `file-tool.mjs`).
- `src/tools/midi-file-common.mjs` (opening files, sample song, times, bars), `song-core.mjs` (a file turned into notes, parts and bars) and `stuck-report.mjs` hold what several tools share. `midi-file-analyzer.mjs` re-exports the first and last and adds the analyzer's own helpers; import the small modules from other tools, so that they do not download the analyzer.
- The build removes whole-line comments from browser modules and CSS (`stripModuleComments`, `stripCss` in `build.mjs`). Modules that a page links to for reading, such as `lib/smf.mjs` and `examples/`, are published unchanged.
- `src/tools/`: browser code for each tool. Logic lives in DOM-free `*-core.mjs` modules that Node tests import (the player's is `player-core.mjs`).
- `src/tools/channel-state-core.mjs`: what a synth remembers on each channel, restored by the trimmer after a cut and reset by the merger between songs.
- `site/lyrics-samples.mjs`: two technical fixtures for the lyrics features (one repeated note and self-describing text).
- `scripts/fixtures.mjs`: original technical files (karaoke, format 2 lyrics, very long, very dense) for the tests and `scripts/browser-check.mjs`; not published.
- `site/demo-songs.mjs`: the player's demo songs, public-domain pieces arranged note by note in code.
- Page scripts get `<link rel="modulepreload">` for every module they import, computed at build time (`moduleDependencies` in `build.mjs`).

## Commands

Use Node 22 or newer.

```sh
npm test         # library, tool, guide-code and site-integrity tests
npm run build    # default build: noindex everywhere, no sitemap
SITE_INDEXING=approved INDEXNOW_KEY=2aca4eef9888b28c749e8900ee8cb1a4 npm run build   # production build
node scripts/verify-production.mjs   # check the live site against this repository
```

Releases go through GitHub Actions to the existing Cloudflare Pages project. See [docs/RELEASE.md](docs/RELEASE.md).

The site uses the MIT-licensed Simple.css template by Kev Quirk, vendored with its license under `src/vendor/`.

See also: [Cloudflare and Search Console handoff](docs/LAUNCH.md), [historical URL audit and SEO baseline](docs/SEO-BASELINE.md), [search-intent notes for the new tools](docs/KEYWORDS-2026-12-02.md), [phase 2 SEO notes](docs/SEO-PHASE2-2026-12-04.md), [growth sprint notes](docs/GROWTH-SPRINT-2026-12-05.md), [growth sprint 2](docs/GROWTH-SPRINT-2-2026-12-05.md), [growth sprint 3](docs/GROWTH-SPRINT-3-2026-12-05.md), [growth sprint 4](docs/GROWTH-SPRINT-4-2026-12-05.md), [growth sprint 8: flagship MIDI player](docs/GROWTH-SPRINT-8-2026-12-07.md), [YouTube scripts](resources/youtube/scripts-2026-12-07.md), [usage counting](docs/USAGE-COUNTING.md), [SEO research and growth plan](docs/SEO-RESEARCH-2026-12-04.md) and [monetization options](docs/MONETIZATION-2026-12-04.md). Sample MusicXML scores are generated from `site/musicxml-samples.mjs`. The MusicXML 4.0 schema is vendored unchanged in `schema/musicxml-4.0/` and compiled with `node scripts/compile-musicxml-schema.mjs`.
