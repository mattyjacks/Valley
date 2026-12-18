import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateTokens, estimateMessages, pruneContext, selectMemory, routeModel,
  classifyComplexity, generateDemoRegistry, selectTools, BudgetMeter,
  buildPromptCacheKey, planRequest,
} from '../src/index.js';

const longHistory = (n = 60) => [
  { role: 'system', content: 'You are Valley.' },
  ...Array.from({ length: n }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user',
    content: `Message number ${i} with a fair amount of conversational detail in it.`,
  })),
];

// --- estimator ---
test('estimator: empty is 0, text scales with length', () => {
  assert.equal(estimateTokens(''), 0);
  assert.equal(estimateTokens(null), 0);
  assert.ok(estimateTokens('hello world this is a longer sentence here') > estimateTokens('hi'));
});
test('estimator: messages include framing overhead', () => {
  assert.ok(estimateMessages([{ role: 'user', content: 'hi' }]) > estimateTokens('hi'));
});

// --- context pruner ---
test('pruner keeps system + last N and drops middle', () => {
  const r = pruneContext({ messages: longHistory(60), maxTokens: 100000, keepLastN: 6 });
  assert.equal(r.messages[0].role, 'system');
  assert.equal(r.kept.tail, 6);
  assert.equal(r.droppedCount, 54);
  assert.ok(r.savedTokens > 0 && r.savingsPct > 50);
});
test('pruner never drops pinned, inserts summary', () => {
  const msgs = longHistory(40);
  msgs[2] = { ...msgs[2], pinned: true, content: 'PINNED FACT' };
  const r = pruneContext({ messages: msgs, maxTokens: 100000, keepLastN: 4, summary: 'Earlier: art chat.' });
  assert.ok(r.messages.some((m) => m.content === 'PINNED FACT'));
  assert.ok(r.messages.some((m) => m.summary && m.content.includes('art chat')));
});
test('pruner respects token budget by trimming tail', () => {
  const r = pruneContext({ messages: longHistory(60), maxTokens: 200, keepLastN: 30 });
  assert.ok(r.tokensAfter <= 200, `got ${r.tokensAfter}`);
  assert.equal(r.overBudget, false);
});
test('pruner reports overBudget instead of dropping system/pinned', () => {
  const msgs = [
    { role: 'system', content: 'word '.repeat(500) },
    { role: 'user', content: 'word '.repeat(500), pinned: true },
  ];
  const r = pruneContext({ messages: msgs, maxTokens: 50, keepLastN: 1 });
  assert.equal(r.overBudget, true);
  assert.equal(r.messages.length, 2);
});

// --- memory tiers ---
const memories = [
  { id: 'a', text: 'Kevin loves digital art portfolio', importance: 0.9, ageDays: 0 },
  { id: 'b', text: 'art job search preferences', importance: 0.6, ageDays: 5 },
  { id: 'c', text: 'unrelated old grocery list', importance: 0.1, ageDays: 200 },
  { id: 'd', text: 'pinned identity fact', importance: 1, ageDays: 300, pinned: true },
];
test('memory: hot/warm/cold tiers assigned', () => {
  const r = selectMemory({ memories, query: 'art portfolio job', budgetTokens: 500 });
  assert.equal(r.tiers.hot, 2); // a (recent+important), d (pinned)
  assert.ok(r.tiers.cold >= 1);
  assert.ok(r.selected.some((m) => m.id === 'd'));
  assert.ok(!r.selected.some((m) => m.id === 'c'));
  assert.ok(r.coldStub.includes('archived'));
});
test('memory: budget caps selected tokens', () => {
  const many = Array.from({ length: 50 }, (_, i) => ({
    id: `m${i}`, text: `art note ${i} ` + 'detail '.repeat(20), importance: 0.8, ageDays: 1,
  }));
  const r = selectMemory({ memories: many, query: 'art', budgetTokens: 200 });
  assert.ok(r.tokensUsed <= 200 + 60); // pinned-free, so near cap
  assert.ok(r.savedTokens > 0);
});

// --- model router ---
test('router: greeting goes cheap, hard task goes smart', () => {
  assert.equal(routeModel({ task: 'hi thanks' }).tier, 'cheap');
  assert.equal(routeModel({ task: 'Debug this race condition and refactor the architecture' }).tier, 'smart');
});
test('router: local-only / offline goes local-demo at $0', () => {
  const r = routeModel({ task: 'Debug the architecture', privacy: 'local-only' });
  assert.equal(r.tier, 'local-demo');
  assert.equal(r.estCostUsd, 0);
  assert.equal(routeModel({ task: 'anything', offline: true }).tier, 'local-demo');
});
test('router: budget pressure downgrades smart to cheap', () => {
  const r = routeModel({ task: 'Debug this race condition, root cause analysis', budgetRemainingPct: 5 });
  assert.equal(r.tier, 'cheap');
  assert.ok(r.reasons.some((x) => x.includes('downgraded')));
});
test('router: cheap saves vs smart and complexity classifies', () => {
  const r = routeModel({ task: 'summarize this', inputTokens: 10000, expectedOutputTokens: 500 });
  assert.ok(r.savedVsSmartUsd > 0);
  assert.equal(classifyComplexity({ task: 'hello' }).level, 'low');
});

