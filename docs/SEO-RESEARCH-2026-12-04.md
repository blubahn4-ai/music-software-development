# SEO research and growth plan — December 4, 2026

This builds on [the baseline](SEO-BASELINE.md), [the December 2 intent check](KEYWORDS-2026-12-02.md) and [phase 2](SEO-PHASE2-2026-12-04.md).

**What this document does not contain:** search volumes, keyword difficulty scores, traffic estimates or backlink counts. No paid SEO tool was used.

Evidence comes from two sources only:

- **Search Console data the owner supplied.** It is labelled **GSC**.
- **What currently ranks**, checked with web search. It is labelled **SERP**, and the “read” given for it is a judgment, not a measurement.

## Search Console (owner-supplied via Windsor.ai, December 1–4)

| Page or query | Impressions | Avg. position | Action taken |
| --- | --- | --- | --- |
| `/musicxml-basics/` | 46 | 30.3 | Expanded into a tutorial with example files, plus two converters linked from it |
| `/tools/midi-file-analyzer/` | 26 | 38.1 | Retitled and expanded as an online MIDI parser (chunk view, JSON export, parser explanation) |
| `/midi-files/` | 19 | 31.2 | Linked to the new format converter and MIDI → MusicXML tool |
| query “midi parser” | 1 | 6 | Parser section and title on the analyzer |
| query “midi format 1” | 1 | 47 | New page `/tools/midi-format-converter/` on format 0/1/2 with a converter |
| **Total** | **116** | — | 0 clicks |

These are early signals from a few days of data, not established rankings.

## Historical authority

**Owner-reported metrics.** About 1,000 backlinks, 738 referring domains, DR 18 and TF 25. These could not be verified, for two reasons:

- Ahrefs, Majestic and Moz need accounts or paid plans.
- Their free checkers need interactive sign-in or captchas.

**Wayback Machine.** web.archive.org (including the CDX API) and Common Crawl are blocked by this build environment’s network policy. A request to allow them was declined, so archived URL lists could not be pulled from here.

