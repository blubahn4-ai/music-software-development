# Growth sprint 3 — December 5, 2026

Follows [growth sprint 2](GROWTH-SPRINT-2-2026-12-05.md) and issue #5. Release results (CI run, production verifier, IndexNow) are posted in issue #5, not here, so they reflect the real run.

## Search Console (owner-supplied, Windsor confirmation)

| Item | Value |
| --- | --- |
| December 3 | 60 impressions: MusicXML Basics 23, MIDI File Analyzer 12, MIDI Files 8 |
| “midi parser” | average position 6, 1 impression |
| Sitemap in Google | 33 URLs read December 4 22:02 UTC, 0 errors, 0 warnings |
| Unconfirmed | Google reading the 37-URL sitemap; five manual indexing requests |

This release lists **38 URLs** (the new MIDI cleanup tool).

## 1. Noindex on every nonproduction address

| Host | Header | How it is checked |
| --- | --- | --- |
| `music-software-development.com` (production) | no `X-Robots-Tag` | verifier: every page indexable, and `/` and `/tools/midi-player/` carry no noindex header |
| `music-software-development.pages.dev` (project alias) | `noindex, nofollow` | `_headers` rule `https://:project.pages.dev/*` (existing); verifier |
| `<hash>.music-software-development.pages.dev` (each deployment) and `<branch>.music-software-development.pages.dev` (branch previews) | `noindex, nofollow` | new `_headers` rule `https://:version.:project.pages.dev/*`; the deploy step reads the deployment address from Wrangler's output and the verifier checks `/`, `/tools/midi-player/` and `/sitemap.xml` on it |

Every page also has a self-canonical to production, so even a crawled preview would point back to the real URL. Unit tests assert both rules and that the production rule has no noindex.

## 2. Usage storage (D1), ready for the owner's binding

- Schema now has a `test` column; the primary key is `(day, tool, action, source, test)`. `migrations/0001_tool_usage.sql` holds the same schema (a test keeps them identical). The function also creates the table itself.
- `GET /api/usage`: 204 when the database is bound and the table is ready, 503 otherwise.
- Synthetic counts: `X-Usage-Test: 1` stores `test = 1`; `GET /api/usage?test-total=1` returns today's synthetic total only. Real totals are not readable over HTTP. All documented queries filter `test = 0`.
- Privacy: the server now also refuses `Sec-GPC: 1` and `DNT: 1` requests, in addition to the browser check. Allowlist unchanged (tool, action, source only).
- The release verifier, once the binding exists, sends one synthetic count and requires the test total to rise by exactly 1.

**Verified locally with a real D1 database** (`wrangler pages dev dist --d1 USAGE_DB`): health 204; synthetic total 0 → 1, still 1 after a restart; real browser beacons from the cleanup and compare tools stored as `test = 0` (rows `midi-cleanup/run/sample/0 = 3`, `midi-cleanup/run/sample/1 = 1`, `midi-compare/run/sample/0 = 1`); nothing stored for a GPC browser, for `Sec-GPC`/`DNT` headers, or for a beacon with an extra field. **Production storage is not verified**: it needs the owner's binding ([steps](USAGE-COUNTING.md#owner-step-turn-storage-on-free-about-3-minutes)).

## 3. `/tools/midi-cleanup/` (new)

One tool for the three gaps found in sprint 2 research: remove drums or any channel, adjust velocities (even out toward a target, scale, set, or map into a range), and quantize (1/4 to 1/32 including triplets, strength, swing, and a choice to keep lengths, quantize ends or keep ends). Notes keep their pairing, so a moved note never leaves a stuck Note Off; tempo, programs, controllers and SysEx are kept. A before/after table reuses the compare engine, and the result downloads as `-clean.mid`. Everything runs in the browser.

- Sample: `cleanup-sample.mid` (4 tracks, 100 BPM, uneven piano and bass timing, wide velocities, drums on channel 10), listed on the MIDI test files page.
- SEO sections: remove drums from a MIDI file, even out velocities, quantize MIDI online, check the result. Linked from the compare, splitter, player (fix list), analyzer, transposer, tempo changer and test files pages.
- Tests: 6 unit tests (velocity modes, swing, quantize ends, repeated notes, SMPTE rejection, no-op) and 12 browser checks at phone width (channel list with drums ticked, option fields per mode, report, before/after table, MIDI download, scale-only run, broken-file message, no horizontal scroll at 360 px, usage beacons, no console or CSP errors).
- Correction during review: 100% swing now delays off-beats by a third of a step (triplet feel), as the page says; a test pins it.

## 4. YouTube demo

`resources/youtube/midi-player-demo/` now has audio: the player's own preview synth playing its original built-in sample song, exported with **Download as WAV** (full band, then drums muted when channel 10 is muted, level-matched), so there is no third-party audio to license. Captions: `midi-player-demo.en.srt` (7 cues). Title, description, tags and upload settings are in its README. **Not uploaded**: this session has no YouTube access.

## 5. Historical redirects and backlinks

All four redirects are kept and checked by the verifier on every release. New searches this sprint:

| Source | Result |
| --- | --- |
| GitHub code search, `"music-software-development.com"` and variants (100 results) | 93 links to `/midi-tutorial.html`, 6 to `/music-data-structures.html`, 4 to the home page. All mapped. |
| GitHub code search excluding `midi-tutorial.html` | 4 files: 2 to `/music-data-structures.html`, 1 home page link, 1 expired-domain list |
| GitHub issues and pull requests | 3 issues match the search index but contain no link to the domain in their text |
| Web search (2 queries) | no pages linking to the domain |
| Wikipedia external-links API, Stack Exchange API, Wayback Machine | refused by this environment's network proxy; not checked |

Live variants: `/midi-tutorial`, `/music-sdk`, `/music-data-structures` (no extension) 308 to the right page; `.html` versions 301. `/midi-tutorial.htm`, `/MIDI-tutorial.html`, `/index.php` and similar return 404, but **no backlink to them was found**, so no speculative redirects were added. Search Console *Links → Top linked pages* is the remaining source for links outside GitHub.

## Priority URLs for ChatGPT Work

IndexNow runs automatically after the deploy. For Google URL Inspection, in this order:

1. https://music-software-development.com/tools/midi-cleanup/ (new)
2. https://music-software-development.com/midi-test-files/ (new sample)
3. https://music-software-development.com/tools/midi-compare/ (links to cleanup)
4. https://music-software-development.com/tools/midi-player/ (fix list links to cleanup)

Then ask Google to re-read `sitemap.xml` (38 URLs).

## Owner blockers

1. Bind a D1 database as `USAGE_DB` (Production) so usage is stored; the next release proves it.
2. Upload the YouTube demo (files and metadata ready) and add its URL to issue #5.
3. Bing Webmaster Tools sitemap submission still needs owner sign-in (unchanged).
