# Growth sprint 11 — 2026-12-10

Continues sprint 10 (merged at 6944826). Reviewed main, sprint 9 and 10 reports, and GitHub issue #5 (Search Console, D1 and billing comments from December 5–7).

## Corrections taken into account

- **Windsor.ai:** ChatGPT retrieved Search Console data through Windsor. This session still cannot reach Windsor, so per-query data from this sprint is the figure set supplied in the request, not an independent pull.
- **D1 database:** The December 7 comment on issue #5 reports that `msd-usage` already exists and that its `tool_usage` and `usage_daily` tables are initialized, with one synthetic event and zero visitor events. I did not re-verify that from this session (Cloudflare is not reachable from here). No duplicate database was created.
- **Activation:** Usage counting stays off until zero-additional-cost safeguards are verified. See the cost section below.

## Search Console (1–8 December, as supplied)

| Measure | Value |
| --- | --- |
| Impressions / clicks / CTR | 541 / 11 / 2.03% |

Average positions by query (small samples; not established rankings):

| Query | Average position |
| --- | --- |
| free online MIDI player | 24 |
| MIDI format 1 | 47 |
| MIDI piano roll | 50 |
| MIDI player online | 70.1 |
| MusicXML | 71 |
| MusicXML format | 80.5 |
| MIDI file format | 81.5 |

No title or description change is proposed this sprint. PR #24 changed two titles on December 10, which is too recent to judge.

## Cost safeguards (usage counting)

**Finding: main currently sends usage beacons without any gate.** `src/usage.mjs` calls `sendBeacon` for every counted action, and the built pages carry no switch. The `/api/usage` Pages Function therefore runs on production traffic now. The function returns 204 even when `USAGE_DB` is unbound, and the daily cap limits stored writes only. Per `functions/api/usage.js` and `docs/USAGE-COUNTING.md`, the cap "does not limit queries or Worker requests", and the account is on Workers Paid, where account-wide request and storage overages can apply. I did not check Cloudflare's current overage rates from this session.

**Fix already written: PR #21** (`ops/default-off-usage-counting`, open). It adds a gate so beacons are sent only when the build sets `SITE_USAGE_COUNTING=approved` and the page is on the production origin. The branch passes 200 unit and site tests and builds with no `data-usage-counting` attribute on any page (verified this sprint).

**Merge attempt:** I tried to squash-merge PR #21 and the action was denied by the auto-mode permission check. I did not retry it by another route. **PR #21 is still open.** The owner needs to decide whether to merge it.

**Activation requirements (not met):**
1. The production Pages project must be on a plan with a hard spending limit, or the owner must accept the Workers Paid exposure in writing.
2. `USAGE_DB` is bound to the existing `msd-usage` database (not a new one), and `SITE_USAGE_COUNTING=approved` is set for the release build.
3. The release verifier's synthetic check passes, and no visitor rows are written during the check.

## Benchmark: AI visibility

Two cadences, using the protocol in `docs/AI-VISIBILITY-BENCHMARK-2026-12-10.md`:

- **Weekly, 10 priority questions** (the page with the highest intent and the most traffic): 1, 2, 5, 7, 8, 13, 17, 18, 19, 29.
- **Monthly, all 30 questions** (the full set in the protocol file).

Each run must be recorded with the template below. Results from ordinary web search (the WebSearch tool, which sprint 10 used for all 30 questions) are **not** AI-engine answers and must go in a separate, labelled table. No results have been recorded from ChatGPT, Gemini, Perplexity, Google AI Mode or Claude from this session.

### Recording template (one row per question, engine and run)

| Date (UTC) | Question # | Engine | Mode (logged-out / signed-in) | Run (1–3) | Brands named, in order | URLs cited | music-software-development.com named? | Cited? | Notes (copy-paste of the answer's main claim, under 15 words) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | |

Rules:
- Fresh chat per question and engine; memory and custom instructions off; the brand is not mentioned in the question.
- Question text pasted exactly as in the protocol.
- If an engine refuses, times out or shows no answer, write "no answer", never a guess.
- Keep the web search log separate: `Source: WebSearch (not an AI-engine answer)`.

## Why competitors outperform our pages (hypotheses to test, not conclusions)

Evidence used: the sprint 10 web search log (30 questions, no music-software-development.com result), the December 5 and December 7 notes on issue #5, and the competitor descriptions in those reports. No new competitor page audit was run this sprint.

