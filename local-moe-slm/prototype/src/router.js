// Local-first router for Valley Forever.
// Cascade: zero-token local deflection -> local SLM (default) ->
// GiveGigs cloud (hard tasks only) -> ask user (budget/privacy conflict).
// Pure function, zero dependencies: same inputs, same decision, fully
// unit-testable and loggable for budget audits.
import { applySteeringCommand, DEFAULT_PROFILE, VERBOSITY_TOKENS } from './steering.js';

export const estimateTokens = (text) => Math.max(1, Math.ceil(String(text ?? '').length / 4));

// Illustrative placeholder prices (USD / 1M tokens) — replace with live
// GiveGigs AI API rates before any user-facing cost claim. Local = $0.
export const PRICES = Object.freeze({
  zero: { inputPer1M: 0, outputPer1M: 0 },
  local: { inputPer1M: 0, outputPer1M: 0 },
  cloud: { inputPer1M: 0.5, outputPer1M: 2.0 },
});

const HARD = [
  [/\b(debug|root cause|race condition|deadlock|segfault|stack trace)\b/i, 3, 'hard debugging'],
  [/\b(architecture|system design|refactor|migrate|threat model|security audit)\b/i, 3, 'architecture/security'],
  [/\b(prove|proof|derive|theorem|optimi[sz]e the algorithm|complexity analysis)\b/i, 3, 'formal reasoning'],
  [/\b(contract|legal advice|lawsuit|diagnos\w*|prescri\w*|tax filing)\b/i, 3, 'high-stakes domain'],
  [/\b(multi[- ]step|plan (a|the|my)|strategy|roadmap|compare .{0,40} trade[- ]?offs?)\b/i, 2, 'multi-step planning'],
  [/\b(write|build|implement) (a|the|an) .{0,60}\b(app|api|service|pipeline|compiler|engine)\b/i, 3, 'large build'],
  [/\b(analy[sz]e|review) (this|the) .{0,40}\b(codebase|repo|document|contract|dataset)\b/i, 2, 'large-artifact analysis'],
];
const CODE = /```|\b(function|class|import|const|def |SELECT .+ FROM|regex)\b/;
const STRUCTURED = /\b(json|schema|csv|table of|extract (the )?fields|classify|label each)\b/i;

// --- Zero-token deflection --------------------------------------------------
// Deterministic local answers. Only fires on short, unambiguous messages;
// anything with a hard-task signal is excluded by the caller order below.
export function tryZeroToken(text, { now = new Date(), profile = DEFAULT_PROFILE } = {}) {
  const t = String(text ?? '').trim();
  const low = t.toLowerCase().replace(/[!?.\s]+$/, '');
  if (!t) return { answer: '', kind: 'empty' };
  if (/^(hi|hello|hey|yo|good (morning|afternoon|evening))$/.test(low)) {
    return { answer: `Hey${profile.addressUserAs ? ' ' + profile.addressUserAs : ''} — I'm here, running locally. What are we doing?`, kind: 'greeting' };
  }
  if (/^(thanks|thank you|thx|great|perfect|nice|ok|okay|got it|cool)$/.test(low)) {
    return { answer: 'Anytime.', kind: 'ack' };
  }
  if (/^(what time is it|what'?s the time|current time)$/.test(low)) {
    return { answer: `It's ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} local time.`, kind: 'clock' };
  }
  if (/^(what('?s| is) (the )?(date|day)|what day is it)$/.test(low)) {
    return { answer: `Today is ${now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}.`, kind: 'date' };
  }
  if (/^(are you (online|local|offline)|where are you running)$/.test(low)) {
    return { answer: 'Running on this device by default; I only use GiveGigs cloud for hard tasks, and I\'ll say so when I do.', kind: 'status' };
  }
  // Safe arithmetic: digits and + - * / ( ) . % only, length-capped.
  const arith = low.replace(/^what('?s| is)\s+/, '').replace(/=$/, '');
  if (/^[\d\s+\-*/().%]+$/.test(arith) && /\d\s*[-+*/]\s*\d/.test(arith) && arith.length <= 60) {
    try {
      const val = Function(`"use strict"; return (${arith.replace(/%/g, '/100')})`)();
      if (Number.isFinite(val)) return { answer: `${arith.trim()} = ${Math.round(val * 1e10) / 1e10}`, kind: 'arithmetic' };
    } catch { /* fall through to model */ }
  }
  return null;
}

export function scoreComplexity({ text = '', contextTokens = 0, toolCount = 0, attachmentCount = 0 } = {}) {
  let score = 0; const reasons = [];
  for (const [re, pts, label] of HARD) if (re.test(text)) { score += pts; reasons.push(label); }
  if (CODE.test(text)) { score += 1; reasons.push('code content'); }
  if (text.length > 4000) { score += 3; reasons.push('very long prompt'); }
  else if (text.length > 1500) { score += 2; reasons.push('long prompt'); }
  else if (text.length > 600) { score += 1; reasons.push('medium prompt'); }
  if (contextTokens > 24000) { score += 3; reasons.push('context beyond small local window'); }
  else if (contextTokens > 8000) { score += 1; reasons.push('medium context'); }
  if (toolCount > 6) { score += 2; reasons.push('many tools'); }
  else if (toolCount > 2) { score += 1; reasons.push('several tools'); }
  if (attachmentCount > 2) { score += 2; reasons.push('multiple attachments'); }
  else if (attachmentCount === 1) { score += 1; reasons.push('attachment'); }
  if ((text.match(/\?/g) || []).length >= 4) { score += 1; reasons.push('many sub-questions'); }
  return { score, reasons };
}

/**
 * Decide where a turn runs.
 * input: { text, profile, contextTokens, toolCount, attachmentCount,
 *          offline, privacy:'cloud-ok'|'local-only', force:'local'|'cloud'|null,
 *          local:{available, contextWindow}, localConfidence:0..1|null
 *          (set after a local attempt), budget:{cloudTokensPerDay,
 *          cloudTokensUsedToday, cloudTokensPerTurnCap}, now }
 * returns { route:'zero'|'local'|'cloud'|'ask', reasons, complexityScore,
 *           estInputTokens, estOutputTokens, estCloudTokens, estCostUsd,
 *           grammar:'json'|null, zeroAnswer?, steering }
 */
export function decideRoute(input = {}) {
  const {
    text = '', profile = DEFAULT_PROFILE, contextTokens = 1200, toolCount = 0,
    attachmentCount = 0, offline = false, privacy = 'cloud-ok', force = null,
    local = { available: true, contextWindow: 8192 }, localConfidence = null,
    budget = {}, now = new Date(),
  } = input;
  const reasons = [];

  // 1) Steering first: "/brief" alone is a zero-token local ack, and the
  //    remaining text (if any) is what actually needs a model.
  const steering = applySteeringCommand(text, profile);
  const effectiveText = steering.applied.length ? steering.remainingText : text;
  const effProfile = steering.profile;
  const estOutputTokens = VERBOSITY_TOKENS[effProfile.verbosity] ?? 400;
  const estInputTokens = contextTokens + estimateTokens(effectiveText);
  const estCloudTokens = estInputTokens + estOutputTokens;
  const grammar = STRUCTURED.test(effectiveText) || toolCount > 0 ? 'json' : null;
  const base = { steering, estInputTokens, estOutputTokens, estCloudTokens, grammar };

  if (steering.rejected.length && steering.remainingText === '') {
    return { ...base, route: 'zero', complexityScore: 0, estCostUsd: 0,
      zeroAnswer: 'That setting is locked — the safety floor can\'t be steered off. Style, tone, and verbosity are all yours to change.',
      reasons: [`rejected locked steering: ${steering.rejected.join(', ')}`] };
  }
  if (steering.isSteeringOnly) {
    return { ...base, route: 'zero', complexityScore: 0, estCostUsd: 0,
      zeroAnswer: `Done — ${steering.applied.map(a => Object.keys(a.patch).join(', ')).join('; ')} updated${steering.applied.some(a => a.scope === 'persistent') ? ' and saved' : ' for this session'}.`,
      reasons: ['steering-only command'] };
  }

  const { score, reasons: scoreReasons } = scoreComplexity(
    { text: effectiveText, contextTokens, toolCount, attachmentCount });

  // 2) Zero-token deflection (never for hard/structured/tool turns).
  if (score === 0 && toolCount === 0 && attachmentCount === 0) {
    const zero = tryZeroToken(effectiveText, { now, profile: effProfile });
    if (zero) return { ...base, route: 'zero', complexityScore: 0, estCostUsd: 0,
      zeroAnswer: zero.answer, reasons: [`zero-token deflection: ${zero.kind}`] };
  }

  // 3) Hard constraints beat preferences and force flags.
  const cloudBlocked = offline || privacy === 'local-only';
  if (cloudBlocked) reasons.push(offline ? 'offline' : 'privacy: local-only');
  const localBlocked = !local.available;
  if (localBlocked) reasons.push('no local model available');
  const contextOverflow = estInputTokens > (local.contextWindow ?? 8192);
  if (contextOverflow) reasons.push('context exceeds local window');

  // 4) Desired route: local by default; cloud only on hard score,
  //    context overflow, missing local model, or low local confidence.
  let route = 'local';
  if (force === 'cloud') { route = 'cloud'; reasons.push('user forced cloud'); }
  else if (force === 'local') { route = 'local'; reasons.push('user forced local'); }
  else if (localConfidence !== null && localConfidence < 0.45) {
    route = 'cloud'; reasons.push(`low local confidence ${localConfidence.toFixed(2)}`);
  } else if (score >= 4 || contextOverflow || localBlocked) {
    route = 'cloud'; reasons.push(...scoreReasons, `complexity score ${score}`);
  } else {
    reasons.push(`local default (complexity score ${score})`, ...scoreReasons);
  }

  // 5) Resolve conflicts + budget. Never silently spend or silently
  //    downgrade a hard task: surface 'ask' with the tradeoff in reasons.
  const perDay = budget.cloudTokensPerDay ?? 200_000;
  const used = budget.cloudTokensUsedToday ?? 0;
  const perTurnCap = budget.cloudTokensPerTurnCap ?? 60_000;
  if (route === 'cloud' && cloudBlocked) {
    route = localBlocked ? 'ask' : 'local';
    reasons.push(route === 'ask'
      ? 'cloud blocked and no local model: ask user to reconnect or install local model'
      : 'cloud blocked: running locally, quality may be lower');
  }
  if (route === 'local' && localBlocked) {
    route = cloudBlocked ? 'ask' : 'cloud';
    reasons.push(route === 'ask' ? 'no local model and cloud blocked: ask user' : 'no local model: cloud fallback');
  }
  if (route === 'cloud') {
    if (estCloudTokens > perTurnCap) {
      route = 'ask';
      reasons.push(`est. ${estCloudTokens} cloud tokens exceeds per-turn cap ${perTurnCap}: ask before spending`);
    } else if (used + estCloudTokens > perDay) {
      route = localBlocked ? 'ask' : 'local';
      reasons.push(route === 'ask'
        ? `daily cloud budget exhausted (${used}/${perDay}): ask user`
        : `daily cloud budget exhausted (${used}/${perDay}): local fallback, quality may be lower`);
    } else {
      reasons.push(`cloud budget ok (${used}+${estCloudTokens}/${perDay} tokens today)`);
    }
  }

  const price = PRICES[route] ?? PRICES.local;
  const estCostUsd = route === 'cloud'
    ? Math.round(((estInputTokens * price.inputPer1M + estOutputTokens * price.outputPer1M) / 1e6) * 1e6) / 1e6
    : 0;
  return { ...base, route, complexityScore: score, estCostUsd, reasons };
}

/** Append-only budget meter entry (JSONL-serializable). */
export function meterEntry(decision, { actualInputTokens = null, actualOutputTokens = null, ts = new Date().toISOString() } = {}) {
  return {
    ts, route: decision.route, complexityScore: decision.complexityScore,
    estInputTokens: decision.estInputTokens, estOutputTokens: decision.estOutputTokens,
    actualInputTokens, actualOutputTokens, estCostUsd: decision.estCostUsd,
    reasons: decision.reasons,
  };
}
