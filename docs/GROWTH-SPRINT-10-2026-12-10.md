# Growth sprint 10 — 2026-12-10

Continues sprint 9 (commit 7047c97). Sprint 9 work is not repeated here.

## Completed in this sprint

- **Title fixes (PR #24, merged as 22a6f13).** Two page titles exceeded the 80-character full-title limit enforced by the test suite (88 and 87 characters, including the site suffix). They now read:
  - `MusicXML tutorial: structure, divisions and MIDI` (musicxml-basics)
  - `MIDI file format explained: chunks and delta times` (midi-files)

  Descriptions were unchanged. Expected benefit: the title now fits fully in search result snippets and keeps the topic terms. Measurement: Search Console CTR and impressions for these two URLs, 28 days after the change, compared with the 1–8 December baseline.

- **Benchmark web-search log.** Thirty questions were run through the WebSearch tool. The results were recorded but are not AI-engine answers (see below).

## Test results

| Check | Result |
| --- | --- |
| `node --test` (repository, before title fix) | 197 pass, 1 fail (title length) |
| `node --test` (after fix, PR #24) | 198 pass, 0 fail |
| Production build, `SITE_INDEXING=approved` | 41 HTML files, 40 indexable pages, 36 downloads |
| Internal link and anchor check (local build) | 1,469 links, 0 broken |
| Canonical, sitemap, viewport, JSON-LD validation (local build) | 40 pages, 76 JSON-LD blocks, 0 canonical mismatches, 0 pages missing from sitemap |
| Duplicate titles and descriptions (local build) | none |
| PR #24 checks (release and WebKit on branch) | success |
| Release run on main after merge | success |
| verify-production (`--wait 120`) | 129 passed, 0 failed |
| IndexNow submission | HTTP 200 for 40 URLs |
| `/api/usage` | HTTP 503 (USAGE_DB not bound; expected until owner action) |

**Repository validation and live production verification are reported separately.** The first set comes from the local build and the test suite. The second set comes from the release run's verify-production step against the deployed site. Live checks from this sandbox were not possible (the agent proxy returns 403 for music-software-development.com), so all direct live fetches are marked not verified here.

## Google SEO (four priority pages)

The Search Console baseline for 1–8 December (541 impressions, 11 clicks, 2.03% CTR) is available only as totals in the sprint 9 report. **Per-query data for these pages has not been retrieved.** The Windsor.ai connector is not connected (installState `connect_incomplete`), and no Search Console connector is available in this session.

| Page | Impressions | Clicks | Change this sprint |
| --- | --- | --- | --- |
| MusicXML basics | 103 | 0 | Title shortened (PR #24) |
| MIDI file guide | 85 | 0 | Title shortened (PR #24) |
| MIDI analyzer | 78 | 0 | None (title unchanged in sprint 9; "midi parser" query was at position 6 in sprint 4) |
| MIDI player | 38 | 8 | None (CTR already 21%) |

Earlier query data from sprint 4 (docs/GROWTH-SPRINT-4-2026-12-05.md) is the only per-query source in the repository: MusicXML Basics 80 impressions at average position 29.1; MIDI Files 49 at position 38.3; MIDI File Analyzer 34 at position 40.5; "midi parser" at position 6. No new query data was invented.

## AEO and GEO

- **Sources studied:** treg.to/aeo and treg.to/ai-seo (both recommend starting from Search Console data, checking AI crawler access, repeating answer measurement over time, auditing cited sites, and not treating llms.txt as a ranking factor). virlo.ai is a short-form video analytics marketing homepage with no AEO or GEO methodology; it was not used as a method source.
- **Google guidance** (developers.google.com, AI features): no special markup is required for AI features, llms.txt has no effect, structured data helps rich-result eligibility but is not required, the site must be included in Search generative AI features in Search Console, and content must be publicly crawlable.

### Benchmark: 30 questions (status)

The protocol is in docs/AI-VISIBILITY-BENCHMARK-2026-12-10.md. **ChatGPT, Gemini, Perplexity, Google AI Mode and Claude cannot be queried from this sandbox.** The WebSearch tool was run for all 30 questions. This is a web-search log, not an AI-engine answer.

Result: **none of the 30 web-search result sets contained music-software-development.com.** Competitors and reference sites appeared instead (for example devtoollab.com, Falling Notes, Midiano, Synthesia, Miditor, Songscription, Sweetwater, MuseScore forums, and W3C MusicXML tutorials). Questions with a direct tool match, such as "free browser MIDI player", "slow down without pitch change", and "which MIDI CC is the sustain pedal", showed no sign of our pages in the results.

This is one search run on one day with no engine-level repetition. It is not evidence about any AI engine's answers and must not be reported as one.

### Competitor observations (from search results only)

- devtoollab.com MIDI Player overlaps our player and analyzer: per-track mute and solo, tempo control, MIDI-to-WAV export, event inspection, no upload, free, no account.
- Falling Notes (free, open source, offline-capable, speed 25–150%) and Midiano (loop mode, adjustable speed) overlap our practice features.
- Songscription and MuseScore dominate the MIDI-to-MusicXML conversion questions; a MuseScore forum thread notes that MuseScore's MusicXML import can produce extra rests from a faulty source file.
- Our gap: the site has relevant pages (midi-troubleshooting, midi-tempo-changer, midi-track-splitter), but none surfaced for the wrong-tempo or per-track split questions in this search run. The Web MIDI output is not built, which competitors and Microsoft's MIDI player do offer.

## Competitor and authority research

No outreach, backlinks, or promotional submissions were made. Candidate opportunities for owner approval (free, relevant, and not requiring purchase):

1. Answer MIDI questions in public forums (for example MuseScore's forum) only where the question matches a tool page, with a clear disclosure that the answer is from this site's author. Requires owner approval first.
2. Ask the maintainers of free, open reference lists of MIDI tools whether they accept a listing for the MIDI file format or MusicXML tutorial pages. Requires owner approval first.

Neither has been done.

## Technical SEO

- robots.txt, sitemap, canonicals, indexing directives, structured data, and the IndexNow key file were verified against the local production build and against the deployed release run (129 checks passed).
- Live crawler access (Googlebot, Bingbot, OAI-SearchBot, Claude-SearchBot, PerplexityBot) was **not verified live** from this sandbox. The local robots.txt contains only `User-agent: *` and `Allow: /`.
- Mobile performance and accessibility were **not measured** (no Lighthouse or live browser run was possible in the time available).

## Cloudflare usage tracking (USAGE_DB)

Status: **blocked on owner action.** Automation has no token with D1 permission, and creating a D1 database needs one. Completing this would also not be free of owner decisions. Verified: `/api/usage` returns 503 until USAGE_DB is bound.

Owner steps (from docs/USAGE-COUNTING.md):

1. Cloudflare dashboard → Storage & Databases → D1 SQL Database → Create database. Name it `msd-usage`.
2. Workers & Pages → `music-software-development` → Settings → Bindings → Add → D1 database. Variable name `USAGE_DB`, database `msd-usage`, environment Production.
3. Redeploy: merge any change to main, or Deployments → latest production deployment → Retry deployment.
4. Check that `https://music-software-development.com/api/usage` (or the Pages URL) returns 204, not 503.

Alternative: create an API token with Account → D1: Edit and Pages: Edit, and add it as a repository secret. The workflow has no step that creates the D1 database yet, so the database still needs to be created once in the dashboard.

Privacy: the counter stores daily aggregates only, with no sensitive data. Verification after binding: send one test beacon and confirm the `usage_daily` row count increases by one, with no tool arguments or page content stored.

## Windsor.ai and Search Console (owner action)

The Windsor.ai connector (directoryUuid 360c0c31-4bb6-42ca-8e50-5da0a100a68e) is in state `connect_incomplete`. To complete it: in claude.ai connector settings, finish the Windsor.ai authorization and connect Google Search Console inside Windsor. Then ask for per-page queries for the four priority pages for 1–8 December. Expected benefit: per-query data to tune titles and descriptions; no query data has been invented in this report.

## Remaining blockers

- USAGE_DB binding (owner action above).
- Windsor.ai connection (owner action above).
- Per-query Search Console data for the four pages.
- AI-engine benchmark (requires running the 30 questions manually in each engine, then recording the answers and citations in the protocol file).
- Live crawler, mobile and accessibility checks (not possible from this sandbox).

## Measurement plan

- Google: Search Console impressions, clicks, CTR and average position for the four pages, weekly, starting 1–8 December baseline. Compare against 28 days after PR #24.
- AI visibility: run the 30 questions manually in each engine once a week for four weeks; record whether the site appears, and which page is cited. Do not summarise AI answers without recording the date and the engine.
- Tool usage: once USAGE_DB is bound, the daily counter in `usage_daily` (aggregate only).
