# Growth sprint 8: the MIDI player as the flagship tool (December 7, 2026)

**Owner direction:** make the MIDI player competitive with the best free online MIDI players, and grow organic search. Prioritise tools with real search demand, add no new tools, and spend nothing.

**Released:**
- PR #17 (analyzer → player hand-off; was open and tested).
- PR #19 (this sprint's player work, rebased onto the owner's PR #18 wording).

Both went through the GitHub Actions release, and production was verified.

## Search baseline from the owner (Search Console, December 7)

| Signal | Value |
| --- | --- |
| MIDI Player page | 4 clicks / 10 impressions (40% CTR) |
| "online midi viewer", "midi player online" | 100% CTR on very small samples |
| Recent CTR | desktop 14.3%, mobile 1.7% |
| Site, last 7 days | 333 impressions, 7 clicks |

These figures come from the owner. This session has no Search Console access, and they are early signals, not trends.

## Results by assignment

| # | Assignment | Result |
| --- | --- | --- |
| 1 | Audit and compare with competitors | Done. See *Competitor audit* below. |
| 2 | Release outstanding tested MIDI work | PR #17 merged, after unit, Chromium and WebKit checks were all green. |
| 3 | Missing features | All seven shipped in #19. See *What shipped*. |
| 4 | Keep speed, loop, transpose and connected workflows | Kept and re-tested in WebKit and Chromium. The hand-offs still work: player → cleanup → player, analyzer → player, guide → player, `?example=`. |
| 5 | Accuracy, loading, large files | Sustain pedal, CC7/CC11 and modulepreload shipped, plus a large-file crash fix. See *Accuracy and performance*. |
| 6 | Desktop, iPhone, Safari, Android | WebKit (Safari's engine) on iPhone 13 and desktop runs in CI on the PR and against production. Chromium was run locally on desktop and iPhone 13 emulation, and on Android (Pixel 7 and Galaxy S9+ profiles). No real-device testing; see *Compatibility*. |
| 7 | Optimise the player page without changing the URL | The URL `/tools/midi-player/` is unchanged. New title, H1, sections and `featureList`. |
| 8 | Titles, descriptions, internal links | See *SEO changes*. There is no keyword repetition beyond natural use. |
| 9 | Desktop vs mobile CTR | Analysed below. Most likely, a mix effect from mobile-heavy guide impressions. |
| 10 | Guides | MIDI file format guide: a new pedal pitfall and track-name/instrument links. MusicXML basics links to the player. MIDI to WAV page corrected. |
| 11 | Three YouTube scripts | `resources/youtube/scripts-2026-12-07.md`. The existing video's description was corrected to the export behaviour in PR #18. |
| 12 | Free promotion, no unsolicited backlinks | Options are listed below with each venue's rules. **Nothing was submitted.** |
| 13–14 | Privacy-conscious usage tracking | Feature-use counts were added, each at most once per page view and never with a value, plus a `demo` source. Loads, plays, downloads and errors were already counted. **Storage is still off, because D1 is not bound.** The release verifier printed `HTTP 503` again. |
| 15 | Regression, accessibility, browser tests | 198 unit tests. Browser checks: 143 / 0 failed in WebKit (PR and production) and in local Chromium. axe ran in WebKit CI: no player violations. The skips are the same known axe-in-WebKit contrast artifact as sprint 7. |
| 16 | Release through the approved process | Merged to `main`. The release workflow deployed, `verify-production` passed 129 / 0 failed, IndexNow returned HTTP 200 for 40 URLs, and the post-release WebKit run against production passed 143 / 0 failed. |
| 17 | Documentation and metrics | This file, plus README, `docs/USAGE-COUNTING.md` and the About page privacy text. |

## Competitor audit

The leading free browser MIDI players fall into three groups:
- **Library-based players.** `html-midi-player` (Magenta.js) offers piano-roll, waterfall and staff visualizers, with an optional SoundFont.
- **Tool-site players.** One example offers a piano roll or falling notes, per-track mute and solo, and instrument reassignment.
- **Practice apps and visualizers.** Falling Notes is a PWA with speed from 25–150%, hand colours and offline use. Euphony is a WebGL visualizer.

| Capability | Before (Dec 6) | Now | Typical competitors |
| --- | --- | --- | --- |
| Piano roll with zoom/scroll | ✓ | ✓ + drag, pinch, Ctrl+wheel, lit keys | ✓ |
| Falling notes | ✗ | ✓ with lit keyboard, `?view=falling` | ✓ (most practice players) |
| Track/part list with names and GM instruments | channels only | ✓ track + channel parts, names, instrument, range | partial (often channels only) |
| Per-part volume, mute, solo | mute/solo per channel | ✓ per part, WAV follows the mix | mute/solo common, volume rare |
| Sustain pedal / channel volume | ✗ | ✓ CC64 (re-strike and re-pedal aware), CC7/CC11 | SoundFont players: ✓ |
| Speed without pitch change, A–B loop, transpose | ✓ (50–150%) | ✓ 25–200%, loop keys `[` `]` | ✓ |
| Full screen, keyboard shortcuts | ✗ | ✓ incl. iPhone fallback; 11 shortcut groups listed on the page | partial |
| Demo songs | 1 sample | 4 public-domain demos + sample | ✓ |
| WAV export | ✓ | ✓ | rare |
| No upload, no account | ✓ | ✓ | mixed |
| Realistic instrument sounds (SoundFont) | ✗ | ✗ | ✓ in SoundFont-based players |
| Sheet-music (staff) view | ✗ | ✗ | some |
| Play to an external synth (Web MIDI output) | ✗ | ✗ | rare |

**Remaining gaps, by value:**
1. **Web MIDI output.** Free and client-side. Visitors could hear files through their own synth or DAW in Chrome, Edge and Firefox (not Safari), which also answers "sounds different from my DAW".
2. **A SoundFont.** This needs a licence check and several MB of static files on the free Pages plan. It is the biggest sound-quality gap.
3. **A staff view.** Large work. The MIDI to MusicXML converter already covers notation.

## What shipped (PR #19)

- **Falling-notes view:**
  - Notes fall onto a keyboard sized to the song's range.
  - Keys light in the part's colour, in both views.
  - Tap to play or pause. In full screen, drag to scrub.
- **Full screen:**
  - Uses the Fullscreen API.
  - On iPhone Safari, where elements cannot go full screen, the player fills the window instead (`is-expanded`, safe-area aware).
  - Escape closes it.
- **Tracks and instruments mixer:**
  - One row per track + channel: the file's track name, GM instrument (drum kit on channel 10), channel, note count and range.
  - Mute, Solo and a 0–150% volume slider per part.
  - Two hands on one channel are now separate rows.
- **Touch:**
  - Tap to seek in the roll; drag sideways to look around.
  - Two-finger pinch zooms either view.
  - Controls are at least 44 px; no sideways scrolling, which is checked.
- **Keyboard shortcuts:** Space/K, ← →, Shift+← →, Home/End, `[` `]`, L, `<` `>`, + −, V, F, ?. They are listed on the page.
- **Demo songs (`site/demo-songs.mjs`):**
  - Bach Prelude in C (bars 1–11), Für Elise (opening phrase, pedalled), Ode to Joy for flute, strings, bass and drums, and Pachelbel's Canon (bass and three violins in canon).
  - All are public-domain pieces, arranged note by note in code and served from `/downloads/`.
- **Transport:** −5 s and +5 s buttons; speeds from 25% to 200%.

## Accuracy and performance

- **Sustain pedal (CC64):**
  - A note released while the pedal is down sounds until the pedal is lifted, or until the same key is struck again on that channel. It is never shorter than written.
  - A release on the exact tick the pedal goes down is not caught (re-pedalling).
  - Drums are never held. A pedal that is never released holds to the song's end.
  - A *Sustain pedal* checkbox turns this off.
- **CC7 and CC11:**
  - Each note's level follows the General MIDI curve, (vol/127 · expr/127)², at its start, scaled so the loudest note is 1.
  - Not applied yet: pitch bend, pan, modulation and changes within a note. The page says so.
- **O(n) preparation:** program, pedal and volume assignment walk the events once. The old per-note scan over program changes is gone.
- **Cover index:** drawing and seeking find notes still sounding from long notes without scanning from the song's start.
- **Bug fixed:** WAV planning spread every note into `Math.max(...)`, which threw a RangeError above about 120k notes.
- **Measured (Node, one core):**

  | Notes | File size | Prepare time |
  | --- | --- | --- |
  | 50k | 0.4 MB | 125 ms |
  | 200k | 1.6 MB | 443 ms |
  | 500k | 4.0 MB | 1.2 s |

  A unit test enforces under 2 s for 200k notes.
- **Loading:** the build now adds `<link rel="modulepreload">` for every module a page imports. On the player that is 9 modules, fetched in parallel instead of level by level (three rounds of imports after the page script). This applies to every tool page.

## Compatibility

| Engine and profile | Where | Result |
| --- | --- | --- |
| WebKit, iPhone 13 | GitHub Actions: PR #19 and production | Pass. The full-screen check confirms the iPhone fallback (`is-expanded`, 664/664 px). Loop playback ran on a real audio clock. |
| WebKit, desktop 1280 | GitHub Actions: PR #19 and production | Pass. Native full screen (900/900 px). |
| Chromium (Chrome), iPhone 13 and desktop | Local | 143 / 0 |
| Chromium, Pixel 7 and Galaxy S9+ (Android) | Local | Load, play, falling-view tap pause, full screen, no overflow, no errors |

Real devices were not available to this session. One check is worth doing on a real iPhone: that the ring/silent switch note still applies. iOS mutes Web Audio in silent mode, and the page already says so.

## SEO changes (URL unchanged)

- **Title:** "MIDI player online – free piano roll MIDI viewer". The previous title was "MIDI player online with piano roll". The phrase that earned the clicks stays first.
- **Description:** the owner's PR #18 wording led with "free, no account". It now also mentions falling notes and per-track mute and solo: "Play MIDI files online for free, with no account. Watch a piano roll or falling notes, slow down, loop, mute or solo tracks and export WAV. Files stay on your device." (166 characters)
- **H1:** "MIDI player online".
- **Intro:** "free, no account or upload" first, then "This online MIDI viewer shows each note…".
- **New sections:** online MIDI viewer; falling notes and full screen; phone or tablet; the demo songs; what the player reads from the file.
- **WAV text:** the owner's PR #18 correction stays. Export uses the original tempo and pitches and starts at the beginning. It now also mentions the part volumes and the pedal setting.
- **Structured data:** `featureList` added to the page's WebApplication JSON-LD, built from the page's `features`.
- **Internal links:**
  - The player is the first tool card on the home page and on `/tools/`; it was 4th.
  - The home page leads with "Play a MIDI file online →".
  - New contextual links from the MIDI file format guide (pedal pitfall, track names; the Bach demo shows a format 1 layout) and from MusicXML basics (convert, then hear it).
- Nothing was keyword-stuffed. "online MIDI viewer" appears in the intro and one heading, where it describes the feature.

## Why desktop CTR is 14.3% and mobile 1.7%

**The arithmetic narrows it down.** Suppose both rates cover the same 7 days (333 impressions, 7 clicks):
- 14.3% is exactly 1 in 7, so desktop had 7, 14, 21… impressions.
- 1.7% is one click per 57–61 impressions.

The only splits that fit are about **2 desktop clicks from 14 impressions plus 5 mobile clicks from about 290–300 impressions**, or 3/21 plus 4/~235 with tablets making up the rest. So about **90% of impressions are mobile**, and the desktop rate rests on a sample of 14–21.

**Likely causes, in order:**
1. **Mix.** Most impressions come from the guides at positions 30–70 (MusicXML basics and MIDI files led the previous baseline). On mobile, those are informational queries where low CTR is normal. The player page itself had only 10 impressions.
2. **Intent.** On a phone, "midi player" often means an app. The page now says it works in the browser on phones, with tap, pinch and full screen. That helps only once the visitor has clicked.
3. **Small numbers.** One more mobile click would move mobile CTR from 1.7% to 2.0%.

**How to confirm (about 5 minutes):**
- In Search Console → Performance, add the filter **Device: Mobile**, then compare the **Pages** and **Queries** tabs with **Device: Desktop**.
- Then filter **Page = /tools/midi-player/** and compare the two devices. If the player's own mobile CTR is healthy, there is nothing to fix on mobile. If it is low at a position under 20, test a shorter title on mobile.

## Promotion: legitimate free options (nothing submitted)

Everything below is for the owner to send from their own accounts. There is no bulk outreach and no link requests. **New this sprint:**

- **Show HN (Hacker News):**
  - The rules ([showhn.html](https://news.ycombinator.com/showhn.html), read today):
    - The project must be something people can try without signing up. The player qualifies.
    - The poster must have built it and be around to answer questions.
    - Routine feature updates don't qualify, though a major overhaul may.
    - Quickly generated one-offs and asking friends for votes are not allowed.
  - Only post if you are comfortable answering how it was built.
  - **Suggested title:** "Show HN: A free in-browser MIDI player with falling notes and sustain pedal" (74 characters)
  - **First comment:** why it exists (inspect and practise with MIDI files without installing anything), how timing works (look-ahead scheduling on the audio clock), and how the pedal is applied. Also that nothing is uploaded, and its known limits (oscillator synth, no pitch bend).
- **r/webdev "Showoff Saturday":**
  - Read the sidebar before posting. A mirror of its rules says project sharing is limited to Saturdays and that commercial promotion is not allowed.
  - Post on a Saturday as a build write-up (what was hard: canvas falling-notes rendering, pedal semantics, the iPhone full-screen fallback), not as an advert.
- **Product Hunt:** a free launch. Only worthwhile if you can be present on launch day. It is optional.
- **Existing unsent PR "A" to Awesome WebAudio (`docs/SUBMISSIONS-2026-12-06.md`):** its one-line description is now out of date. Replace it with:

  ```markdown
  - [MIDI Player With Piano Roll and Falling Notes](https://music-software-development.com/tools/midi-player/) - Plays MIDI files through a small Web Audio synth with a piano roll or falling-notes view, per-track mute, solo and volume, sustain pedal, slow-down, A–B loop, transpose and WAV export; files are read locally and never uploaded.
  ```

- **YouTube:** upload the existing video (owner action from sprint 7), then the three new scripts.

The Awesome JavaScript Audio, MusicXML list, AlternativeTo and KVR notes in the sprint 7 submissions file are unchanged.

## Metrics to watch, December 8–14

**Search Console** (owner; compare with December 1–7):

| Metric | Watch for |
| --- | --- |
| `/tools/midi-player/` impressions, clicks and average position, by device | Impressions rising from 10/week. Position moving up from the 60s–70s. |
| Player queries: "midi player online", "online midi viewer", "midi viewer", "play midi file online", "midi falling notes", "midi visualizer" | New queries appearing after the new sections are indexed |
| Player CTR, mobile vs desktop | Mobile at or above 3% at positions under 20. If it is lower, test a shorter title. |
| Whether Google shows the new title | If Google rewrites it, note which text it uses |
| `/midi-files/` and `/musicxml-basics/` positions | Stable or better after the new contextual links |
| Indexing of `/tools/midi-player/` | Request indexing once. The sitemap `lastmod` is 2026-12-07. |

**Usage counts** (only after D1 is bound; daily totals, no visitor data):

```sql
-- Funnel per source: opened → played → saved, plus failures (last 7 days, real visitors only)
SELECT source,
  SUM(CASE WHEN action = 'load' THEN count END)     AS loads,
  SUM(CASE WHEN action = 'play' THEN count END)     AS plays,
  SUM(CASE WHEN action = 'download' THEN count END) AS wavs,
  SUM(CASE WHEN action = 'error' THEN count END)    AS errors
FROM tool_usage WHERE tool = 'midi-player' AND test = 0 AND day >= date('now', '-7 days')
GROUP BY source;

-- Feature adoption: page views that used each control at least once
SELECT action, SUM(count) AS uses FROM tool_usage
WHERE tool = 'midi-player' AND test = 0 AND day >= date('now', '-7 days')
  AND action IN ('falling-notes','fullscreen','loop','speed','transpose','mixer','shortcut','touch')
GROUP BY action ORDER BY uses DESC;
```

**Healthy first-week ranges:**
- plays ÷ loads above 60%.
- errors ÷ loads below 5%. Above that, look at whether the errors come from `file` (unreadable files) or from audio.
- `demo` loads show whether the demo buttons pull people in.
- `falling-notes` and `fullscreen` show whether the new views are worth extending (for example, Web MIDI output next).

**Release health:** every merge prints `verify-production` and IndexNow results, and the post-release WebKit run checks production.

## Owner actions

1. **Bind D1** (`msd-usage` → `USAGE_DB`, Production). This has been outstanding since sprint 6, and nothing is counted until it is done (about 3 minutes; `docs/USAGE-COUNTING.md`).
2. In Search Console, **request indexing** for `/tools/midi-player/`, then compare devices as described above.
3. Upload the sprint 7 YouTube video, which has a corrected description. Then record the three new scripts if you want them.
4. Decide on Show HN, Showoff Saturday or Product Hunt, and send the refreshed Awesome WebAudio line, all from your own accounts.
5. Delete the branch `ops/d1-probe`; this session cannot delete branches.
6. Choose the next player investment: **Web MIDI output** (recommended, free) or a **SoundFont** (needs a licence review and several MB of hosting within the free plan).
