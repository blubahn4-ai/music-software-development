# Tool usage counting

**Status: built and deployed. It does not store anything until a free Cloudflare D1 database is bound** (owner step below).

## What is counted

When a visitor uses a tool, the page sends one small beacon with exactly three fields:

| Field | Values |
| --- | --- |
| `tool` | one of 14 tool names (`midi-player`, `midi-file-analyzer`, `midi-compare`, `midi-to-wav`, `midi-tempo-changer`, `midi-track-splitter`, `midi-format-converter`, `midi-to-musicxml`, `musicxml-to-midi`, `musicxml-measure-checker`, `midi-transposer`, `midi-chord-generator`, `step-sequencer`, `metronome`) |
| `action` | `load` (a file was opened), `run` (a result was produced), `play` (audio started; once per loaded song in the player), `download` (a file was saved), `error` (the tool could not finish) |
| `source` | `sample` (built-in sample), `example` (a linked test file), `file` (the visitor's own file), `none` |

The Pages Function `functions/api/usage.js` validates the beacon against `src/usage-schema.mjs` and adds 1 to a daily total: `(day, tool, action, source) → count`.

**Never sent or stored:**

- file names, file contents, sizes or settings
- what the visitor typed
- page paths or query strings
- IP addresses, user agents or cookies
- any identifier

Beacons with any other field are rejected; a test checks that a beacon carrying a file name is refused. Browsers that send **Global Privacy Control** or **Do Not Track** send nothing. Each page view sends at most 60 beacons. The endpoint always answers 204, so it can never break a page.

The public wording is on the About page (`/about/#privacy`) and matches this behaviour.

## Owner step: turn storage on (free, about 3 minutes)

1. In the Cloudflare dashboard, open **Storage & Databases → D1 SQL Database → Create**. Name it `msd-usage` and create it. The D1 free plan is enough.
2. Open **Workers & Pages → music-software-development → Settings → Bindings → Add → D1 database**. Set the variable name to exactly `USAGE_DB`, choose `msd-usage`, and save. Bind it for **Production**.
3. Redeploy so the binding applies: either the next merge to `main`, or **Deployments → latest production deployment → ⋯ → Retry deployment**.
4. Check: `https://music-software-development.com/api/usage` answers **204** once storage works, and **503** while it is not set up. The release verifier prints this line on every deploy.

You don't need to run any SQL: the function creates its table (`tool_usage`) the first time it counts.

## Reading the totals

In **D1 → msd-usage → Console**:

```sql
-- Last 28 days, by tool and action
SELECT tool, action, SUM(count) AS total
FROM tool_usage WHERE day >= date('now', '-28 day')
GROUP BY tool, action ORDER BY total DESC;

-- Own files vs samples, per tool
SELECT tool, source, SUM(count) AS total
FROM tool_usage WHERE action IN ('run', 'load') AND day >= date('now', '-28 day')
GROUP BY tool, source ORDER BY tool, total DESC;

-- Error rate per tool
SELECT tool,
  SUM(CASE WHEN action = 'error' THEN count ELSE 0 END) AS errors,
  SUM(CASE WHEN action IN ('run', 'load') THEN count ELSE 0 END) AS runs
FROM tool_usage GROUP BY tool ORDER BY errors DESC;
```

## Reading the numbers correctly

- A count is an action, not a person. One visitor comparing three pairs of files is three `midi-compare run` counts.
- `source = file` is the signal that matters most for growth: it means a visitor used their own file, not the sample.
- Anyone can send fake beacons. The allowlist limits what can be stored, but not how often. Treat sudden spikes with suspicion.
