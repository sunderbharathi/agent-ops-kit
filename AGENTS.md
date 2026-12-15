# AGENTS.md

Instructions for AI agents using or changing [agent-ops-kit](https://github.com/sunderbharathi/agent-ops-kit). People: start with README.md.

Checks for work done by AI coding agents.

## Commands

```
npm test
```
```
node bin/agentops.mjs memory <file-or-folder>
```
```
node bin/agentops.mjs verify <claims.json>
```
```
node bin/agentops.mjs brief <brief.md>
```
```
node bin/agentops.mjs guard [policy.json]  # PreToolUse hook, reads stdin
```

## Rules

- memory, verify and brief exit 1 when they find problems.
- Never add --allow-commands for a claims file you have not read.
- The guard is a safety net, not a sandbox. Do not edit a policy to get a blocked call through.
- No dependencies. Add a test for any change and run the tests before saying it is done.
- Never commit secrets, real user exports, logs or personal data.
