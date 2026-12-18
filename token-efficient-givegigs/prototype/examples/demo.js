import { planRequest, generateDemoRegistry, BudgetMeter } from '../src/index.js';

// Simulated long companion session: 120 turns, 60 memories, 305 tool ops.
const messages = [{ role: 'system', content: 'You are Valley, a warm companion. Be concise and helpful. '.repeat(8) }];
for (let i = 0; i < 120; i++) {
  messages.push({ role: i % 2 ? 'assistant' : 'user', content: `Turn ${i}: we talked about art, jobs, and daily plans in some detail here.` });
}
messages[3].pinned = true; // e.g. "my name / key preference" — never pruned
const memories = Array.from({ length: 60 }, (_, i) => ({
  id: `m${i}`,
  text: i % 5 === 0 ? `Kevin loves digital art and portfolio work, note ${i}` : `Old unrelated note about topic ${i} from long ago`,
  importance: i % 5 === 0 ? 0.9 : 0.3,
  ageDays: i,
  pinned: i === 0,
}));

const meter = new BudgetMeter({ dailyTokenLimit: 100000, dailyCostLimitUsd: 1 });
const plan = planRequest({
  userId: 'kevin-demo',
  task: 'Help me update my art portfolio and search jobs',
  messages, memories, meter,
  summary: 'Kevin is an artist building a portfolio and job hunting; prefers warm, direct help.',
  registry: generateDemoRegistry(305),
});

console.log(JSON.stringify({
  route: plan.route.tier, complexity: plan.route.complexity,
  toolsLoaded: plan.tools.names, registrySize: plan.tools.registrySize,
  memoryTiers: plan.memory.tiers, memoriesSelected: plan.memory.selected.length,
  contextDropped: plan.context.droppedCount,
  cacheKey: plan.cache.key, cacheablePrefixTokens: plan.cache.prefixTokens,
  savings: plan.savings,
  budgetCanSpend: plan.budget.canSpend,
}, null, 2));

const after = meter.record('kevin-demo', {
  inputTokens: plan.inputTokens, outputTokens: plan.expectedOutputTokens, costUsd: plan.route.estCostUsd,
});
console.log('Budget after one planned call:', after);
