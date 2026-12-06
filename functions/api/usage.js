// Cloudflare Pages Function: aggregate tool-usage counter for music-software-development.com.
// Stores only daily totals per tool, action and source in D1 (binding USAGE_DB). Never stores IP addresses,
// user agents, cookies, identifiers, file names or file contents. Always answers 204 to beacons, even for bad input
// or a missing database, so the beacon can never break a page. Without the binding it stores nothing.
//
// Privacy: requests carrying Global Privacy Control (Sec-GPC: 1) or Do Not Track (DNT: 1) are not counted, in
// addition to the browser-side check in src/usage.mjs.
// Synthetic counts: a request with the header X-Usage-Test: 1 is stored with test = 1, so release checks can prove
// that counting persists without mixing into real totals. GET /api/usage?test-total=1 returns only today's
// synthetic total; real counts are never readable over HTTP.
// Free-tier guard: at most USAGE_DAILY_CAP beacons (default 20,000) are stored per UTC day, test counts included.
// Each stored beacon writes a few D1 rows (a counter row, a usage row and their keys), so the cap keeps writes well
// under the D1 Free plan's 100,000 rows written per day. This cap does not limit queries or Worker requests.
import { parseUsage } from '../../src/usage-schema.mjs';

export const SCHEMA = `CREATE TABLE IF NOT EXISTS tool_usage (
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  action TEXT NOT NULL,
  source TEXT NOT NULL,
  test INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, tool, action, source, test))`;
export const DAILY_SCHEMA = `CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT NOT NULL PRIMARY KEY,
  total INTEGER NOT NULL DEFAULT 0)`;
export const DEFAULT_DAILY_CAP = 20_000;
// Adds 1 to today's total unless the cap is reached; RETURNING gives no row when the cap stopped the update.
const CLAIM = 'INSERT INTO usage_daily (day, total) VALUES (?1, 1) ' +
  'ON CONFLICT (day) DO UPDATE SET total = total + 1 WHERE total < ?2 RETURNING total';
const UPSERT = 'INSERT INTO tool_usage (day, tool, action, source, test, count) VALUES (?1, ?2, ?3, ?4, ?5, 1) ' +
  'ON CONFLICT (day, tool, action, source, test) DO UPDATE SET count = count + 1';
const TEST_TOTAL = 'SELECT COALESCE(SUM(count), 0) AS total FROM tool_usage WHERE test = 1 AND day = ?1';
const noStore = { 'cache-control': 'no-store' };
const empty = (status) => new Response(null, { status, headers: noStore });
const today = () => new Date().toISOString().slice(0, 10);

/** True when the request says the visitor opted out of tracking. */
export const optedOut = (headers) => headers.get('sec-gpc') === '1' || headers.get('dnt') === '1';

async function ensureTable(db) {
  await db.prepare(SCHEMA).run();
  await db.prepare(DAILY_SCHEMA).run();
}

const dailyCap = (env) => {
  const n = Number(env.USAGE_DAILY_CAP);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_DAILY_CAP;
};

export async function onRequestPost({ request, env }) {
  const text = await request.text();
  const usage = parseUsage(text);
  if (!usage || !env.USAGE_DB || optedOut(request.headers)) return empty(204);
  const test = request.headers.get('x-usage-test') === '1' ? 1 : 0;
  const day = today();
  const write = async () => {
    const claimed = await env.USAGE_DB.prepare(CLAIM).bind(day, dailyCap(env)).first();
    if (!claimed) return; // daily cap reached: store nothing more today
    await env.USAGE_DB.prepare(UPSERT).bind(day, usage.tool, usage.action, usage.source, test).run();
  };
  try {
    await write();
  } catch {
    // First use: create the table, then count.
    try { await ensureTable(env.USAGE_DB); await write(); } catch { /* never fail the beacon */ }
  }
  return empty(204);
}

/**
 * GET /api/usage            204 when the database is bound and the table exists or can be created, 503 otherwise.
 * GET /api/usage?test-total=1  { day, total } of today's synthetic (test) counts only, for release verification.
 */
export async function onRequestGet({ request, env }) {
  if (!env.USAGE_DB) return empty(503);
  try {
    await ensureTable(env.USAGE_DB);
    if (new URL(request.url).searchParams.get('test-total') === '1') {
      const row = await env.USAGE_DB.prepare(TEST_TOTAL).bind(today()).first();
      return new Response(JSON.stringify({ day: today(), total: Number(row?.total ?? 0) }), { headers: { ...noStore, 'content-type': 'application/json' } });
    }
    return empty(204);
  } catch {
    return empty(503);
  }
}
