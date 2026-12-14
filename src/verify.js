// "Done" is a claim until evidence passes. Claims live in a JSON file.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

async function check(c, { cwd, allowCommands, fetchImpl }) {
  const file = () => readFile(resolve(cwd, c.file));
  switch (c.type) {
    case 'file-exists': await file(); return;
    case 'file-contains': {
      if (!(await file()).toString().includes(required(c, 'text'))) throw new Error(`text not found in ${c.file}`);
      return;
    }
    case 'sha256': {
      const got = createHash('sha256').update(await file()).digest('hex');
      if (got !== required(c, 'equals')) throw new Error(`hash is ${got}`);
      return;
    }
    case 'url': {
      const res = await fetchImpl(required(c, 'url'), { signal: AbortSignal.timeout(15000) });
      const want = c.status ?? 200;
      if (res.status !== want) throw new Error(`status ${res.status}, expected ${want}`);
      if (c.contains && !(await res.text()).includes(c.contains)) throw new Error('expected text not on the page');
      return;
    }
    case 'command': {
      if (!allowCommands) throw new Error('command claims run only with --allow-commands (read the file first)');
      execSync(required(c, 'run'), { cwd, stdio: 'pipe', timeout: 300000 });
      return;
    }
    default: throw new Error(`unknown claim type "${c.type}"`);
  }
}

function required(c, key) {
  if (typeof c[key] !== 'string' || !c[key]) throw new Error(`claim needs "${key}"`);
  return c[key];
}

export async function verify(claims, { cwd = '.', allowCommands = false, fetchImpl = fetch } = {}) {
  if (!Array.isArray(claims) || !claims.length) throw new Error('No claims to check. An empty list proves nothing.');
  const results = [];
  for (const c of claims) {
    try { await check(c, { cwd, allowCommands, fetchImpl }); results.push({ claim: c.claim ?? c.type, ok: true }); }
    catch (e) { results.push({ claim: c.claim ?? c.type, ok: false, why: e.message.split('\n')[0] }); }
  }
  return results;
}
