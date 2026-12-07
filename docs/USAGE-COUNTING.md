# Tool usage counting

**Status: built and deployed. It does not store anything until a free Cloudflare D1 database is bound** (owner step below).

## What is counted

When a visitor uses a tool, the page sends one small beacon with exactly three fields:

| Field | Values |
| --- | --- |
| `tool` | one of 17 tool names (`midi-stuck-note-fixer`, `musicxml-validator`, `midi-player`, `midi-file-analyzer`, `midi-compare`, `midi-cleanup`, `midi-to-wav`, `midi-tempo-changer`, `midi-track-splitter`, `midi-format-converter`, `midi-to-musicxml`, `musicxml-to-midi`, `musicxml-measure-checker`, `midi-transposer`, `midi-chord-generator`, `step-sequencer`, `metronome`) |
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

## Why storage is still off (checked December 6, 2026)

Neither Cloudflare token available to automation can create or bind a D1 database:

- The token this session uses answers `Authentication error` on `/d1/database`, though it can read Pages projects.
- The release workflow's `CLOUDFLARE_API_TOKEN` gives the same result. It is a Pages-only token, as the workflow header says. This was checked from a temporary read-only workflow on the branch `ops/d1-probe`. The owner can delete that branch; this session cannot delete branches.

So the binding needs the owner, once, using one of these:

- **Dashboard:** follow the steps below (about 3 minutes, free).
- **API:** give a token **Account → D1: Edit** in addition to Pages: Edit. Then the database can be created and bound by API (`POST /accounts/{id}/d1/database`, then `PATCH` the Pages project's `deployment_configs.production.d1_databases.USAGE_DB`).

## Owner step: turn storage on (free, about 3 minutes)

1. In the Cloudflare dashboard, open **Storage & Databases → D1 SQL Database → Create**. Name it `msd-usage` and create it. The D1 free plan is enough.
2. Open **Workers & Pages → music-software-development → Settings → Bindings → Add → D1 database**. Set the variable name to exactly `USAGE_DB`, choose `msd-usage`, and save. Bind it for **Production**.
3. Redeploy so the binding applies: either the next merge to `main`, or **Deployments → latest production deployment → ⋯ → Retry deployment**.
4. Check: `https://music-software-development.com/api/usage` answers **204** once storage works, and **503** while it is not set up. The release verifier prints this line on every deploy.

You don't need to run any SQL: the function creates its tables (`tool_usage` and `usage_daily`) on the first check or count. The same schema is in `migrations/0001_tool_usage.sql` if you prefer to create it yourself (D1 → msd-usage → Console, paste and run); a test keeps the two identical.
5. The next release run then proves storage end to end: the verifier sends **one synthetic test count** and checks that today's test total went up by exactly 1 (`PASS usage counting persists a synthetic test count`).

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
