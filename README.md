# agent-ops-kit

[![CI](https://github.com/sunderbharathi/agent-ops-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/sunderbharathi/agent-ops-kit/actions/workflows/ci.yml)

Small, dependency-free checks for people who run real work through AI coding agents such as Claude Code.

| Command | Problem it catches |
|---|---|
| `agentops memory <folder>` | Stale status notes, repeated or contradicting rules, broken links in memory and rules files |
| `agentops verify <claims.json>` | "Done" with no evidence |
| `agentops guard` | Risky tool calls, as a Claude Code `PreToolUse` hook, with an optional call budget |
| `agentops brief <file>` | Task briefs with no goal, location or finish line |

## Demo

```
git clone https://github.com/sunderbharathi/agent-ops-kit
cd agent-ops-kit
node bin/agentops.mjs memory examples/memory
```

```
deploys.md:6  stale  Status note is 338 days old. Check it live before relying on it.
MEMORY.md:3  broken-link  Links to missing file missing.md
deploys.md:5  possible-conflict  May contradict deploys.md:4 ("Always run the test suite before every production deploy")
3 finding(s)
```

(The age depends on today's date.)

```
node bin/agentops.mjs verify examples/claims.json
```

```
PASS  The README exists
PASS  The licence is MIT
FAIL  The release notes were written  (ENOENT: no such file or directory, ...)
```

## Verify: claim types

| type | fields |
|---|---|
| `file-exists` | `file` |
| `file-contains` | `file`, `text` |
| `sha256` | `file`, `equals` |
| `url` | `url`, optional `status`, `contains` |
| `command` | `run`; needs `--allow-commands` |

Paths are relative to the claims file. A claims file written by an agent is untrusted: read it before using `--allow-commands`.

## Guard: the Claude Code hook

Add `examples/settings.json` to your Claude Code settings, with the real path. It denies wildcard recursive deletes, force pushes and reading `.env` files or private SSH keys, and asks before pushes, publishes and deploys.

To change the rules, pass a JSON file: `agentops guard policy.json`, with any of `deny`, `ask` (lists of `{ "pattern", "reason" }`) and `maxToolCalls`. A list you give replaces the default list. The call budget is counted per session in `.agentops/`.

**Limits:** this is a safety net against mistakes, not a sandbox. Pattern matching can be worked around by a determined or cleverly confused agent. Keep your normal permission prompts and least-privilege credentials. If the hook cannot read a call, it blocks it.

## Memory lint: limits

It compares bullet points by shared words, so it finds near-repeats and simple "always / never" clashes, not differences in meaning. English only. Treat findings as things to look at.

## Licence

MIT
