import { estimateTools, estimateToolSchema } from './tokenEstimator.js';
import { tokenize } from './memoryTierSelector.js';

const CATEGORIES = [
  ['email', ['send', 'read', 'search', 'draft', 'reply', 'label', 'archive']],
  ['calendar', ['create', 'list', 'update', 'delete', 'find_free', 'invite']],
  ['files', ['upload', 'download', 'search', 'share', 'move', 'delete']],
  ['jobs', ['post', 'search', 'apply', 'list', 'match', 'message']],
  ['payments', ['invoice', 'charge', 'refund', 'balance', 'payout']],
  ['social', ['post', 'schedule', 'reply', 'search', 'analytics']],
  ['web', ['search', 'fetch', 'screenshot', 'extract']],
  ['memory', ['save', 'recall', 'forget', 'list']],
  ['tasks', ['create', 'list', 'complete', 'remind']],
  ['media', ['image', 'video', 'audio', 'transcribe']],
];

/** Deterministic demo registry of exactly `count` ops (default 305). */
export function generateDemoRegistry(count = 305) {
  const ops = [];
  let i = 0;
  while (ops.length < count) {
    const [cat, verbs] = CATEGORIES[i % CATEGORIES.length];
    const verb = verbs[Math.floor(i / CATEGORIES.length) % verbs.length];
    const n = Math.floor(i / (CATEGORIES.length * verbs.length));
    const name = `${cat}.${verb}${n ? `_v${n + 1}` : ''}`;
    if (!ops.some((o) => o.name === name)) {
      ops.push({
        name, category: cat,
        description: `${verb.replace(/_/g, ' ')} ${cat} operation for the companion`,
        parameters: { type: 'object', properties: { id: { type: 'string' }, query: { type: 'string' } } },
      });
    }
    i++;
  }
  return ops;
}

/**
 * Load only tool schemas relevant to the intent. This is the single biggest
 * lever when a registry has hundreds of ops: schemas are paid on every call.
 */
export function selectTools({ intent = '', registry = [], maxTools = 8, budgetTokens = 1200, alwaysInclude = [] } = {}) {
  const q = new Set(tokenize(intent));
  const scored = registry.map((tool) => {
    const words = new Set(tokenize(`${tool.name.replace(/[._]/g, ' ')} ${tool.category} ${tool.description}`));
    let score = 0;
    for (const w of q) if (words.has(w)) score++;
    if (alwaysInclude.includes(tool.name)) score += 100;
    return { tool, score, tokens: estimateToolSchema(tool) };
  }).sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name));

  const selected = [];
  const seenBase = new Set();
  let used = 0;
  for (const s of scored) {
    if (selected.length >= maxTools) break;
    if (s.score === 0) break;
    // Dedupe versioned variants (jobs.search vs jobs.search_v2): one is enough.
    const base = s.tool.name.replace(/_v\d+$/, '');
    if (seenBase.has(base) && !alwaysInclude.includes(s.tool.name)) continue;
    seenBase.add(base);
    if (used + s.tokens > budgetTokens && selected.length) continue;
    selected.push(s.tool);
    used += s.tokens;
  }
  const allTokens = estimateTools(registry);
  return {
    tools: selected,
    toolNames: selected.map((t) => t.name),
    tokensUsed: used,
    tokensIfAllLoaded: allTokens,
    savedTokens: Math.max(0, allTokens - used),
    savingsPct: allTokens ? Math.round(((allTokens - used) / allTokens) * 1000) / 10 : 0,
    registrySize: registry.length,
  };
}
