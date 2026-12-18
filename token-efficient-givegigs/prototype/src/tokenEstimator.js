// Deterministic, dependency-free token estimator.
// Heuristic: ~4 chars/token for English prose, adjusted for code/JSON density.
// This is for budgeting/routing decisions, NOT billing. Swap in a real
// tokenizer behind this same interface when a provider is chosen.

export function estimateTokens(input) {
  if (input == null) return 0;
  if (typeof input === 'number') return Math.max(0, Math.ceil(input));
  const text = typeof input === 'string' ? input : JSON.stringify(input);
  if (!text) return 0;
  // Count dense characters (punctuation/symbols tokenize worse than prose).
  const dense = (text.match(/[{}[\]()"':;,.=<>|\\/@#$%^&*+`~_-]/g) || []).length;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const byChars = text.length / 4;
  const byWords = words * 1.33;
  const densePenalty = dense * 0.15;
  return Math.max(1, Math.ceil(Math.max(byChars, byWords) + densePenalty));
}

export function estimateMessage(message) {
  // +4 tokens/message framing overhead (role, delimiters) — common convention.
  return 4 + estimateTokens(message?.content ?? '') + estimateTokens(message?.role ?? '');
}

export function estimateMessages(messages = []) {
  return messages.reduce((sum, m) => sum + estimateMessage(m), 0);
}

export function estimateToolSchema(tool) {
  return estimateTokens(JSON.stringify(tool ?? {}));
}

export function estimateTools(tools = []) {
  return tools.reduce((sum, t) => sum + estimateToolSchema(t), 0);
}
