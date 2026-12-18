import { estimateTokens } from './tokenEstimator.js';

const STOP = new Set('the a an and or of to in is it for on with as at by be this that i you'.split(' '));
export const tokenize = (s = '') =>
  String(s).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

/**
 * Tiers:
 *  hot    — pinned or very recent+important: always include (subject to budget)
 *  warm   — relevant to the current query: include if budget allows
 *  cold   — everything else: excluded; represented only by a count/summary stub
 * Scoring: keyword overlap with query (0..1) * 0.6 + importance * 0.25 + recency * 0.15
 */
export function scoreMemory(memory, queryTokens, now = Date.now()) {
  const words = new Set(tokenize(memory.text));
  const overlap = queryTokens.length
    ? queryTokens.filter((w) => words.has(w)).length / queryTokens.length
    : 0;
  const ageDays = memory.timestamp
    ? Math.max(0, (now - memory.timestamp) / 86400000)
    : (memory.ageDays ?? 30);
  const recency = Math.exp(-ageDays / 14); // ~2-week half-life-ish decay
  const importance = Math.min(1, Math.max(0, memory.importance ?? 0.5));
  return {
    score: Math.round((overlap * 0.6 + importance * 0.25 + recency * 0.15) * 1000) / 1000,
    overlap, recency: Math.round(recency * 1000) / 1000, ageDays: Math.round(ageDays * 10) / 10,
  };
}

export function selectMemory({ memories = [], query = '', budgetTokens = 800, maxItems = 12, now = Date.now() } = {}) {
  const q = tokenize(query);
  const scored = memories.map((m) => ({ ...m, tokens: estimateTokens(m.text), ...scoreMemory(m, q, now) }));
  for (const m of scored) {
    m.tier = m.pinned || (m.ageDays <= 1 && m.importance >= 0.7) ? 'hot'
      : (m.overlap > 0 || m.score >= 0.35) ? 'warm' : 'cold';
  }
  const ranked = [...scored].sort((a, b) =>
    (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.score - a.score);

  const selected = [];
  let used = 0;
  for (const m of ranked) {
    if (selected.length >= maxItems) break;
    if (m.tier === 'cold' && !m.pinned) continue;
    if (used + m.tokens > budgetTokens && !m.pinned) continue;
    selected.push(m);
    used += m.tokens;
  }
  const totalTokens = scored.reduce((s, m) => s + m.tokens, 0);
  return {
    selected,
    tiers: {
      hot: scored.filter((m) => m.tier === 'hot').length,
      warm: scored.filter((m) => m.tier === 'warm').length,
      cold: scored.filter((m) => m.tier === 'cold').length,
    },
    tokensUsed: used,
    tokensTotal: totalTokens,
    savedTokens: Math.max(0, totalTokens - used),
    coldStub: scored.some((m) => m.tier === 'cold')
      ? `[${scored.filter((m) => m.tier === 'cold').length} older memories archived; ask to recall]`
      : null,
  };
}
