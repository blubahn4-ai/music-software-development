# Tool usage counting

**Production status, December 8, 2026:** the public health endpoint returns HTTP 503 and visitor events are unavailable. The existing D1 database has an initialized schema and previously verified synthetic data. The site build keeps visitor beacons off by default.

## What is counted

When a visitor uses a tool, the page sends one small beacon with exactly three fields:

| Field | Values |
| --- | --- |
| `tool` | one of 22 tool names (`midi-merger`, `midi-trimmer`, `midi-instrument-changer`, `midi-lyrics`, `printable-piano-roll`, `midi-stuck-note-fixer`, `musicxml-validator`, `midi-player`, `midi-file-analyzer`, `midi-compare`, `midi-cleanup`, `midi-to-wav`, `midi-tempo-changer`, `midi-track-splitter`, `midi-format-converter`, `midi-to-musicxml`, `musicxml-to-midi`, `musicxml-measure-checker`, `midi-transposer`, `midi-chord-generator`, `step-sequencer`, `metronome`) |
| `action` | `load` (a file was opened), `run` (a result was produced), `play` (audio started; once per loaded song in the player), `download` (a file was saved), `error` (the tool could not finish). MIDI player feature use, each at most once per page view and never with its value: `falling-notes`, `fullscreen`, `loop`, `speed`, `transpose`, `mixer` (mute, solo or a part's volume), `shortcut` (a keyboard shortcut other than Space), `touch` (drag or pinch on the canvas) |
| `source` | `sample` (built-in sample), `demo` (a built-in demo song in the player), `example` (a linked test file), `file` (the visitor's own file), `handoff` (a file passed from another tool on this site in the same tab, see `src/tools/handoff.mjs`), `none` |

The Pages Function `functions/api/usage.js` validates the beacon against `src/usage-schema.mjs` and adds 1 to a daily total: `(day, tool, action, source, test) → count`. `test` is 0 for every real visitor (see *Synthetic test counts* below).

**Never sent or stored:**

- file names, file contents, sizes or settings
- what the visitor typed
- page paths or query strings
- IP addresses, user agents or cookies
- any identifier

Beacons with any other field are rejected; a test checks that a beacon carrying a file name is refused. Browsers that send **Global Privacy Control** or **Do Not Track** send nothing, and the server also refuses to count any request carrying `Sec-GPC: 1` or `DNT: 1`, in case a page or extension sends a beacon anyway. Each page view sends at most 60 beacons. The endpoint always answers 204, so it can never break a page.

The public wording is on the About page (`/about/#privacy`) and matches this behaviour.

## Free-tier guard

At most **20,000 beacons per UTC day** are stored (synthetic test counts included). Past that, the function still answers 204 but writes nothing until the next day. A small table, `usage_daily`, holds the day's running total. Each stored beacon writes a handful of D1 rows (the daily total, the usage row and their keys), so the cap keeps writes well below the D1 Free plan's 100,000 rows written per day. On the Free plan, Cloudflare refuses D1 work past its daily limits. The application cap limits successful writes. On Workers Paid, account-wide allowances and overage rates still apply to D1 reads, Worker requests and storage. To change the cap, set the environment variable `USAGE_DAILY_CAP` on the Pages project. Invalid values fall back to 20,000. See [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [Workers spending limits](https://developers.cloudflare.com/workers/platform/spend-management/).

Verified December 6, 2026 on a real local D1 database (`wrangler pages dev --d1`, Wrangler 4.163.0) with `USAGE_DAILY_CAP=5`. One synthetic count and six visitor beacons were sent; 5 were stored (1 test, 4 visitor) and 2 were refused. A GPC request stored nothing. The rows were still in the database file after the server stopped, and `SUM(count) WHERE test = 0` returned 4, excluding the synthetic count.

## Production activation

On December 7 the project had no production D1 binding and its Cloudflare account was on Workers Paid. Binding the existing database on that account would allow metered Pages Function invocations, database reads, storage and writes after included allowances. The application write cap does not hard-limit those costs. [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) describe the tiers. The [December 7 GitHub checkpoint](https://github.com/blubahn4-ai/music-software-development/issues/5#issuecomment-7486592295) records the account check.

Use this sequence after the hosting account that will process requests is verified to be Workers Free with enforced request, read and write limits, or after the owner approves a separate paid configuration:

1. Verify the existing `msd-usage` schema and bind it as `USAGE_DB` on the approved production Pages project. Keep preview branches without a production binding.
2. Set the GitHub Actions repository variable `MSD_SITE_USAGE_COUNTING` to `approved` and run the normal release workflow. The production build passes this value to `SITE_USAGE_COUNTING`. The browser only sends beacons from the site's canonical HTTPS origin on an opted-in build. Preview builds and preview URLs keep beacons off.
3. Check that `GET /api/usage` returns HTTP 204 and that release verification increments only the synthetic counter. Confirm real counts in the private D1 console with `test = 0`. Clear the repository variable and redeploy to stop browser beacons.

With counting off, the browser does not send visitor beacons and release verification skips the usage endpoint. Direct requests to the Function can still reach the hosting platform. Referring domains are outside the D1 event schema. Use verified page-view reporting or explicitly tagged campaigns separately when available.

## Synthetic test counts

Release checks must prove counting works without polluting real numbers. A beacon sent with the header `X-Usage-Test: 1` is stored with `test = 1`; real visitors' browsers never send that header. `GET /api/usage?test-total=1` returns `{"day": "YYYY-MM-DD", "total": n}`, today's **synthetic** total only. Real totals are never readable over HTTP, only in the D1 console.

Each production release adds 1 synthetic `midi-player run` count. Every query below filters on `test = 0`; keep that filter in your own queries.

Verified before release (December 5, 2026) with a real local D1 database through `wrangler pages dev --d1 USAGE_DB`: health check 204, a synthetic count stored as `test = 1` and still there after a restart, real browser beacons stored as `test = 0`, and nothing stored for a GPC browser, for `Sec-GPC`/`DNT` request headers, or for a beacon with an extra field. Production storage itself is unverified until the owner binds `USAGE_DB`.

## Reading the totals

In **D1 → msd-usage → Console** (all queries exclude synthetic test counts):

```sql
-- Last 28 days, by tool and action
SELECT tool, action, SUM(count) AS total
FROM tool_usage WHERE test = 0 AND day >= date('now', '-28 day')
GROUP BY tool, action ORDER BY total DESC;

-- Own files vs samples, per tool
SELECT tool, source, SUM(count) AS total
FROM tool_usage WHERE test = 0 AND action IN ('run', 'load') AND day >= date('now', '-28 day')
GROUP BY tool, source ORDER BY tool, total DESC;

-- Error rate per tool
SELECT tool,
  SUM(CASE WHEN action = 'error' THEN count ELSE 0 END) AS errors,
  SUM(CASE WHEN action IN ('run', 'load') THEN count ELSE 0 END) AS runs
FROM tool_usage WHERE test = 0 GROUP BY tool ORDER BY errors DESC;

-- Synthetic release checks only (should rise by 1 per release)
SELECT day, SUM(count) FROM tool_usage WHERE test = 1 GROUP BY day ORDER BY day DESC;
```

## Reading the numbers correctly

- A count is an action, not a person. One visitor comparing three pairs of files is three `midi-compare run` counts.
- `source = file` is the signal that matters most for growth: it means a visitor used their own file, not the sample.
- Anyone can send fake beacons. The allowlist limits what can be stored, but not how often. Treat sudden spikes with suspicion.
