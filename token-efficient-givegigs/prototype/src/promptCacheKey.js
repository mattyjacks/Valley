import { createHash } from 'node:crypto';
import { estimateTokens, estimateTools } from './tokenEstimator.js';

const normalize = (s = '') => String(s).trim().replace(/\s+/g, ' ');

/**
 * Stable-prefix cache key: hash of (version + model + system + sorted tool
 * schemas + stable prefix). Volatile content (user turn, timestamps, memory)
 * must stay OUT of the prefix or the cache never hits. Order-independent
 * for tools so registry reordering doesn't bust the cache.
 */
export function buildPromptCacheKey({
  system = '', tools = [], model = 'cheap', stablePrefix = '', version = 'v1',
  minCacheableTokens = 1024,
} = {}) {
  const sortedTools = [...tools].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const canonical = JSON.stringify({
    version, model, system: normalize(system), stablePrefix: normalize(stablePrefix),
    tools: sortedTools,
  });
  const key = `vf_${version}_${createHash('sha256').update(canonical).digest('hex').slice(0, 32)}`;
  const prefixTokens = estimateTokens(system) + estimateTokens(stablePrefix) + estimateTools(sortedTools);
  return {
    key, prefixTokens,
    cacheable: prefixTokens >= minCacheableTokens,
    note: prefixTokens >= minCacheableTokens
      ? 'Prefix large enough to be worth caching; keep it byte-stable across calls.'
      : `Prefix under ${minCacheableTokens} tokens; many providers won't cache it — still harmless.`,
  };
}
