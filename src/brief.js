// A task brief an agent can act on names a goal, where to work, and what done looks like.
export function lintBrief(text) {
  const need = [
    ['goal', /\b(goal|task|build|fix|write|add|find|check)\b/i, 'Say what the task is.'],
    ['location', /([\w-]+\/[\w./-]+|\b[\w-]+\.(md|js|mjs|ts|py|json|yml|html|css)\b)/i, 'Name the files or folders.'],
    ['done', /\b(done when|done means|acceptance|definition of done|success (is|means))\b/i, 'State what done looks like ("Done when ...").'],
  ];
  return need.filter(([, re]) => !re.test(text)).map(([type, , message]) => ({ type, message }));
}
