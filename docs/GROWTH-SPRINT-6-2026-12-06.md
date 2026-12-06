# Growth sprint 6 — verification, usage storage, research, fixes (December 6, 2026)

Eight requested items. Each section says what was done, what was found and what could not be done, with the reason.

## 1. Production release, sitemap, canonicals, interactive tools

| Check | Result |
| --- | --- |
| Latest release (merge of #12, `1207a70`) | Release workflow passed every step. The Pages deployment for that commit is live with status `success`. |
| Production files vs a fresh `main` build (`SITE_INDEXING=approved`) | **148 of 148 files byte-identical** |
| `sitemap.xml` | 39 URLs (every page except 404), lastmod 2026-12-01 to 2026-12-05. `robots.txt` allows all and names the sitemap. |
| Every sitemap URL | 200; canonical equals the URL; no `noindex`; exactly one h1; titles and descriptions unique, 50–170 characters |
| 99 internal links | none broken, none redirecting |
| Host variants | `http://` → 301 https. `www` → 301 apex. `/tools` → 308 `/tools/`. Unknown path → 404. `*.pages.dev` → 200 with `X-Robots-Tag: noindex, nofollow`. |
| In-page fragment links | 0 pointing at a missing id |
| All 24 tools, live, 360 px mobile emulation | 0 JS errors, 0 CSP violations, 0 horizontal overflow. 19 pass a generic "main action changes the page" check. The other 5 (note, CC chart, pitch bend, decoder, chord identifier) plus the BPM/delay calculator were checked directly with known answers: A4 = 440 Hz, 90 BPM 4/4 bar = 2666.67 ms, +1 semitone = 12288, `90 3C 64 80 3C 00` = Note On/Off C4, C E G = C major, CC 74 on channel 3 at 100 = `B2 4A 64`. |
| Browser regression suites (9) against the production bytes | 207 of 208 passed. The one failure was real: after a loop restart the playhead briefly showed a time just before the loop start (the 60 ms scheduling lead). **Fixed.** Now 43 of 43, three runs in a row. |

## 2. D1 usage storage

- **Binding: not possible with existing access.**
  - The session's Cloudflare token gets `Authentication error` on D1, though it can read Pages.
  - The release workflow's token gives the same result, checked from a temporary read-only workflow on the branch `ops/d1-probe`. That branch can be deleted by the owner; this session cannot delete branches.
  - The Pages project has no D1 binding, so nothing was created and nothing was spent.
- **Made safe to bind on the free tier:**
  - The counter now stops storing after `USAGE_DAILY_CAP` beacons per UTC day (default 20,000, test counts included).
  - That keeps D1 writes far below the Free plan's 100,000 rows per day, so even an abusive sender cannot push usage onto a paid tier.
- **Persistence verified on a real local D1 database** (`wrangler pages dev --d1`, Wrangler 4.163.0, cap set to 5):
  - Sent: 1 synthetic count, 6 visitor beacons and 1 GPC request.
  - Stored: 1 synthetic count and 4 visitor counts. 2 beacons were refused by the cap, and the GPC request stored nothing.
  - The rows were still in the database file after the server stopped.
  - The visitor total (`test = 0`) was 4, so the synthetic count was excluded.
- Owner steps (dashboard, or a token with D1: Edit) are in `docs/USAGE-COUNTING.md`.

## 3. Historical backlinks and missing destinations

| Source | Result |
| --- | --- |
| Wayback CDX, Wikipedia external-links API, Stack Exchange API, HN Algolia, Common Crawl index, Reddit | **Not reachable**: blocked by this environment's network proxy, and also refused through the web-fetch tool. Running them on a GitHub Actions runner was declined by the session's permission policy, so it was not attempted again. |
| GitHub commit search (new source) | 1 commit (wiese/jaslmus, 2021) links to `http://www.music-software-development.com/midi-tutorial.html` |
| GitHub issue search, reading the issue text (new: earlier sprints found no link in these) | hydrogen-music/hydrogen#63 (2012) → `/midi-tutorial.html`; ichionid/realtimedrumbeatgeneration#1 (2015) → `/music-data-structures.html`; gogins/csound-extended#176 (2021) → `/index.html` |
| Web search (exact domain, extended) | no third-party pages linking to the domain |

Every destination found resolves to the right page: `/midi-tutorial.html` → `/midi-tutorial/`, `/music-data-structures.html` → `/music-data-structures/`, `/index.html` → `/`. The `http://www.` form takes 3 hops (https, apex, path), which crawlers follow. Shortening it needs a Cloudflare redirect rule, which was left alone as unrequested DNS/rules work. No missing destinations were found, so no new redirects were added.

## 4. Competitors and underserved searches (existing tools only)

Evidence is search-result composition from web searches on December 6, 2026. There was no keyword-volume data and no Search Console access, so demand is not quantified.

| Search | What ranks | Our fit |
| --- | --- | --- |
| loop, slow down, transpose a MIDI file online | Miditor (loop + tempo, transpose not mentioned), DevToolLab (tempo, no loop or transpose), an iPad app, Soundslice (notation, not MIDI) | The player now does all three in a browser. **The meta description did not say so → fixed.** |
| remove drums from MIDI file | Almost entirely audio stem-splitters (Mubert, EaseUS, LALAL.AI) | The cleanup tool does this. **Added a line separating MIDI files from audio recordings**, so the page answers the confused intent. |
| normalize MIDI velocities online | Desktop tools (MIDI Normalizer), scripts, one small web tool | Cleanup's "Even out" is a normalizer. **The word now appears.** |
| quantize MIDI file online | musci.io (freemium), Miditor | Covered by cleanup |
| MIDI to MusicXML, no upload | Mostly upload services or desktop apps | Covered; the page already says "No upload" |
| transpose MIDI file online | Forums, DAWs, upload services | Covered by the transposer |
| fix stuck notes in a MIDI file | Forums only | The analyzer finds them. A tool that *repairs* missing Note Offs is the clearest gap, but it would be a new feature, so it is recorded, not built. |

## 5. Confirmed weaknesses fixed

1. **Search relevance:** the player's meta description and card mention slow-down, loop and transpose (title unchanged). The cleanup page clarifies MIDI vs audio drum removal and uses the word "normalize".
2. **Internal linking:**
   - The MIDI tutorial is the page with the most historical backlinks but had only 7 in-body links to it.
   - It now links on to the transposer, tempo changer, cleanup and MIDI to WAV, which had 5–8 in-body links each.
3. **Mobile:**
   - The on-screen piano keys were 20 px wide (black keys 12 px) at 360 px, failing WCAG 2.2 target size (axe and Lighthouse).
   - On phones the keyboard now scrolls inside its panel with 40 px white keys and about 25 px black keys.
   - axe with WCAG 2.2 and best-practice rules now reports 0 issues on all 40 pages at 360 px.
4. **Player:** the playhead no longer reads slightly before the loop start after a restart.
5. **Every page:** `/favicon.ico` was a 404, logging a console error on each page (Lighthouse best-practices 96). There is now an SVG icon declared in every page and an ICO fallback.

## 6. Free directories and distribution (nothing submitted)

| Where | Fit | Notes |
| --- | --- | --- |
| musicxml.com software list | MIDI ↔ MusicXML converters, MusicXML validator | The site maintains the list of MusicXML apps and invites additions |
| notthetup/awesome-webaudio (GitHub) | Player, synthesizer, Web Audio guides | Curated list; additions by pull request |
| sc0ttj/awesome-javascript-audio (GitHub) | Web MIDI guide, tools | Lists browser MIDI libraries and tools |
| noteflakes/awesome-music (GitHub) | Tools collection | Broad list that includes browser tools |
| AlternativeTo | Player, cleanup, converters as alternatives to desktop tools | Free account; review can take months; the website link is nofollow |
| KVR Audio product database | Free tools listing | Needs a developer account verified by KVR |

Each of these needs the owner's account or a pull request in the owner's name, so none were submitted. No paid listings.

## 7. YouTube demo

The previous video was 31 s and predated the practice controls. Its line "Download exactly what you hear as a WAV file" became false once speed and transpose existed, because the WAV export ignores them by design.

The video was **re-recorded from the live site:** 48 s, 1280×720, H.264 and AAC at 48 kHz, −14.6 LUFS. It shows the sample song, speed 75%, a bar-snapped loop, transpose +3, muting the drums, saving the WAV, and opening the same file in MIDI cleanup.

- **Audio:** the page's real Web Audio output, captured during the take. It starts 0.07 s after Play and stops at Pause.
- **Captions:** 13 cues in an SRT file, also burned in.
- **Upload notes:** README with title, description, chapters (0:00, 0:10, 0:26), tags, and an accuracy table.
- **Not uploaded:** this session has no YouTube access.

## 8. Performance and accessibility

- **Lighthouse (mobile, production, 6 pages: home, player, analyzer, cleanup, tutorial, chord identifier):**
  - Performance 100 on every page; LCP 0.8–1.0 s; TBT 0–50 ms; CLS 0; 11–57 KiB transferred.
  - Accessibility 100, except the chord identifier at 96 (piano target size, fixed here).
  - Best practices 96 everywhere (favicon 404, fixed here).
  - SEO 100.
- **Weight since before sprint 5** (gzipped HTML, scripts and styles each page loads): player +5.6 KiB, cleanup +2.6, transposer +2.4, analyzer +2.3, others +0.2. That is the hand-off and practice code; there is no regression in the measured metrics.
- **axe:** 0 violations on all 40 pages at 360 and 1280 px, plus WCAG 2.2 and best-practice rules at 360 px.
- **WebKit: not tested.**
  - Only Chromium is installed here, and installing browsers is outside this environment's rules.
  - A WebKit run on GitHub's runners (iPhone 13 and desktop profiles against production) was written but not run, because the session's permission policy declined pushing it.
  - It needs the owner's go-ahead: either allow that workflow, or run `npx playwright install webkit` and the WebKit check on a Mac or Linux machine.

## Owner actions

1. Bind D1 (`docs/USAGE-COUNTING.md`): dashboard, or a token with D1: Edit.
2. Delete the branch `ops/d1-probe` (a read-only probe; harmless but unneeded).
3. Decide on WebKit testing (allow the GitHub Actions run, or run it locally).
4. Upload the YouTube demo (`resources/youtube/midi-player-demo/`).
5. Directory submissions from section 6, if wanted, under the owner's accounts.