**Verified links.** The links verified so far, listed in [phase 2](SEO-PHASE2-2026-12-04.md#historical-backlinks), all point to URLs that are already redirected or live. No new historical URL with evidence of inbound links was found, so no new redirects were added.

**Next step for the owner (free).** In Google Search Console, open *Links → Top linking sites* and *Top linked pages*. Then export the *Pages → Not found (404)* report. Any 404 URL that has external links and a topic that matches the site should get a redirect to its closest page. Pages that don't match get none.

## Competitors (15+)

| # | Site | What it covers | Observed strength | Gap this site fills |
| --- | --- | --- | --- | --- |
| 1 | [Flat.io](https://flat.io) | Online notation editor with MIDI import and MusicXML export | Strong brand, account required | No account, no upload; explains the conversion |
| 2 | [mikuscore](https://igapyon.github.io/mikuscore/mikuscore.html) | Browser score tool reading MIDI and MusicXML | Only browser converter found for MusicXML → MIDI | Explained conversion, sample files, repeats and transposition |
| 3 | [MuseScore](https://musescore.org/en/node/296540) | Desktop notation; forum threads rank for conversion | Very strong domain | One-step browser conversion |
| 4 | [FreeConvert](https://www.freeconvert.com/midi-converter) / [Zamzar](https://www.zamzar.com/fileformats/midi) | Generic file converters | Strong domains; MIDI → audio only in results | Actual MusicXML output |
| 5 | [Sweetwater SweetCare](https://www.sweetwater.com/sweetcare/articles/what-difference-between-midi-type-0-midi-type-1/) | “Type 0 vs type 1” answer | Very strong domain, short answer | Header bytes, converter, format 2 |
| 6 | [McGill SMF page](https://www.music.mcgill.ca/~ich/classes/mumt306/StandardMIDIfileformat.html) | SMF specification text | Old, academic, well linked | Worked examples, live parser |
| 7 | [Kent State MIDI pages](https://www.personal.kent.edu/~sbirch/Music_Production/MP-II/MIDI/midi_file_format.htm) | Course notes on MIDI format and CCs | Academic links | Tools and tested code |
| 8 | [MIDI Association forum](https://midi.org/community/midi-specifications/ways-to-determine-is-a-midi-is-type-0-or-1) | Q&A on formats, PPQ, timing | Authoritative | Direct answers and calculators |
| 9 | [midi-parser-js](https://github.com/colxi/midi-parser-js), [midi-json-parser](https://www.npmjs.com/package/midi-json-parser) | JS libraries for parsing MIDI to JSON | Rank for “midi parser” | No-install online parser with byte offsets |
| 10 | [W3C MusicXML 4.0 tutorial](https://www.w3.org/2021/06/musicxml40/tutorial/) | Official tutorial and examples | Highest authority for MusicXML | Programmer-focused code and converters |
| 11 | [musicxml.com example set](https://www.musicxml.com/?p=147) | Sample files | Official | Small, single-concept files with expected MIDI results |
| 12 | [Microsoft MIDI calculator](https://microsoft.github.io/MIDI/tools/midicalculator/) | Pitch bend and other MIDI calculations | Strong domain | Bend-range RPN messages, explanations |
| 13 | [sengpielaudio](https://sengpielaudio.com/ChordNameFinder.htm), [Omni](https://omnicalculator.com/other/chord-finder) | Chord finders | Strong, long-established | MIDI number input, spelling (crowded) |
| 14 | [dev.to synth tutorials](https://dev.to/iamschulz/building-a-synthesizer-in-javascript-l3l), [SitePoint](https://www.sitepoint.com/html5-web-audio-api-tutorial-building-virtual-synth-pad/), [Toptal](https://www.toptal.com/developers/web/creating-browser-based-audio-applications-controlled-by-midi-hardware) | Web Audio synth tutorials | Strong domains | Polyphony, click-free envelopes, tested code |
| 15 | [Cycling ’74 forums](https://cycling74.com/forums/sysex-checksum-calculation), [MIDIbox forum](https://midibox.org/forums/topic/21246-calculating-a-roland-checksum) | SysEx checksum Q&A | Forum threads only | A calculator |
| 16 | [GN1:0 / gnmidi](https://www.mmdigest.com/Archives/Digests/201510/2015.10.24.05.html), [jsresources](https://jsresources.sourceforge.net/examples/MidiConverter.html) | Desktop and Java format converters | Old pages | Browser converter |

## 30 keyword opportunities

Status key:

- **GSC:** impressions observed in Search Console.
- **Gap:** no direct tool or answer currently ranks.
- **Crowded:** strong competitors already rank.
- **Built:** a page now targets the term.

| # | Keyword theme | Evidence | Page |
| --- | --- | --- | --- |
| 1 | midi parser / online midi parser | GSC pos 6 | `/tools/midi-file-analyzer/` |
| 2 | midi format 1 | GSC pos 47 | `/tools/midi-format-converter/` |
| 3 | musicxml tutorial / musicxml basics | GSC 46 impressions | `/musicxml-basics/` |
| 4 | midi file analyzer | GSC 26 impressions | `/tools/midi-file-analyzer/` |
| 5 | standard midi file format | GSC 19 impressions (page) | `/midi-files/` |
| 6 | midi to musicxml converter online | SERP gap: Flat (account) and desktop apps | `/tools/midi-to-musicxml/` |
| 7 | musicxml to midi converter | SERP gap: one browser tool found | `/tools/musicxml-to-midi/` |
| 8 | convert midi type 1 to type 0 | SERP gap: forums and desktop tools only | `/tools/midi-format-converter/` |
| 9 | midi type 0 vs type 1 | SERP: short answers from Sweetwater and forums | `/tools/midi-format-converter/` |
| 10 | midi format 2 | SERP: specs only | `/tools/midi-format-converter/#format-2` |
| 11 | musicxml example files / sample musicxml | SERP: official sets, no expected results | `/musicxml-basics/#samples` |
| 12 | mxl file format / open mxl | SERP: spec pages | `/musicxml-basics/#mxl` |
| 13 | musicxml transpose (transposing instruments) | SERP: spec reference | `/musicxml-basics/#transpose` |
| 14 | musicxml repeat / ending | SERP: spec reference | `/musicxml-basics/#repeats` |
| 15 | musicxml backup forward voices | SERP: spec reference | `/musicxml-basics/#voices` |
| 16 | midi to json online | SERP: libraries and a p5 sketch | analyzer JSON export |
| 17 | midi parser javascript | SERP: npm libraries | analyzer + `/midi-files/` |
| 18 | midi pitch bend calculator | SERP gap (phase 2) | `/tools/pitch-bend-calculator/` |
| 19 | roland sysex checksum calculator | SERP gap (phase 2) | `/tools/sysex-checksum-calculator/` |
| 20 | midi ticks to ms / ppq | SERP gap (phase 2) | `/tools/midi-tick-calculator/` |
| 21 | midi hex decoder | SERP: live monitors only | `/tools/midi-message-decoder/` |
| 22 | midi note number chart | Crowded | `/tools/midi-note/` |
| 23 | chord identifier from notes | Crowded | `/tools/chord-identifier/` |
| 24 | web audio synthesizer tutorial | Crowded | `/web-audio-synthesizer/` |
| 25 | web midi api tutorial | Moderately served | `/web-midi-api/` |
| 26 | midi cc list | Crowded | `/tools/midi-cc-chart/` |
| 27 | midi test files | Few direct results | `/midi-test-files/` |
| 28 | midi running status | Specs and forums | `/midi-messages/`, decoder |
| 29 | midi set tempo microseconds / tempo map | Specs and forums | tick calculator, `/midi-files/` |
| 30 | gm drum note numbers / channel 10 | Crowded | `/midi-test-files/`, troubleshooting |

## 20 interactive tool ideas (ranked)

Ranking considers three things: underserved searches, achievable rankings and repeat-visit potential. Items 1–4 were built in this phase.

| # | Tool | Why | Status |
| --- | --- | --- | --- |
| 1 | MIDI → MusicXML converter | GSC (MusicXML page) and SERP gap | **Built** |
| 2 | MusicXML / .mxl → MIDI converter | SERP gap | **Built** |
| 3 | MIDI type 0 ↔ 1 converter | GSC “midi format 1” and SERP gap | **Built** |
| 4 | Online MIDI parser (chunks, JSON) | GSC “midi parser” pos 6 | **Built** (analyzer) |
| 5 | MIDI file merger (several .mid into one) | Common forum request; pairs with the format converter | Next |
| 6 | MIDI tempo changer (rescale or replace BPM) | Common DAW-less need | Next |
| 7 | MIDI to CSV and CSV to MIDI (midicsv-compatible) | Developers and data work; analyzer already exports CSV | Next |
| 8 | MIDI quantizer | Reuses converter quantizing code | Next |
| 9 | MusicXML validator (structure checks, measure lengths) | Developer intent; reuses the XML reader | Next |
| 10 | Web MIDI recorder that saves .mid | Repeat use; reuses monitor and writer | Later |
| 11 | Virtual MIDI keyboard to Web MIDI out | Repeat use | Later |
| 12 | SysEx librarian (.syx send and receive) | Hardware owners | Later |
| 13 | Velocity editor / humanizer | Producers | Later |
| 14 | MIDI splitter by bar range | Producers | Later |
| 15 | GM drum map converter | Drum-map mismatches are a common problem | Later |
| 16 | Karaoke (.kar) lyrics extractor | Niche, underserved | Later |
| 17 | ABC notation ↔ MIDI | Folk and education niche | Later |
| 18 | Scale and mode finder | Crowded but sticky | Later |
| 19 | Interval / ear trainer | Repeat visits, crowded | Later |
| 20 | MusicXML score viewer | Needs a rendering engine; heavy | Later |

## Free backlink and listing opportunities (not yet acted on)

Each of these publishes something under the owner’s name on another site, so **none was submitted without approval**.

1. **Curated GitHub lists**, by pull request:
   - [notthetup/awesome-webaudio](https://awesome.ecosyste.ms/lists/notthetup%2Fawesome-webaudio)
   - [sc0ttj/awesome-javascript-audio](https://github.com/sc0ttj/awesome-javascript-audio)
   - [noteflakes/awesome-music](https://github.com/noteflakes/awesome-music)
   - alemangui/web-audio-resources

   Best fits are the MIDI parser, the converters and the MIDI test files.
2. **[musicxml.com software list](https://musicxml.com/?p=139):** ask to list the two converters as MusicXML-supporting software.
3. **[MIDI Association community](https://midi.org/community/midi-software/mdlscore-midi-file-generator), MIDI software forum:** announce the free test files and parser. Other developers post tools there.
4. **Existing linkers:** ask the [go-midi README](https://github.com/matthewfritz/go-midi/blob/master/README.md) maintainer to update its `http://…/midi-tutorial.html` link to the https page. The redirect already passes visitors.
5. **AlternativeTo:** list the converters as free alternatives to GN1:0, Flat and PianoConvert. The listing is free.
6. **Product Hunt / Show HN:** a single launch for the MusicXML converters. Free, one shot, timing matters.
7. **Q&A threads on Stack Overflow and MuseScore forums** that ask how to convert type 1 to type 0, or MIDI to MusicXML. Answer only where the page actually answers the question, and disclose the affiliation.

## Technical SEO completed in this phase

- New pages are in the sitemap with self-canonicals and the right structured data: WebApplication for tools, TechArticle for guides, and BreadcrumbList.
- Titles, descriptions and the single h1 per page are enforced by tests.
- All internal links and fragments are checked by tests.
- **Generated MusicXML** passes the official MusicXML 4.0 XSD: 24 of 24 files, covering every sample, every test file and every option combination.
- **Generated MIDI** opens in an independent parser (Python `mido`): 36 of 36 files.
- **IndexNow** submission now runs automatically after each verified production deploy. `api.indexnow.org` is blocked from the build environment, so the submission runs from GitHub Actions instead.

## Growth targets

These are goals to check in Search Console, not forecasts. The baseline is 116 impressions over December 1–4 (56–60 a day at the end), with no clicks.

| By | Impressions | Clicks | Indexing and position |
| --- | --- | --- | --- |
| December 11 (7 days) | ≥ 60 a day | First click | All 9 new phase 2 and 3 URLs discovered; no new crawl errors |
| December 18 (14 days) | ≥ 100 a day | ≥ 5 a week | ≥ 5 of the 9 new URLs indexed; `/musicxml-basics/` average position ≤ 25 |
| January 3 (30 days) | ≥ 200 a day | ≥ 25 a week | ≥ 8 of 9 indexed; analyzer and MusicXML pages in the top 20 for their main queries |
| March 4 (90 days) | ≥ 500 a day | ≥ 150 a week | Converters and the format page in the top 10 for “convert midi type 1 to type 0” and “musicxml to midi converter” |

If a target is missed by a wide margin, read the query report before adding pages:

- Queries with impressions but no clicks need better titles and snippets.
- Queries at positions 11–30 need more depth on the page that ranks.