// --- lazy tool loader ---
test('registry generates exactly 305 unique ops', () => {
  const reg = generateDemoRegistry(305);
  assert.equal(reg.length, 305);
  assert.equal(new Set(reg.map((o) => o.name)).size, 305);
});
test('lazy loader loads only relevant tools, huge savings', () => {
  const r = selectTools({ intent: 'send email and search jobs', registry: generateDemoRegistry(305) });
  assert.ok(r.tools.length > 0 && r.tools.length <= 8);
  assert.ok(r.toolNames.some((n) => n.startsWith('email.') || n.startsWith('jobs.')));
  assert.ok(r.savingsPct > 90, `savings ${r.savingsPct}%`);
});
test('lazy loader: no intent match loads nothing; alwaysInclude forces', () => {
  const reg = generateDemoRegistry(305);
  assert.equal(selectTools({ intent: 'zzqqxx', registry: reg }).tools.length, 0);
  const forced = selectTools({ intent: 'zzqqxx', registry: reg, alwaysInclude: ['memory.recall'] });
  assert.deepEqual(forced.toolNames, ['memory.recall']);
});

// --- budget meter ---
test('budget: record, remaining, warning, exhausted', () => {
  const m = new BudgetMeter({ dailyTokenLimit: 1000, dailyCostLimitUsd: 10 });
  let u = m.record('u1', { inputTokens: 400, outputTokens: 100, costUsd: 0.01 });
  assert.equal(u.tokens, 500);
  assert.equal(u.tokensRemaining, 500);
  assert.equal(u.status, 'ok');
  u = m.record('u1', { inputTokens: 350 });
  assert.equal(u.status, 'warning'); // 85%
  u = m.record('u1', { inputTokens: 200 });
  assert.equal(u.status, 'exhausted');
});
test('budget: per-user and per-day isolation, canSpend, enforce', () => {
  const m = new BudgetMeter({ dailyTokenLimit: 100, dailyCostLimitUsd: 1 });
  m.record('u1', { inputTokens: 100 });
  assert.equal(m.usage('u2').tokens, 0);
  assert.equal(m.canSpend('u1', { tokens: 1 }), false);
  assert.equal(m.usage('u1', new Date(Date.now() + 86400000)).tokens, 0);
  assert.throws(() => m.record('u1', { inputTokens: 1 }, { enforce: true }), /Budget exceeded/);
});
test('budget: snapshot/restore round-trips', () => {
  const m = new BudgetMeter({});
  m.record('u1', { inputTokens: 42, costUsd: 0.001 });
  const m2 = new BudgetMeter({}).restore(m.snapshot());
  assert.equal(m2.usage('u1').tokens, 42);
});

// --- cache key ---
test('cache key: stable, tool-order independent, changes with system', () => {
  const tools = [{ name: 'b.tool' }, { name: 'a.tool' }];
  const k1 = buildPromptCacheKey({ system: 'You are Valley', tools });
  const k2 = buildPromptCacheKey({ system: 'You  are   Valley', tools: [...tools].reverse() });
  const k3 = buildPromptCacheKey({ system: 'Different system', tools });
  assert.equal(k1.key, k2.key);
  assert.notEqual(k1.key, k3.key);
  assert.match(k1.key, /^vf_v1_[0-9a-f]{32}$/);
});
test('cache key: cacheable flag by prefix size', () => {
  assert.equal(buildPromptCacheKey({ system: 'short' }).cacheable, false);
  assert.equal(buildPromptCacheKey({ system: 'word '.repeat(2000) }).cacheable, true);
});

// --- end-to-end planner ---
test('planRequest: combined savings vs naive baseline', () => {
  const msgs = longHistory(120);
  msgs[3].pinned = true;
  const mems = Array.from({ length: 60 }, (_, i) => ({
    id: `m${i}`, text: i % 5 === 0 ? `art portfolio note ${i}` : `old unrelated note ${i}`,
    importance: 0.5, ageDays: i,
  }));
  const plan = planRequest({
    task: 'update my art portfolio and search jobs', messages: msgs, memories: mems,
    summary: 'Long art/job conversation.', meter: new BudgetMeter({}),
  });
  assert.ok(plan.savings.savingsPct > 70, `savings ${plan.savings.savingsPct}%`);
  assert.ok(plan.savings.byLever.lazyTools > 0);
  assert.ok(plan.savings.byLever.contextPruning > 0);
  assert.equal(plan.tools.registrySize, 305);
  assert.ok(plan.tools.names.length <= 8);
  assert.equal(plan.budget.canSpend, true);
  assert.ok(plan.cache.key.startsWith('vf_'));
});
test('planRequest: local-only privacy routes local-demo end-to-end', () => {
  const plan = planRequest({ task: 'private journal entry', messages: longHistory(10), privacy: 'local-only' });
  assert.equal(plan.route.tier, 'local-demo');
  assert.equal(plan.route.estCostUsd, 0);
});