1. **Demonstration on the answer page.** Falling Notes (free, offline-capable) and Midiano (loop mode, adjustable speed) appeared in the search results for falling-notes and practice questions, and they put their practice controls in the first view. *Test:* compare the first screen of our player page with the top three results for "free browser MIDI player" in each engine.
2. **Runnable examples.** The competitors that surfaced present specific tools and steps; we have not counted our examples against theirs. *Test:* count runnable examples per intended page against the top result for each query.
3. **Authority from neutral sources.** The search results cite devtoollab.com, the MuseScore forum and the W3C MusicXML tutorial. We have no outside citations recorded. *Test:* record which third-party pages the engines cite for the 10 weekly questions.
4. **Intent match.** For "how do I…" questions, the answer should come in the first two sentences. *Test:* check the opening sentences of each intended page against its question.
5. **Brand naming.** Whether engines name this site when asked for tools is unknown; no engine run has recorded it yet. *Test:* the benchmark template's "named?" column.

## Contribution proposal: awesome-midi

Drafted in `docs/AWESOME-MIDI-PROPOSAL-2026-12-10.md`. **Not submitted; owner approval needed.** The repository has no contribution guide, so the proposal follows the README's list format in the Web MIDI → Tools section. The claims in the proposed line are checked against the source of our player and analyzer pages.

## Technical checks

| Check | Result |
| --- | --- |
| Live site from this sandbox (robots, sitemap, canonicals, `/api/usage`) | **Not verified**: the proxy returns 403 for music-software-development.com. |
| Repository: tests | 200 pass on the PR #21 branch; 198 pass on main at 6944826 |
| Repository: crawler and indexing config (build output) | `robots.txt` allows all crawlers; sitemap covers 40 pages; no canonical mismatch (sprint 10 check) |
| Mobile and accessibility | Last verified on December 7 (390 px browser pass and the production WebKit workflow, both recorded on issue #5). Not re-measured this sprint. |
| Broken links (local build) | 1,469 links checked, 0 broken (sprint 10) |

## Cloudflare Web Analytics

Cloudflare's own documentation says Web Analytics "does not use any client-side state, such as cookies or localStorage." But the Pages one-click setup, per Cloudflare's docs, makes Cloudflare "automatically add the JavaScript snippet" to the site on the next deployment. That third-party script would conflict with this site's `default-src 'self'` policy and with its promise that files never leave the device. **Recommendation: do not enable it.** Our own counter (once its gate and spending limit are in place) is the privacy-consistent option.

## 30-day organic growth plan

Measure first, then act. No new pages.

1. **Week 1:** Owner decides on PR #21 (merge or not). Record the first 10-question benchmark run in the template. Pull Search Console per-query data through Windsor for the four priority pages.
2. **Week 2:** Compare the four pages' CTR with the December 1–8 baseline. Rewrite the first two sentences of MIDI file format and MusicXML basics only if a query shows impressions and no clicks for three weeks in a row.
3. **Week 3:** Run the monthly 30-question set. Record which third-party pages the engines cite.
4. **Week 4:** Decide whether one citation or listing (awesome-midi, if approved) is worth the owner's time. Compare player usage only if the counter is live.

Expected benefit (not a forecast): clearer first answers and more recorded engine evidence. Measurement: Search Console CTR and position for the four pages; weekly benchmark counts; counter totals once live.

## Owner actions

1. **Decide on PR #21** (open, `ops/default-off-usage-counting`). The merge was denied from this session. Once merged and released, counting stays off until the activation requirements above are met.
2. **Confirm the billing position** for the Pages project before any activation: Workers Free versus Workers Paid, and whether a hard spending limit applies. The December 7 comment on issue #5 records that Cloudflare's Workers spending limit excludes separately billed products.
3. **Decide on the awesome-midi entry** (draft in `docs/AWESOME-MIDI-PROPOSAL-2026-12-10.md`). This session has read-only access to that repository.
4. **Keep the Windsor.ai connection** in working order for weekly per-query pulls.
5. **Run the first 10-question benchmark** in ChatGPT, Gemini, Perplexity, Google AI Mode and Claude, and record in the template.

## Not done

- No purchases, paid APIs, advertising, subscriptions or hosting changes.
- No outreach, backlink requests or listing submissions.
- No player code change.
- No new title or description changes.
- Live-site checks were not possible from this sandbox.
