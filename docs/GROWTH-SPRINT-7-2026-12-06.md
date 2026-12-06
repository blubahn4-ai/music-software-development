# Growth sprint 7 — distribution, measurement, confirmed product work (December 6, 2026)

Owner direction: move toward organic traffic, distribution and measurement, plus confirmed product improvements. After this sprint, real visitor usage and search performance take priority over new features.

## Baseline from the owner (Search Console, November 8 – December 5)

- **Overall:** 235 page-level impressions and 2 clicks across 12 pages with impressions.
- **Pages with impressions:**
  - MusicXML Basics: 86
  - MIDI Files: 57
  - MIDI File Analyzer: 39
  - MIDI Player: 8 impressions, 2 clicks (both from "midi player online"), average position 70.4
  - MusicXML Measure Checker: 2 impressions, position 10
- **No rows yet:** MIDI Cleanup and MIDI Tutorial.

These numbers were supplied by the owner. This session has no Search Console access. They are the comparison point for sprint 8.

## Results by assignment

| # | Assignment | Result |
| --- | --- | --- |
| 1 | Production D1 | **Not bound yet:** the Pages project has no `d1_databases` and `/api/usage` returns 503 (checked before and after the release). The release verifier prints this on every deploy. Once `msd-usage` is bound as `USAGE_DB`, the next release proves persistence with one synthetic count. The free-tier cap (20,000 beacons per day) and synthetic-count exclusion are already deployed and were verified on a real local D1 in sprint 6. |
| 2 | WebKit in GitHub Actions | **Done.** See below. No WebKit compatibility defect was found, so no site code changed for WebKit. |
| 3 | Stuck-note repair tool | **Done:** `/tools/midi-stuck-note-fixer/`. See below. |
| 4 | Directory submissions | **Prepared, not sent:** `docs/SUBMISSIONS-2026-12-06.md`. |
| 5 | YouTube | **Final assets ready**, using the owner's title. See below. |
| 6 | Historical backlinks | GitHub code search: the same 34 files in 30 repositories, all already mapped to working URLs. Commit and issue searches: nothing new since sprint 6. A web search found no new mentions. Wayback, Wikipedia, Stack Exchange, HN, Common Crawl and musicxml.com remain unreachable from this environment. |
| 7 | Remove `ops/d1-probe` | **Not possible from this session**: the GitHub proxy refuses branch deletion (both `git push --delete` and the API). The branch holds only one temporary read-only workflow file and no outstanding work. **The owner can delete it** in the repository's branch list. |
| 8 | Verify, sitemap, deploy, IndexNow | **Done.** Release #14 deployed and the production verifier passed. The sitemap gained the new tool (40 URLs). IndexNow returned HTTP 200 for 40 URLs. All 25 tools checked live with no errors. |

## WebKit testing

