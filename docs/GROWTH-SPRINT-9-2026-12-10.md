# Growth sprint 9: search, AI visibility and measurement (December 10, 2026)

**Owner direction:** improve measurable organic traffic, AI citations, tool use and eventual revenue, not page count. Spend nothing: no APIs, ads, backlinks or hosting upgrades. Do not fabricate AI visibility results.

**Constraint this session:** the sandbox cannot reach music-software-development.com (HTTP 403 from the proxy), and it has no Search Console or AI-engine access. Every check below was run on a local production build of the repository, not on the live site. Anything that needs the live site or a logged-in account is marked **not verified**.

## Baseline (owner's figures, December 1–8)

| Signal | Value |
| --- | --- |
| Google impressions | 541 |
| Clicks | 11 |
| CTR | 2.03% |
| Average position | 34.57 |
| MIDI player clicks | 8 |
| MusicXML basics, MIDI files guide, MIDI analyzer | 266 impressions, 0 clicks |

These figures come from the owner. This session did not check them. They are early and small, so they are not a trend.

## Changes in this sprint (PR for growth-sprint-9)

Each change is copy only, in `site/pages/`. No player code, styles or build settings changed.

| Page | Change | Why |
| --- | --- | --- |
| `/musicxml-basics/` | New "MIDI and MusicXML side by side" table, with a one-paragraph answer and links to the analyzer, the MIDI file guide and both converters | The page had impressions but no clicks, and no comparison that answers the question people search for |
| `/midi-files/` | An "In brief" answer under the intro, linking to the analyzer and the one-beat example in the player | A direct answer near the top, which the guide lacked |
| `/tools/midi-file-analyzer/` | New "Which tool to use next" table that routes each job to the right tool on the site | Tool-to-tool links were scattered, and the analyzer had no next-step routing |

**Not changed:** the MIDI player page. Its Quick answers and demo link went out in PR #22, which was merged before this sprint began.

## Results by assignment

| # | Assignment | Result |
| --- | --- | --- |
| 1 | Optimise the four priority pages for search intent | **Partly done.** Three pages got direct answers, tables and tool links. Titles and descriptions are unchanged, because the owner's query list (needed to match intent) is not in the repository. See *Limits*. |
| 2 | Add original, tested examples, tables and demonstrations | **Partly done.** Added three comparison or routing tables. The MIDI examples already on the site (four demo songs, one-beat and format-0 samples) were checked and left as they are. |
| 3 | Strengthen internal links | **Done.** 1,469 internal links and anchors across 41 pages were checked on the production build. None are broken. |
| 4 | Competitor research | **Partly done.** See *Competitor findings*. Three of the five names returned nothing relevant. |
| 5 | Check bot access | **Config checked, live not verified.** See *Crawler access*. |
| 6 | Validate canonicals, indexing, structured data, mobile and sitemap | **Done on the build, not live.** See *Build validation*. Mobile performance was not measured; no Lighthouse or field data is available here. |
| 7 | 30-question AI benchmark | **Done as a protocol.** `docs/AI-VISIBILITY-BENCHMARK-2026-12-10.md`. No results are recorded, because the engines were not queried. |
| 8 | Third-party citation opportunities | **Candidates only.** See *Citation opportunities*. Nothing was submitted. |
| 9 | Privacy-friendly usage tracking at zero cost | **Investigated.** See *Usage tracking*. Recommendation: keep the existing counter on the free D1 plan, with the owner binding it. |
| 10 | Test, deploy, submit to IndexNow, document | See *Release* below. |

## Build validation (production build, local)

Built with `SITE_INDEXING=approved` and the IndexNow key, the same settings as the release workflow.

- **Pages:** 40 indexable pages, all with one `<h1>` and a viewport meta tag.
- **Canonicals:** every page's canonical matches its own address. No page is marked noindex.
- **Sitemap:** 40 URLs, and every indexable page is in it.
- **Structured data:** 76 JSON-LD blocks, all of which parse.
- **robots.txt:** `User-agent: *`, `Allow: /`, plus the sitemap line. No Disallow rules and no rules for any named crawler.
- **Internal links:** 1,469 links and anchors across 41 HTML files. None are broken.
- **Tests:** 198 of 198 pass.

**Not verified:** the live canonicals, the live robots.txt, and live IndexNow acceptance. The release workflow checks these after each deploy (`scripts/verify-production.mjs`), and its log is the evidence to use.

## Crawler access

