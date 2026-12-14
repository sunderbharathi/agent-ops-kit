#!/usr/bin/env node
import { readFile, mkdir, appendFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { lintMemory } from '../src/memory.js';
import { verify } from '../src/verify.js';
import { decide, DEFAULT_POLICY } from '../src/guard.js';
import { lintBrief } from '../src/brief.js';

const [cmd, arg, ...rest] = process.argv.slice(2);
const flags = new Set([arg, ...rest]);
const usage = `agentops <command>
  memory <file-or-folder>          find stale, repeated, conflicting and broken notes
  verify <claims.json> [--allow-commands]   check evidence for "done"
  brief  <brief.md>                check a task brief is actionable
  guard  [policy.json]             Claude Code PreToolUse hook (reads stdin)`;

async function stdin() {
  let s = '';
  for await (const c of process.stdin) s += c;
  return s;
}

try {
  if (cmd === 'memory' && arg) {
    const found = await lintMemory(arg);
    for (const f of found) console.log(`${f.file}:${f.line}  ${f.type}  ${f.message}`);
    console.log(`${found.length} finding(s)`);
    process.exitCode = found.length ? 1 : 0;
  } else if (cmd === 'verify' && arg) {
    const results = await verify(JSON.parse(await readFile(arg, 'utf8')), { cwd: dirname(arg), allowCommands: flags.has('--allow-commands') });
    for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.claim}${r.why ? `  (${r.why})` : ''}`);
    process.exitCode = results.every(r => r.ok) ? 0 : 1;
  } else if (cmd === 'brief' && arg) {
    const found = lintBrief(await readFile(arg, 'utf8'));
    for (const f of found) console.log(`${f.type}: ${f.message}`);
    console.log(found.length ? 'Brief needs work' : 'Brief looks actionable');
    process.exitCode = found.length ? 1 : 0;
  } else if (cmd === 'guard') {
    // Fail closed: exit code 2 blocks the tool call in Claude Code.
    try {
      const event = JSON.parse(await stdin());
      const policy = arg ? { ...DEFAULT_POLICY, ...JSON.parse(await readFile(arg, 'utf8')) } : DEFAULT_POLICY;
      let calls = 0;
      if (policy.maxToolCalls > 0) {
        const dir = join(event.cwd ?? '.', '.agentops');
        const log = join(dir, `${String(event.session_id ?? 'session').replace(/\W/g, '_')}.count`);
        await mkdir(dir, { recursive: true });
        calls = (await readFile(log, 'utf8').catch(() => '')).length;
        await appendFile(log, '.');
      }
      const { decision, reason } = decide(event, policy, calls);
      // "allow" prints nothing, so the normal permission prompts still apply.
      if (decision !== 'allow') console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }));
    } catch (e) {
      console.error(`agentops guard could not check this call: ${e.message}`);
      process.exitCode = 2;
    }
  } else {
    console.log(usage);
    process.exitCode = cmd ? 1 : 0;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
