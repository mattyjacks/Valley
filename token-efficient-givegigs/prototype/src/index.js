export * from './tokenEstimator.js';
export * from './contextPruner.js';
export * from './memoryTierSelector.js';
export * from './modelRouter.js';
export * from './lazyToolLoader.js';
export * from './budgetMeter.js';
export * from './promptCacheKey.js';

import { pruneContext } from './contextPruner.js';
import { selectMemory } from './memoryTierSelector.js';
import { routeModel } from './modelRouter.js';
import { selectTools, generateDemoRegistry } from './lazyToolLoader.js';
import { buildPromptCacheKey } from './promptCacheKey.js';
import { estimateMessages, estimateTools } from './tokenEstimator.js';

/**
 * One-call planner: prune context + select memory + lazy-load tools +
 * route model + cache key, with a naive-baseline savings report.
 * Baseline = full history + all memories + all tool schemas on smart model.
 * Does NOT call any model and does NOT record budget (caller records after
 * the real call with actual usage).
 */
export function planRequest({
  userId = 'demo-user', task = '', messages = [], memories = [], summary = null,
  registry = generateDemoRegistry(305), meter = null,
  maxContextTokens = 4000, keepLastN = 8, memoryBudgetTokens = 800,
  toolBudgetTokens = 1200, expectedOutputTokens = 500,
  privacy = 'cloud-ok', offline = false,
} = {}) {
  const system = messages.find((m) => m.role === 'system')?.content ?? '';
  const pruned = pruneContext({ messages, maxTokens: maxContextTokens, keepLastN, summary });
  const memory = selectMemory({ memories, query: task, budgetTokens: memoryBudgetTokens });
  const tools = selectTools({ intent: task, registry, budgetTokens: toolBudgetTokens });
  const inputTokens = pruned.tokensAfter + memory.tokensUsed + tools.tokensUsed;
  const budgetRemainingPct = meter ? meter.usage(userId).remainingPct : 100;
  const route = routeModel({
    task, inputTokens, expectedOutputTokens, toolCount: tools.tools.length,
    privacy, offline, budgetRemainingPct,
  });
  const cache = buildPromptCacheKey({ system, tools: tools.tools, model: route.tier });

  const baselineTokens = estimateMessages(messages)
    + memories.reduce((s, m) => s + Math.ceil((m.text?.length ?? 0) / 4), 0)
    + estimateTools(registry);
  const plannedTokens = inputTokens;

  return {
    userId, route, cache,
    context: { messages: pruned.messages, tokens: pruned.tokensAfter, droppedCount: pruned.droppedCount },
    memory: { selected: memory.selected, tokens: memory.tokensUsed, tiers: memory.tiers, coldStub: memory.coldStub },
    tools: { names: tools.toolNames, tokens: tools.tokensUsed, registrySize: tools.registrySize },
    inputTokens, expectedOutputTokens,
    budget: meter ? {
      before: meter.usage(userId),
      canSpend: meter.canSpend(userId, { tokens: inputTokens + expectedOutputTokens, costUsd: route.estCostUsd }),
    } : null,
    savings: {
      baselineTokens, plannedTokens,
      savedTokens: Math.max(0, baselineTokens - plannedTokens),
      savingsPct: baselineTokens ? Math.round(((baselineTokens - plannedTokens) / baselineTokens) * 1000) / 10 : 0,
      byLever: {
        contextPruning: pruned.savedTokens,
        memoryTiers: memory.savedTokens,
        lazyTools: tools.savedTokens,
      },
      estCostUsd: route.estCostUsd,
      savedVsSmartUsd: route.savedVsSmartUsd,
    },
  };
}
