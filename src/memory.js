// Lints the markdown files an agent treats as memory or rules.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative, dirname, resolve } from 'node:path';
import { existsSync } from 'node:fs';

export async function markdownFiles(path) {
  if ((await stat(path)).isFile()) return [path];
  const out = [];
  for (const e of await readdir(path, { withFileTypes: true })) {
    if (e.name.startsWith('.') && e.name !== '.claude') continue;
    if (e.name === 'node_modules') continue;
    const p = join(path, e.name);
    if (e.isDirectory()) out.push(...await markdownFiles(p));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

const STOP = new Set('a an and are as at be by do for from i in is it its me my of on or so that the this to we with you your'.split(' '));
const NEGATE = /\b(never|not|no|don't|dont|avoid|stop|without)\b/i;
const words = s => new Set((s.toLowerCase().match(/[a-z0-9']{2,}/g) ?? []).filter(w => !STOP.has(w) && !NEGATE.test(w)));
const similarity = (a, b) => {
  let same = 0;
  for (const w of a) if (b.has(w)) same++;
  return same / (a.size + b.size - same || 1);
};

/** Bullet points are treated as rules. */
function rulesIn(file, text) {
  return text.split(/\r?\n/).flatMap((line, i) => {
    const m = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (!m) return [];
    const w = words(m[1]);
    return w.size >= 4 ? [{ file, line: i + 1, text: m[1], words: w, negative: NEGATE.test(m[1]) }] : [];
  });
}

const STATUS = /\b(broken|pending|failing|blocked|todo|not yet|incomplete|waiting)\b/i;

export async function lintMemory(root, { now = new Date(), staleDays = 30 } = {}) {
  const files = await markdownFiles(root);
  const findings = [], rules = [];
  const base = (await stat(root)).isFile() ? dirname(root) : root;
  const names = new Set();
  const texts = new Map();
  for (const f of files) {
    const text = await readFile(f, 'utf8');
    texts.set(f, text);
    names.add(f.replace(/\\/g, '/').split('/').pop().replace(/\.md$/, ''));
    const slug = text.match(/^---[\s\S]*?^name:\s*(\S+)/m);
    if (slug) names.add(slug[1]);
  }
  for (const [f, text] of texts) {
    const file = relative(base, f).replace(/\\/g, '/');
    rules.push(...rulesIn(file, text));
    text.split(/\r?\n/).forEach((line, i) => {
      const at = { file, line: i + 1 };
      const date = line.match(/\b(20\d\d-\d\d-\d\d)\b/);
      if (date && STATUS.test(line)) {
        const age = Math.floor((now - new Date(date[1])) / 86400000);
        if (age > staleDays) findings.push({ ...at, type: 'stale', message: `Status note is ${age} days old. Check it live before relying on it.` });
      }
      for (const [, target] of line.matchAll(/\]\((?!https?:|#|mailto:)([^)\s]+\.md)(?:#[^)]*)?\)/g))
        if (!existsSync(resolve(dirname(f), decodeURI(target)))) findings.push({ ...at, type: 'broken-link', message: `Links to missing file ${target}` });
      for (const [, name] of line.matchAll(/\[\[([^\]|]+)\]\]/g))
        if (!names.has(name)) findings.push({ ...at, type: 'broken-link', message: `[[${name}]] does not match any note` });
    });
  }
  for (let i = 0; i < rules.length; i++) {
    for (let j = i + 1; j < rules.length; j++) {
      const a = rules[i], b = rules[j], s = similarity(a.words, b.words);
      if (s < 0.6) continue;
      const clash = a.negative !== b.negative;
      findings.push({
        file: b.file, line: b.line, type: clash ? 'possible-conflict' : 'duplicate',
        message: `${clash ? 'May contradict' : 'Repeats'} ${a.file}:${a.line} ("${a.text.slice(0, 60)}")`,
      });
    }
  }
  return findings;
}
