# Growth sprint 5 — connected MIDI workflow (December 5, 2026)

Direction: issue #5, "Product/UX direction — December 5 portfolio research". Finish the connected MIDI workflow, fix confirmed gaps only, and record P0 fixes separately from P1 experiments. No new pages, no title changes, no paid services, no realistic instrument sounds.

## Audit before building

What the tools already did (not rebuilt): player with piano roll, mixer (mute/solo), WAV export and an analyzer link; analyzer, cleanup, transposer, tempo changer, splitter, format converter, MIDI ↔ MusicXML converters, compare.

| Area named in the direction | Found | Gap? |
| --- | --- | --- |
| Piano roll | Zoom, follow, click-to-seek, channel colors, mute/solo | No |
| Instrument / SoundFont choice | Automatic waveform per General MIDI program | Yes, but **deferred**: realistic instrument sounds are excluded until there is usage data (owner constraint) |
| Loop practice | None | **Yes** |
| Tempo / transposition while listening | Only as file-changing tools (tempo changer, transposer) | **Yes** (listening-only speed and transpose) |
| File transfer between tools | Every tool asked for the file again; the player's analyzer link only worked for this site's examples | **Yes** |

Benchmarks: musicxml.tools and braketools.dev/media/midi-player could not be fetched from the build environment (both hosts blocked by its network proxy), so they were **not** reviewed. A web search of comparable practice players showed slow-down, A–B loop and transpose as the standard practice controls; SoundFont instruments are common but stay deferred here.

## P0 fixes (defects)

| Fix | Evidence | Result |
| --- | --- | --- |
| Code blocks that scroll sideways could not be reached by keyboard (`scrollable-region-focusable`, serious) | axe-core: 101 `<pre>` blocks on 17 pages | `build.mjs` adds `tabindex="0"`; test guards every page |
| Scrolling tables in `<figure>` had the same problem | axe-core on midi-files, midi-messages, troubleshooting, tutorial, data structures, musicxml-basics, web-audio-timing, web-midi-api | `build.mjs` adds `tabindex="0"` to table figures; test guards every page |
| SysEx calculator output (`#b-out`) scrolled without keyboard access | axe-core | `tabindex="0"` |
| `aria-label` on a role-less `<pre>` (Web MIDI log) | axe-core `aria-prohibited-attr` | `role="log"` |
| Heading levels skipped on /tools/ and /guides/ (h1 → h3 cards) | axe-core `heading-order` | Cards there render as h2 (same size via CSS); test checks heading order on every page |
| Player loop froze playback (found while testing this sprint's code, never released) | E2E | Fixed before merge |

After the fixes: axe-core reports **no violations on all 40 pages at 360 px and 1280 px**, and no horizontal overflow.

## P1 experiments (features)

1. **Practice controls in the MIDI player** (title and description unchanged)
   - Speed 50–150%. For a file with a single tempo the status shows the resulting BPM.
   - Transpose −12 to +12 semitones; drums (channel 10) never move.
   - A–B loop with Set loop start / Set loop end, optional snap to bar lines, and the loop shown on the piano roll.
   - These change listening only: downloads and WAV export are untouched. The page links to the tempo changer and transposer for saving a changed file.
2. **File hand-off between tools** (`src/tools/handoff.mjs`)
   - The player's "Do more with this file" list opens the same file in 8 other MIDI tools. MIDI to WAV is left out because the player already exports WAV.
   - Cleanup, tempo changer, transposer, MusicXML → MIDI and the format converter add "Play the result in the MIDI player" after a run.
   - The player's analyzer link now carries the visitor's own file.
   - How the file moves:
     - It is stored in `sessionStorage` for the next page in the same tab only.
     - It is removed as soon as the receiving tool reads it and expires after 10 minutes.
     - Files over 2 MB are not passed, and the visitor is told to open the file in the other tool.
     - Nothing is uploaded.
3. **Measurement**: the new usage source `handoff` counts runs that arrived from another tool, alongside `sample`, `example` and `file`.

## Tests run

- Unit tests: 168 of 168 pass, including new hand-off tests (round trip, wrong page, expiry, damaged data, size limit, storage blocked) and practice tests (transpose range and drums, bar snapping, loop ranges, bar labels).
- New browser test: 43 of 43 pass at 360 px (touch) and 1280 px. It covers:
  - speed;
  - a loop that stays inside A–B and wraps (sampled timeline);
  - snap, transpose, clear;
  - hub links and 44 px targets;
  - player → cleanup → player with the cleaned file;
  - player → analyzer;
  - player → transposer → player;
  - the hand-off entry being removed after use;
  - `handoff` beacons;
  - no page errors.
- All 19 test MIDI files from /downloads/ load in the player on a 390 px mobile viewport with speed, transpose and a loop applied, with no page errors.
- The earlier browser regression scripts (7 suites) pass with no failures.
- Not tested: real iOS or Android devices (only Chromium with mobile emulation is available here).

## Measurement status

- Search Console: this environment has no access, so no new figures were collected. The owner should compare impressions and clicks for /tools/midi-player/ before and after this release.
- Tool-run counts: the usage function is deployed, but the D1 database is still not bound (paid writes are not enabled, as directed), so production counts are not stored. Once it is bound, compare `play`, `load` and `run` counts by source, and watch `source = handoff`, which shows how often visitors use the connected workflow.

## Owner decisions

- SoundFont or realistic instruments: deferred until usage data exists.
- Binding D1 for counts: keep it on the free tier with the existing caps, or leave it unbound.
