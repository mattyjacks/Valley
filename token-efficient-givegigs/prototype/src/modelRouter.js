// Illustrative demo pricing ONLY (USD per 1M tokens) — replace with real
// GiveGigs provider prices before any spend decision. Local-demo is $0.
export const MODELS = {
  'local-demo': { tier: 'local-demo', inputPer1M: 0, outputPer1M: 0, maxContext: 8192 },
  cheap: { tier: 'cheap', inputPer1M: 0.15, outputPer1M: 0.6, maxContext: 128000 },
  smart: { tier: 'smart', inputPer1M: 3.0, outputPer1M: 15.0, maxContext: 200000 },
};

const HARD = /\b(debug|architecture|refactor|prove|legal|medical|diagnos|contract|security audit|multi[- ]step|plan (a|the)|strategy|root cause|race condition|algorithm)\b/i;
const EASY = /\b(hi|hello|thanks|thank you|remind me|what time|translate|rephrase|summari[sz]e|list|yes|no)\b/i;
const CODE = /```|\b(function|class|import|const|def |sql|regex)\b/;

export function classifyComplexity({ task = '', inputTokens = 0, toolCount = 0 } = {}) {
  let score = 0;
  const reasons = [];
  const hardHits = (task.match(new RegExp(HARD.source, 'gi')) || []).length;
  if (hardHits) { score += 2 + Math.min(3, hardHits); reasons.push(`hard-task keyword x${hardHits}`); }
  if (CODE.test(task)) { score += 2; reasons.push('code content'); }
  if (task.length > 2000) { score += 2; reasons.push('long prompt'); }
  else if (task.length > 600) { score += 1; reasons.push('medium prompt'); }
  if (inputTokens > 30000) { score += 2; reasons.push('large context'); }
  else if (inputTokens > 8000) { score += 1; reasons.push('medium context'); }
  if (toolCount > 5) { score += 1; reasons.push('many tools'); }
  if (EASY.test(task) && task.length < 200) { score -= 2; reasons.push('easy-task keyword'); }
  const level = score >= 4 ? 'high' : score >= 2 ? 'medium' : 'low';
  return { score, level, reasons };
}

/**
 * Route cheap/smart/local-demo.
 * privacy:'local-only' or offline => local-demo. Budget pressure downgrades
 * smart->cheap (never upgrades). High complexity => smart.
 */
export function routeModel({
  task = '', inputTokens = 0, expectedOutputTokens = 500, toolCount = 0,
  privacy = 'cloud-ok', offline = false, budgetRemainingPct = 100,
} = {}) {
  const { score, level, reasons } = classifyComplexity({ task, inputTokens, toolCount });
  let tier;
  if (offline || privacy === 'local-only') { tier = 'local-demo'; reasons.push(offline ? 'offline' : 'local-only privacy'); }
  else if (level === 'high') tier = 'smart';
  else tier = 'cheap';
  if (tier === 'smart' && budgetRemainingPct < 15) {
    tier = 'cheap'; reasons.push('budget pressure: downgraded smart->cheap');
  }
  const m = MODELS[tier];
  const estCostUsd = (inputTokens * m.inputPer1M + expectedOutputTokens * m.outputPer1M) / 1e6;
  const smartCostUsd = (inputTokens * MODELS.smart.inputPer1M + expectedOutputTokens * MODELS.smart.outputPer1M) / 1e6;
  return {
    tier, model: m, complexity: level, complexityScore: score, reasons,
    estCostUsd: Math.round(estCostUsd * 1e6) / 1e6,
    savedVsSmartUsd: Math.round(Math.max(0, smartCostUsd - estCostUsd) * 1e6) / 1e6,
    fitsContext: inputTokens + expectedOutputTokens <= m.maxContext,
  };
}
