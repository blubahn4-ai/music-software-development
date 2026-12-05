// Cloudflare Pages Function: aggregate tool-usage counter for music-software-development.com.
// Stores only daily totals per tool, action and source in D1 (binding USAGE_DB). Never stores IP addresses,
// user agents, cookies, identifiers, file names or file contents. Always answers 204, even for bad input or a
// missing database, so the beacon can never break a page. Without the binding it stores nothing.
import { parseUsage } from '../../src/usage-schema.mjs';

const TABLE = `CREATE TABLE IF NOT EXISTS tool_usage (
  day TEXT NOT NULL, tool TEXT NOT NULL, action TEXT NOT NULL, source TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, tool, action, source))`;
const UPSERT = 'INSERT INTO tool_usage (day, tool, action, source, count) VALUES (?1, ?2, ?3, ?4, 1) ' +
  'ON CONFLICT (day, tool, action, source) DO UPDATE SET count = count + 1';
const done = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const text = await request.text();
  const usage = parseUsage(text);
  if (!usage || !env.USAGE_DB) return done();
  const day = new Date().toISOString().slice(0, 10);
  const write = () => env.USAGE_DB.prepare(UPSERT).bind(day, usage.tool, usage.action, usage.source).run();
  try {
    await write();
  } catch {
    // First use: create the table, then count.
    try { await env.USAGE_DB.prepare(TABLE).run(); await write(); } catch { /* never fail the beacon */ }
  }
  return done();
}

// Health check for the release verifier: 204 when the database is bound and writable, 503 when counting is not set up.
export async function onRequestGet({ env }) {
  let ok = false;
  try { ok = Boolean(env.USAGE_DB) && (await env.USAGE_DB.prepare(TABLE).run()) != null; } catch { ok = false; }
  return new Response(null, { status: ok ? 204 : 503, headers: { 'cache-control': 'no-store' } });
}
