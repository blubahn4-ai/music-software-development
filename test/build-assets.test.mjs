import assert from 'node:assert/strict';
import { readFile, mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';
import { build, moduleDependencies, stripCss, stripModuleComments } from '../build.mjs';

test('comment stripping removes whole-line comments only', () => {
  const source = '// top\nconst a = 1; // kept: same line as code\n/** doc\n * more */\nconst url = "https://x.test"; /* kept */\n  // inner\n  const re = /\\/\\//;\n';
  assert.equal(stripModuleComments(source), 'const a = 1; // kept: same line as code\nconst url = "https://x.test"; /* kept */\n  const re = /\\/\\//;\n');
});

test('comment stripping leaves a module alone when a template literal spans lines', () => {
  const source = 'const t = `one\n// not a comment\n`;\n';
  assert.equal(stripModuleComments(source), source);
});

test('css stripping keeps a leading licence comment and every rule', () => {
  assert.equal(stripCss('/* MIT */\n.a {\n  color: red; /* why */\n}\n/* b */\n.b { margin: 0; }\n'), '/* MIT */\n.a {\ncolor: red; \n}\n.b { margin: 0; }\n');
});

test('built modules only lose comment lines, and modules linked for reading keep them', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'msd-assets-'));
  await build({ outDir, indexable: false });
  let lighter = 0;
  for (const entry of await readdir('src', { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.mjs')) continue;
    const name = relative('src', join(entry.parentPath, entry.name));
    const before = await readFile(join('src', name), 'utf8');
    const after = await readFile(join(outDir, 'assets', name), 'utf8');
    if (before === after) continue;
    lighter++;
    // Walk both files: each source line is either next in the output, blank, or part of a comment.
    const out = after.split('\n');
    let at = 0;
    let block = false;
    for (const line of before.split('\n')) {
      if (!block && line === out[at]) { at++; continue; }
      const starts = /^\s*\/\*/.test(line);
      assert.ok(block || starts || /^\s*\/\//.test(line) || line.trim() === '', `${name}: lost code "${line}"`);
      if (block || starts) block = !/\*\/\s*$/.test(line);
    }
    assert.equal(at, out.length, `${name}: every output line comes from the source`);
  }
  assert.ok(lighter > 20, `${lighter} modules are lighter`);
  assert.equal(await readFile(join(outDir, 'assets/lib/smf.mjs'), 'utf8'), await readFile('src/lib/smf.mjs', 'utf8'), 'the parser is linked for reading');
  assert.equal(await readFile(join(outDir, 'assets/examples/poly-synth.mjs'), 'utf8'), await readFile('src/examples/poly-synth.mjs', 'utf8'));
});

test('tool pages do not load code they only need on request', () => {
  const player = moduleDependencies('/assets/tools/midi-player.mjs');
  for (const heavy of ['midi-file-analyzer', 'wav-core']) assert.ok(!player.includes(`/assets/tools/${heavy}.mjs`), `player: ${heavy}`);
  assert.ok(!moduleDependencies('/assets/tools/midi-to-wav.mjs').includes('/assets/tools/midi-player.mjs'));
  assert.ok(!moduleDependencies('/assets/tools/midi-stuck-note-fixer.mjs').includes('/assets/tools/midi-file-analyzer.mjs'));
});