- **Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, PerplexityBot:** none has a named rule in robots.txt, so all of them are allowed by `User-agent: *`. The build contains no bot-specific Disallow.
- **Training permissions:** unchanged. No rule was added or removed for any training crawler.
- **Security:** the `_headers` file was not changed. It still sets `X-Content-Type-Options`, `Referrer-Policy`, the CSP (`default-src 'self'`, `connect-src 'self'`), and `X-Robots-Tag: noindex` on the pages.dev aliases.
- **Live test:** not verified. The sandbox cannot reach the domain. A live check needs a request from the owner's network, or the Search Console URL Inspection tool.

## Competitor findings

Sources were web search results. Nothing was verified by using the products.

| Product | What search showed | Gap or overlap for us |
| --- | --- | --- |
| **MidiGlow** | A third-party listing describes a browser player with speed control, loops, track solo, no sign-up and files kept in the browser. The listing is self-reported; the site was not opened. | Overlap on core player features. Our differentiators are the byte-level analyzer and the MIDI-to-MusicXML links. |
| **Miditor** | Its own listing describes an online editor: piano-roll editing, quantising, transposing, tempo maps, and processing on the device. | It is an editor, not a player. Our editing is spread across the tempo changer, transposer, cleanup and track splitter. A combined editor is a large build, so it is not recommended now. |
| **PureMIDI** | No relevant result. | Not assessed. |
| **PianoDrift** | No relevant result. | Not assessed. |
| **MIDI Collection** | No relevant result. | Not assessed. |

**Other players found:**
- **devtoollab.com MIDI Player:** claims a piano roll, per-track mute and solo, tempo control, MIDI-to-WAV export, and event inspection. This overlaps our player and analyzer, so the player's "no account" and "files stay on device" wording is what separates us, and it is not a unique claim.
- **Windows MIDI Player (Microsoft):** plays to any MIDI device on the PC and handles stuck notes. Our Web MIDI output is not built (see sprint 8). This is a real gap for users with hardware.
- **Jazz-Soft MIDI Player extension:** plays MIDI files linked from web pages. Not a direct competitor for our page.

## Citation opportunities (candidates only, nothing submitted)

Per the owner's rule, no outreach or backlinks were sent. The candidates are:

1. **Academic and course reading lists** that already cite the site's historical guides. Check whether each link still resolves, then ask the owner whether to approach the maintainer.
2. **Open-source lists of MIDI and MusicXML libraries.** The analyzer's library page could be listed if the list accepts an entry. This needs the owner's approval.
3. **Paid directory listings are not a candidate.** The aisotools listing that describes MidiGlow carries a paid "Verified" badge. The owner should decide whether that is worth paying for, given the spending limit.

## Usage tracking (zero cost)

- **Current state:** `/api/usage` counts feature use with no values and runs at most once per page view. Storage is off because the D1 database is not bound to the project (sprint 8).
- **D1 free plan:** 5 million rows read a day and 100,000 rows written a day, at no charge. From 1 September 2026, queries fail once a free account passes those daily limits. The counter has a free-tier guard (a test checks that nothing more is stored once the daily cap is reached), so the site itself is not affected.
- **Cloudflare Web Analytics:** free and privacy-first, but it needs a third-party script. That conflicts with `script-src 'self'` and `connect-src 'self'` in the CSP, and with the page's "files never leave the device" promise. **Not recommended** without the owner's decision to weaken the CSP.
- **Owner action:** bind `USAGE_DB` to the Pages project in the Cloudflare dashboard. No code change is needed, and it costs nothing on the free plan.

## Release

- Branch: `growth-sprint-9` (commits added in this sprint). The PR is opened against `main`.
- Release process: `docs/RELEASE.md`. The PR runs `npm test` and the production build. Merging runs the build again, deploys it, runs `scripts/verify-production.mjs`, and submits every sitemap URL to IndexNow.
- **Status:** see the PR and its workflow run. The result is recorded below once the run has finished. Nothing in this section was written before the run.

## Limits

- **No Search Console access.** Titles and descriptions were not changed, because the query data needed to match intent is not in the repo. The owner should export the queries for the analyzer, MusicXML basics and MIDI files pages before any metadata change.
- **No AI-engine access.** The benchmark has no results. Treg's guidance says to repeat each question several times, because single answers vary.
- **No live-site access.** The bot, robots and IndexNow checks are config and build checks, not live tests.
- **No mobile performance measurement.** No Lighthouse or field data is available in this sandbox.
- **Three competitors not found.** PureMIDI, PianoDrift and MIDI Collection returned no relevant results, so they are not assessed.

## Next steps (owner)

1. Export the Search Console queries for the four priority pages, and compare them with the new tables before changing any title.
2. Bind `USAGE_DB` in the Cloudflare dashboard, then re-run the release verifier.
3. Run the 30-question benchmark on the five engines, three times each, and record the results.
4. Decide on the citation candidates, and on whether to pay for any directory listing.
5. Decide whether Web MIDI output (listed in sprint 8) is the next player feature.
