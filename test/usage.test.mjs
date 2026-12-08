import assert from 'node:assert/strict';
import test from 'node:test';
import { parseUsage, TOOLS, ACTIONS, SOURCES } from '../src/usage-schema.mjs';
import { optedOut, track } from '../src/usage.mjs';
import { onRequestPost, onRequestGet, optedOut as serverOptedOut, SCHEMA, DAILY_SCHEMA, DEFAULT_DAILY_CAP } from '../functions/api/usage.js';

/** A fake D1 that records statements, optionally failing until the tables exist. Models the daily cap claim. */
function fakeDb({ tableExists = true } = {}) {
  const rows = new Map();
  const daily = new Map();
  const log = [];
  let table = tableExists;
  const statement = (sql) => ({
    args: [],
    bind(...args) { this.args = args; return this; },
    async run() {
      log.push(sql.split(/\s+/).slice(0, 3).join(' '));
      if (sql.startsWith('CREATE')) { if (/usage_daily/.test(sql)) table = true; return {}; }
      if (!table) throw new Error('no such table: tool_usage');
      const key = this.args.join('|');
      rows.set(key, (rows.get(key) ?? 0) + 1);
      return {};
    },
    async first() {
      if (!table) throw new Error('no such table');
      if (sql.startsWith('INSERT INTO usage_daily')) {
        const [d, cap] = this.args;
        const total = daily.get(d) ?? 0;
        if (total >= cap) return null;
        daily.set(d, total + 1);
        return { total: total + 1 };
      }
      const [d] = this.args;
      let total = 0;
      for (const [k, v] of rows) { const parts = k.split('|'); if (parts[0] === d && parts[4] === '1') total += v; }
      return { total };
    },
  });
  return { rows, daily, log, prepare: statement };
}
const post = (body, env, headers = {}) => onRequestPost({ request: new Request('https://x.test/api/usage', { method: 'POST', body, headers }), env });
const get = (env, query = '') => onRequestGet({ request: new Request(`https://x.test/api/usage${query}`), env });
const day = new Date().toISOString().slice(0, 10);

test('allowlist: only tool, action and source from fixed sets', () => {
  assert.deepEqual(parseUsage('{"tool":"midi-player","action":"play","source":"sample"}'), { tool: 'midi-player', action: 'play', source: 'sample' });
  assert.deepEqual(parseUsage('{"tool":"midi-compare","action":"run"}'), { tool: 'midi-compare', action: 'run', source: 'none' });
  for (const bad of [
    '{"tool":"midi-player","action":"play","file":"song.mid"}', // extra field (a file name) is rejected
    '{"tool":"midi-player","action":"play","source":"my-song.mid"}',
    '{"tool":"evil","action":"play"}', '{"tool":"midi-player","action":"delete"}', '[1]', 'null', 'not json',
    JSON.stringify({ tool: 'midi-player', action: 'play', source: 'x'.repeat(300) }),
  ]) assert.equal(parseUsage(bad), null, bad);
  assert.ok(TOOLS.size >= 15 && ACTIONS.has('error') && SOURCES.has('example'));
});

test('opt-out signals are respected in the browser', () => {
  assert.equal(optedOut({ globalPrivacyControl: true }), true);
  assert.equal(optedOut({ doNotTrack: '1' }), true);
  assert.equal(optedOut({ doNotTrack: 'unspecified' }), false);
  assert.equal(optedOut(undefined), false);
});

