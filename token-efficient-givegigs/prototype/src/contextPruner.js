import { estimateMessages, estimateMessage } from './tokenEstimator.js';

/**
 * Keep: system message(s) + pinned + summary + last N, within maxTokens.
 * Older unpinned middle turns are dropped (they should already be folded
 * into `summary` by an upstream summarizer — this module never calls a model).
 * If still over budget, oldest of the "last N" are trimmed first; system and
 * pinned are never dropped (returned overBudget=true instead of lying).
 */
export function pruneContext({
  messages = [],
  maxTokens = 4000,
  keepLastN = 8,
  summary = null,
} = {}) {
  const tokensBefore = estimateMessages(messages);
  const system = messages.filter((m) => m.role === 'system');
  const rest = messages.filter((m) => m.role !== 'system');
  const pinned = rest.filter((m) => m.pinned);
  const unpinned = rest.filter((m) => !m.pinned);
  const tail = unpinned.slice(-Math.max(0, keepLastN));
  const middle = unpinned.slice(0, Math.max(0, unpinned.length - tail.length));

  const summaryMsg = summary
    ? { role: 'system', content: `[Summary of earlier conversation] ${summary}`, summary: true }
    : null;

  // Preserve original order among kept non-system messages.
  const keptSet = new Set([...pinned, ...tail]);
  let kept = rest.filter((m) => keptSet.has(m));
  let out = [...system, ...(summaryMsg ? [summaryMsg] : []), ...kept];

  // Trim oldest unpinned tail messages until within budget.
  let trimmed = 0;
  while (estimateMessages(out) > maxTokens) {
    const idx = out.findIndex((m) => m.role !== 'system' && !m.pinned && !m.summary);
    if (idx === -1) break;
    out.splice(idx, 1);
    trimmed++;
  }

  const tokensAfter = estimateMessages(out);
  const droppedCount = middle.length + trimmed;
  return {
    messages: out,
    droppedCount,
    tokensBefore,
    tokensAfter,
    savedTokens: Math.max(0, tokensBefore - tokensAfter),
    savingsPct: tokensBefore ? Math.round(((tokensBefore - tokensAfter) / tokensBefore) * 1000) / 10 : 0,
    overBudget: tokensAfter > maxTokens,
    kept: { system: system.length, pinned: pinned.length, tail: tail.length - trimmed, summary: summaryMsg ? 1 : 0 },
  };
}

export { estimateMessage };
