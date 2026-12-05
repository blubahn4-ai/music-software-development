import assert from 'node:assert/strict';
import test from 'node:test';
import { parseUsage, TOOLS, ACTIONS, SOURCES } from '../src/usage-schema.mjs';
import { optedOut } from '../src/usage.mjs';
import { onRequestPost, onRequestGet } from '../functions/api/usage.js';

/** A fake D1 that records statements, optionally failing until the table exists. */
function fakeDb({ tableExists = true } = {}) {
  const rows = new Map();
  const log = [];
  let table = tableExists;
  return {
    rows, log,
    prepare(sql) {
      return {
        bind(...args) { this.args = args; return this; },
        async run() {
          log.push(sql.split(' ').slice(0, 3).join(' '));
          if (sql.startsWith('CREATE')) { table = true; return {}; }
          if (!table) throw new Error('no such table: tool_usage');
          const key = this.args.join('|');
          rows.set(key, (rows.get(key) ?? 0) + 1);
          return {};
        },
      };
    },
  };
}
const post = (body, env) => onRequestPost({ request: new Request('https://x.test/api/usage', { method: 'POST', body }), env });

test('allowlist: only tool, action and source from fixed sets', () => {
  assert.deepEqual(parseUsage('{"tool":"midi-player","action":"play","source":"sample"}'), { tool: 'midi-player', action: 'play', source: 'sample' });
  assert.deepEqual(parseUsage('{"tool":"midi-compare","action":"run"}'), { tool: 'midi-compare', action: 'run', source: 'none' });
  for (const bad of [
    '{"tool":"midi-player","action":"play","file":"song.mid"}', // extra field (a file name) is rejected
    '{"tool":"midi-player","action":"play","source":"my-song.mid"}',
    '{"tool":"evil","action":"play"}', '{"tool":"midi-player","action":"delete"}', '[1]', 'null', 'not json',
    JSON.stringify({ tool: 'midi-player', action: 'play', source: 'x'.repeat(300) }),
  ]) assert.equal(parseUsage(bad), null, bad);
  assert.ok(TOOLS.size >= 14 && ACTIONS.has('error') && SOURCES.has('example'));
});

test('opt-out signals are respected', () => {
  assert.equal(optedOut({ globalPrivacyControl: true }), true);
  assert.equal(optedOut({ doNotTrack: '1' }), true);
  assert.equal(optedOut({ doNotTrack: 'unspecified' }), false);
  assert.equal(optedOut(undefined), false);
});

test('function counts daily totals, creates the table on first use, and always answers 204', async () => {
  const db = fakeDb({ tableExists: false });
  const env = { USAGE_DB: db };
  for (let i = 0; i < 3; i++) assert.equal((await post('{"tool":"midi-player","action":"play","source":"file"}', env)).status, 204);
  assert.equal((await post('{"tool":"midi-player","action":"play","file":"secret.mid"}', env)).status, 204);
  assert.equal((await post('garbage', env)).status, 204);
  const day = new Date().toISOString().slice(0, 10);
  assert.deepEqual([...db.rows], [[`${day}|midi-player|play|file`, 3]]);
  assert.ok(db.log.includes('CREATE TABLE IF'));
  assert.equal((await post('{"tool":"midi-player","action":"play"}', {})).status, 204, 'no database: stores nothing, still 204');
  assert.equal((await onRequestGet({ env })).status, 204);
  assert.equal((await onRequestGet({ env: {} })).status, 503);
});
