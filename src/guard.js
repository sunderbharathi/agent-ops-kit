// Decides what a tool call may do. A safety net against mistakes, NOT a sandbox.
export const DEFAULT_POLICY = {
  deny: [
    { pattern: '\\brm\\b(?=[^;&|\\n]*\\s(-[a-zA-Z]*[rR]|--recursive))[^;&|\\n]*\\s["\']?(/\\*?|~(/\\*?)?|(\\./)?\\*|\\$\\{?HOME\\}?(/\\*?)?)["\']?(?=\\s|[;&|)]|$)', reason: 'Recursive delete of a root, home or wildcard path' },
    { pattern: '\\bgit\\b[^;&|\\n]*\\spush\\b[^;&|\\n]*\\s(--force\\b|--force-with-lease\\b|-[a-zA-Z]*f\\b|\\+\\S+)', reason: 'Force push' },
    { pattern: '(^|[/\\\\\\s"\'=<(])\\.env(\\.(?!example|sample)\\w+)?([\\s"\';|&<>)]|$)', reason: 'Secret file (.env)' },
    { pattern: '\\bid_(rsa|ed25519)\\b(?!\\.pub)', reason: 'Private SSH key' },
  ],
  ask: [
    { pattern: '\\bgit\\b[^;&|\\n]*\\s(push|reset\\s+--hard|clean\\s+-[a-z]*f)', reason: 'Publishes or discards work' },
    { pattern: '\\b(npm|pnpm|yarn)\\s+publish\\b', reason: 'Publishes a package' },
    { pattern: '\\b(deploy|DROP\\s+TABLE)\\b', reason: 'Deploy or destructive database step' },
  ],
  maxToolCalls: 0,
};

// Only what the tool acts on: commands and paths, not file contents being written.
const target = input => ['command', 'file_path', 'path', 'notebook_path', 'url']
  .map(k => input?.[k]).filter(v => typeof v === 'string').join('\n');

export function decide(event, policy = DEFAULT_POLICY, callsSoFar = 0) {
  if (policy.maxToolCalls > 0 && callsSoFar >= policy.maxToolCalls)
    return { decision: 'deny', reason: `Budget reached: ${policy.maxToolCalls} tool calls this session. Stop cleanly and report.` };
  const text = target(event.tool_input);
  for (const level of ['deny', 'ask'])
    for (const rule of policy[level] ?? [])
      if (new RegExp(rule.pattern, 'im').test(text)) return { decision: level, reason: rule.reason };
  return { decision: 'allow' };
}
