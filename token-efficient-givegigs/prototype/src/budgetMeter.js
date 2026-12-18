const dayKey = (d = new Date()) => d.toISOString().slice(0, 10); // UTC day bucket

/** Per-user/day token + cost budget. In-memory prototype; persist `snapshot()`. */
export class BudgetMeter {
  constructor({ dailyTokenLimit = 100000, dailyCostLimitUsd = 1.0, warnAtPct = 80 } = {}) {
    this.dailyTokenLimit = dailyTokenLimit;
    this.dailyCostLimitUsd = dailyCostLimitUsd;
    this.warnAtPct = warnAtPct;
    this.ledger = new Map(); // `${userId}:${day}` -> {tokens, costUsd, calls}
  }

  #entry(userId, date) {
    const key = `${userId}:${dayKey(date)}`;
    if (!this.ledger.has(key)) this.ledger.set(key, { tokens: 0, costUsd: 0, calls: 0 });
    return this.ledger.get(key);
  }

  usage(userId, date = new Date()) {
    const e = this.#entry(userId, date);
    const tokenPct = Math.round((e.tokens / this.dailyTokenLimit) * 1000) / 10;
    const costPct = Math.round((e.costUsd / this.dailyCostLimitUsd) * 1000) / 10;
    return {
      userId, day: dayKey(date), ...e,
      tokenPct, costPct,
      tokensRemaining: Math.max(0, this.dailyTokenLimit - e.tokens),
      costRemainingUsd: Math.max(0, Math.round((this.dailyCostLimitUsd - e.costUsd) * 1e6) / 1e6),
      remainingPct: Math.max(0, 100 - Math.max(tokenPct, costPct)),
      status: Math.max(tokenPct, costPct) >= 100 ? 'exhausted'
        : Math.max(tokenPct, costPct) >= this.warnAtPct ? 'warning' : 'ok',
    };
  }

  canSpend(userId, { tokens = 0, costUsd = 0 } = {}, date = new Date()) {
    const u = this.usage(userId, date);
    return u.tokens + tokens <= this.dailyTokenLimit && u.costUsd + costUsd <= this.dailyCostLimitUsd;
  }

  /** Records usage. Returns usage; throws only if enforce=true and over limit. */
  record(userId, { inputTokens = 0, outputTokens = 0, costUsd = 0 } = {}, { date = new Date(), enforce = false } = {}) {
    const tokens = inputTokens + outputTokens;
    if (enforce && !this.canSpend(userId, { tokens, costUsd }, date)) {
      throw new Error(`Budget exceeded for ${userId} on ${dayKey(date)}`);
    }
    const e = this.#entry(userId, date);
    e.tokens += tokens;
    e.costUsd = Math.round((e.costUsd + costUsd) * 1e6) / 1e6;
    e.calls += 1;
    return this.usage(userId, date);
  }

  snapshot() { return Object.fromEntries(this.ledger); }
  restore(snapshot = {}) { this.ledger = new Map(Object.entries(snapshot)); return this; }
}