- **Files:** `scripts/browser-check.mjs` and `.github/workflows/webkit.yml`.
- **Engine and profiles:** WebKit (Safari's engine), with iPhone 13 and desktop 1280 px profiles.
- **When it runs:** on every pull request and push to main (against the local build, served with the site's CSP), and against production after every successful release. Only GET requests are made, and usage beacons carry `X-Usage-Test: 1`.
- **What it checks:**
  - every page: HTTP 200, no script or CSP errors, no sideways scrolling, axe;
  - every tool's built-in sample;
  - player speed, loop playback, transpose and WAV download;
  - player → cleanup → player hand-off;
  - analyzer → stuck note fixer, with the repaired file validated byte by byte;
  - piano keys at least 24 px wide.
- **Cost:** about 2.5 minutes per run on GitHub-hosted runners, within the account's included minutes.
- **Results:**
  - Pull request: 102 passed, 0 failed, 16 skipped.
  - Production after the release: 102 passed, 0 failed, 17 skipped.
- **Why the skips are not a site defect:** axe in WebKit reports light text on a *white* background on some pages. The check reads the real rendered pixels behind the text and finds the page's dark background `#161524`, so the text is readable and the measurement is axe's. Only that exact case is skipped, with the evidence printed; any other contrast finding fails. Chromium's axe runs (0 violations on all 41 pages) still enforce contrast.

## MIDI stuck note fixer

- **What it finds:**
  - missing Note Offs;
  - repeated Note Ons: On, On, Off, Off, and On, On, Off;
  - a sustain pedal never released;
  - zero-length notes.

  Each problem shows its track, channel, note (General MIDI drum names on channel 10) and time.
- **How it repairs:**
  - **Missing Note Off:** added after a chosen length (default one beat), never past the end of the file.
  - **Repeated Note On:** the earlier note ends where the key is struck again. With On, On, Off, the single release is kept for the later note.
  - **Pedal:** released where the last note on that channel ends.
  - **Zero-length note:** lengthened to a 1/64 note.
  - **Optional:** an end-of-file reset.
  - Added releases are standard Note Offs with velocity 64, written before any Note On on the same tick. Everything else is copied byte for byte, and a clean file downloads unchanged.
- **Verification:**
  - Every change is listed, and the analyzer's file-wide check is re-run on the result.
  - The repaired file can be played in the player.
  - Notes shared by two tracks on one channel are reported, never rewritten.
- **Reached from:**
  - the analyzer's stuck-note check (hands the file over);
  - the troubleshooting guide;
  - the player's tool list;
  - the new sample `stuck-notes-sample.mid`.
- **Tests:**
  - 15 edge-case unit tests: running status, velocity-0 releases, format 0, drums, SMPTE timing, a note on the last tick, shared channels, orphan Note Offs, idempotence, byte-identical clean files.
  - A browser suite: 27 of 27 at 360 and 1280 px.
  - The WebKit checks above.
- **Content:** original educational text on why notes stick, how releases are matched, what the repair never changes, choosing a length, and what to do when notes hang live rather than in a file.

## YouTube (`resources/youtube/midi-player-demo/`)

- **Title:** Free Online MIDI Player – Slow Down, Loop, Transpose & Export WAV (65 characters).
- **Video:** re-recorded from production after this release. 47 s, 1280×720, H.264 and AAC at 48 kHz, −14.6 LUFS.
  - The audio is the player's real output, captured during the take: sound starts 0.04 s after Play and stops at Pause.
  - The hand-off caption no longer states a tool count, so it stays true as tools are added.
- **Captions:** 13 cues in an SRT file, also burned in.
- **Chapters:** 0:00, 0:10 and 0:25, each at least 10 s.
- **Thumbnail:** `thumbnail-1280x720.png`, made by `thumbnail.cjs`: the live piano roll with a loop marked, plus "Slow down. Loop. Transpose."
- **Copy-paste files:** `title.txt`, `description.txt` and `tags.txt`.
- **Not uploaded:** no YouTube access.

## Tests this sprint

- `npm test`: 186 of 186 pass.
- Local browser suites: 10 suites, 0 failures.
- axe: 0 violations on all 41 pages at 360 and 1280 px, plus WCAG 2.2 rules at 360 px.
- WebKit: see above.

## Owner actions

1. Bind D1 (`msd-usage` → `USAGE_DB`, Production), then tell the next session to verify persistence.
2. Delete the branch `ops/d1-probe`.
3. Approve, and send from your own accounts, the submissions in `docs/SUBMISSIONS-2026-12-06.md`. For the MusicXML list, check musicxml.com's submission route first.
4. Upload the YouTube video with the prepared files.
5. Request indexing in Search Console for `/tools/midi-stuck-note-fixer/` and `/tools/midi-player/`.

## Next sprint focus (per owner direction)

Usage data, once D1 is bound, and Search Console movement for the player (position 70.4), analyzer, MusicXML Basics and MIDI Files. No new features unless the data shows a gap.
