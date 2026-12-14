import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { lintMemory } from '../src/memory.js';
import { verify } from '../src/verify.js';
import { decide, DEFAULT_POLICY } from '../src/guard.js';
import { lintBrief } from '../src/brief.js';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const call = (command, key = 'command') => decide({ tool_input: { [key]: command } }).decision;

test('memory lint finds stale, broken and conflicting notes', async () => {
  const types = (await lintMemory(here('../examples/memory'), { now: new Date('2026-06-01') })).map(f => f.type).sort();
  assert.deepEqual(types, ['broken-link', 'possible-conflict', 'stale']);
});

test('verify passes real evidence and fails missing evidence', async () => {
  const r = await verify([
    { type: 'file-contains', file: '../LICENSE', text: 'MIT License' },
    { type: 'file-exists', file: '../nope.txt' },
    { type: 'sha256', file: '../LICENSE', equals: 'abc' },
    { type: 'made-up' },
  ], { cwd: here('.') });
  assert.deepEqual(r.map(x => x.ok), [true, false, false, false]);
});

test('verify checks a URL status and body', async () => {
  const fetchImpl = async () => new Response('hello live page', { status: 200 });
  const r = await verify([{ type: 'url', url: 'https://example.com', contains: 'live' }, { type: 'url', url: 'https://example.com', contains: 'absent' }], { fetchImpl });
  assert.deepEqual(r.map(x => x.ok), [true, false]);
});

test('verify never runs commands without permission, and rejects an empty list', async () => {
  const [r] = await verify([{ type: 'command', run: 'node -v' }]);
  assert.equal(r.ok, false);
  const [ok] = await verify([{ type: 'command', run: 'node -v' }], { allowCommands: true });
  assert.equal(ok.ok, true);
  await assert.rejects(verify([]));
});

test('guard denies, asks and allows', () => {
  for (const c of ['rm -rf /', 'rm -fr ~', 'git push --force origin main', 'cat .env', 'cat ~/.ssh/id_rsa']) assert.equal(call(c), 'deny', c);
  assert.equal(call('/app/.env.production', 'file_path'), 'deny');
  for (const c of ['git push origin main', 'npm publish', './deploy.sh']) assert.equal(call(c), 'ask', c);
  for (const c of ['rm -rf node_modules', 'cat .env.example', 'cat id_rsa.pub', 'npm test']) assert.equal(call(c), 'allow', c);
});

test('guard catches reviewer-found bypasses', () => {
  for (const c of ['cat .env|grep KEY', 'cat .env;ls', 'cat <.env', 'rm -rf ./*', 'rm -rf /*', 'rm -rf *;ls', 'rm -rf "$HOME"', 'rm -r -f /', 'rm --recursive ~/', 'git -C r push --force', 'git push origin +main'])
    assert.equal(call(c), 'deny', c);
  assert.equal(call('git -C r push'), 'ask');
  for (const c of ['rm -rf /tmp/build', 'rm -rf ./dist', 'rm -f *.log', 'rm -r ~/project/tmp', 'echo $HOME && rm -r build']) assert.equal(call(c), 'allow', c);
});

test('guard ignores file contents and enforces the budget', () => {
  assert.equal(decide({ tool_input: { file_path: 'a.md', content: 'never run rm -rf /' } }).decision, 'allow');
  assert.equal(decide({ tool_input: {} }, { ...DEFAULT_POLICY, maxToolCalls: 3 }, 3).decision, 'deny');
});

test('guard CLI blocks, stays silent on safe calls and fails closed', () => {
  const run = input => spawnSync(process.execPath, [here('../bin/agentops.mjs'), 'guard'], { input, encoding: 'utf8' });
  const denied = run(JSON.stringify({ tool_input: { command: 'git push -f' } }));
  assert.equal(JSON.parse(denied.stdout).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(run(JSON.stringify({ tool_input: { command: 'ls' } })).stdout, '');
  assert.equal(run('not json').status, 2);
});

test('brief lint', () => {
  assert.equal(lintBrief('Fix the date bug in src/date.js. Done when node --test passes.').length, 0);
  assert.deepEqual(lintBrief('Make it better').map(f => f.type), ['goal', 'location', 'done']);
});
