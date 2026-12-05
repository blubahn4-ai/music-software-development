# Growth sprint 4 — data-driven optimization, December 5, 2026

Follows [growth sprint 3](GROWTH-SPRINT-3-2026-12-05.md) and issue #5. Release results are posted in issue #5.

## Search Console (retrieved by ChatGPT, last 7 days to December 5)

| Item | Value |
| --- | --- |
| Totals | 204 impressions, 2 clicks, 11 pages in search |
| MusicXML Basics | 80 impressions, average position 29.1 |
| MIDI Files | 49 impressions, position 38.3 |
| MIDI File Analyzer | 34 impressions, position 40.5 |
| Clicks | both to the MIDI player |
| “midi parser” | position 6, 1 impression |
| Sitemap | Google last read the 37-URL version, 0 errors; 38-URL version unconfirmed. This release lists 39. |

MusicXML is the largest source of impressions, so the sprint focused there. No titles or URLs that already rank were changed.

## 1. Audit before building

| Existing | Covers |
| --- | --- |
| `/musicxml-basics/` (3,900 words) | Structure, divisions, pitch, chords, ties, note element order, voices, repeats, transposition, drums, .mxl, extra rests, samples |
| `/tools/musicxml-measure-checker/` | Measure lengths only. Its own page says: “a timing check, not a full validation… It does not compare the file with the MusicXML schema” and it cannot read .mxl |
| `/tools/musicxml-to-midi/`, `/tools/midi-to-musicxml/` | Conversion; errors only when a file cannot be read at all |

No existing page or tool validated MusicXML against its schema, explained import errors by line, or read .mxl containers for problems.

## 2. Research: viewer, analyzer, validator or converter?

| Option | What already serves it | Decision |
| --- | --- | --- |
| Viewer (render notation) | [Soundslice free MusicXML viewer](https://www.soundslice.com/musicxml-viewer/), [Practito](https://practito.com/tools/musicxml-editor), [OpenSheetMusicDisplay](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay) | **Skip**: well served, and rendering would need a large dependency |
| Analyzer (statistics) | [Regensburg MusicXML Analyzer](https://dh-abstracts.library.virginia.edu/works/2796) (academic demo), music21 | **Fold in** as a summary in the validator, not a separate page |
| **Validator** | None found. Forum answers point to `xmllint` or generic XML validators ([MuseScore: “Where is there a definitive MusicXML validator?”](https://musescore.org/en/node/64466), [“not a valid MusicXML file”](https://musescore.org/en/node/334602), [IRCAM forum](https://discussion.forum.ircam.fr/t/musicxml-exported-from-openmusic-is-invalid/2130)); common causes in threads: bare `&`, decimal commas, fractions, exporter bugs, encoding | **Build** |
| Conversion utility | Both directions already on this site | No new converter |

## 3. Built: `/tools/musicxml-validator/`

- Validates `.musicxml`, `.xml` and `.mxl` against the **official MusicXML 4.0 XSD** (W3C Music Notation Community Group, tag v4.0 of [w3c/musicxml](https://github.com/w3c/musicxml)), vendored unchanged in `schema/musicxml-4.0/` and compiled to an 88 KB model (14 KB gzipped) by `scripts/compile-musicxml-schema.mjs`. A test fails if the model is out of date. Valid 1.0–3.1 files are valid 4.0 files ([MusicXML for developers](https://www.musicxml.com/for-developers/)), so one schema covers every version.
- Checks: UTF-8 and declared encodings (invalid bytes with line and column); strict well-formedness (bare `&`, undefined entities, control characters, duplicate attributes, `<` in attributes, text outside the root); element order, required elements and attributes, enumerations, number formats, patterns, ranges; unique IDs and ID references; .mxl container, rootfile and mimetype.
- Messages say what to do: where a misplaced element belongs, “did you mean `color`?”, case hints (`quarter`), German H, decimal comma, fractions, the shortest set of missing elements.
- Beyond the schema: parts declared but not written, different measure counts, missing version, timewise scores, and the measure-length check (reusing the measure checker's engine, with a link).
- Summary: title, credits, software, version, parts with instruments, MIDI programs, measures, notes, written range, staves, transposition, keys, times, tempos.
- Paste text, download a `.txt` report, browser-local, usage beacon `musicxml-validator` (no file names or content).
- Samples: `validator-common-errors.musicxml` (five errors) and `validator-ampersand.musicxml` (not well-formed).
- Shared XML reader: a new opt-in `strict` mode and element offsets; the converters' lenient behaviour is unchanged (tested).

### Verification against libxml2 (lxml 6.1.3), before release

| Corpus | Files | Same verdict | Same first error line (both invalid) |
| --- | --- | --- | --- |
| Real files: LilyPond MusicXML test suite (165) + OpenSheetMusicDisplay test scores (100) | 265 | 264 | 11 / 11 (every error line identical) |
| Random mutations of those files (delete, swap, rename, duplicate, bad values and attributes) | 533 | 529 | 396 / 396 |
| Broken XML (bare `&`, unclosed and mismatched tags, control characters, duplicate attributes, invalid UTF-8, text after root, `<` in attributes, undefined entities) | 60 | 60 on well-formedness | 53 / 53 |
| This site's own samples and converter output | 12 + 18 | 12 | 3 / 3 |

All differences were checked: the XSD standard requires ID references (`<part id>` → `<score-part id>`) to resolve, which libxml2 does not enforce (5 files); and libxml2 crashed internally on 6 files with an undefined entity and an external DTD, which the validator reports as a warning. The test corpora are third-party files and are not committed; the scripts live in the session scratchpad.

## 4. “midi parser” intent and the analyzer

The search results for “midi parser” are almost all libraries (midi-parser-js, mido, Go, Rust, Haskell, Arduino). The analyzer already explains its parser, parses pasted hex or Base64, documents its JSON, and shows how to use `smf.mjs`. Added one section, **MIDI parser libraries for other languages**: ten maintained libraries across Python, JavaScript, C++, C#, Rust, Go and Java, each checked against its registry or repository (version and licence), plus mido and @tonejs/midi starter code. Title, URL and existing sections unchanged, and no new page competing with the analyzer.

## 5. Internal links

The validator is linked from MusicXML Basics (note order and .mxl sections, related list), the measure checker (its limits section and related list), and both MusicXML converters. It appears on the tools index through its card.

## Priority URLs for Google URL Inspection

1. https://music-software-development.com/tools/musicxml-validator/ (new)
2. https://music-software-development.com/musicxml-basics/ (80 impressions; new links)
3. https://music-software-development.com/tools/midi-file-analyzer/ (“midi parser”; libraries section)
4. https://music-software-development.com/tools/musicxml-measure-checker/

Then resubmit `sitemap.xml` (39 URLs).

## Owner blockers (unchanged)

1. Bind D1 as `USAGE_DB` (Production): code and release check are ready ([steps](USAGE-COUNTING.md)).
2. Upload the YouTube demo.
3. Bing Webmaster Tools sitemap submission needs owner sign-in.