test('visitor beacons require the canonical origin and opt-in, with no file data', async () => {
  const changes = {
    location: { origin: 'https://music-software-development.com' },
    document: { body: { dataset: {} } },
    navigator: { sendBeacon: (url, body) => { sent.push({ url, body }); return true; } },
  };
  const sent = [];
  const original = Object.fromEntries(Object.keys(changes).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  try {
    for (const [name, value] of Object.entries(changes)) {
      Object.defineProperty(globalThis, name, { value, configurable: true });
    }
    assert.equal(track('midi-player', 'play', 'demo'), false, 'default build');
    changes.document.body.dataset.usageCounting = 'on';
    changes.location.origin = 'https://music-software-development.pages.dev';
    assert.equal(track('midi-player', 'play', 'demo'), false, 'preview origin');
    changes.location.origin = 'https://music-software-development.com';
    changes.navigator.globalPrivacyControl = true;
    assert.equal(track('midi-player', 'play', 'demo'), false, 'GPC');
    changes.navigator.globalPrivacyControl = false;
    changes.navigator.doNotTrack = '1';
    assert.equal(track('midi-player', 'play', 'demo'), false, 'DNT');
    changes.navigator.doNotTrack = '0';
    assert.equal(track('midi-player', 'play', 'private-song.mid'), false, 'unrecognized source');
    assert.equal(track('midi-player', 'play', 'demo'), true, 'explicit production opt-in');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, '/api/usage');
    assert.deepEqual(JSON.parse(await sent[0].body.text()), { tool: 'midi-player', action: 'play', source: 'demo' });
  } finally {
    for (const [name, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
});

test('function counts daily totals, creates the table on first use, and always answers 204', async () => {
  const db = fakeDb({ tableExists: false });
  const env = { USAGE_DB: db };
  for (let i = 0; i < 3; i++) assert.equal((await post('{"tool":"midi-player","action":"play","source":"file"}', env)).status, 204);
  assert.equal((await post('{"tool":"midi-player","action":"play","file":"secret.mid"}', env)).status, 204);
  assert.equal((await post('garbage', env)).status, 204);
  assert.deepEqual([...db.rows], [[`${day}|midi-player|play|file|0`, 3]]);
  assert.ok(db.log.includes('CREATE TABLE IF'));
  assert.equal((await post('{"tool":"midi-player","action":"play"}', {})).status, 204, 'no database: stores nothing, still 204');
  assert.equal((await get(env)).status, 204);
  assert.equal((await get({})).status, 503);
});

test('server honours Sec-GPC and DNT headers', async () => {
  const db = fakeDb();
  for (const headers of [{ 'sec-gpc': '1' }, { dnt: '1' }]) assert.equal((await post('{"tool":"midi-compare","action":"run"}', { USAGE_DB: db }, headers)).status, 204);
  assert.equal(db.rows.size, 0, 'nothing stored for opted-out requests');
  assert.equal(serverOptedOut(new Headers({ 'sec-gpc': '0' })), false);
});

test('synthetic test counts are kept apart and only they can be read back', async () => {
  const db = fakeDb();
  const env = { USAGE_DB: db };
  await post('{"tool":"midi-compare","action":"run","source":"sample"}', env);
  await post('{"tool":"midi-compare","action":"run","source":"sample"}', env, { 'x-usage-test': '1' });
  await post('{"tool":"midi-compare","action":"run","source":"sample"}', env, { 'x-usage-test': '1' });
  assert.deepEqual(Object.fromEntries(db.rows), { [`${day}|midi-compare|run|sample|0`]: 1, [`${day}|midi-compare|run|sample|1`]: 2 });
  const res = await get(env, '?test-total=1');
  assert.deepEqual(await res.json(), { day, total: 2 }, 'the real count of 1 is not exposed');
  assert.equal((await get({}, '?test-total=1')).status, 503);
  assert.match(SCHEMA, /PRIMARY KEY \(day, tool, action, source, test\)/);
});

test('free-tier guard: nothing more is stored once the daily cap is reached', async () => {
  const db = fakeDb();
  const env = { USAGE_DB: db, USAGE_DAILY_CAP: '3' };
  for (let i = 0; i < 5; i++) assert.equal((await post('{"tool":"midi-player","action":"play","source":"file"}', env)).status, 204);
  assert.deepEqual([...db.rows], [[`${day}|midi-player|play|file|0`, 3]], 'capped at 3');
  assert.equal(db.daily.get(day), 3);
  const fresh = fakeDb();
  await post('{"tool":"midi-player","action":"play"}', { USAGE_DB: fresh, USAGE_DAILY_CAP: 'nonsense' });
  assert.equal(fresh.daily.get(day), 1, 'an invalid cap falls back to the default');
  assert.equal(DEFAULT_DAILY_CAP, 20000);
  assert.match(DAILY_SCHEMA, /usage_daily/);
});

test('the migration file creates exactly the tables the function creates', async () => {
  const { readFile } = await import('node:fs/promises');
  const sql = await readFile(new URL('../migrations/0001_tool_usage.sql', import.meta.url), 'utf8');
  const norm = (t) => t.replace(/--.*$/gm, '').replace(/\s+/g, ' ').replace(/ ?([(),;]) ?/g, '$1').trim();
  for (const schema of [SCHEMA, DAILY_SCHEMA]) assert.ok(norm(sql).includes(norm(schema)), schema.split('(')[0]);
});
