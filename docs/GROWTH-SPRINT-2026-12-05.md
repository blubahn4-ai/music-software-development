# Organic growth sprint — December 5, 2026

This sprint follows [the research plan](SEO-RESEARCH-2026-12-04.md), the [walkthrough and checker release](https://github.com/blubahn4-ai/music-software-development/pull/7) and the priorities in issue #5. It adds nothing that already existed. The transposer, both MusicXML converters, the format converter and the piano roll were already live, so they were linked and extended rather than rebuilt.

## Search Console baseline (owner-supplied, December 5)

| Item | Value |
| --- | --- |
| December 3 | 60 impressions |
| December 4 (preliminary) | 139 impressions, **2 clicks** |
| Clicks | both from “midi player online”, landing on `/tools/midi-player/` |
| MusicXML Basics | 56 impressions/day |
| MIDI Files | 40 impressions/day |
| MIDI File Analyzer | 22 impressions/day |

Two clicks are a signal, not a trend. No volumes or forecasts are claimed here.

## What was built

| URL | What | Why (evidence) |
| --- | --- | --- |
| `/tools/midi-player/` | **WAV download** of exactly what you hear (mute and solo respected); `?example=` links to every test file; an analyzer link that follows the loaded file; a “How to play a MIDI file online” section with steps, an iPhone silent-switch note, and fix-the-file links. The title is unchanged. | Only page with clicks (GSC). [DevToolLab’s player](https://devtoollab.com/tools/midi-player) already offers piano roll, mute/solo and WAV export; this release reaches that level. |
| `/tools/midi-to-wav/` (new) | Renders a .mid file to 16-bit WAV with the player’s synth in an `OfflineAudioContext`, faster than real time. You choose the channels and the sample rate; there is no upload. | Crowded query ([FreeConvert](https://www.freeconvert.com/midi-to-wav), [Zamzar](https://zamzar.com/convert/midi-to-wav), [CodeItBro](https://www.codeitbro.com/tool/midi-to-wav), [Timbrica](https://timbrica.com/en/midi)); most competitors upload the file. Issue #5 listed this as an experiment tied to the player. |
| `/tools/midi-tempo-changer/` (new) | Scale by %, set one BPM, or **flatten to one BPM keeping every note’s time**. | No browser tool that edits a MIDI file’s tempo was found; the results were audio BPM changers ([TunePocket](https://www.tunepocket.com/bpm-changer/)), desktop command-line tools ([MIDTEMPO](https://www.softpedia.com/get/Multimedia/Audio/Other-AUDIO-Tools/MIDTEMPO.shtml)) and forum questions ([MIDI Association](https://midi.org/community/midi-specifications/change-tempo-of-mid-file-without-changing-perceived-timing), [MuseScore](https://musescore.org/en/node/363928)). Issue #5 also asked for this as a “tempo flattener” with both timing modes. |
| `/tools/midi-track-splitter/` (new) | One .mid per track or per channel, each keeping the tempo map and time signatures. Single downloads or a ZIP. Format 0 files switch to by-channel automatically. | Issue #5: “export one selected MIDI channel or track while retaining tempo”. Search results showed desktop tools and DAW features ([DryWetMIDI](https://melanchall.github.io/drywetmidi/articles/tools/MIDI-file-splitting.html), [MIDI_Split](https://github.com/TriYop/MIDI_Split), [Logic](https://help.apple.com/logicpro/mac/10.4/en.lproj/lgcpf7c0f28c.html)); issue #5 noted the [Songparts](https://songparts.com/free-tools/midi-splitter) and [EditMIDI](https://editmidi.com/midi-splitter) splitters. |
| `/tools/midi-file-analyzer/` | **Stuck-note check**: missing Note Off vs repeated Note On vs sustain pedal left down, with track, channel and tick. | Issue #5 priority 3 ([Musio support](https://support.musio.com/hc/en-us/articles/33185614013207-What-To-Do-If-You-re-Getting-Stuck-Freezing-or-Hanging-MIDI-Notes-In-Musio)); GSC 22 impressions/day. |
| `/midi-files/#format-0-vs-1` | “MIDI format 0 vs format 1: the same song both ways”. Track tables, header bytes and sizes are **computed at build time** from the real test file and converter, so they cannot drift. | 40 impressions/day; the query “midi format 1” appeared; issue #5 suggested this section. |
| `/musicxml-basics/#extra-rests` | “Why MusicXML imports with extra rests”: six causes and how to find the measure with the checker. | 56 impressions/day; issue #5 suggested this section. |
| `/midi-test-files/` | Every file now has “Play in the MIDI player” and “Open in the analyzer” links. | The [BitMidi](https://bitmidi.com/) pattern of playable files; adds internal links to the player. |
| Internal links | Related and in-text links between the player, the three new tools, the transposer, the format converter, the tick and BPM calculators, troubleshooting and the test files. | |

Shared code:

- `src/lib/zip.mjs` gained a stored-ZIP writer and CRC-32. The MusicXML sample `.mxl` now uses it, with byte-identical output.
- New modules: `wav-core.mjs`, `tempo-change-core.mjs` and `split-core.mjs`, all DOM-free and tested.

## Legacy URLs and backlinks

`web.archive.org` is still refused by the build environment’s network policy (checked December 5), so archived URL lists could not be pulled. No new evidence of backlinks to unmapped legacy URLs was found, so **no redirects were added**. The four existing redirects and the #L001–#L004 fragments are unchanged and tested.

To find any remaining lost link value, the owner can use Search Console *Links → Top linked pages* and the *Not found (404)* report. Any 404 with external links and a relevant topic gets a redirect.

## Priority URLs for ChatGPT Work

IndexNow submission runs automatically after each verified deploy, and covers Bing and other IndexNow engines. Google needs these requested by hand in URL Inspection. The order is the recommended order.

1. https://music-software-development.com/tools/midi-player/ — the only page with clicks; substantially updated
2. https://music-software-development.com/tools/midi-tempo-changer/ — new; no browser competitor found
3. https://music-software-development.com/tools/midi-track-splitter/ — new
4. https://music-software-development.com/tools/midi-to-wav/ — new
5. https://music-software-development.com/midi-files/ — 40/day; new format 0 vs 1 section
6. https://music-software-development.com/musicxml-basics/ — 56/day; new extra-rests section
7. https://music-software-development.com/tools/midi-file-analyzer/ — 22/day; new stuck-note check
8. https://music-software-development.com/midi-test-files/ — new play and analyze links

Bing: once the property is accessible, submit (or confirm) `https://music-software-development.com/sitemap.xml`. It now lists **36 URLs**. The steps are in [PR #7](https://github.com/blubahn4-ai/music-software-development/pull/7#issuecomment-7426051880).

## Remaining opportunities (not built)

- **MIDI compare** (two files: notes, timing, tempo, controllers). Issue #5 ranks it next; GNMIDI and command-line diff tools show demand.
- **Better WAV sound**: an optional General MIDI SoundFont, loaded only on request, would sound far better. It would add a large download, so it should stay opt-in.
- **MP3 export**: needs an encoder, which is a dependency, so it was left out. WAV converts to MP3 in any audio editor.
- **Measure what visitors do**: aggregate events (sample played, WAV exported) without file data, once a first-party measurement endpoint exists for this site.
- **Video**: the drafted “online MIDI player” script in issue #5, recorded against the new WAV export.
